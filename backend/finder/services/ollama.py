"""Text-only analysis with a local Ollama model (native /api/chat with JSON mode). Used when Kimi isn't set up."""

import hashlib
import json
import logging
import re
import time

import requests
from django.conf import settings
from django.core.cache import cache

from .ai_schema import EXAMPLE, SYSTEM_PROMPT, AIError, normalize, user_text

logger = logging.getLogger(__name__)
_JSON_RE = re.compile(r"\{.*\}", re.DOTALL)


class OllamaError(AIError):
    pass


class OllamaService:
    TIMEOUT = 500
    MAX_RETRIES = 2
    CACHE_TTL = 60 * 15

    @classmethod
    def analyze(cls, analysis) -> dict:
        prompt = user_text(analysis, []) + "\nPhotos are not available to you, so give text-based guidance and null scores."
        key = "ollama:analysis:" + hashlib.sha256(f"{settings.OLLAMA_MODEL}|{prompt}".encode()).hexdigest()
        if cached := cache.get(key):
            return cached
        payload = {
            "model": settings.OLLAMA_MODEL,
            "messages": [
                {"role": "system", "content": SYSTEM_PROMPT + "\n\nReturn ONLY valid JSON in exactly this structure:\n" + EXAMPLE},
                {"role": "user", "content": prompt},
            ],
            "stream": False,
            "format": "json",
            "options": {"temperature": 0.6, "num_predict": 1800},
        }
        data = normalize(cls._parse(cls._call(payload)), photo_count=0)
        data["_photos_analyzed"] = 0
        cache.set(key, data, cls.CACHE_TTL)
        return data

    @classmethod
    def _call(cls, payload: dict) -> str:
        url = settings.OLLAMA_API_URL
        last = None
        for attempt in range(1, cls.MAX_RETRIES + 1):
            try:
                resp = requests.post(url, json=payload, timeout=cls.TIMEOUT)
                if resp.status_code == 404:
                    raise OllamaError(f"Model '{payload['model']}' not found. Run: ollama pull {payload['model']}")
                if not resp.ok:
                    raise OllamaError(f"Ollama error {resp.status_code}: {resp.text[:300]}")
                return resp.json()["message"]["content"]
            except requests.ConnectionError as exc:
                last = exc
                if attempt < cls.MAX_RETRIES:
                    time.sleep(2.0 ** attempt)
            except (requests.RequestException, KeyError, ValueError) as exc:
                raise OllamaError(f"Ollama call failed: {exc}") from exc
        raise OllamaError(f"Could not reach Ollama at {url}. Is `ollama serve` running?") from last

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
        raise OllamaError("Ollama returned malformed JSON.")
