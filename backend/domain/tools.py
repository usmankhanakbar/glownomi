"""Skin tools: port of ``frontend/src/data/tools.ts``.

Ingredient lists are partial examples, so a tool can say a list mentions an ingredient, never that a product is
free of it. Products whose list is unknown are reported as "can't check".
"""

from __future__ import annotations

from .common import locale_key

TOOLS = (
    ("ingredients", "Ingredient explorer", "Look up an ingredient and see which example products list it."),
    ("alternatives", "Product alternatives", "Pick a product and see others in its category or with the same example tags."),
    ("flags", "Ingredient flags", "Choose ingredients to look out for and see which example lists mention them."),
)


def _has_list(d: dict) -> bool:
    return d["product"]["ingredients"]["completeness"] == "partial"


def _lists(d: dict, ingredient_id: str) -> bool:
    return any(i["id"] == ingredient_id for i in d["ingredients"])


def ingredients_in(catalog: list[dict]) -> list[dict]:
    by_id = {}
    for d in catalog:
        for i in d["ingredients"]:
            by_id[i["id"]] = i
    return sorted(by_id.values(), key=lambda i: locale_key(i["name"]))


def products_listing(catalog: list[dict], ingredient_id: str) -> dict:
    return {"listed": [d for d in catalog if _lists(d, ingredient_id)], "unchecked": [d for d in catalog if not _has_list(d)]}


def alternatives_to(catalog: list[dict], product_id: str) -> dict:
    target = next((d for d in catalog if d["product"]["id"] == product_id), None)
    if not target:
        return {"sameCategory": [], "sharedTags": []}
    others = [d for d in catalog if d is not target]
    cat = target["product"]["categoryId"]
    return {
        "sameCategory": [d for d in others if d["product"]["categoryId"] == cat],
        "sharedTags": [d for d in others if d["product"]["categoryId"] != cat
                       and any(c in target["product"]["concerns"] for c in d["product"]["concerns"])],
    }


def flag_products(catalog: list[dict], ingredient_ids) -> dict:
    ids = list(ingredient_ids)
    result = {"flagged": [], "noMention": [], "unchecked": []}
    for d in catalog:
        matches = [i["name"] for i in d["ingredients"] if i["id"] in ids]
        if not _has_list(d):
            result["unchecked"].append(d)
        elif matches:
            result["flagged"].append({"detail": d, "matches": matches})
        else:
            result["noMention"].append(d)
    return result
