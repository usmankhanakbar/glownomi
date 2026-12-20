"""Beauty profile: port of ``frontend/src/data/profile.ts`` (the ``beautyProfile`` slice).

Option lists for concerns and ingredients come from the catalog, so callers pass them in.
"""

from __future__ import annotations

from typing import Any, Iterable

from . import MISSING
from .common import is_record

SKIN_TYPES = (
    ("dry", "Dry"),
    ("oily", "Oily"),
    ("combination", "Combination"),
    ("normal", "Normal"),
    ("sensitive", "Sensitive"),
)
SKIN_TYPE_IDS = tuple(k for k, _ in SKIN_TYPES)
INTERESTS = (
    ("simple-routines", "Simple routines"),
    ("ingredient-basics", "Ingredient basics"),
    ("textures", "Textures and feel"),
    ("sun-care", "Sun care"),
    ("masks", "Masks and treatments"),
)
INTEREST_IDS = tuple(k for k, _ in INTERESTS)


def empty_profile() -> dict:
    return {"concerns": [], "avoid": [], "interests": []}


def _known(value: Any, option_ids: Iterable[str]) -> list[str]:
    """Keeps known ids in the options' order, like the TypeScript ``known`` helper."""
    if not isinstance(value, list):
        return []
    return [o for o in option_ids if o in value]


def parse_beauty_profile(value: Any = MISSING, *, concern_ids: Iterable[str], ingredient_ids: Iterable[str]) -> dict | None:
    """Unknown choices are dropped; anything that isn't an object is reported rather than overwritten."""
    if value is MISSING:
        return empty_profile()
    if not is_record(value):
        return None
    profile: dict = {}
    if value.get("skinType") in SKIN_TYPE_IDS:
        profile["skinType"] = value["skinType"]
    profile["concerns"] = _known(value.get("concerns"), list(concern_ids))
    profile["avoid"] = _known(value.get("avoid"), list(ingredient_ids))
    profile["interests"] = _known(value.get("interests"), INTEREST_IDS)
    return profile
