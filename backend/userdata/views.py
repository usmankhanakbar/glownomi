"""Signed-in saved data: the whole envelope (for syncing the browser) and granular endpoints per feature.

Granular endpoints run the frontend's own rules from ``domain`` (same names, limits and messages), so a change made
through the API is exactly the change the app would have made locally. Every write answers with the changed slice
and the new ``revision``.
"""

import uuid
from datetime import date

from django.utils import timezone
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from catalog import services as catalog
from core.api import ApiError, text, validation_failed
from core.permissions import SignedIn
from domain import comparisons, routines as rt, shelves as sh
from domain.common import is_date
from domain.envelope import EnvelopeError
from domain.shelves import SHELF_STATUSES, now_iso

from . import store


def _envelope_error(exc: EnvelopeError) -> ApiError:
    status_code = 409 if exc.code == "newer" else 413 if exc.code == "too_large" else 400
    return ApiError(str(exc), code=exc.code, status=status_code, extra={"slice": exc.slice})


def _local_date(value, field="localDate") -> str:
    if not is_date(value):
        raise ApiError("Use a date like 2026-12-05.", code="invalid", errors={field: "Use a date like 2026-12-05."})
    try:
        date.fromisoformat(value)
    except ValueError:
        raise ApiError("That date doesn’t exist.", code="invalid", errors={field: "That date doesn’t exist."})
    return value


def _known_product(product_id) -> str:
    if not isinstance(product_id, str) or product_id not in catalog.product_ids():
        raise ApiError("This product isn’t in the catalog.", code="unknown_product", status=404,
                       errors={"productId": "This product isn’t in the catalog."})
    return product_id


def _new_id(prefix: str) -> str:
    return f"{prefix}-{uuid.uuid4().hex[:12]}"


class Base(APIView):
    permission_classes = [SignedIn]

    def edit(self):
        return _Edit(self.request.user)


class _Edit:
    """``with self.edit() as box`` that turns envelope validation errors into API errors."""

    def __init__(self, user):
        self.cm = store.edit(user)

    def __enter__(self):
        return self.cm.__enter__()

    def __exit__(self, *exc):
        try:
            return self.cm.__exit__(*exc)
        except EnvelopeError as error:
            raise _envelope_error(error)


def _reply(box, key: str, code=status.HTTP_200_OK, **extra) -> Response:
    return Response({key: box.envelope["data"].get(key), "revision": box.envelope["revision"], **extra}, status=code)


# ---------------------------------------------------------------- whole envelope (browser sync)

class SavedDataView(Base):
    """GET the envelope; PUT ``{"version": 1, "data": {...}, "baseRevision": n}``; DELETE to reset.

    A PUT whose ``baseRevision`` is behind the server answers 409 with the server's copy in ``current``.
    """

    def get(self, request):
        return Response(store.envelope(request.user))

    def put(self, request):
        body = request.data if isinstance(request.data, dict) else {}
        if body.get("version") != 1 or not isinstance(body.get("data"), dict):
            if isinstance(body.get("version"), int) and body["version"] > 1:
                raise ApiError("This saved data was written by a newer version of the app.", code="newer", status=409)
            raise ApiError("Send {version: 1, data: {...}}.", code="invalid")
        base = body.get("baseRevision")
        if base is not None and (not isinstance(base, int) or isinstance(base, bool)):
            raise ApiError("baseRevision must be a whole number.", code="invalid")
        try:
            return Response(store.replace(request.user, body["data"], base))
        except EnvelopeError as exc:
            raise _envelope_error(exc)
        except store.RevisionConflict as conflict:
            raise ApiError("Your saved data changed on another device.", code="conflict", status=409,
                           extra={"current": conflict.current})

    def delete(self, request):
        return Response(store.reset(request.user))


# ---------------------------------------------------------------- shelves

class ShelvesView(Base):
    def get(self, request):
        return Response({"shelves": store.read_slice(request.user, "shelves")})

    def post(self, request):
        name, description = text(request.data, "name"), text(request.data, "description")
        with self.edit() as box:
            shelves = box.slice("shelves")
            error = sh.shelf_name_error(shelves, name)
            if error:
                raise ApiError(error, code="invalid", errors={"name": error})
            shelf_id = sh.new_shelf_id(shelves, name)
            box.data["shelves"] = sh.create_shelf(shelves, shelf_id, name, description)
        return _reply(box, "shelves", status.HTTP_201_CREATED, id=shelf_id)


class ShelfView(Base):
    def patch(self, request, shelf_id):
        name, description = text(request.data, "name"), text(request.data, "description")
        with self.edit() as box:
            shelves = box.slice("shelves")
            shelf = sh.find(shelves, shelf_id)
            if not shelf:
                raise ApiError("That shelf doesn’t exist.", code="not_found", status=404)
            if shelf["kind"] == "default":
                raise ApiError("Default shelves can’t be renamed.", code="default_shelf", status=409)
            error = sh.shelf_name_error(shelves, name, shelf_id)
            if error:
                raise ApiError(error, code="invalid", errors={"name": error})
            box.data["shelves"] = sh.edit_shelf(shelves, shelf_id, name, description)
        return _reply(box, "shelves")

    def delete(self, request, shelf_id):
        with self.edit() as box:
            shelves, error = sh.delete_shelf(box.slice("shelves"), shelf_id)
            if error == "not-found":
                raise ApiError("That shelf doesn’t exist.", code="not_found", status=404)
            if error:
                raise ApiError("Default shelves can’t be deleted.", code="default_shelf", status=409)
            box.data["shelves"] = shelves
        return _reply(box, "shelves")


class ShelfItemsView(Base):
    """POST ``{"productId"}`` adds a product (as Unopened). DELETE ``{"productIds": [...]}`` removes products."""

    def post(self, request, shelf_id):
        product_id = _known_product(request.data.get("productId"))
        with self.edit() as box:
            shelves = box.slice("shelves")
            if not sh.find(shelves, shelf_id):
                raise ApiError("That shelf doesn’t exist.", code="not_found", status=404)
            shelves, added = sh.add_product(shelves, shelf_id, product_id)
            box.data["shelves"] = shelves
        return _reply(box, "shelves", status.HTTP_201_CREATED if added else status.HTTP_200_OK, added=added)

    def delete(self, request, shelf_id):
        ids = request.data.get("productIds")
        if not isinstance(ids, list) or not all(isinstance(i, str) for i in ids):
            raise ApiError("Send productIds as a list.", code="invalid", errors={"productIds": "Send a list of product ids."})
        with self.edit() as box:
            box.data["shelves"] = sh.remove_products(box.slice("shelves"), shelf_id, ids)
        return _reply(box, "shelves")


class ShelfItemView(Base):
    def patch(self, request, shelf_id, product_id):
        new_status = request.data.get("status")
        if new_status not in SHELF_STATUSES:
            raise ApiError("Choose a status.", code="invalid", errors={"status": "Choose Unopened, In use or Empty."})
        with self.edit() as box:
            box.data["shelves"] = sh.set_item_status(box.slice("shelves"), shelf_id, product_id, new_status)
        return _reply(box, "shelves")


class ShelfMoveView(Base):
    """POST ``{"to": shelfId, "productIds": [...]}``. Entries already on the destination keep its status."""

    def post(self, request, shelf_id):
        to, ids = request.data.get("to"), request.data.get("productIds")
        if not isinstance(to, str) or not isinstance(ids, list):
            raise ApiError("Send to and productIds.", code="invalid")
        with self.edit() as box:
            result = sh.move_products(box.slice("shelves"), shelf_id, to, ids)
            box.data["shelves"] = result["shelves"]
        return _reply(box, "shelves", moved=result["moved"], alreadyThere=result["alreadyThere"])


# ---------------------------------------------------------------- routines

def _routine_or_404(data: dict, routine_id: str) -> dict:
    routine = rt.find_routine(data, routine_id)
    if not routine:
        raise ApiError("That routine doesn’t exist.", code="not_found", status=404)
    return routine


def _step_or_404(routine: dict, step_id: str) -> dict:
    step = next((s for s in routine["steps"] if s["id"] == step_id), None)
    if not step:
        raise ApiError("That step isn’t in this routine.", code="not_found", status=404)
    return step


class RoutinesView(Base):
    def get(self, request):
        return Response({"routine": store.read_slice(request.user, "routine")})

    def post(self, request):
        name, description = text(request.data, "name"), text(request.data, "description")
        with self.edit() as box:
            data = box.slice("routine")
            error = rt.routine_name_error(data["routines"], name)
            if error:
                raise ApiError(error, code="invalid", errors={"name": error})
            routine_id = _new_id("routine")
            box.data["routine"] = rt.create_routine(data, routine_id, name, description, request.data.get("makeMain") is True, now_iso())
        return _reply(box, "routine", status.HTTP_201_CREATED, id=routine_id)


class RoutineView(Base):
    def patch(self, request, routine_id):
        name, description = text(request.data, "name"), text(request.data, "description")
        with self.edit() as box:
            data = box.slice("routine")
            _routine_or_404(data, routine_id)
            error = rt.routine_name_error(data["routines"], name, routine_id)
            if error:
                raise ApiError(error, code="invalid", errors={"name": error})
            box.data["routine"] = rt.edit_routine(data, routine_id, name, description)
        return _reply(box, "routine")

    def delete(self, request, routine_id):
        with self.edit() as box:
            data = box.slice("routine")
            _routine_or_404(data, routine_id)
            data, error = rt.delete_routine(data, routine_id)
            if error:
                raise ApiError("You need at least one routine, so the last one can’t be deleted.", code="last_routine", status=409)
            box.data["routine"] = data
        return _reply(box, "routine")


class RoutineMainView(Base):
    def post(self, request, routine_id):
        with self.edit() as box:
            data = box.slice("routine")
            _routine_or_404(data, routine_id)
            box.data["routine"] = rt.set_main_routine(data, routine_id)
        return _reply(box, "routine")


class RoutineSelectView(Base):
    def post(self, request, routine_id):
        with self.edit() as box:
            data = box.slice("routine")
            _routine_or_404(data, routine_id)
            box.data["routine"] = rt.select_routine(data, routine_id)
        return _reply(box, "routine")


class RoutineStepsView(Base):
    """POST ``{"productId", "periods": ["AM"|"PM"], "today": "YYYY-MM-DD"}`` — the "Add to routine" control."""

    def post(self, request, routine_id):
        product_id = _known_product(request.data.get("productId"))
        periods = request.data.get("periods")
        if not isinstance(periods, list) or not periods or any(p not in rt.PERIODS for p in periods):
            raise ApiError("Choose AM, PM or both.", code="invalid", errors={"periods": "Choose AM, PM or both."})
        today = _local_date(request.data.get("today") or timezone.localdate().isoformat(), "today")
        with self.edit() as box:
            data = box.slice("routine")
            _routine_or_404(data, routine_id)
            result = rt.add_to_routine(data, routine_id, product_id, periods, today, lambda: _new_id("step"))
            box.data["routine"] = result["data"]
        return _reply(box, "routine", status.HTTP_201_CREATED if result["added"] else status.HTTP_200_OK,
                      added=result["added"], existing=result["existing"], stepIds=result["stepIds"])


class RoutineStepView(Base):
    """PATCH ``{frequency?, days?, customLabel?, notes?, paused?, applyToBoth?}``; DELETE keeps past check-ins."""

    def patch(self, request, routine_id, step_id):
        patch, errors = rt.clean_patch(request.data if isinstance(request.data, dict) else {})
        if errors:
            return validation_failed(errors)
        with self.edit() as box:
            data = box.slice("routine")
            step = _step_or_404(_routine_or_404(data, routine_id), step_id)
            if {**step, **patch}["frequency"] == "specific-days" and not {**step, **patch}["days"]:
                raise ApiError("Choose at least one day.", code="invalid", errors={"days": "Choose at least one day."})
            box.data["routine"] = rt.update_step(data, routine_id, step_id, patch, request.data.get("applyToBoth") is True)
        return _reply(box, "routine")

    def delete(self, request, routine_id, step_id):
        with self.edit() as box:
            data = box.slice("routine")
            _step_or_404(_routine_or_404(data, routine_id), step_id)
            box.data["routine"] = rt.remove_step(data, routine_id, step_id)
        return _reply(box, "routine")


class RoutineStepMoveView(Base):
    def post(self, request, routine_id, step_id):
        delta = request.data.get("delta")
        if delta not in (-1, 1):
            raise ApiError("delta must be -1 (up) or 1 (down).", code="invalid", errors={"delta": "Use -1 or 1."})
        with self.edit() as box:
            data = box.slice("routine")
            _step_or_404(_routine_or_404(data, routine_id), step_id)
            box.data["routine"] = rt.move_step(data, routine_id, step_id, delta)
        return _reply(box, "routine")


class CheckInView(Base):
    """POST ``{"stepId", "localDate"}`` toggles a check-in for that local day."""

    def post(self, request, routine_id):
        local = _local_date(request.data.get("localDate"))
        with self.edit() as box:
            data = box.slice("routine")
            step = _step_or_404(_routine_or_404(data, routine_id), text(request.data, "stepId"))
            box.data["routine"] = rt.toggle_check_in(data, routine_id, step, local)
        checked = any(c["routineId"] == routine_id and c["stepId"] == step["id"] and c["localDate"] == local
                      for c in box.envelope["data"]["routine"]["checkins"])
        return _reply(box, "routine", checked=checked)


class TodayView(Base):
    """``?date=YYYY-MM-DD`` (the browser's local day): due and flexible steps, and what's checked."""

    def get(self, request, routine_id):
        day = _local_date(request.query_params.get("date"), "date")
        data = store.read_slice(request.user, "routine")
        _routine_or_404(data, routine_id)
        view = rt.today_view(data, routine_id, day)
        for step in view["due"] + view["flexible"]:
            step["schedule"] = rt.schedule_label(step)
        return Response({"date": day, **view})


class ProgressView(Base):
    """``?today=YYYY-MM-DD``: recorded check-ins for the last seven local days."""

    def get(self, request, routine_id):
        today = _local_date(request.query_params.get("today"), "today")
        data = store.read_slice(request.user, "routine")
        _routine_or_404(data, routine_id)
        return Response({"days": rt.progress_for(data, routine_id, today)})


class RemindersView(Base):
    """PUT ``{"enabled", "morning": "HH:MM", "evening": "HH:MM"}`` — preferences only; nothing is sent."""

    def put(self, request):
        with self.edit() as box:
            data, errors = rt.set_reminders(box.slice("routine"), request.data.get("enabled"),
                                            request.data.get("morning"), request.data.get("evening"))
            if errors:
                raise ApiError("Please check the reminder times.", code="invalid", errors=errors)
            box.data["routine"] = data
        return _reply(box, "routine")


# ---------------------------------------------------------------- recent comparisons and profile

class RecentComparisonsView(Base):
    def get(self, request):
        known = catalog.product_ids()
        recent = store.read_slice(request.user, "recentComparisons")
        # Entries for products no longer in the catalog are hidden, as on the compare page.
        return Response({"recentComparisons": [r for r in recent if r["firstId"] in known and r["secondId"] in known]})

    def post(self, request):
        first, second = _known_product(request.data.get("firstId")), _known_product(request.data.get("secondId"))
        if first == second:
            raise ApiError("Choose two different products.", code="same_product")
        with self.edit() as box:
            recent = box.slice("recentComparisons")
            box.data["recentComparisons"] = comparisons.record_comparison(recent, first, second, now_iso())
        return _reply(box, "recentComparisons")


class BeautyProfileView(Base):
    """GET/PUT ``{"skinType"?, "concerns", "avoid", "interests"}``. Unknown choices are dropped, as in the app."""

    def get(self, request):
        return Response({"beautyProfile": store.read_slice(request.user, "beautyProfile")})

    def put(self, request):
        if not isinstance(request.data, dict):
            raise ApiError("Send the profile as an object.", code="invalid")
        with self.edit() as box:
            box.data["beautyProfile"] = {k: request.data[k] for k in ("skinType", "concerns", "avoid", "interests") if k in request.data}
        return _reply(box, "beautyProfile")
