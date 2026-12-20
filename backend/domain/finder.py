"""Finder word matching: port of ``frontend/src/features/finder/search.ts``.

A transparent word and tag match over the catalog, not semantic search. ``catalog`` is a list of
``ProductDetail`` dicts: ``{"product", "brand", "category", "concerns", "ingredients"}``.
"""

from __future__ import annotations

import re
import unicodedata

from .common import locale_key

MAX_QUERY_LENGTH = 200

COMMON_WORDS = {
    "a", "an", "the", "for", "with", "and", "or", "my", "me", "i", "is", "it", "of", "in", "on", "what", "can",
    "help", "helps", "how", "to", "skin", "skincare", "product", "products", "find", "need", "want", "good", "best",
}

SORTS = ("suggested", "price-asc", "price-desc", "name")
_COMBINING = re.compile("[̀-ͯ]")
_SPLIT = re.compile(r"[^a-z0-9]+")


def tokenize(text: str) -> list[str]:
    text = unicodedata.normalize("NFKD", (text or "").lower())
    return [w for w in _SPLIT.split(_COMBINING.sub("", text)) if w]


def stem(word: str) -> str:
    """A deliberately simple plural rule: "serums" matches "serum"."""
    return word[:-1] if len(word) > 3 and word.endswith("s") and not word.endswith("ss") else word


def searchable_words(detail: dict) -> list[str]:
    p = detail["product"]
    parts = [p["name"], (detail.get("brand") or {}).get("name") or "", (detail.get("category") or {}).get("name") or ""]
    parts += [c["label"] for c in detail.get("concerns", [])]
    parts += list(p.get("skinTypes", []))
    parts += [i["name"] for i in detail.get("ingredients", [])]
    parts += list(p.get("tags", []))
    return [stem(w) for w in tokenize(" ".join(parts))]


def _mentions(words: list[str], term: str) -> bool:
    return any(w.startswith(term) for w in words)


def is_search_active(query: str, concerns, skin_types) -> bool:
    return (query or "").strip() != "" or bool(concerns) or bool(skin_types)


def find_products(catalog: list[dict], query: str = "", concerns=(), skin_types=()) -> dict:
    """Every known word must match; any selected concern matches; any selected skin type matches."""
    index = [(d, searchable_words(d)) for d in catalog]
    tokens = list(dict.fromkeys(tokenize((query or "")[:MAX_QUERY_LENGTH])))
    common = [t for t in tokens if t in COMMON_WORDS or len(t) < 2]
    candidates = list(dict.fromkeys(stem(t) for t in tokens if t not in common))
    used = [t for t in candidates if any(_mentions(words, t) for _, words in index)]
    unknown = [t for t in candidates if t not in used]

    if candidates and not used:  # a question no product mentions matches nothing, rather than everything
        return {"items": [], "usedTerms": used, "commonWords": common, "unknownTerms": unknown}

    concerns, skin_types = list(concerns), list(skin_types)
    items = [
        d for d, words in index
        if all(_mentions(words, t) for t in used)
        and (not concerns or any(c in concerns for c in d["product"]["concerns"]))
        and (not skin_types or any(s in skin_types for s in d["product"]["skinTypes"]))
    ]
    return {"items": items, "usedTerms": used, "commonWords": common, "unknownTerms": unknown}


def _price(detail: dict):
    price = detail["product"].get("price")
    return price["amount"] if price else None


def sort_items(items: list[dict], sort: str) -> list[dict]:
    """Products without a price go last when sorting by price, in both directions."""
    if sort in ("price-asc", "price-desc"):
        priced = [d for d in items if _price(d) is not None]
        unpriced = [d for d in items if _price(d) is None]
        priced.sort(key=_price, reverse=(sort == "price-desc"))
        return priced + unpriced
    if sort == "name":
        return sorted(items, key=lambda d: locale_key(d["product"]["name"]))
    return list(items)


def sort_products(items: list[dict], sort: str) -> list[dict]:
    """``productRepository.list`` sorts: ``name`` | ``price-low`` | ``price-high`` (ties by name)."""
    by_name = lambda d: locale_key(d["product"]["name"])  # noqa: E731
    if sort == "price-low":
        return sorted(items, key=lambda d: (_price(d) if _price(d) is not None else float("inf"), by_name(d)))
    if sort == "price-high":
        return sorted(items, key=lambda d: (-(_price(d) if _price(d) is not None else -1), by_name(d)))
    return sorted(items, key=by_name)
