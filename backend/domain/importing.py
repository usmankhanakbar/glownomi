"""Turns a scraped Open Beauty Facts row into a GlowNomi catalog product (plain dicts, no Django).

Concerns, skin types and tags are worked out with transparent keyword rules over the product's name, labels and
ingredient list. They're a starting point for matching, never a claim about what a product does; anything that
can't be read stays empty rather than guessed.
"""

from __future__ import annotations

import re
import unicodedata

from .taxonomy import BY_ID, LEGACY_IDS, SCRAPABLE, mentions_term

MAX_INGREDIENTS = 20  # lists stay "partial": the first ingredients, which make up most of a formula

# Our catalog categories, and the words that place a product in one (checked in this order).
CATEGORIES = {
    "sunscreen": ("Sunscreen", ("sunscreen", "sun cream", "sun screen", "spf", "sun protection", "solaire", "uv protect")),
    "mask": ("Mask", ("face mask", "facial mask", "sheet mask", "clay mask", "masque", "mask")),
    "serum": ("Serum", ("serum", "sérum", "ampoule", "essence", "booster")),
    "toner": ("Toner", ("toner", "tonic", "tonique", "lotion tonique", "facial mist", "face mist")),
    "cleanser": ("Cleanser", ("cleanser", "cleansing", "face wash", "facial wash", "micellar", "nettoyant", "démaquillant",
                              "makeup remover", "make-up remover", "cleansing gel", "foaming")),
    "moisturizer": ("Moisturizer", ("moisturizer", "moisturiser", "moisturizing", "moisturising", "face cream", "day cream",
                                    "night cream", "crème", "creme", "cream", "hydratant", "lotion", "balm", "gel cream")),
}

# Concern ids match the catalog's concerns.
CONCERN_RULES = {
    "dryness": ("ceramide", "hyaluronic", "hyaluronate", "squalane", "shea", "urea", "dry skin", "dehydrated", "hydrating",
                "moisturi", "nourishing", "peau sèche", "peaux sèches", "rich cream", "barrier"),
    "oiliness": ("oily skin", "mattif", "matte", "oil control", "oil-free", "sebum", "zinc pca", "kaolin", "clay",
                 "peau grasse", "peaux grasses", "pore"),
    "acne-breakouts": ("salicylic", "blemish", "acne", "breakout", "spot", "tea tree", "melaleuca", "benzoyl", "azelaic",
                       "imperfection", "anti-imperf"),
    "sensitivity": ("sensitive", "fragrance-free", "fragrance free", "unscented", "hypoallergenic", "soothing", "calming",
                    "centella", "allantoin", "panthenol", "oat", "avena", "sans parfum", "peaux sensibles", "peau sensible"),
    "dark-spots": ("niacinamide", "vitamin c", "ascorbic", "ascorbyl", "arbutin", "kojic", "tranexamic", "dark spot",
                   "brightening", "pigment", "anti-tache", "even tone"),
    "dullness": ("glow", "radiance", "radiant", "illuminat", "dull", "aha", "glycolic", "lactic acid", "vitamin c", "éclat"),
}

SKIN_TYPE_RULES = {
    "dry": ("dry skin", "very dry", "peau sèche", "peaux sèches", "dry to"),
    "oily": ("oily skin", "oily to", "peau grasse", "peaux grasses", "combination to oily"),
    "combination": ("combination", "peau mixte", "peaux mixtes", "mixed skin"),
    "normal": ("normal skin", "normal to", "all skin types", "tous types de peau", "all skin"),
    "sensitive": ("sensitive", "peau sensible", "peaux sensibles", "reactive skin"),
}
# When a product names no skin type, its concerns suggest who it's for.
SKIN_TYPES_FROM_CONCERNS = {"dryness": "dry", "oiliness": "oily", "acne-breakouts": "oily", "sensitivity": "sensitive"}

LABEL_TAGS = {
    "en:vegan": "vegan", "en:cruelty-free": "cruelty-free", "en:organic": "organic", "en:fragrance-free": "fragrance-free",
    "en:no-perfume": "fragrance-free", "en:without-perfume": "fragrance-free", "en:hypoallergenic": "hypoallergenic",
    "en:natural": "natural", "en:dermatologically-tested": "dermatologist-tested", "en:paraben-free": "paraben-free",
    "en:without-parabens": "paraben-free", "en:no-parabens": "paraben-free",
}
LABEL_BENEFITS = {
    "fragrance-free": "Labelled fragrance-free", "vegan": "Labelled vegan", "cruelty-free": "Labelled cruelty-free",
    "organic": "Labelled organic", "hypoallergenic": "Labelled hypoallergenic",
    "dermatologist-tested": "Labelled dermatologically tested", "paraben-free": "Labelled paraben-free",
}

_INGREDIENT_PREFIX = re.compile(r"^\s*(ingredients?|ingrédients|inci|composition)\s*[:：]\s*", re.I)
_NOISE = re.compile(r"[*†‡¹²³]+|\s*\(\s*\)|\[[^\]]*\]")
_MAY_CONTAIN = re.compile(r"\b(may contain|peut contenir|\+/-)\b.*$", re.I | re.S)
SMALL_WORDS = {"of", "and", "de", "la", "le", "du", "des", "et"}


def slugify(text: str, max_length: int = 60) -> str:
    text = unicodedata.normalize("NFKD", text or "").encode("ascii", "ignore").decode().lower()
    slug = re.sub(r"[^a-z0-9]+", "-", text).strip("-")
    return slug[:max_length].strip("-")


def tidy_name(text: str) -> str:
    """Collapses spacing and fixes ALL-CAPS names, leaving mixed-case names as written."""
    text = re.sub(r"\s+", " ", (text or "").strip())
    if text.isupper() or text.islower():
        # Capitalise each word, including after "/", "-" and "(" (AQUA/WATER/EAU -> Aqua/Water/Eau), but keep
        # joining words like "and" or "de" lower case unless they start the name.
        tokens = re.split(r"([\s/()\-]+)", text.lower())
        text = "".join(t if (i and t in SMALL_WORDS) else t[:1].upper() + t[1:] for i, t in enumerate(tokens))
    return text


def first_brand(brands: str) -> str:
    return tidy_name((brands or "").split(",")[0])


def split_top_level(text: str) -> list[str]:
    """Splits an ingredient list on commas and semicolons that aren't inside brackets."""
    parts, depth, current = [], 0, []
    for ch in text:
        if ch in "([":
            depth += 1
        elif ch in ")]":
            depth = max(0, depth - 1)
        if ch in ",;" and depth == 0:
            parts.append("".join(current))
            current = []
        else:
            current.append(ch)
    parts.append("".join(current))
    return parts


def parse_ingredients(text: str, limit: int = MAX_INGREDIENTS) -> list[str]:
    """INCI text -> clean, de-duplicated ingredient names, first ``limit`` only."""
    if not text or len(text.strip()) < 3:
        return []
    text = _MAY_CONTAIN.sub("", _INGREDIENT_PREFIX.sub("", text.replace("\n", " ")))
    names: list[str] = []
    seen: set[str] = set()
    for part in split_top_level(text):
        name = _NOISE.sub("", part).strip(" .:-_\t")
        name = re.sub(r"\s*/\s*", "/", name)
        if not name or len(name) > 60 or len(name) < 2 or not re.search(r"[A-Za-z]", name) or ":" in name:
            continue
        name = tidy_name(name)
        key = slugify(name)
        if key and key not in seen:
            seen.add(key)
            names.append(name)
        if len(names) >= limit:
            break
    return names


def category_for(name: str, categories_tags: list[str], hint: str = "") -> str | None:
    """Our category id (an Explore item) for a product: the item it was scraped for, else its OBF categories or name.

    Scrapes made before every Explore item had a category used six broad ids; those map to the matching item.
    """
    if hint in BY_ID:
        return hint
    if hint in LEGACY_IDS:
        return LEGACY_IDS[hint]
    tags = categories_tags or []
    for item in SCRAPABLE:  # an exact OBF category tag first
        if any(f"en:{tag}" in tags for tag in item.tags):
            return item.id
    for item in SCRAPABLE:
        if mentions_term(item, name or "", *tags):
            return item.id
    haystack = " ".join([name or "", *[t.split(":", 1)[-1].replace("-", " ") for t in tags]]).lower()
    for category_id, (_, words) in CATEGORIES.items():
        if any(w in haystack for w in words):
            return LEGACY_IDS[category_id]
    return None


def _matches(text: str, words) -> bool:
    """Each keyword must start a word ("oat" matches "oat extract", not "coat")."""
    return any(re.search(r"(?<![a-z])" + re.escape(w), text) for w in words)


def infer_profile(name: str, ingredients: list[str], labels: list[str], categories_tags: list[str]) -> dict:
    text = " ".join([name or "", *ingredients, *[l.split(":", 1)[-1].replace("-", " ") for l in labels or []],
                     *[c.split(":", 1)[-1].replace("-", " ") for c in categories_tags or []]]).lower()
    concerns = [cid for cid, words in CONCERN_RULES.items() if _matches(text, words)]
    skin_types = [sid for sid, words in SKIN_TYPE_RULES.items() if _matches(text, words)]
    if not skin_types:
        skin_types = list(dict.fromkeys(SKIN_TYPES_FROM_CONCERNS[c] for c in concerns if c in SKIN_TYPES_FROM_CONCERNS))
    tags = list(dict.fromkeys(LABEL_TAGS[l] for l in labels or [] if l in LABEL_TAGS))
    if "fragrance-free" not in tags and _matches(text, ("fragrance-free", "fragrance free", "sans parfum", "unscented")):
        tags.append("fragrance-free")
    return {"concerns": concerns[:4], "skinTypes": skin_types[:3], "tags": tags[:6]}


def summary_for(name: str, brand: str, category_label: str, ingredients: list[str], quantity: str) -> str:
    label = category_label if category_label[:2].isupper() else category_label.lower()
    article = "An" if label[:1].lower() in "aeiou" else "A"
    parts = [f"{article} {label} from {brand}" + (f" ({quantity.strip()})" if quantity and quantity.strip() else "") + "."]
    notable = [i for i in ingredients if not re.fullmatch(r"(?i)aqua|water|eau|aqua/water/eau|water/aqua|aqua/water", i)][:3]
    if notable:
        parts.append(f"Its ingredient list starts with {', '.join(notable)}.")
    return " ".join(parts)


def to_catalog_product(row: dict) -> dict | None:
    """One scraped row -> a product dict ready for the importer, or None when it can't be used."""
    name = tidy_name(row.get("name") or "")
    brand = first_brand(row.get("brand") or "")
    code = re.sub(r"\D", "", str(row.get("code") or ""))
    image = (row.get("image_url") or "").strip()
    if not name or not brand or not code or not image.startswith("https://"):
        return None
    tags_raw = row.get("categories_tags") or []
    labels = row.get("labels") or []
    category = category_for(name, tags_raw, row.get("category") or "")
    if not category:
        return None
    item = BY_ID[category]
    ingredients = parse_ingredients(row.get("ingredients_text") or "")
    profile = infer_profile(name, ingredients, labels, tags_raw)
    if not item.skin:  # skin concerns and skin types would mislead for hair, colour makeup, fragrance and nails
        profile = {**profile, "concerns": [], "skinTypes": []}
    benefits = [LABEL_BENEFITS[t] for t in profile["tags"] if t in LABEL_BENEFITS][:4]
    product_id = f"obf-{code}"
    return {
        "id": product_id,
        "slug": f"{slugify(f'{brand} {name}', 80)}-{code[-6:]}",
        "name": name[:200],
        "brand": {"id": slugify(brand) or f"brand-{code[-6:]}", "name": brand[:120]},
        "category": {"id": category, "name": item.label, "section": item.section, "group": item.group},
        "summary": summary_for(name, brand, item.singular, ingredients, row.get("quantity") or ""),
        "ingredients": [{"id": slugify(i) or f"ingredient-{n}", "name": i} for n, i in enumerate(ingredients)],
        "concerns": profile["concerns"],
        "skinTypes": profile["skinTypes"],
        "tags": profile["tags"] or [category],
        "benefits": benefits,
        "image": {"url": image},
        "source": {"name": "Open Beauty Facts", "url": row.get("source_url") or f"https://world.openbeautyfacts.org/product/{code}"},
    }
