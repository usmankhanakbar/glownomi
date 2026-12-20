"""Small helpers that reproduce JavaScript type checks on decoded JSON."""

from __future__ import annotations

import re
import unicodedata
from typing import Any


def is_record(value: Any) -> bool:
    """``typeof v === "object" && v !== null && !Array.isArray(v)``."""
    return isinstance(value, dict)


def is_text(value: Any) -> bool:
    return isinstance(value, str)


def is_number(value: Any) -> bool:
    """``typeof v === "number"`` (a JSON bool is not a number)."""
    return isinstance(value, (int, float)) and not isinstance(value, bool)


def is_integer(value: Any) -> bool:
    """``Number.isInteger(v)``: JSON ``2.0`` counts as an integer, like in JavaScript."""
    if isinstance(value, bool):
        return False
    if isinstance(value, int):
        return True
    return isinstance(value, float) and value.is_integer()


DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
TIME_RE = re.compile(r"^([01]\d|2[0-3]):[0-5]\d$")


def is_date(value: Any) -> bool:
    return is_text(value) and bool(DATE_RE.match(value))


def is_time(value: Any) -> bool:
    return is_text(value) and bool(TIME_RE.match(value))


def locale_key(text: str) -> tuple:
    """An approximation of ``String.prototype.localeCompare(…, "en")`` ordering: case-insensitive first."""
    folded = unicodedata.normalize("NFKD", text).casefold()
    return (folded, text)
