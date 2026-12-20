"""The versioned saved-data envelope: port of ``frontend/src/lib/storage/saved-data.ts``.

The browser keeps ``{"version": 1, "data": {...slices}}`` under ``glownomi:saved-data``. The API stores the same
envelope per signed-in user and validates it with the same rules: every known slice must be readable, otherwise
the whole envelope is refused rather than half-saved.
"""

from __future__ import annotations

from typing import Any, Iterable

from . import MISSING
from .common import is_integer, is_record
from .comparisons import parse_recent
from .profile import parse_beauty_profile
from .routines import parse_routine_data
from .shelves import parse_shelves

STORAGE_VERSION = 1
KNOWN_SLICES = ("shelves", "routine", "recentComparisons", "beautyProfile")


class EnvelopeError(ValueError):
    """The envelope can't be trusted. ``code`` is ``invalid`` or ``newer``; ``slice`` names the bad slice."""

    def __init__(self, code: str, message: str, slice_name: str | None = None):
        super().__init__(message)
        self.code = code
        self.slice = slice_name


def parse_slices(data: dict, *, concern_ids: Iterable[str], ingredient_ids: Iterable[str]) -> dict:
    """Parses each known slice that is present. Returns the normalised slices plus any unknown ones untouched."""
    concern_ids, ingredient_ids = list(concern_ids), list(ingredient_ids)
    parsers = {
        "shelves": parse_shelves,
        "routine": parse_routine_data,
        "recentComparisons": parse_recent,
        "beautyProfile": lambda v: parse_beauty_profile(v, concern_ids=concern_ids, ingredient_ids=ingredient_ids),
    }
    out: dict[str, Any] = {}
    for key, value in data.items():
        if key in parsers:
            parsed = parsers[key](value)
            if parsed is None:
                raise EnvelopeError("invalid", f"The saved {key} couldn’t be read.", key)
            out[key] = parsed
        else:
            out[key] = value  # a slice from a newer frontend build: kept as it is, like the browser does
    return out


def parse_envelope(value: Any, *, concern_ids: Iterable[str], ingredient_ids: Iterable[str]) -> dict:
    """Validates a whole envelope. Raises EnvelopeError; returns ``{"version": 1, "data": {...}}``."""
    if not is_record(value) or not is_integer(value.get("version")):
        raise EnvelopeError("invalid", "Saved data must be an object with a whole-number version.")
    version = int(value["version"])
    if version > STORAGE_VERSION:
        raise EnvelopeError("newer", f"This saved data was written by a newer version ({version}).")
    if version != STORAGE_VERSION or not is_record(value.get("data")):
        raise EnvelopeError("invalid", "Saved data has an unsupported version or no data object.")
    return {"version": STORAGE_VERSION,
            "data": parse_slices(value["data"], concern_ids=concern_ids, ingredient_ids=ingredient_ids)}


def slice_or_default(data: dict, key: str, *, concern_ids: Iterable[str] = (), ingredient_ids: Iterable[str] = ()):
    """A slice as the frontend would read it, filling in its default when it isn't saved yet."""
    value = data.get(key, MISSING)
    if key == "shelves":
        return parse_shelves(value)
    if key == "routine":
        return parse_routine_data(value)
    if key == "recentComparisons":
        return parse_recent(value)
    if key == "beautyProfile":
        return parse_beauty_profile(value, concern_ids=concern_ids, ingredient_ids=ingredient_ids)
    raise KeyError(key)


# ---------------------------------------------------------------- server-side size limits
# The browser's localStorage caps data at a few MB; the API needs its own bounds so one account can't fill the database.
LIMITS = {
    "id": 120,  # characters in any client id (shelf, routine, step, product reference)
    "shelves": 100,
    "shelfItems": 1000,
    "routines": 50,
    "steps": 200,
    "checkins": 20000,
    "timestamp": 40,
}


def check_limits(data: dict) -> None:
    """Raises EnvelopeError("too_large") when parsed slices exceed LIMITS."""
    def too_long(*values):
        return any(isinstance(v, str) and len(v) > LIMITS["id"] for v in values)

    def fail(message, slice_name):
        raise EnvelopeError("too_large", message, slice_name)

    shelves = data.get("shelves") or []
    if len(shelves) > LIMITS["shelves"]:
        fail(f"Keep to {LIMITS['shelves']} shelves.", "shelves")
    for s in shelves:
        if too_long(s["id"]) or len(s["items"]) > LIMITS["shelfItems"]:
            fail("A shelf is too large to save.", "shelves")
        if any(too_long(i["productId"]) or len(i["addedAt"]) > LIMITS["timestamp"] for i in s["items"]):
            fail("A shelf entry is too large to save.", "shelves")
    routine = data.get("routine")
    if routine:
        if len(routine["routines"]) > LIMITS["routines"] or len(routine["checkins"]) > LIMITS["checkins"]:
            fail("Too many routines or check-ins to save.", "routine")
        for r in routine["routines"]:
            if too_long(r["id"]) or len(r["createdAt"]) > LIMITS["timestamp"] or len(r["steps"]) > LIMITS["steps"]:
                fail("A routine is too large to save.", "routine")
            if any(too_long(s["id"], s["productId"], s.get("pairId")) for s in r["steps"]):
                fail("A routine step is too large to save.", "routine")
        if any(too_long(c["routineId"], c["stepId"]) for c in routine["checkins"]):
            fail("A check-in is too large to save.", "routine")
    for r in data.get("recentComparisons") or []:
        if too_long(r["firstId"], r["secondId"]) or len(r["viewedAt"]) > LIMITS["timestamp"]:
            fail("A recent comparison is too large to save.", "recentComparisons")
