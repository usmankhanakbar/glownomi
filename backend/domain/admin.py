"""Admin workspace rules: port of ``frontend/src/features/admin/admin-data.ts``.

The frontend enforced roles only in the browser ("preview"). The API checks the same rules on the server, using
the signed-in staff member's real role instead of the preview selector.
"""

from __future__ import annotations

from .validation import EMAIL_ERROR, is_email

ROLES = (
    ("owner", "Owner", "Can change everything."),
    ("catalog", "Catalog manager", "Can change the catalog and the import review."),
    ("content", "Content manager", "Can change content."),
    ("viewer", "Viewer", "Can look but not change anything."),
)
ROLE_IDS = tuple(r[0] for r in ROLES)
ROLE_LABELS = {r[0]: r[1] for r in ROLES}

CATEGORIES = ("Cleanser", "Toner", "Serum", "Moisturizer", "Sunscreen", "Mask")


def _name(unique=True):
    return {"key": "name", "label": "Name", "kind": "text", "required": True, "unique": unique}


def _status(options):
    return {"key": "status", "label": "Status", "kind": "select", "options": list(options), "required": True}


_EMAIL = {"key": "email", "label": "Email", "kind": "email", "required": True, "unique": True}

RECORD_MODULES: dict[str, dict] = {
    "products": {"title": "Products", "singular": "product", "editors": ["owner", "catalog"], "canCreate": True, "filter": "status",
                 "fields": [_name(), {"key": "brand", "label": "Brand", "kind": "text", "required": True},
                            {"key": "category", "label": "Category", "kind": "select", "options": list(CATEGORIES), "required": True},
                            _status(["Draft", "Needs review", "Published"])]},
    "brands": {"title": "Brands", "singular": "brand", "editors": ["owner", "catalog"], "canCreate": True, "filter": "status",
               "fields": [_name(), _status(["Active", "Paused"])]},
    "categories": {"title": "Categories", "singular": "category", "editors": ["owner", "catalog"], "canCreate": True,
                   "fields": [_name(), {"key": "description", "label": "Description", "kind": "textarea"}]},
    "ingredients": {"title": "Ingredients", "singular": "ingredient", "editors": ["owner", "catalog"], "canCreate": True,
                    "fields": [_name(), {"key": "role", "label": "Example role", "kind": "text"}]},
    "imports": {"title": "Import review", "singular": "import row", "editors": ["owner", "catalog"], "canCreate": False, "filter": "status",
                "fields": [{"key": "product", "label": "Product", "kind": "text", "required": True},
                           {"key": "source", "label": "Source file", "kind": "text", "required": True},
                           {"key": "issue", "label": "Issue", "kind": "text"}, _status(["Pending", "Approved", "Rejected"])]},
    "customers": {"title": "Customers", "singular": "customer", "editors": ["owner"], "canCreate": True, "filter": "status",
                  "fields": [_name(False), _EMAIL,
                             {"key": "plan", "label": "Plan", "kind": "select", "options": ["Free", "Premium (preview)"], "required": True},
                             _status(["Active", "Suspended"])]},
    "content": {"title": "Content", "singular": "content item", "editors": ["owner", "content"], "canCreate": True, "filter": "status",
                "fields": [{"key": "title", "label": "Title", "kind": "text", "required": True, "unique": True},
                           {"key": "type", "label": "Type", "kind": "select", "options": ["Article", "Guide", "Video note"], "required": True},
                           _status(["Draft", "In review", "Published"]), {"key": "author", "label": "Author", "kind": "text"}]},
    "plans": {"title": "Membership plans", "singular": "plan", "editors": ["owner"], "canCreate": True,
              "fields": [_name(), {"key": "price", "label": "Price", "kind": "text", "required": True},
                         _status(["Active", "Draft"]), {"key": "description", "label": "Description", "kind": "textarea"}]},
    "team": {"title": "Team", "singular": "team member", "editors": ["owner"], "canCreate": True, "filter": "role",
             "fields": [_name(False), _EMAIL,
                        {"key": "role", "label": "Role", "kind": "select", "options": [r[1] for r in ROLES], "required": True},
                        _status(["Invited", "Active"])]},
}
SETTINGS_EDITORS = ("owner",)
MAX_VALUE = 2000


def can_edit(role: str, editors) -> bool:
    return role in editors


def record_errors(module_id: str, values: dict, existing: list[dict], editing_id: str | None = None) -> dict:
    """``existing`` is a list of ``{"id", "values"}`` records in the same module."""
    spec = RECORD_MODULES[module_id]
    errors = {}
    for field in spec["fields"]:
        value = str(values.get(field["key"]) or "").strip()
        label = field["label"].lower()
        if field.get("required") and not value:
            errors[field["key"]] = f"Choose {label}." if field["kind"] == "select" else f"Enter {label}."
        elif len(value) > MAX_VALUE:
            errors[field["key"]] = f"Use {MAX_VALUE:,} characters or fewer."
        elif field["kind"] == "email" and value and not is_email(value):
            errors[field["key"]] = EMAIL_ERROR
        elif field.get("options") and value and value not in field["options"]:
            errors[field["key"]] = "Choose one of the listed options."
        elif field.get("unique") and any(
            r["id"] != editing_id and str(r["values"].get(field["key"]) or "").strip().lower() == value.lower() for r in existing
        ):
            errors[field["key"]] = f"Another {spec['singular']} already uses this {label}."
    return errors


def clean_values(module_id: str, values: dict) -> dict:
    return {f["key"]: str(values.get(f["key"]) or "").strip() for f in RECORD_MODULES[module_id]["fields"]}


def record_title(module_id: str, values: dict) -> str:
    return values.get(RECORD_MODULES[module_id]["fields"][0]["key"], "")


def settings_errors(settings: dict) -> dict:
    errors = {}
    if not str(settings.get("siteName") or "").strip():
        errors["siteName"] = "Enter a site name."
    if not is_email(str(settings.get("supportEmail") or "")):
        errors["supportEmail"] = EMAIL_ERROR
    if len(str(settings.get("announcement") or "")) > 140:
        errors["announcement"] = "Keep the announcement to 140 characters."
    if settings.get("maintenance") not in ("Off", "On"):
        errors["maintenance"] = "Choose on or off."
    return errors
