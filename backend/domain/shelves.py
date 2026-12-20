"""Shelves: port of ``frontend/src/data/shelves.ts`` (the ``shelves`` slice of the saved-data envelope)."""

from __future__ import annotations

import copy
import re
from datetime import datetime, timezone
from typing import Any

from . import MISSING
from .common import is_record, is_text

SHELF_STATUSES = ("unopened", "in-use", "empty")
MAX_SHELF_NAME = 40
MAX_SHELF_DESCRIPTION = 120

DEFAULT_SHELVES: tuple[dict, ...] = (
    {"id": "owned", "name": "Owned", "description": "Products you have at home.", "kind": "default", "items": []},
    {"id": "wishlist", "name": "Wishlist", "description": "Products you’d like to try.", "kind": "default", "items": []},
    {"id": "liked", "name": "Liked", "description": "Products that worked for you.", "kind": "default", "items": []},
    {"id": "disliked", "name": "Disliked", "description": "Products that weren’t for you.", "kind": "default", "items": []},
)
DEFAULT_IDS = {s["id"] for s in DEFAULT_SHELVES}


def now_iso() -> str:
    """``new Date().toISOString()``: UTC with milliseconds and a Z."""
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def default_shelves() -> list[dict]:
    return copy.deepcopy(list(DEFAULT_SHELVES))


def parse_shelves(value: Any = MISSING) -> list[dict] | None:
    """Returns None for data it can't trust, so callers report it instead of overwriting the user's shelves."""
    if value is MISSING:
        return default_shelves()
    if not isinstance(value, list):
        return None
    shelves: list[dict] = []
    for raw in value:
        if not is_record(raw) or not is_text(raw.get("id")) or not is_text(raw.get("name")) or not isinstance(raw.get("items"), list):
            return None
        if any(s["id"] == raw["id"] for s in shelves):
            continue
        items: list[dict] = []
        for item in raw["items"]:
            if not is_record(item) or not is_text(item.get("productId")) or item.get("status") not in SHELF_STATUSES:
                return None
            if not is_text(item.get("addedAt")):
                return None
            if not any(e["productId"] == item["productId"] for e in items):
                items.append({"productId": item["productId"], "status": item["status"], "addedAt": item["addedAt"]})
        description = raw.get("description")
        shelves.append({
            "id": raw["id"],
            "name": raw["name"][:MAX_SHELF_NAME],
            "description": description[:MAX_SHELF_DESCRIPTION] if is_text(description) else "",
            "kind": "default" if raw["id"] in DEFAULT_IDS else "custom",
            "items": items,
        })
    for shelf in DEFAULT_SHELVES:
        if not any(e["id"] == shelf["id"] for e in shelves):
            shelves.append({**copy.deepcopy(shelf), "items": []})
    return shelves


# ---------------------------------------------------------------- changes (all return new lists)

def _update(shelves: list[dict], shelf_id: str, change) -> list[dict]:
    return [change(copy.deepcopy(s)) if s["id"] == shelf_id else s for s in shelves]


def find(shelves: list[dict], shelf_id: str) -> dict | None:
    return next((s for s in shelves if s["id"] == shelf_id), None)


def add_product(shelves: list[dict], shelf_id: str, product_id: str, added_at: str | None = None) -> tuple[list[dict], bool]:
    shelf = find(shelves, shelf_id)
    if not shelf or any(i["productId"] == product_id for i in shelf["items"]):
        return shelves, False
    entry = {"productId": product_id, "status": "unopened", "addedAt": added_at or now_iso()}

    def change(s):
        s["items"] = [*s["items"], entry]
        return s

    return _update(shelves, shelf_id, change), True


def remove_products(shelves: list[dict], shelf_id: str, product_ids) -> list[dict]:
    ids = set(product_ids)

    def change(s):
        s["items"] = [i for i in s["items"] if i["productId"] not in ids]
        return s

    return _update(shelves, shelf_id, change)


def set_item_status(shelves: list[dict], shelf_id: str, product_id: str, status: str) -> list[dict]:
    if status not in SHELF_STATUSES:
        raise ValueError("Unknown shelf status.")

    def change(s):
        s["items"] = [{**i, "status": status} if i["productId"] == product_id else i for i in s["items"]]
        return s

    return _update(shelves, shelf_id, change)


def move_products(shelves: list[dict], from_id: str, to_id: str, product_ids) -> dict:
    """Where the destination already holds a product, its own entry and status win."""
    ids = list(product_ids)
    source, dest = find(shelves, from_id), find(shelves, to_id)
    if not source or not dest or from_id == to_id:
        return {"shelves": shelves, "moved": 0, "alreadyThere": []}
    moving = [i for i in source["items"] if i["productId"] in ids]
    already = [i["productId"] for i in moving if any(t["productId"] == i["productId"] for t in dest["items"])]
    added = [i for i in moving if i["productId"] not in already]
    nxt = []
    for s in shelves:
        if s["id"] == from_id:
            nxt.append({**s, "items": [i for i in s["items"] if i["productId"] not in ids]})
        elif s["id"] == to_id:
            nxt.append({**s, "items": [*s["items"], *added]})
        else:
            nxt.append(s)
    return {"shelves": nxt, "moved": len(moving), "alreadyThere": already}


def shelf_name_error(shelves: list[dict], name: str, except_id: str | None = None) -> str | None:
    trimmed = (name or "").strip()
    if not trimmed:
        return "Enter a shelf name."
    if len(trimmed) > MAX_SHELF_NAME:
        return f"Use {MAX_SHELF_NAME} characters or fewer."
    taken = any(s["id"] != except_id and s["name"].lower() == trimmed.lower() for s in shelves)
    return "You already have a shelf with that name." if taken else None


def new_shelf_id(shelves: list[dict], name: str) -> str:
    base = re.sub(r"^-|-$", "", re.sub(r"[^a-z0-9]+", "-", name.lower())) or "shelf"
    shelf_id, n = base, 2
    while any(s["id"] == shelf_id for s in shelves):
        shelf_id = f"{base}-{n}"
        n += 1
    return shelf_id


def create_shelf(shelves: list[dict], shelf_id: str, name: str, description: str) -> list[dict]:
    shelf = {
        "id": shelf_id,
        "name": name.strip(),
        "description": (description or "").strip()[:MAX_SHELF_DESCRIPTION],
        "kind": "custom",
        "items": [],
    }
    return [*shelves, shelf]


def edit_shelf(shelves: list[dict], shelf_id: str, name: str, description: str) -> list[dict]:
    def change(s):
        if s["kind"] == "custom":
            s["name"] = name.strip()
            s["description"] = (description or "").strip()[:MAX_SHELF_DESCRIPTION]
        return s

    return _update(shelves, shelf_id, change)


def delete_shelf(shelves: list[dict], shelf_id: str) -> tuple[list[dict], str | None]:
    """Server-only addition: custom shelves can be deleted; the four default shelves can't."""
    shelf = find(shelves, shelf_id)
    if not shelf:
        return shelves, "not-found"
    if shelf["kind"] == "default":
        return shelves, "default-shelf"
    return [s for s in shelves if s["id"] != shelf_id], None
