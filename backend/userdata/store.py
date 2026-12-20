"""Reads and writes a user's saved data as the frontend's envelope slices.

    envelope(user)                     -> {"version": 1, "data": {...}, "revision": n, "updatedAt": iso}
    replace(user, data, base_revision) -> the same, after validating and storing every slice
    with edit(user) as box: ...        -> lock, change box.data, save once (like the browser's updateSavedData)

All writes for one account are serialised with SELECT … FOR UPDATE on its SavedDataState row, and each save
rewrites only the slices that changed, inside one transaction: a failed save changes nothing.
"""

from __future__ import annotations

import copy
from contextlib import contextmanager

from django.db import transaction

from catalog import services as catalog
from domain import envelope as env

from .models import (BeautyProfile, CheckIn, RecentComparison, Routine, RoutineSettings, RoutineStep, SavedDataState, Shelf,
                     ShelfItem)


class RevisionConflict(Exception):
    def __init__(self, current: dict):
        super().__init__("The saved data changed on another device.")
        self.current = current


def _number(value: float):
    return int(value) if float(value).is_integer() else value


# ---------------------------------------------------------------- read

def _read_shelves(user) -> list[dict]:
    shelves = list(Shelf.objects.filter(user=user).prefetch_related("items").order_by("position"))
    return [{
        "id": s.key, "name": s.name, "description": s.description, "kind": s.kind,
        "items": [{"productId": i.product_ref, "status": i.status, "addedAt": i.added_at}
                  for i in sorted(s.items.all(), key=lambda i: i.position)],
    } for s in shelves]


def _read_routine(user) -> dict:
    settings_row = RoutineSettings.objects.filter(user=user).first()
    routines = []
    for r in Routine.objects.filter(user=user).prefetch_related("steps").order_by("position"):
        steps = []
        for s in sorted(r.steps.all(), key=lambda s: s.position):
            step = {"id": s.key, "productId": s.product_ref, "period": s.period, "order": _number(s.order),
                    "frequency": s.frequency, "days": list(s.days or []), "customLabel": s.custom_label, "notes": s.notes,
                    "paused": s.paused, "createdOn": s.created_on}
            if s.pair_key:
                step["pairId"] = s.pair_key
            steps.append(step)
        routines.append({"id": r.key, "name": r.name, "description": r.description, "isMain": r.is_main,
                         "createdAt": r.created_at, "steps": steps})
    checkins = [{"routineId": c.routine_key, "stepId": c.step_key, "localDate": c.local_date, "kind": c.kind}
                for c in CheckIn.objects.filter(user=user).order_by("position")]
    return {
        "selectedId": settings_row.selected_key if settings_row else (routines[0]["id"] if routines else "main"),
        "routines": routines,
        "checkins": checkins,
        "reminders": {
            "enabled": bool(settings_row and settings_row.reminders_enabled),
            "morning": settings_row.morning if settings_row else "08:00",
            "evening": settings_row.evening if settings_row else "21:00",
        },
    }


def _read_recent(user) -> list[dict]:
    return [{"firstId": r.first_ref, "secondId": r.second_ref, "viewedAt": r.viewed_at}
            for r in RecentComparison.objects.filter(user=user).order_by("position")]


def _read_profile(user) -> dict:
    row = BeautyProfile.objects.filter(user=user).first()
    if not row:
        return {"concerns": [], "avoid": [], "interests": []}
    out = {"concerns": list(row.concerns), "avoid": list(row.avoid), "interests": list(row.interests)}
    if row.skin_type:
        out = {"skinType": row.skin_type, **out}
    return out


READERS = {"shelves": _read_shelves, "routine": _read_routine, "recentComparisons": _read_recent, "beautyProfile": _read_profile}


def _state(user, *, lock: bool = False) -> SavedDataState:
    SavedDataState.objects.get_or_create(user=user)
    qs = SavedDataState.objects.select_for_update() if lock else SavedDataState.objects
    return qs.get(user=user)


def _data_for(user, state: SavedDataState) -> dict:
    data = {key: READERS[key](user) for key in env.KNOWN_SLICES if key in state.slices}
    data.update({k: v for k, v in (state.extra or {}).items() if k not in env.KNOWN_SLICES})
    return data


def _wrap(state: SavedDataState, data: dict) -> dict:
    return {"version": env.STORAGE_VERSION, "data": data, "revision": state.revision,
            "updatedAt": state.updated_at.isoformat() if state.updated_at else None}


def envelope(user) -> dict:
    state = _state(user)
    return _wrap(state, _data_for(user, state))


def read_slice(user, key: str):
    """A slice as the frontend would read it (its default when nothing is saved yet)."""
    state = _state(user)
    data = {key: READERS[key](user)} if key in state.slices else {}
    return env.slice_or_default(data, key, concern_ids=catalog.concern_ids(), ingredient_ids=catalog.ingredient_ids())


# ---------------------------------------------------------------- write

def _write_shelves(user, shelves: list[dict]) -> None:
    Shelf.objects.filter(user=user).delete()
    rows = Shelf.objects.bulk_create([
        Shelf(user=user, key=s["id"], name=s["name"], description=s["description"], kind=s["kind"], position=i)
        for i, s in enumerate(shelves)])
    if rows and rows[0].pk is None:  # databases that don't return ids from bulk_create
        rows = list(Shelf.objects.filter(user=user).order_by("position"))
    ShelfItem.objects.bulk_create([
        ShelfItem(shelf=row, product_ref=item["productId"], status=item["status"], added_at=item["addedAt"], position=j)
        for row, s in zip(rows, shelves) for j, item in enumerate(s["items"])])


def _write_routine(user, data: dict) -> None:
    Routine.objects.filter(user=user).delete()
    CheckIn.objects.filter(user=user).delete()
    rows = Routine.objects.bulk_create([
        Routine(user=user, key=r["id"], name=r["name"], description=r["description"], is_main=r["isMain"],
                created_at=r["createdAt"], position=i)
        for i, r in enumerate(data["routines"])])
    if rows and rows[0].pk is None:
        rows = list(Routine.objects.filter(user=user).order_by("position"))
    RoutineStep.objects.bulk_create([
        RoutineStep(routine=row, key=s["id"], product_ref=s["productId"], period=s["period"], order=s["order"],
                    frequency=s["frequency"], days=s["days"], custom_label=s["customLabel"], notes=s["notes"],
                    paused=s["paused"], created_on=s["createdOn"], pair_key=s.get("pairId", ""), position=j)
        for row, r in zip(rows, data["routines"]) for j, s in enumerate(r["steps"])])
    CheckIn.objects.bulk_create([
        CheckIn(user=user, routine_key=c["routineId"], step_key=c["stepId"], local_date=c["localDate"], kind=c["kind"], position=i)
        for i, c in enumerate(data["checkins"])])
    rem = data["reminders"]
    RoutineSettings.objects.update_or_create(user=user, defaults={
        "selected_key": data["selectedId"], "reminders_enabled": rem["enabled"], "morning": rem["morning"], "evening": rem["evening"]})


def _write_recent(user, recent: list[dict]) -> None:
    RecentComparison.objects.filter(user=user).delete()
    RecentComparison.objects.bulk_create([
        RecentComparison(user=user, first_ref=r["firstId"], second_ref=r["secondId"], viewed_at=r["viewedAt"], position=i)
        for i, r in enumerate(recent)])


def _write_profile(user, profile: dict) -> None:
    BeautyProfile.objects.update_or_create(user=user, defaults={
        "skin_type": profile.get("skinType", ""), "concerns": profile["concerns"], "avoid": profile["avoid"],
        "interests": profile["interests"]})


def _clear(user, key: str) -> None:
    if key == "shelves":
        Shelf.objects.filter(user=user).delete()
    elif key == "routine":
        Routine.objects.filter(user=user).delete()
        CheckIn.objects.filter(user=user).delete()
        RoutineSettings.objects.filter(user=user).delete()
    elif key == "recentComparisons":
        RecentComparison.objects.filter(user=user).delete()
    elif key == "beautyProfile":
        BeautyProfile.objects.filter(user=user).delete()


WRITERS = {"shelves": _write_shelves, "routine": _write_routine, "recentComparisons": _write_recent, "beautyProfile": _write_profile}


def validate(data) -> dict:
    """Parses a ``data`` object with the frontend's rules; raises env.EnvelopeError."""
    parsed = env.parse_envelope({"version": env.STORAGE_VERSION, "data": data},
                                concern_ids=catalog.concern_ids(), ingredient_ids=catalog.ingredient_ids())["data"]
    env.check_limits(parsed)
    return parsed


def _save(user, state: SavedDataState, before: dict, after: dict) -> None:
    for key in env.KNOWN_SLICES:
        if key in after and after[key] != before.get(key):
            WRITERS[key](user, after[key])
        elif key not in after and key in before:
            _clear(user, key)
    state.slices = [k for k in env.KNOWN_SLICES if k in after]
    state.extra = {k: v for k, v in after.items() if k not in env.KNOWN_SLICES}
    state.revision += 1
    state.save()


@transaction.atomic
def replace(user, data, base_revision: int | None = None) -> dict:
    """Stores a whole ``data`` object (validated first). ``base_revision`` guards against overwriting newer data."""
    parsed = validate(data)
    state = _state(user, lock=True)
    before = _data_for(user, state)
    if base_revision is not None and base_revision != state.revision:
        raise RevisionConflict(_wrap(state, before))
    if parsed != before:
        _save(user, state, before, parsed)
    return _wrap(state, _data_for(user, state))


@transaction.atomic
def reset(user) -> dict:
    state = _state(user, lock=True)
    before = _data_for(user, state)
    if before:
        _save(user, state, before, {})
    return _wrap(state, {})


class _Box:
    def __init__(self, data: dict):
        self.data = data

    def slice(self, key: str):
        """The slice with its frontend default filled in, ready to change."""
        return env.slice_or_default(self.data, key, concern_ids=catalog.concern_ids(), ingredient_ids=catalog.ingredient_ids())


@contextmanager
def edit(user):
    """Locks the account's saved data, yields a box whose ``data`` the caller replaces, then saves once.

    Raising inside the block saves nothing (the transaction rolls back).
    """
    with transaction.atomic():
        state = _state(user, lock=True)
        before = _data_for(user, state)
        box = _Box(copy.deepcopy(before))
        yield box
        after = validate(box.data)
        if after != before:
            _save(user, state, before, after)
        box.envelope = _wrap(state, _data_for(user, state))
