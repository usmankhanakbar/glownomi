"""AI analysis for the Finder. POST starts one (202) and the app polls GET until ``status`` is complete or failed."""

from django.conf import settings
from django.db import transaction
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers, status
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from billing.plans import analyses_left, is_premium
from catalog import services as catalog
from core.api import ApiError, text
from core.permissions import SignedIn
from domain.finder import MAX_QUERY_LENGTH

from . import care_guide, options
from .models import Analysis, AnalysisPhoto
from .services.ai_schema import SKIN_FACTORS
from .services.orchestrator import ai_status, asked_concerns, submit

WHEN = {"morning": "AM", "evening": "PM", "both": "both"}


def _list(data, key) -> list:
    if hasattr(data, "getlist"):
        values = data.getlist(key) or data.getlist(f"{key}[]")
    else:
        values = data.get(key) or []
    if isinstance(values, str):
        values = [values]
    return [v for v in values if isinstance(v, str) and v]


def analysis_payload(a: Analysis) -> dict:
    result = a.result or {}
    by_id = {d["product"]["id"]: d for d in catalog.details()}
    matches = [{**m, "detail": by_id[m["productId"]]} for m in a.catalog_matches or [] if m["productId"] in by_id]
    root = a.root
    body = {
        "id": str(a.id), "threadId": str(root.id), "isFollowUp": a.thread_id is not None,
        "photosAvailable": root.photos.exists(),
        "status": a.status, "error": a.error, "query": a.query, "concerns": a.concerns,
        "extraConcerns": a.extra_concerns, "skinTypes": a.skin_types, "context": a.context, "provider": a.provider,
        "photosAnalyzed": a.photos_analyzed, "createdAt": a.created_at.isoformat(),
        "completedAt": a.completed_at.isoformat() if a.completed_at else None,
        "result": None, "catalogMatches": matches, "retailerOffers": [], "videos": [],
    }
    if a.status == "complete":
        ideas, source = result.get("natural_care_ideas") or [], "ai"
        if not ideas and not (result.get("urgent_care") or {}).get("needed"):
            ideas, source = care_guide.ideas_for(asked_concerns(a)), "guide"
        body["result"] = {
            "reply": result.get("reply", ""),
            "analysis": result.get("analysis", ""),
            "photoFindings": result.get("photo_findings", []),
            "possibleExplanations": result.get("possible_explanations", []),
            "skinScores": [{"id": k, "label": label, "value": result.get("skin_scores", {}).get(k)}
                           for k, label in SKIN_FACTORS if k in (result.get("skin_scores") or {})],
            "imageQuality": result.get("image_quality", {}),
            "urgentCare": result.get("urgent_care", {"needed": False, "reason": ""}),
            "ingredientsToLookFor": result.get("ingredients_to_look_for", []),
            "ingredientsToAvoid": result.get("ingredients_to_avoid", []),
            "productTypes": result.get("product_categories", []),
            "routineSteps": [{**s, "period": WHEN.get(s.get("when"), "both")} for s in result.get("routine_steps", [])],
            "naturalCareIdeas": ideas,
            "naturalCareSource": source,  # "ai", or "guide" when the AI gave none (see care_guide.py)
            "priceRangeUsd": result.get("price_range_usd", {}),
            "safetyNote": result.get("safety_note", ""),
        }
        body["retailerOffers"] = [{
            "source": o.source, "title": o.title, "url": o.url, "imageUrl": o.image_url, "images": o.images,
            "priceUsd": float(o.price_usd) if o.price_usd is not None else None, "rating": o.rating, "ratingText": o.rating_text,
        } for o in a.offers.all()]
        body["videos"] = [{"title": v.title, "url": v.url, "thumbnailUrl": v.thumbnail_url, "channel": v.channel}
                          for v in a.videos.all()]
    return body


class FinderStatusView(APIView):
    """What the Finder can offer right now: AI availability, form options and the person's remaining analyses."""

    def get(self, request):
        user = request.user
        return Response({
            "ai": ai_status(),
            "contextFields": [{"id": k, "name": name, "options": list(opts)} for k, (name, opts) in options.CONTEXT_FIELDS.items()],
            "extraConcerns": list(options.EXTRA_CONCERNS),
            "photos": {"max": options.MAX_PHOTOS, "maxBytes": options.MAX_PHOTO_BYTES, "types": list(options.PHOTO_TYPES),
                       "labels": list(options.PHOTO_LABELS)},
            "plan": {"signedIn": user.is_authenticated, "premium": is_premium(user), "analysesLeft": analyses_left(user)},
        })


class AnalysesView(APIView):
    permission_classes = [SignedIn]
    throttle_scope = "analysis"

    def get_throttles(self):
        return [ScopedRateThrottle()] if self.request.method == "POST" else []

    def get(self, request):
        rows = Analysis.objects.filter(user=request.user, thread__isnull=True).prefetch_related("offers", "videos")[:20]
        return Response({"analyses": [analysis_payload(a) for a in rows]})

    def post(self, request):
        user = request.user
        _check_plan(user)

        data = request.data
        query = text(data, "query").strip()
        errors = {}
        if len(query) < 3:
            errors["query"] = "Describe what you’d like help with (at least 3 characters)."
        elif len(query) > MAX_QUERY_LENGTH * 10:
            errors["query"] = f"Keep it to {MAX_QUERY_LENGTH * 10:,} characters."
        concerns = [c for c in _list(data, "concerns") if c in catalog.concern_ids()]
        extra = [c for c in _list(data, "extraConcerns") if c in options.EXTRA_CONCERNS]
        skin_types = [s for s in _list(data, "skinTypes") if s in ("dry", "oily", "combination", "normal", "sensitive")]
        context = {}
        source = data.get("context") if isinstance(data.get("context"), dict) else data  # JSON nests it; forms don't
        for key, (_, allowed) in options.CONTEXT_FIELDS.items():
            value = text(source, key)
            if value:
                if value not in allowed:
                    errors[key] = "Choose one of the listed options."
                else:
                    context[key] = value
        photos = self._photos(request, errors)
        consent = text(data, "consent") in ("true", "on", "1") or data.get("consent") is True
        if photos and not consent:
            errors["consent"] = "Agree to photo processing, or continue without photos."
        if photos and not ai_status()["photos"]:
            errors["photos"] = "Photo analysis isn’t available on this server; ask without photos."
        if errors:
            raise ApiError("Please check the highlighted fields.", code="invalid", errors=errors)

        with transaction.atomic():
            analysis = Analysis.objects.create(user=user, query=query, concerns=list(dict.fromkeys(concerns)),
                                               extra_concerns=list(dict.fromkeys(extra)),
                                               skin_types=list(dict.fromkeys(skin_types)), context=context)
            for order, (upload, label) in enumerate(photos):
                AnalysisPhoto.objects.create(analysis=analysis, image=upload, label=label, order=order)
        submit(analysis.pk)  # outside the transaction: an AI call can take minutes
        analysis.refresh_from_db()
        return Response(analysis_payload(analysis), status=status.HTTP_202_ACCEPTED)

    @staticmethod
    def _photos(request, errors) -> list:
        files = request.FILES.getlist("photos") if hasattr(request, "FILES") else []
        if not files:
            return []
        if len(files) > options.MAX_PHOTOS:
            errors["photos"] = f"Add up to {options.MAX_PHOTOS} photos."
            return []
        labels = _list(request.data, "photoLabels")
        field, cleaned = serializers.ImageField(), []
        for i, upload in enumerate(files):
            if upload.size > options.MAX_PHOTO_BYTES:
                errors["photos"] = f"{upload.name} is larger than 10 MB."
                return []
            if getattr(upload, "content_type", "") not in options.PHOTO_TYPES:
                errors["photos"] = f"{upload.name} isn’t a JPG, PNG or WebP image."
                return []
            try:
                field.run_validation(upload)  # Pillow check that it really is an image
            except (serializers.ValidationError, DjangoValidationError):
                errors["photos"] = f"{upload.name} couldn’t be read as an image."
                return []
            upload.seek(0)
            label = labels[i] if i < len(labels) and labels[i] in options.PHOTO_LABELS else "Other"
            cleaned.append((upload, label))
        return cleaned


def _check_plan(user):
    if not ai_status()["available"]:
        raise ApiError("AI analysis isn’t set up on this server yet.", code="ai_unavailable", status=503)
    left = analyses_left(user)
    if left is not None and left <= 0:
        raise ApiError("You’ve used your free analyses. Go Premium to keep asking follow-up questions.",
                       code="upgrade_required", status=402)


class FollowUpView(APIView):
    """POST ``{"message"}`` continues the conversation that analysis ``pk`` belongs to.

    The AI gets the earlier questions and a recap of its earlier answers, reuses the conversation's photos while
    they're kept (FINDER_PHOTO_HOURS), replies to the follow-up and returns a complete updated answer.
    """

    permission_classes = [SignedIn]
    throttle_scope = "analysis"
    throttle_classes = [ScopedRateThrottle]

    def post(self, request, pk):
        start = Analysis.objects.filter(pk=pk, user=request.user).select_related("thread").first()
        if not start:
            raise ApiError("Analysis not found.", code="not_found", status=404)
        root = start.root
        message = text(request.data, "message").strip()
        if len(message) < 2:
            raise ApiError("Type your follow-up question.", code="invalid", errors={"message": "Type your follow-up question."})
        if len(message) > 1000:
            raise ApiError("Keep it to 1,000 characters.", code="invalid", errors={"message": "Keep it to 1,000 characters."})
        _check_plan(request.user)
        turns = [root, *root.follow_ups.all()]
        if any(t.status in ("pending", "running") for t in turns):
            raise ApiError("I’m still working on your last question. Ask again once it’s answered.", code="busy", status=409)
        if len(turns) - 1 >= settings.FINDER_MAX_FOLLOW_UPS:
            raise ApiError("This conversation is as long as it can get. Start a new question to keep going.",
                           code="thread_full", status=409)
        if not any(t.status == "complete" for t in turns):
            raise ApiError("Wait for the first answer before asking a follow-up.", code="busy", status=409)
        follow_up = Analysis.objects.create(
            user=request.user, thread=root, query=message, concerns=root.concerns, extra_concerns=root.extra_concerns,
            skin_types=root.skin_types, context=root.context)
        submit(follow_up.pk)
        follow_up.refresh_from_db()
        return Response(analysis_payload(follow_up), status=status.HTTP_202_ACCEPTED)


class AnalysisView(APIView):
    permission_classes = [SignedIn]

    def _get(self, request, pk):
        analysis = Analysis.objects.filter(pk=pk, user=request.user).prefetch_related("offers", "videos").first()
        if not analysis:
            raise ApiError("Analysis not found.", code="not_found", status=404)
        return analysis

    def get(self, request, pk):
        return Response(analysis_payload(self._get(request, pk)))

    def delete(self, request, pk):
        """Deletes the whole conversation this analysis belongs to, with its photos."""
        root = self._get(request, pk).root
        for photo in root.photos.all():
            photo.image.delete(save=False)
        root.delete()  # follow-ups cascade
        return Response(status=status.HTTP_204_NO_CONTENT)
