"""The /admin workspace API. Roles (Owner, Catalog manager, Content manager, Viewer) are enforced here."""

import uuid
from datetime import timezone as dt_timezone

from django.conf import settings
from django.db import transaction
from rest_framework import status
from rest_framework.permissions import BasePermission
from rest_framework.response import Response
from rest_framework.views import APIView

from core.api import ApiError
from domain import admin as rules

from .models import ActivityEntry, AdminRecord, PlatformSettings, StaffMember


def role_of(user) -> str | None:
    if not (user.is_authenticated and user.is_staff):
        return None
    member = StaffMember.objects.filter(user=user).first()
    if member:
        return member.role
    return "owner" if user.is_superuser else None


class IsStaffMember(BasePermission):
    message = "This area is for GlowNomi staff."

    def has_permission(self, request, view):
        return role_of(request.user) is not None


def _log(request, area: str, text_: str) -> ActivityEntry:
    return ActivityEntry.objects.create(user=request.user, who=rules.ROLE_LABELS[role_of(request.user)], area=area, text=text_[:300])


def _activity(entry: ActivityEntry) -> dict:
    at = entry.at.astimezone(dt_timezone.utc)
    return {"id": f"activity-{entry.pk}", "at": at.isoformat(timespec="milliseconds").replace("+00:00", "Z"),
            "who": entry.who, "area": entry.area, "text": entry.text}


def _record(row: AdminRecord) -> dict:
    return {"id": row.key, "values": row.values}


def _settings(row: PlatformSettings) -> dict:
    return {"siteName": row.site_name, "supportEmail": row.support_email, "announcement": row.announcement,
            "maintenance": row.maintenance}


def integrations() -> list[dict]:
    from finder.services.orchestrator import ai_status

    s = settings
    connected = {
        "retail-feed": bool(s.EBAY_CLIENT_ID or s.SHOPIFY_STORES or s.ALIEXPRESS_APP_KEY or s.AMAZON_CREDENTIAL_ID or s.APIFY_TOKEN),
        "affiliates": bool(s.AMAZON_PARTNER_TAG or s.EBAY_CAMPAIGN_ID or s.ALIEXPRESS_TRACKING_ID),
        "payments": bool(s.STRIPE_SECRET_KEY and (s.STRIPE_PRICE_MONTHLY or s.STRIPE_PRICE_YEARLY)),
        "email": "console" not in s.EMAIL_BACKEND and "locmem" not in s.EMAIL_BACKEND,
        "video": bool(s.YOUTUBE_API_KEY),
        "ai-search": ai_status()["available"],
    }
    names = {"retail-feed": ("Retailer product feed", "Product data from stores"),
             "affiliates": ("Affiliate links", "Links to retailers"), "payments": ("Payments", "Premium checkout"),
             "email": ("Email delivery", "Account and reminder emails"), "video": ("Video discovery", "Related videos"),
             "ai-search": ("AI search", "Smarter Finder answers")}
    return [{"id": k, "name": names[k][0], "purpose": names[k][1], "connected": v} for k, v in connected.items()]


class StateView(APIView):
    """Everything the workspace shows, in the frontend's ``AdminState`` shape (plus module specs and integrations)."""

    permission_classes = [IsStaffMember]

    def get(self, request):
        role = role_of(request.user)
        records = {m: [] for m in rules.RECORD_MODULES}
        for row in AdminRecord.objects.all():
            records.setdefault(row.module, []).append(_record(row))
        return Response({
            "role": role,
            "roleLabel": rules.ROLE_LABELS[role],
            "records": records,
            "settings": _settings(PlatformSettings.load()),
            "activity": [_activity(e) for e in ActivityEntry.objects.all()[:200]],
            "modules": {k: {**v, "canEdit": rules.can_edit(role, v["editors"])} for k, v in rules.RECORD_MODULES.items()},
            "canEditSettings": rules.can_edit(role, rules.SETTINGS_EDITORS),
            "integrations": integrations(),
        })


def _module(module_id: str) -> dict:
    if module_id not in rules.RECORD_MODULES:
        raise ApiError("Unknown admin section.", code="not_found", status=404)
    return rules.RECORD_MODULES[module_id]


def _require_editor(request, spec: dict):
    role = role_of(request.user)
    if not rules.can_edit(role, spec["editors"]):
        raise ApiError(f"The {rules.ROLE_LABELS[role]} role can’t change {spec['title'].lower()}.", code="forbidden",
                       status=403, errors={"form": f"The {rules.ROLE_LABELS[role]} role can’t change {spec['title'].lower()}."})


def _values(request) -> dict:
    values = request.data.get("values") if isinstance(request.data, dict) else None
    if not isinstance(values, dict):
        raise ApiError("Send the record as {values: {...}}.", code="invalid")
    return values


class RecordsView(APIView):
    permission_classes = [IsStaffMember]

    def get(self, request, module):
        _module(module)
        return Response({"records": [_record(r) for r in AdminRecord.objects.filter(module=module)]})

    @transaction.atomic
    def post(self, request, module):
        spec = _module(module)
        _require_editor(request, spec)
        if not spec["canCreate"]:
            raise ApiError(f"New {spec['singular']}s can’t be added here.", code="forbidden", status=403)
        values = _values(request)
        existing = [_record(r) for r in AdminRecord.objects.select_for_update().filter(module=module)]
        errors = rules.record_errors(module, values, existing)
        if errors:
            raise ApiError("Please check the highlighted fields.", code="invalid", errors=errors)
        clean = rules.clean_values(module, values)
        row = AdminRecord.objects.create(module=module, key=f"{module}-{uuid.uuid4().hex[:8]}", values=clean,
                                         position=len(existing))
        entry = _log(request, spec["title"], f"Added {spec['singular']} “{rules.record_title(module, clean)}”")
        return Response({"record": _record(row), "activity": _activity(entry)}, status=status.HTTP_201_CREATED)


class RecordView(APIView):
    permission_classes = [IsStaffMember]

    @transaction.atomic
    def patch(self, request, module, key):
        spec = _module(module)
        _require_editor(request, spec)
        row = AdminRecord.objects.select_for_update().filter(module=module, key=key).first()
        if not row:
            raise ApiError(f"That {spec['singular']} doesn’t exist.", code="not_found", status=404)
        values = {**row.values, **_values(request)}
        existing = [_record(r) for r in AdminRecord.objects.filter(module=module)]
        errors = rules.record_errors(module, values, existing, editing_id=key)
        if errors:
            raise ApiError("Please check the highlighted fields.", code="invalid", errors=errors)
        row.values = rules.clean_values(module, values)
        row.save(update_fields=["values", "updated_at"])
        entry = _log(request, spec["title"], f"Edited {spec['singular']} “{rules.record_title(module, row.values)}”")
        return Response({"record": _record(row), "activity": _activity(entry)})


class SettingsView(APIView):
    permission_classes = [IsStaffMember]

    def get(self, request):
        return Response(_settings(PlatformSettings.load()))

    def put(self, request):
        role = role_of(request.user)
        if not rules.can_edit(role, rules.SETTINGS_EDITORS):
            raise ApiError(f"The {rules.ROLE_LABELS[role]} role can’t change settings.", code="forbidden", status=403)
        data = request.data if isinstance(request.data, dict) else {}
        errors = rules.settings_errors(data)
        if errors:
            raise ApiError("Please check the highlighted fields.", code="invalid", errors=errors)
        row = PlatformSettings.load()
        row.site_name, row.support_email = str(data["siteName"]).strip(), str(data["supportEmail"]).strip()
        row.announcement, row.maintenance = str(data.get("announcement") or "").strip(), data["maintenance"]
        row.save()
        entry = _log(request, "Settings", "Updated platform settings")
        return Response({"settings": _settings(row), "activity": _activity(entry)})


class ActivityView(APIView):
    permission_classes = [IsStaffMember]

    def get(self, request):
        return Response({"activity": [_activity(e) for e in ActivityEntry.objects.all()[:500]]})


class PublicSiteView(APIView):
    """Announcement and maintenance flag for the public site (no sign-in needed)."""

    def get(self, request):
        row = PlatformSettings.load()
        return Response({"siteName": row.site_name, "announcement": row.announcement, "maintenance": row.maintenance == "On"})
