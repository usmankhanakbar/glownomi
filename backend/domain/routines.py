"""Routines, check-ins and reminders: port of ``frontend/src/data/routines.ts`` (the ``routine`` slice).

Dates are local calendar days ("YYYY-MM-DD") chosen by the browser; day arithmetic runs on those strings in UTC,
so daylight-saving changes can't shift it. The server never decides what "today" is for a user.
"""

from __future__ import annotations

import copy
from datetime import date, timedelta
from typing import Any, Callable

from . import MISSING
from .common import is_date, is_integer, is_number, is_record, is_text, is_time

PERIODS = ("AM", "PM")
FREQUENCIES = ("daily", "alternate-days", "specific-days", "as-needed", "custom")
FREQUENCY_LABELS = {
    "daily": "Every day",
    "alternate-days": "Every other day",
    "specific-days": "Specific days",
    "as-needed": "As needed (flexible)",
    "custom": "Custom (flexible)",
}
WEEKDAYS = ("Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat")
MAX_ROUTINE_NAME = 40
MAX_TEXT = 300
MAX_CUSTOM_LABEL = 60
PATCHABLE = ("frequency", "days", "customLabel", "notes", "paused")

DEFAULT_ROUTINE_DATA: dict = {
    "selectedId": "main",
    "routines": [{"id": "main", "name": "My routine", "description": "", "isMain": True,
                  "createdAt": "2000-01-01T00:00:00.000Z", "steps": []}],
    "checkins": [],
    "reminders": {"enabled": False, "morning": "08:00", "evening": "21:00"},
}


def default_routine_data() -> dict:
    return copy.deepcopy(DEFAULT_ROUTINE_DATA)


def _by_created(r: dict) -> tuple:
    return (r["createdAt"], r["id"])


def parse_step(v: Any) -> dict | None:
    if not is_record(v) or not is_text(v.get("id")) or not is_text(v.get("productId")) or v.get("period") not in PERIODS:
        return None
    if v.get("frequency") not in FREQUENCIES or not is_date(v.get("createdOn")) or not is_number(v.get("order")):
        return None
    raw_days = v.get("days") if isinstance(v.get("days"), list) else []
    days = sorted({int(d) for d in raw_days if is_integer(d) and 0 <= d <= 6})
    custom = v.get("customLabel")
    notes = v.get("notes")
    step = {
        "id": v["id"], "productId": v["productId"], "period": v["period"], "order": v["order"],
        "frequency": v["frequency"], "days": days,
        "customLabel": custom[:MAX_CUSTOM_LABEL] if is_text(custom) else "",
        "notes": notes[:MAX_TEXT] if is_text(notes) else "",
        "paused": v.get("paused") is True, "createdOn": v["createdOn"],
    }
    if is_text(v.get("pairId")) and v["pairId"]:
        step["pairId"] = v["pairId"]
    return step


def parse_routine_data(value: Any = MISSING) -> dict | None:
    """Returns None for data it can't trust, so callers report it rather than overwrite it."""
    if value is MISSING:
        return default_routine_data()
    if not is_record(value) or not isinstance(value.get("routines"), list) or not isinstance(value.get("checkins"), list):
        return None
    routines: list[dict] = []
    for r in value["routines"]:
        if not is_record(r) or not is_text(r.get("id")) or not is_text(r.get("name")) or not is_text(r.get("createdAt")):
            return None
        if not isinstance(r.get("steps"), list):
            return None
        if any(k["id"] == r["id"] for k in routines):
            continue  # a repeated id would make one change hit two routines
        steps = [parse_step(s) for s in r["steps"]]
        if any(s is None for s in steps):
            return None
        unique: list[dict] = []
        for s in steps:
            if not any(o["productId"] == s["productId"] and o["period"] == s["period"] for o in unique):
                unique.append(s)
        desc = r.get("description")
        routines.append({
            "id": r["id"], "name": r["name"][:MAX_ROUTINE_NAME],
            "description": desc[:MAX_TEXT] if is_text(desc) else "",
            "isMain": r.get("isMain") is True, "createdAt": r["createdAt"], "steps": unique,
        })
    if not routines:
        return None
    marked = sorted((r for r in routines if r["isMain"]), key=_by_created)
    main = marked[0] if marked else sorted(routines, key=_by_created)[0]
    for r in routines:
        r["isMain"] = r is main  # exactly one main routine
    checkins: list[dict] = []
    for c in value["checkins"]:
        if not is_record(c) or not is_text(c.get("routineId")) or not is_text(c.get("stepId")) or not is_date(c.get("localDate")):
            return None
        if c.get("kind") not in ("scheduled", "flexible"):
            return None
        checkins.append({"routineId": c["routineId"], "stepId": c["stepId"], "localDate": c["localDate"], "kind": c["kind"]})
    rem = value.get("reminders") if is_record(value.get("reminders")) else {}
    defaults = DEFAULT_ROUTINE_DATA["reminders"]
    selected = value.get("selectedId")
    return {
        "selectedId": selected if any(r["id"] == selected for r in routines) else main["id"],
        "routines": routines,
        "checkins": checkins,
        "reminders": {
            "enabled": rem.get("enabled") is True,
            "morning": rem["morning"] if is_time(rem.get("morning")) else defaults["morning"],
            "evening": rem["evening"] if is_time(rem.get("evening")) else defaults["evening"],
        },
    }


# ---------------------------------------------------------------- local dates

def _to_date(local_date: str) -> date:
    y, m, d = (int(x) for x in local_date.split("-"))
    return date(y, m, d)


def days_between(start: str, end: str) -> int:
    return (_to_date(end) - _to_date(start)).days


def shift_date(local_date: str, days: int) -> str:
    return (_to_date(local_date) + timedelta(days=days)).isoformat()


def weekday_of(local_date: str) -> int:
    """Sunday = 0, like ``Date.getUTCDay()``."""
    return (_to_date(local_date).weekday() + 1) % 7


def is_flexible(step: dict) -> bool:
    return step["frequency"] in ("as-needed", "custom")


def is_due(step: dict, local_date: str) -> bool:
    if step["paused"] or is_flexible(step):
        return False
    if step["frequency"] == "daily":
        return True
    if step["frequency"] == "alternate-days":
        gap = days_between(step["createdOn"], local_date)
        return gap >= 0 and gap % 2 == 0
    return weekday_of(local_date) in step["days"]


def schedule_label(step: dict) -> str:
    f = step["frequency"]
    if f == "daily":
        return "Every day"
    if f == "alternate-days":
        return f"Every other day, counted from {step['createdOn']}"
    if f == "specific-days":
        return f"On {', '.join(WEEKDAYS[d] for d in step['days'])}" if step["days"] else "No days chosen"
    if f == "as-needed":
        return "As needed · flexible"
    return f"{step['customLabel'] or 'Custom'} · flexible"


def progress_for(data: dict, routine_id: str, today: str) -> list[dict]:
    """Counts only recorded check-ins, so later schedule edits can't rewrite past days."""
    out = []
    for i in range(7):
        day = shift_date(today, i - 6)
        done = [c for c in data["checkins"] if c["routineId"] == routine_id and c["localDate"] == day]
        out.append({"date": day,
                    "scheduled": sum(1 for c in done if c["kind"] == "scheduled"),
                    "flexible": sum(1 for c in done if c["kind"] == "flexible")})
    return out


def today_view(data: dict, routine_id: str, today: str) -> dict:
    """What the Today tab shows: due steps per period, flexible steps, and what's checked."""
    routine = find_routine(data, routine_id)
    if not routine:
        return {"due": [], "flexible": [], "checked": []}
    steps = sorted(routine["steps"], key=lambda s: (s["period"], s["order"]))
    checked = [c["stepId"] for c in data["checkins"] if c["routineId"] == routine_id and c["localDate"] == today]
    return {
        "due": [s for s in steps if is_due(s, today)],
        "flexible": [s for s in steps if not s["paused"] and is_flexible(s)],
        "checked": checked,
    }


# ---------------------------------------------------------------- routine changes

def find_routine(data: dict, routine_id: str) -> dict | None:
    return next((r for r in data["routines"] if r["id"] == routine_id), None)


def routine_name_error(routines: list[dict], name: str, except_id: str | None = None) -> str | None:
    trimmed = (name or "").strip()
    if not trimmed:
        return "Enter a routine name."
    if len(trimmed) > MAX_ROUTINE_NAME:
        return f"Use {MAX_ROUTINE_NAME} characters or fewer."
    if any(r["id"] != except_id and r["name"].lower() == trimmed.lower() for r in routines):
        return "You already have a routine with that name."
    return None


def create_routine(data: dict, routine_id: str, name: str, description: str, make_main: bool, created_at: str) -> dict:
    routine = {"id": routine_id, "name": name.strip(), "description": (description or "").strip()[:MAX_TEXT],
               "isMain": bool(make_main), "createdAt": created_at, "steps": []}
    routines = [{**r, "isMain": False} if make_main else r for r in data["routines"]]
    return {**data, "routines": [*routines, routine], "selectedId": routine_id}


def edit_routine(data: dict, routine_id: str, name: str, description: str) -> dict:
    return {**data, "routines": [
        {**r, "name": name.strip(), "description": (description or "").strip()[:MAX_TEXT]} if r["id"] == routine_id else r
        for r in data["routines"]]}


def set_main_routine(data: dict, routine_id: str) -> dict:
    if not find_routine(data, routine_id):
        return data
    return {**data, "routines": [{**r, "isMain": r["id"] == routine_id} for r in data["routines"]]}


def select_routine(data: dict, routine_id: str) -> dict:
    return {**data, "selectedId": routine_id} if find_routine(data, routine_id) else data


def delete_routine(data: dict, routine_id: str) -> tuple[dict, str | None]:
    """The last routine can't be deleted. Deleting the main routine promotes the earliest-created one left."""
    target = find_routine(data, routine_id)
    if not target:
        return data, None
    if len(data["routines"]) == 1:
        return data, "last-routine"
    left = [r for r in data["routines"] if r["id"] != routine_id]
    promoted = sorted(left, key=_by_created)[0]["id"] if target["isMain"] else None
    routines = [{**r, "isMain": r["id"] == promoted} if promoted else r for r in left]
    main_id = next((r["id"] for r in routines if r["isMain"]), routines[0]["id"])
    return {
        **data,
        "routines": routines,
        "checkins": [c for c in data["checkins"] if c["routineId"] != routine_id],
        "selectedId": main_id if data["selectedId"] == routine_id else data["selectedId"],
    }, None


def _with_routine(data: dict, routine_id: str, change: Callable[[dict], dict]) -> dict:
    return {**data, "routines": [change(r) if r["id"] == routine_id else r for r in data["routines"]]}


def add_to_routine(data: dict, routine_id: str, product_id: str, periods, today: str, new_id: Callable[[], str]) -> dict:
    """Adds a step per requested period. A period the product already has is left exactly as it is."""
    periods = [p for p in PERIODS if p in periods]
    routine = find_routine(data, routine_id)
    existing = [p for p in periods if routine and any(s["productId"] == product_id and s["period"] == p for s in routine["steps"])]
    added = [p for p in periods if p not in existing] if routine else []
    step_ids: dict[str, str] = {}
    for p in existing:
        step_ids[p] = next(s["id"] for s in routine["steps"] if s["productId"] == product_id and s["period"] == p)
    for p in added:
        step_ids[p] = new_id()
    # Only AM and PM added together form a linked pair, named after its first step.
    pair_id = step_ids[added[0]] if len(added) == 2 else None

    def change(r):
        steps = list(r["steps"])
        for period in added:
            order = max([-1, *[s["order"] for s in steps if s["period"] == period]]) + 1
            step = {"id": step_ids[period], "productId": product_id, "period": period, "order": order,
                    "frequency": "daily", "days": [], "customLabel": "", "notes": "", "paused": False, "createdOn": today}
            if pair_id:
                step["pairId"] = pair_id
            steps.append(step)
        return {**r, "steps": steps}

    return {"data": _with_routine(data, routine_id, change), "added": added, "existing": existing, "stepIds": step_ids}


def linked_step(routine: dict, step: dict) -> dict | None:
    if not step.get("pairId"):
        return None
    return next((s for s in routine["steps"] if s.get("pairId") == step["pairId"] and s["id"] != step["id"]
                 and s["period"] != step["period"] and s["productId"] == step["productId"]), None)


def clean_patch(patch: dict) -> tuple[dict, dict]:
    """Validates a step edit. Returns (clean patch, errors)."""
    clean, errors = {}, {}
    for key in PATCHABLE:
        if key not in patch:
            continue
        v = patch[key]
        if key == "frequency":
            if v not in FREQUENCIES:
                errors[key] = "Choose how often."
            else:
                clean[key] = v
        elif key == "days":
            if not isinstance(v, list) or not all(is_integer(d) and 0 <= d <= 6 for d in v):
                errors[key] = "Choose weekdays from the list."
            else:
                clean[key] = sorted({int(d) for d in v})
        elif key == "customLabel":
            clean[key] = str(v or "")[:MAX_CUSTOM_LABEL]
        elif key == "notes":
            clean[key] = str(v or "")[:MAX_TEXT]
        elif key == "paused":
            clean[key] = v is True
    if clean.get("frequency") == "specific-days" and "days" in clean and not clean["days"]:
        errors["days"] = "Choose at least one day."
    return clean, errors


def update_step(data: dict, routine_id: str, step_id: str, patch: dict, apply_to_both: bool = False) -> dict:
    def change(r):
        step = next((s for s in r["steps"] if s["id"] == step_id), None)
        partner = linked_step(r, step) if step and apply_to_both else None
        ids = {step_id, partner["id"] if partner else None}
        return {**r, "steps": [{**s, **patch} if s["id"] in ids else s for s in r["steps"]]}

    return _with_routine(data, routine_id, change)


def move_step(data: dict, routine_id: str, step_id: str, delta: int) -> dict:
    def change(r):
        step = next((s for s in r["steps"] if s["id"] == step_id), None)
        if not step:
            return r
        ordered = sorted((s for s in r["steps"] if s["period"] == step["period"]), key=lambda s: s["order"])
        frm = next(i for i, s in enumerate(ordered) if s["id"] == step_id)
        to = frm + delta
        if to < 0 or to >= len(ordered):
            return r
        ordered[frm], ordered[to] = ordered[to], ordered[frm]
        order = {s["id"]: i for i, s in enumerate(ordered)}
        return {**r, "steps": [{**s, "order": order[s["id"]]} if s["id"] in order else s for s in r["steps"]]}

    return _with_routine(data, routine_id, change)


def remove_step(data: dict, routine_id: str, step_id: str) -> dict:
    """Removing a step keeps its past check-ins, so recorded history stays as it was."""
    return _with_routine(data, routine_id, lambda r: {**r, "steps": [s for s in r["steps"] if s["id"] != step_id]})


def toggle_check_in(data: dict, routine_id: str, step: dict, local_date: str) -> dict:
    def match(c):
        return c["routineId"] == routine_id and c["stepId"] == step["id"] and c["localDate"] == local_date

    if any(match(c) for c in data["checkins"]):
        return {**data, "checkins": [c for c in data["checkins"] if not match(c)]}
    entry = {"routineId": routine_id, "stepId": step["id"], "localDate": local_date,
             "kind": "flexible" if is_flexible(step) else "scheduled"}
    return {**data, "checkins": [*data["checkins"], entry]}


def set_reminders(data: dict, enabled: Any, morning: Any, evening: Any) -> tuple[dict, dict]:
    errors = {}
    if not is_time(morning):
        errors["morning"] = "Enter a time like 08:00."
    if not is_time(evening):
        errors["evening"] = "Enter a time like 21:00."
    if errors:
        return data, errors
    return {**data, "reminders": {"enabled": enabled is True, "morning": morning, "evening": evening}}, {}
