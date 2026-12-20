"""The Explore menu's product types, and how to find each one on Open Beauty Facts.

Every item in the frontend's Explore menu (frontend/src/components/layout/explore-categories.ts) is listed here with
the same label. Its catalog category id is ``slugify(label)``, which the frontend works out the same way, so an
Explore item turns from "Preview" into a live link as soon as the catalog has a product in that category.

For each item:
  * ``tags``  - Open Beauty Facts category tags to search (English names, tried in order);
  * ``terms`` - words for a text search when the tags find too few products, and the words a product's name or
                categories must contain to be kept from that text search;
  * ``skin``  - whether skin concerns and skin types are worked out for its products (not for hair, makeup colour,
                fragrance or nails, where "dryness" or "oily skin" would be misleading).
Items with no tags and no terms ("Other ...", tools, prescriptions) are never scraped and stay "Preview".
"""

from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass


def slugify(text: str, max_length: int = 60) -> str:
    text = unicodedata.normalize("NFKD", text or "").encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "-", text).strip("-")[:max_length].strip("-")


@dataclass(frozen=True)
class Item:
    section: str  # Explore category: Skincare, Makeup, Haircare, Bath & Body
    group: str
    label: str  # as shown in the Explore menu, and the catalog category name
    singular: str  # for summaries: "A face cleanser from ..."
    tags: tuple[str, ...]
    terms: tuple[str, ...]
    skin: bool

    @property
    def id(self) -> str:
        return slugify(self.label)

    @property
    def scrapable(self) -> bool:
        return bool(self.tags or self.terms)


def _i(label, singular="", tags="", terms="", skin=None):
    return (label, singular, tuple(t for t in tags.split() if t), tuple(t.strip() for t in terms.split("|") if t.strip()), skin)


# section -> (skin default, [(group, [items])])
_TAXONOMY = {
    "Skincare": (True, [
        ("Cleansers", [
            _i("Makeup Removers", "makeup remover", "make-up-removers makeup-removers micellar-waters eye-make-up-removers",
               "make-up remover|makeup remover|micellar|demaquillant"),
            _i("Cleansing Oils & Balms", "cleansing oil or balm", "cleansing-oils cleansing-balms", "cleansing oil|cleansing balm|huile demaquillante"),
            _i("Face Cleansers", "face cleanser", "cleansers facial-cleansers face-cleansers cleansing-gels cleansing-foams face-washes",
               "cleanser|face wash|facial wash|cleansing gel|nettoyant"),
            _i("Exfoliators", "exfoliator", "facial-scrubs face-scrubs exfoliants peelings", "exfoliat|face scrub|facial scrub|peeling|gommage visage"),
            _i("Toners", "toner", "toners facial-toners tonics", "toner|tonic|tonique"),
        ]),
        ("Masks", [
            _i("Wash Off Masks", "wash-off mask", "clay-masks face-masks facial-masks", "clay mask|face mask|facial mask|masque visage|masque argile"),
            _i("Sheet Masks", "sheet mask", "sheet-masks tissue-masks", "sheet mask|masque tissu"),
            _i("Overnight Masks", "overnight mask", "night-masks sleeping-masks overnight-masks", "sleeping mask|overnight mask|night mask|masque de nuit"),
        ]),
        ("Treatments", [
            _i("Ampoules", "ampoule", "ampoules", "ampoule"),
            _i("Essences", "essence", "essences", "facial essence|face essence|treatment essence|essence lotion|first essence"),
            _i("Serums", "serum", "serums face-serums facial-serums", "serum"),
            _i("Facial Treatments", "facial treatment", "facial-treatments face-treatments", "facial treatment|face treatment|soin visage"),
            _i("Emulsions", "emulsion", "emulsions face-fluids", "emulsion"),
            _i("Spot Treatments", "spot treatment", "spot-treatments blemish-treatments", "spot treatment|blemish|anti-imperfection|spot gel"),
            _i("Pimple Patches", "pimple patch", "pimple-patches acne-patches", "pimple patch|acne patch|blemish patch"),
        ]),
        ("Moisturizers", [
            _i("Oils", "face oil", "face-oils facial-oils", "face oil|facial oil|huile visage"),
            _i("Day Moisturizers", "day moisturizer", "day-creams", "day cream|creme de jour|day moisturi"),
            _i("General Moisturizers", "moisturizer", "face-creams moisturizers facial-creams moisturising-creams",
               "face cream|facial moisturi|face moisturi|creme visage|creme hydratante visage"),
            _i("Night Moisturizers", "night moisturizer", "night-creams", "night cream|creme de nuit|night moisturi"),
        ]),
        ("Eye Care", [
            _i("Eye Moisturizers", "eye cream", "eye-creams eye-contour-creams eye-contour-care", "eye cream|eye contour|contour des yeux|eye gel"),
            _i("Eye Masks", "eye mask", "eye-masks eye-patches", "eye mask|eye patch|under eye patch"),
        ]),
        ("Sun Care", [
            _i("Body Sunscreens", "body sunscreen", "body-sunscreens sun-sprays sun-milks", "sun spray|sun milk|lait solaire|spray solaire|body spf"),
            _i("Sunscreens", "sunscreen", "sunscreens sun-creams face-sunscreens sun-protection", "sunscreen|sun cream|creme solaire|sun protection"),
            _i("Tanning", "self-tanner", "self-tanners self-tanning-products tanning-oils", "self tan|self-tan|autobronzant|tanning"),
            _i("After Sun Care", "after-sun product", "after-sun after-sun-products after-sun-care", "after sun|after-sun|apres-soleil|apres soleil"),
        ]),
        ("Lip Care", [
            _i("Lip Masks", "lip mask", "lip-masks", "lip mask|lip sleeping"),
            _i("Lip Moisturizers", "lip balm", "lip-balms lip-care", "lip balm|baume a levres|baume levres|lip care|stick levres"),
        ]),
        ("Other Skincare", [_i("Prescription"), _i("Tools")]),
    ]),
    "Makeup": (False, [
        ("Face Makeup", [
            _i("Color Correctors", "color corrector", "color-correctors colour-correctors", "color corrector|colour corrector|correcteur de teint", True),
            _i("BB, CC, Tinted Moisturizers", "BB, CC or tinted moisturizer", "bb-creams cc-creams tinted-moisturizers",
               "bb cream|cc cream|tinted moistur|creme teintee", True),
            _i("Foundations", "foundation", "foundations liquid-foundations", "foundation|fond de teint", True),
            _i("Concealers", "concealer", "concealers", "concealer|anti-cernes", True),
            _i("Face Primers", "face primer", "face-primers make-up-primers makeup-primers", "primer|base de teint", True),
            _i("Setting Spray & Powders", "setting spray or powder", "setting-sprays face-powders loose-powders compact-powders",
               "setting spray|setting powder|loose powder|compact powder|poudre libre|poudre compacte", True),
            _i("Highlighters", "highlighter", "highlighters", "highlighter|enlumineur|illuminateur"),
            _i("Contours", "contour product", "contouring-products contour-palettes", "contour palette|contour stick|contouring|contour powder"),
            _i("Blushes", "blush", "blushes blush", "blush"),
            _i("Bronzers", "bronzer", "bronzers bronzing-powders", "bronzer|bronzing|terre de soleil|poudre bronzante"),
            _i("Other Face Makeup"),
        ]),
        ("Eye Makeup", [
            _i("Eyeshadows", "eyeshadow", "eyeshadows eye-shadows", "eyeshadow|eye shadow|fard a paupieres"),
            _i("Mascaras", "mascara", "mascaras", "mascara"),
            _i("Eyeliners", "eyeliner", "eyeliners eye-pencils kohls", "eyeliner|eye liner|kohl|eye pencil|crayon yeux"),
            _i("Eye Primers", "eye primer", "eye-primers eyeshadow-primers", "eye primer|eyeshadow primer|base paupieres"),
            _i("Eyebrows", "brow product", "eyebrow-pencils eyebrow-gels eyebrow-products", "eyebrow|brow pencil|brow gel|sourcils"),
            _i("Other Eye Makeup"),
            _i("Lash & Brow Serums", "lash or brow serum", "eyelash-serums lash-serums", "lash serum|eyelash serum|brow serum|serum cils"),
            _i("False Eyelashes", "set of false eyelashes", "false-eyelashes", "false lashes|false eyelashes|faux cils"),
        ]),
        ("Lip Makeup", [
            _i("Lip Glosses", "lip gloss", "lip-glosses", "gloss"),
            _i("Lip Plumpers", "lip plumper", "lip-plumpers", "plump|repulpant"),
            _i("Lip Stains", "lip stain", "lip-stains lip-tints", "lip stain|lip tint"),
            _i("Lip Oils", "lip oil", "lip-oils", "lip oil|huile levres|huile a levres"),
            _i("Lip Liners", "lip liner", "lip-liners lip-pencils", "lip liner|lip pencil|crayon levres|crayon a levres"),
            _i("Lipsticks", "lipstick", "lipsticks", "lipstick|rouge a levres"),
            _i("Other Lip Makeup"),
        ]),
        ("Makeup Tools", [_i("Makeup Applicators")]),
    ]),
    "Haircare": (False, [
        ("Shampoo & Conditioner", [
            _i("Scalp Scrubs", "scalp scrub", "scalp-scrubs", "scalp scrub|gommage cuir chevelu"),
            _i("Dry Shampoos", "dry shampoo", "dry-shampoos", "dry shampoo|shampooing sec|shampoing sec"),
            _i("Shampoos", "shampoo", "shampoos", "shampoo|shampooing|shampoing"),
            _i("Leave In Conditioners", "leave-in conditioner", "leave-in-conditioners", "leave-in conditioner|leave in conditioner|sans rincage"),
            _i("Conditioners", "conditioner", "conditioners hair-conditioners", "conditioner|apres-shampooing|apres-shampoing|apres shampooing"),
            _i("Other Hair Cleansers", "hair cleanser", "co-washes cleansing-conditioners", "co-wash|cowash|cleansing conditioner"),
        ]),
        ("Hair Treatments", [
            _i("Hair Serums", "hair serum", "hair-serums", "hair serum|serum cheveux|serum capillaire"),
            _i("Scalp Treatments", "scalp treatment", "scalp-care scalp-treatments", "scalp|cuir chevelu"),
            _i("Detanglers", "detangler", "detanglers detangling-sprays", "detangl|demelant"),
            _i("Leave In Treatments", "leave-in treatment", "leave-in-treatments leave-in-hair-care", "leave-in|leave in|hair cream|hair milk|soin sans rincage"),
            _i("Hair Masks", "hair mask", "hair-masks", "hair mask|hair masque|masque capillaire|masque cheveux"),
            _i("Hair Oils", "hair oil", "hair-oils", "hair oil|huile capillaire|huile cheveux"),
            _i("Hair Loss Treatments", "hair loss treatment", "hair-loss-treatments anti-hair-loss-products", "hair loss|anti-chute|hair growth"),
            _i("Other Haircare"),
        ]),
        ("Hair Styling", [
            _i("Styling Creams & Sprays", "styling cream or spray", "styling-creams hair-styling-products curl-creams",
               "styling cream|curl cream|styling spray|texturizing spray|sea salt spray"),
            _i("Mousse & Foam", "styling mousse", "hair-mousses styling-mousses", "hair mousse|styling mousse|mousse coiffante|styling foam"),
            _i("Gel, Pomade & Wax", "gel, pomade or wax", "hair-gels hair-waxes pomades", "hair gel|gel coiffant|hair wax|pomade|cire coiffante"),
            _i("Hair Sprays", "hair spray", "hair-sprays hairsprays", "hairspray|hair spray|laque"),
            _i("Heat Protectants", "heat protectant", "heat-protectants heat-protection-sprays", "heat protect|thermo-protect|thermoprotect"),
            _i("Styling Tools"),
            _i("Other Styling"),
        ]),
    ]),
    "Bath & Body": (True, [
        ("Hand & Foot", [
            _i("Hand Soaps", "hand soap", "hand-soaps liquid-soaps hand-washes", "hand soap|hand wash|savon liquide|savon mains"),
            _i("Hand Cream", "hand cream", "hand-creams", "hand cream|creme mains|creme pour les mains"),
            _i("Foot Cream", "foot cream", "foot-creams foot-care", "foot cream|creme pieds|foot balm"),
            _i("Other Hand & Foot"),
        ]),
        ("Bath & Shower", [
            _i("Body Scrubs", "body scrub", "body-scrubs", "body scrub|gommage corps|body exfoliat"),
            _i("Body Washes", "body wash", "shower-gels body-washes shower-creams", "shower gel|body wash|gel douche|creme douche"),
        ]),
        ("Body Moisturizers", [
            _i("Body Treatments", "body treatment", "firming-body-care anti-cellulite-products stretch-mark-care", "body firming|cellulite|stretch mark|vergetures|raffermissant corps"),
            _i("Body Lotions", "body lotion", "body-lotions body-milks body-creams", "body lotion|body milk|lait corps|body cream|creme corps"),
            _i("Body Oils", "body oil", "body-oils dry-oils", "body oil|dry oil|huile seche|huile corps"),
            _i("Body Serums", "body serum", "body-serums", "body serum"),
        ]),
        ("Body Care", [
            _i("Grooming Tools"),
            _i("Bath Tools"),
            _i("Grooming", "shaving or grooming product", "shaving-foams shaving-gels aftershaves shaving-products",
               "shaving|shave|after shave|aftershave|rasage"),
            _i("Deodorant", "deodorant", "deodorants antiperspirants", "deodorant|antiperspirant|anti-transpirant", False),
            _i("Other Bath & Body"),
        ]),
        ("Other Beauty", [
            _i("Fragrances", "fragrance", "perfumes eaux-de-toilette eaux-de-parfum fragrances body-mists",
               "eau de toilette|eau de parfum|perfume|body mist|eau de cologne", False),
            _i("Nail Tools"),
            _i("Nail Care", "nail product", "nail-polishes nail-varnishes nail-care", "nail polish|vernis|nail", False),
        ]),
    ]),
}

ITEMS: tuple[Item, ...] = tuple(
    Item(section, group, label, singular or label.lower(), tags, terms, section_skin if skin is None else skin)
    for section, (section_skin, groups) in _TAXONOMY.items()
    for group, items in groups
    for (label, singular, tags, terms, skin) in items
)
BY_ID: dict[str, Item] = {item.id: item for item in ITEMS}
SCRAPABLE: tuple[Item, ...] = tuple(item for item in ITEMS if item.scrapable)

# Category ids used by earlier scrapes (before every Explore item had its own category).
LEGACY_IDS = {
    "cleanser": "face-cleansers", "toner": "toners", "serum": "serums", "moisturizer": "general-moisturizers",
    "sunscreen": "sunscreens", "mask": "wash-off-masks",
}

assert len(BY_ID) == len(ITEMS), "Explore labels must be unique"


def fold(text: str) -> str:
    """Lower case without accents, for matching terms (crème -> creme)."""
    return unicodedata.normalize("NFKD", text or "").encode("ascii", "ignore").decode().lower()


# Words that rule a product out of a section's text-search results (a hair serum isn't a face serum).
SECTION_EXCLUDES = {
    "Skincare": ("hair", "cheveux", "capillaire", "lash", "cils", "shampoo", "body wash", "nail"),
    "Makeup": ("hair", "cheveux", "shampoo"),
    "Haircare": ("lash", "cils", "face", "visage", "body lotion"),
    "Bath & Body": ("hair", "cheveux", "capillaire", "lash", "cils"),
}


def _words(texts) -> str:
    return " " + fold(" ".join(texts)).replace("-", " ").replace("en:", " ") + " "


def mentions_term(item: Item, *texts: str) -> bool:
    """True when the texts contain one of the item's terms (accents, case and hyphens ignored)."""
    haystack = _words(texts)
    return any(fold(term).replace("-", " ") in haystack for term in item.terms)


def fits_section(item: Item, *texts: str) -> bool:
    haystack = _words(texts)
    return not any(f" {word}" in haystack for word in SECTION_EXCLUDES.get(item.section, ()))
