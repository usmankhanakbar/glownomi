"""Matches an AI skin analysis back to catalog products, with plain reasons.

The AI suggests ingredients, product types and things to avoid in free text. This module turns that into
``[{"productId", "score", "reasons", "cautions"}]`` using only catalog facts. A product whose partial ingredient
list mentions something to avoid is never hidden: it gets a caution instead, because a partial list can't prove
anything either way. Products with an unknown list are never credited or flagged for ingredients.
"""

from __future__ import annotations

from .finder import COMMON_WORDS, stem, tokenize

MAX_MATCHES = 12
PER_TYPE = 3
# Words that tie a product type to one body area ("Eye Moisturizers"): a suggested "moisturizer" only fully fits such a
# type when the question or the suggestion names that area.
AREA_WORDS = {"eye", "lip", "body", "hand", "foot", "feet", "hair", "scalp", "nail", "lash", "brow", "eyebrow"}  # at most this many picks of one product type, so a routine's steps are all represented


def _words(text: str) -> set[str]:
    return {stem(w) for w in tokenize(text) if len(w) > 2}


def _mentions(phrase: str, name: str) -> bool:
    """True when every word of the shorter one appears in the other ("ceramides" ~ "Ceramide NP")."""
    a, b = _words(phrase), _words(name)
    if not a or not b:
        return False
    small, big = (a, b) if len(a) <= len(b) else (b, a)
    return small <= big


def _type_matches(product_type: str, *names: str) -> bool:
    """A suggested type fits when its main word, the last one, is in the name: "gentle cleanser" ~ "Face Cleansers"."""
    words = [stem(w) for w in tokenize(product_type) if len(w) > 2]
    if not words:
        return False
    haystack = set().union(*(_words(n) for n in names))
    return words[-1] in haystack or _mentions(product_type, " ".join(names))


def concerns_in(query: str, concern_list: list[dict]) -> list[str]:
    """Concern ids named in a question: "dry skin" -> dryness, "breakouts" -> acne-breakouts."""
    words = [w for w in tokenize(query) if len(w) > 2 and w not in COMMON_WORDS]
    found = []
    for c in concern_list:
        names = set(tokenize(c["label"])) | set(tokenize(c["id"]))
        if any(n.startswith(w) or w.startswith(n) for w in words for n in names if len(n) > 2):
            found.append(c["id"])
    return found


def match_catalog(catalog: list[dict], *, look_for=(), avoid=(), product_types=(), concerns=(), skin_types=(),
                  query: str = "", limit: int = MAX_MATCHES) -> list[dict]:
    asked_areas = _words(" ".join([query, *product_types])) & {stem(w) for w in AREA_WORDS}
    scored = []
    for order, d in enumerate(catalog):
        p = d["product"]
        score, reasons, cautions = 0, [], []
        listed = d["ingredients"] if p["ingredients"]["completeness"] == "partial" else []
        category = (d.get("category") or {}).get("name", "")

        is_type = bool(product_types) and any(_type_matches(t, category, p["name"]) for t in product_types)
        other_area = bool(_words(category) & ({stem(w) for w in AREA_WORDS} - asked_areas))
        if is_type and other_area:
            is_type = False  # an eye cream for a face question: still a candidate, after the plain types
            score += 1
            reasons.append(f"It’s a {category.lower()}, related to a suggested product type")
        elif is_type:
            score += 4
            reasons.append(f"It’s one of the suggested product types ({category.lower() or 'matching name'})")
        hits = [i["name"] for i in listed if any(_mentions(x, i["name"]) for x in look_for)]
        if hits:
            score += 2 * min(3, len(hits))
            reasons.append(f"Its ingredient list mentions {', '.join(hits[:4])}")
        shared = [c["label"] for c in d.get("concerns", []) if c["id"] in concerns]
        if shared:
            score += 2 * len(shared)
            reasons.append(f"Tagged for {', '.join(shared).lower()}")
        if skin_types and any(s in skin_types for s in p["skinTypes"]):
            score += 1
            reasons.append("Tagged for your skin type")
        flagged = [i["name"] for i in listed if any(_mentions(x, i["name"]) for x in avoid)]
        if flagged:
            score -= 4 * len(flagged)
            cautions.append(f"Its ingredient list mentions {', '.join(flagged)}, which the analysis suggests avoiding")
        if score > 0 and reasons:
            scored.append((is_type, score, order, category, {"productId": p["id"], "score": score, "reasons": reasons,
                                                              "cautions": cautions}))
    # Products of a suggested type come first when there are any; then by score, ties in catalog order.
    scored.sort(key=lambda m: (not m[0], -m[1], m[2]))
    out, per_type = [], {}
    for _, _, _, category, match in scored:
        if per_type.get(category, 0) >= PER_TYPE:
            continue
        per_type[category] = per_type.get(category, 0) + 1
        out.append(match)
        if len(out) >= limit:
            break
    return out
