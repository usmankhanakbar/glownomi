"""Photo-aware analysis with Moonshot's Kimi K3 (OpenAI-compatible Chat Completions with image input).

Photos are re-encoded first (EXIF/GPS stripped, orientation fixed, max 1280 px, JPEG). The model must answer with
the strict JSON schema; if the endpoint rejects json_schema we retry once in JSON mode.
"""

import base64
import io
import json
import logging
import re
import time

import requests
from django.conf import settings
from PIL import Image, ImageOps

from .ai_schema import SYSTEM_PROMPT, AIError, json_schema, normalize, user_text

logger = logging.getLogger(__name__)
_JSON_RE = re.compile(r"\{.*\}", re.DOTALL)


class KimiError(AIError):
    pass


class KimiService:
    MAX_SIDE = 1280
    TIMEOUT = 300
    MAX_RETRIES = 2

    @staticmethod
    def is_configured() -> bool:
        return bool(settings.MOONSHOT_API_KEY)

    @classmethod
    def analyze(cls, analysis) -> dict:
        photos = analysis.photo_source()
        content = [{"type": "text", "text": user_text(analysis, [p.label for p in photos])}]
        for i, photo in enumerate(photos, start=1):
            try:
                content.append({"type": "text", "text": f"Photo {i} ({photo.label}):"})
                content.append({"type": "image_url", "image_url": {"url": cls._data_url(photo.image)}})
            except Exception as exc:  # unreadable file: tell the model rather than fail
                logger.warning("Couldn't encode photo %s: %s", photo.pk, exc)
                content.append({"type": "text", "text": f"(Photo {i} could not be read.)"})
        payload = {
            "model": settings.KIMI_MODEL,
            "messages": [{"role": "system", "content": SYSTEM_PROMPT}, {"role": "user", "content": content}],
            "reasoning_effort": settings.KIMI_REASONING_EFFORT,
            "max_completion_tokens": 8000,
            "response_format": {"type": "json_schema",
                                "json_schema": {"name": "skin_analysis", "strict": True, "schema": json_schema()}},
        }
        data = normalize(cls._parse(cls._call(payload)), photo_count=len(photos))
        data["_photos_analyzed"] = len(photos)
        return data

    @classmethod
    def _data_url(cls, field) -> str:
        field.open("rb")
        try:
            img = ImageOps.exif_transpose(Image.open(field)).convert("RGB")
        finally:
            field.close()
        img.thumbnail((cls.MAX_SIDE, cls.MAX_SIDE))
        buf = io.BytesIO()
        img.save(buf, "JPEG", quality=85)  # a fresh JPEG carries no EXIF or GPS metadata
        return "data:image/jpeg;base64," + base64.b64encode(buf.getvalue()).decode()

    @classmethod
    def _call(cls, payload: dict) -> str:
        url = settings.KIMI_BASE_URL.rstrip("/") + "/chat/completions"
        headers = {"Authorization": f"Bearer {settings.MOONSHOT_API_KEY}", "Content-Type": "application/json"}
        last = None
        for attempt in range(1, cls.MAX_RETRIES + 1):
            try:
                r = requests.post(url, json=payload, headers=headers, timeout=cls.TIMEOUT)
                if r.status_code == 400 and payload["response_format"]["type"] == "json_schema":
                    logger.warning("Kimi rejected json_schema (%s); retrying in JSON mode", r.text[:200])
                    payload = {**payload, "response_format": {"type": "json_object"}}
                    r = requests.post(url, json=payload, headers=headers, timeout=cls.TIMEOUT)
                if r.status_code in (429, 500, 502, 503, 504) and attempt < cls.MAX_RETRIES:
                    last = KimiError(f"Kimi busy ({r.status_code})")
                    time.sleep(2 * attempt)
                    continue
                if r.status_code == 401:
                    raise KimiError("Kimi API key was rejected. Check MOONSHOT_API_KEY.")
                if not r.ok:
                    raise KimiError(f"Kimi error {r.status_code}: {r.text[:300]}")
                return r.json()["choices"][0]["message"].get("content") or ""
            except requests.RequestException as exc:
                last = exc
                if attempt < cls.MAX_RETRIES:
                    time.sleep(2 * attempt)
            except (KeyError, IndexError, ValueError) as exc:
                raise KimiError(f"Unexpected Kimi response: {exc}") from exc
        raise KimiError(f"Couldn't reach Kimi: {last}")

    @staticmethod
    def _parse(text: str) -> dict:
        try:
            return json.loads(text)
        except json.JSONDecodeError:
            match = _JSON_RE.search(text or "")
            if match:
                try:
                    return json.loads(match.group(0))
                except json.JSONDecodeError:
                    pass
        logger.error("Kimi returned non-JSON: %s", (text or "")[:500])
        raise KimiError("Kimi returned an unreadable answer.")
