"""Data behind the Next.js /admin workspace (Catalog, Customers, Content, Memberships, Team, Settings, Activity).

These are workspace records with the shapes and rules of ``frontend/src/features/admin/admin-data.ts``. The
customer-facing catalog itself is edited in Django admin (catalog app); the workspace's "Products" list is the
editorial/import pipeline in front of it.
"""

from django.conf import settings
from django.db import models

from domain.admin import RECORD_MODULES, ROLES


class StaffMember(models.Model):
    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="staff_member")
    role = models.CharField(max_length=10, choices=[(r[0], r[1]) for r in ROLES], default="viewer")

    def __str__(self):
        return f"{self.user} ({self.get_role_display()})"


class AdminRecord(models.Model):
    module = models.CharField(max_length=20, choices=[(k, v["title"]) for k, v in RECORD_MODULES.items()], db_index=True)
    key = models.CharField("record id", max_length=60, unique=True)
    values = models.JSONField(default=dict)
    position = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["module", "position", "id"]

    def __str__(self):
        first = RECORD_MODULES[self.module]["fields"][0]["key"]
        return f"{self.get_module_display()}: {self.values.get(first, self.key)}"


class PlatformSettings(models.Model):
    """A single row (pk=1)."""

    site_name = models.CharField(max_length=120, default="GlowNomi")
    support_email = models.EmailField(default="support@example.com")
    announcement = models.CharField(max_length=140, blank=True)
    maintenance = models.CharField(max_length=3, choices=[("Off", "Off"), ("On", "On")], default="Off")
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = verbose_name_plural = "platform settings"

    @classmethod
    def load(cls):
        return cls.objects.get_or_create(pk=1)[0]


class ActivityEntry(models.Model):
    at = models.DateTimeField(auto_now_add=True, db_index=True)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True)
    who = models.CharField(max_length=60, help_text="Role label at the time.")
    area = models.CharField(max_length=60)
    text = models.CharField(max_length=300)

    class Meta:
        ordering = ["-at", "-id"]
        verbose_name_plural = "activity"
