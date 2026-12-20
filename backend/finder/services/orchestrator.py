"""Runs one analysis: AI answer → catalog matches → retailer offers and videos (in parallel) → done.

Analyses run on a small in-process thread pool so the HTTP request returns at once (202) and the app polls.
For production at scale, swap ``submit`` for a task queue (Celery, RQ); ``run`` is the whole job.
"""

import logging
import threading
from concurrent.futures import ThreadPoolExecutor, as_completed

from django.conf import settings
from django.db import close_old_connections, connection, transaction
from datetime import timedelta

from django.utils import timezone

from catalog import services as catalog
from domain.matching import concerns_in, match_catalog

from ..models import Analysis, AnalysisPhoto, RetailerOffer, Video
from .ai_schema import AIError
from .kimi import KimiService
from .ollama import OllamaService
from .retailers import AlibabaService, AliExpressService, AmazonService, EbayService, ShopifyService
from .youtube import YouTubeService

logger = logging.getLogger(__name__)
MAX_URL = 1000
MAX_KEYWORDS = 3
RETAILERS = {"eBay": EbayService, "Shopify": ShopifyService, "AliExpress": AliExpressService, "Amazon": AmazonService,
             "Alibaba": AlibabaService}

_executor = None
_lock = threading.Lock()


def ai_status() -> dict:
    mode = settings.AI_PROVIDER
    kimi = KimiService.is_configured()
    if mode == "off":
        return {"available": False, "provider": None, "photos": False}
    if mode == "kimi":
        return {"available": kimi, "provider": "kimi" if kimi else None, "photos": kimi}
    if mode == "ollama":
        return {"available": True, "provider": "ollama", "photos": False}
    return {"available": True, "provider": "kimi" if kimi else "ollama", "photos": kimi}


def submit(analysis_id) -> None:
    """Queue an analysis after the current transaction commits (or run it now when FINDER_RUN_INLINE)."""
    if settings.FINDER_RUN_INLINE:
        run(analysis_id)
        return

    def start():
        global _executor
        with _lock:
            if _executor is None:
                _executor = ThreadPoolExecutor(max_workers=settings.FINDER_WORKERS, thread_name_prefix="finder")
        _executor.submit(_run_in_thread, analysis_id)

    transaction.on_commit(start)


def _run_in_thread(analysis_id):
    close_old_connections()
    try:
        run(analysis_id)
    finally:
        connection.close()


def _search_and_close(fn, *args):
    try:
        return fn(*args)
    finally:
        connection.close()


def purge_expired_photos() -> int:
    """Deletes photo files older than FINDER_PHOTO_HOURS (kept until then so follow-ups can reuse them)."""
    if settings.FINDER_KEEP_PHOTOS:
        return 0
    cutoff = timezone.now() - timedelta(hours=settings.FINDER_PHOTO_HOURS)
    old = list(AnalysisPhoto.objects.filter(analysis__created_at__lt=cutoff))
    for photo in old:
        photo.image.delete(save=False)
    AnalysisPhoto.objects.filter(pk__in=[p.pk for p in old]).delete()
    return len(old)


def asked_concerns(analysis) -> list[str]:
    """The concerns ticked in the Finder plus the ones named in the question ("dry skin" -> dryness)."""
    named = concerns_in(analysis.root.query + " " + analysis.query, catalog.public_catalog()["concerns"])
    return list(dict.fromkeys([*analysis.concerns, *named]))


def run(analysis_id) -> None:
    try:
        purge_expired_photos()
    except Exception:
        logger.exception("Couldn't purge old Finder photos")
    updated = Analysis.objects.filter(pk=analysis_id, status="pending").update(status="running")
    if not updated:
        return  # already taken, finished or deleted
    analysis = Analysis.objects.prefetch_related("photos").get(pk=analysis_id)
    try:
        ai, provider = _ask_ai(analysis)
        details = catalog.details()
        matches = match_catalog(
            details,
            look_for=ai["ingredients_to_look_for"], avoid=ai["ingredients_to_avoid"],
            product_types=ai["product_categories"], concerns=asked_concerns(analysis), skin_types=analysis.skin_types,
            query=f"{analysis.root.query} {analysis.query}")
        analysis.result = {k: v for k, v in ai.items() if not k.startswith("_")}
        analysis.provider = provider
        analysis.photos_analyzed = ai.get("_photos_analyzed", 0)
        analysis.catalog_matches = matches
        analysis.save(update_fields=["result", "provider", "photos_analyzed", "catalog_matches"])
        _fan_out(analysis, ai)
        analysis.status, analysis.completed_at = "complete", timezone.now()
        analysis.save(update_fields=["status", "completed_at"])
    except AIError as exc:
        logger.warning("AI failed for analysis %s: %s", analysis_id, exc)
        _fail(analysis, f"The skin-care assistant is unavailable right now. {exc}")
    except Exception:
        logger.exception("Analysis %s failed", analysis_id)
        _fail(analysis, "The analysis failed. Please try again shortly.")


def _fail(analysis, message):
    analysis.status, analysis.error, analysis.completed_at = "failed", message[:1000], timezone.now()
    analysis.save(update_fields=["status", "error", "completed_at"])


def _ask_ai(analysis):
    mode = settings.AI_PROVIDER
    if mode == "off":
        raise AIError("AI analysis is turned off on this server (AI_PROVIDER=off).")
    use_kimi = mode == "kimi" or (mode == "auto" and KimiService.is_configured())
    if use_kimi:
        try:
            return KimiService.analyze(analysis), "kimi"
        except AIError as exc:
            if mode == "kimi":
                raise
            logger.warning("Kimi failed (%s); falling back to Ollama without photo analysis", exc)
    return OllamaService.analyze(analysis), ("ollama (fallback)" if use_kimi else "ollama")


def _fan_out(analysis, ai):
    keywords = [k for k in ai.get("search_keywords") or [] if k][:MAX_KEYWORDS] or [analysis.query[:60]]
    with ThreadPoolExecutor(max_workers=12) as pool:
        futures = {pool.submit(_search_and_close, svc.search, k): name for k in keywords for name, svc in RETAILERS.items()}
        video_future = pool.submit(_search_and_close, YouTubeService.search, ai.get("youtube_search_query") or analysis.query[:80])
        _save_offers(analysis, futures)
        _save_videos(analysis, video_future)


def _save_offers(analysis, futures):
    seen, rows = set(), []
    for future in as_completed(futures):
        try:
            items = future.result() or []
        except Exception as exc:
            logger.warning("%s search failed: %s", futures[future], exc)
            continue
        for item in items:
            url = item.get("url") or ""
            if not url or len(url) > MAX_URL or url in seen:
                continue
            seen.add(url)
            images = [u for u in item.get("images") or [] if isinstance(u, str) and len(u) <= MAX_URL][:8]
            rows.append(RetailerOffer(
                analysis=analysis, source=item.get("source", "")[:20], title=(item.get("title") or "")[:500], url=url,
                image_url=(item.get("image_url") or "")[:MAX_URL], images=images, price_usd=item.get("price_usd"),
                rating=item.get("rating"), rating_text=(item.get("rating_text") or "")[:120]))
    RetailerOffer.objects.bulk_create(rows, ignore_conflicts=True)


def _save_videos(analysis, future):
    try:
        videos = future.result() or []
    except Exception as exc:
        logger.warning("YouTube search failed: %s", exc)
        return
    seen, rows = set(), []
    for v in videos:
        url = v.get("url") or ""
        if not url or len(url) > MAX_URL or url in seen:
            continue
        seen.add(url)
        rows.append(Video(analysis=analysis, title=(v.get("title") or "")[:500], url=url,
                          thumbnail_url=(v.get("thumbnail_url") or "")[:MAX_URL], channel=(v.get("channel") or "")[:200]))
    Video.objects.bulk_create(rows, ignore_conflicts=True)
