"""Comparisons: port of ``frontend/src/data/comparisons.ts`` (the ``recentComparisons`` slice and pair rules)."""

from __future__ import annotations

from typing import Any

from . import MISSING
from .common import is_record, is_text

MAX_RECENT = 6


def _is_id(v: Any) -> bool:
    return is_text(v) and v != ""


def same_pair(pair: dict, first_id: str, second_id: str) -> bool:
    """A/B and B/A are the same comparison."""
    return (pair["firstId"] == first_id and pair["secondId"] == second_id) or (
        pair["firstId"] == second_id and pair["secondId"] == first_id)


def parse_recent(value: Any = MISSING) -> list[dict] | None:
    """History only: unreadable entries are dropped. Anything other than a list returns None."""
    if value is MISSING:
        return []
    if not isinstance(value, list):
        return None
    out: list[dict] = []
    for v in value:
        if not is_record(v) or not _is_id(v.get("firstId")) or not _is_id(v.get("secondId")) or not is_text(v.get("viewedAt")):
            continue
        if v["firstId"] == v["secondId"] or any(same_pair(r, v["firstId"], v["secondId"]) for r in out):
            continue
        out.append({"firstId": v["firstId"], "secondId": v["secondId"], "viewedAt": v["viewedAt"]})
    return out[:MAX_RECENT]


def record_comparison(recent: list[dict], first_id: str, second_id: str, viewed_at: str) -> list[dict]:
    """The latest view moves its pair to the top, in the order it was viewed."""
    return [{"firstId": first_id, "secondId": second_id, "viewedAt": viewed_at},
            *[r for r in recent if not same_pair(r, first_id, second_id)]][:MAX_RECENT]


def check_comparison(catalog: list[dict], first_id: str, second_id: str) -> dict:
    """Only two different products that are both in the catalog can be compared."""
    def find(pid):
        return next((d for d in catalog if d["product"]["id"] == pid), None)

    first, second = find(first_id), find(second_id)
    if first and second:
        return {"state": "same", "product": first} if first is second else {"state": "ok", "first": first, "second": second}
    unknown = list(dict.fromkeys(pid for pid in (first_id, second_id) if not find(pid)))
    return {"state": "unknown", "unknownIds": unknown, "known": [d for d in (first, second) if d is not None]}


def similar_comparisons(curated: list[dict], catalog: list[dict], first: dict, second: dict) -> list[dict]:
    """Curated pairs that share a product or a category with this comparison, not counting the pair itself."""
    ids = [first["product"]["id"], second["product"]["id"]]
    categories = [first["product"]["categoryId"], second["product"]["categoryId"]]

    def category_of(pid):
        d = next((d for d in catalog if d["product"]["id"] == pid), None)
        return d["product"]["categoryId"] if d else ""

    def related(pid):
        return pid in ids or category_of(pid) in categories

    return [c for c in curated if not same_pair(c, ids[0], ids[1]) and (related(c["firstId"]) or related(c["secondId"]))]


def alternatives_in_category(catalog: list[dict], product_id: str) -> list[dict]:
    """The comparison page's Alternatives tab: other catalog products in the same category."""
    target = next((d for d in catalog if d["product"]["id"] == product_id), None)
    if not target:
        return []
    return [d for d in catalog if d is not target and d["product"]["categoryId"] == target["product"]["categoryId"]]
