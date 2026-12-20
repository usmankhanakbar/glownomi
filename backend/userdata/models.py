"""Per-account copies of what the Next.js app keeps in ``glownomi:saved-data``.

Each slice of the browser envelope maps to tables here, so the data is queryable and visible in Django admin.
Client ids (shelf, routine and step ids) and product ids are stored as the strings the app created: a product
removed from the catalog leaves its entries in place, and the app shows its "unavailable product" fallback.
"""

from django.conf import settings
from django.db import models

USER = settings.AUTH_USER_MODEL


class SavedDataState(models.Model):
    user = models.OneToOneField(USER, on_delete=models.CASCADE, primary_key=True, related_name="saved_data_state")
    revision = models.PositiveIntegerField(default=0, help_text="Goes up on every save; clients send it back to detect conflicts.")
    slices = models.JSONField(default=list, blank=True, help_text="Which known slices have been saved.")
    extra = models.JSONField(default=dict, blank=True, help_text="Slices from newer app versions, kept as they are.")
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"Saved data for {self.user} (revision {self.revision})"


class Shelf(models.Model):
    KINDS = [("default", "Default"), ("custom", "Custom")]

    user = models.ForeignKey(USER, on_delete=models.CASCADE, related_name="shelves")
    key = models.CharField("shelf id", max_length=120)
    name = models.CharField(max_length=80)
    description = models.CharField(max_length=240, blank=True)
    kind = models.CharField(max_length=10, choices=KINDS)
    position = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["user", "position"]
        verbose_name_plural = "shelves"
        constraints = [models.UniqueConstraint(fields=["user", "key"], name="uniq_shelf_key")]

    def __str__(self):
        return f"{self.name} ({self.user})"


class ShelfItem(models.Model):
    STATUSES = [("unopened", "Unopened"), ("in-use", "In use"), ("empty", "Empty")]

    shelf = models.ForeignKey(Shelf, on_delete=models.CASCADE, related_name="items")
    product_ref = models.CharField("product id", max_length=120)
    status = models.CharField(max_length=10, choices=STATUSES, default="unopened")
    added_at = models.CharField(max_length=40, help_text="ISO time from the browser.")
    position = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["shelf", "position"]
        constraints = [models.UniqueConstraint(fields=["shelf", "product_ref"], name="uniq_shelf_product")]


class Routine(models.Model):
    user = models.ForeignKey(USER, on_delete=models.CASCADE, related_name="routines")
    key = models.CharField("routine id", max_length=120)
    name = models.CharField(max_length=80)
    description = models.TextField(blank=True)
    is_main = models.BooleanField(default=False)
    created_at = models.CharField(max_length=40, help_text="ISO time from the browser; decides which routine is promoted.")
    position = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["user", "position"]
        constraints = [models.UniqueConstraint(fields=["user", "key"], name="uniq_routine_key")]

    def __str__(self):
        return f"{self.name} ({self.user})"


class RoutineStep(models.Model):
    PERIODS = [("AM", "Morning"), ("PM", "Evening")]
    FREQUENCIES = [("daily", "Every day"), ("alternate-days", "Every other day"), ("specific-days", "Specific days"),
                   ("as-needed", "As needed"), ("custom", "Custom")]

    routine = models.ForeignKey(Routine, on_delete=models.CASCADE, related_name="steps")
    key = models.CharField("step id", max_length=120, db_index=True)
    product_ref = models.CharField("product id", max_length=120)
    period = models.CharField(max_length=2, choices=PERIODS)
    order = models.FloatField(default=0)
    frequency = models.CharField(max_length=20, choices=FREQUENCIES, default="daily")
    days = models.JSONField(default=list, blank=True, help_text="Weekdays, Sunday = 0.")
    custom_label = models.CharField(max_length=60, blank=True)
    notes = models.TextField(blank=True)
    paused = models.BooleanField(default=False)
    created_on = models.CharField(max_length=10, help_text="Local date the step was added (anchors “every other day”).")
    pair_key = models.CharField("pair id", max_length=120, blank=True)
    position = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["routine", "position"]


class CheckIn(models.Model):
    KINDS = [("scheduled", "Scheduled"), ("flexible", "Flexible")]

    user = models.ForeignKey(USER, on_delete=models.CASCADE, related_name="checkins")
    routine_key = models.CharField("routine id", max_length=120)
    step_key = models.CharField("step id", max_length=120)
    local_date = models.CharField(max_length=10)
    kind = models.CharField(max_length=10, choices=KINDS)
    position = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["user", "position"]
        indexes = [models.Index(fields=["user", "routine_key", "local_date"], name="checkin_lookup")]
        verbose_name = "check-in"


class RoutineSettings(models.Model):
    user = models.OneToOneField(USER, on_delete=models.CASCADE, primary_key=True, related_name="routine_settings")
    selected_key = models.CharField("selected routine id", max_length=120, default="main")
    reminders_enabled = models.BooleanField(default=False)
    morning = models.CharField(max_length=5, default="08:00")
    evening = models.CharField(max_length=5, default="21:00")

    class Meta:
        verbose_name_plural = "routine settings"


class RecentComparison(models.Model):
    user = models.ForeignKey(USER, on_delete=models.CASCADE, related_name="recent_comparisons")
    first_ref = models.CharField(max_length=120)
    second_ref = models.CharField(max_length=120)
    viewed_at = models.CharField(max_length=40)
    position = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["user", "position"]


class BeautyProfile(models.Model):
    user = models.OneToOneField(USER, on_delete=models.CASCADE, primary_key=True, related_name="beauty_profile")
    skin_type = models.CharField(max_length=20, blank=True)
    concerns = models.JSONField(default=list, blank=True)
    avoid = models.JSONField(default=list, blank=True, help_text="Ingredient ids to look out for.")
    interests = models.JSONField(default=list, blank=True)
    updated_at = models.DateTimeField(auto_now=True)
