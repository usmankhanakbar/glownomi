"""AI analyses requested from the Finder ("Question analysis", "Relevant videos", "Natural care ideas" tabs)."""

import uuid

from django.conf import settings
from django.db import models


class Analysis(models.Model):
    STATUSES = [("pending", "Waiting"), ("running", "Running"), ("complete", "Complete"), ("failed", "Failed")]

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="analyses")
    thread = models.ForeignKey("self", on_delete=models.CASCADE, null=True, blank=True, related_name="follow_ups",
                               help_text="The first analysis of the conversation; empty for that first one.")
    query = models.TextField(help_text="The question, or the follow-up message for a follow-up.")
    concerns = models.JSONField(default=list, blank=True, help_text="Catalog concern ids.")
    extra_concerns = models.JSONField(default=list, blank=True, help_text="Concern labels no catalog product is tagged with.")
    skin_types = models.JSONField(default=list, blank=True)
    context = models.JSONField(default=dict, blank=True, help_text="bodyArea, duration, gender, ageRange (all optional).")
    status = models.CharField(max_length=10, choices=STATUSES, default="pending", db_index=True)
    error = models.TextField(blank=True)
    provider = models.CharField(max_length=40, blank=True)
    photos_analyzed = models.PositiveSmallIntegerField(default=0)
    result = models.JSONField(default=dict, blank=True, help_text="Normalised AI answer.")
    catalog_matches = models.JSONField(default=list, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    completed_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]
        verbose_name_plural = "analyses"

    def __str__(self):
        return f"{self.user} · {self.query[:50]}"

    @property
    def root(self) -> "Analysis":
        return self.thread or self

    def earlier_turns(self) -> list["Analysis"]:
        """Finished turns of this conversation before this one, oldest first."""
        root = self.root
        if root.pk == self.pk:
            return []
        turns = [root] + list(root.follow_ups.filter(created_at__lt=self.created_at).order_by("created_at"))
        return [t for t in turns if t.status == "complete"]

    def photo_source(self) -> list:
        """Photos for the AI: a follow-up reuses the conversation's photos while they're still kept."""
        own = list(self.photos.all())
        return own if own or self.root.pk == self.pk else list(self.root.photos.all())

    def context_text(self, key: str) -> str:
        value = (self.context or {}).get(key, "")
        return "" if value == "Prefer not to say" else value


class AnalysisPhoto(models.Model):
    analysis = models.ForeignKey(Analysis, on_delete=models.CASCADE, related_name="photos")
    image = models.ImageField(upload_to="finder/%Y/%m/")
    label = models.CharField(max_length=10, default="Other")
    order = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ["order", "id"]


class RetailerOffer(models.Model):
    analysis = models.ForeignKey(Analysis, on_delete=models.CASCADE, related_name="offers")
    source = models.CharField(max_length=20)
    title = models.CharField(max_length=500)
    url = models.URLField(max_length=1000)
    image_url = models.URLField(max_length=1000, blank=True)
    images = models.JSONField(default=list, blank=True)
    price_usd = models.DecimalField(max_digits=10, decimal_places=2, null=True, blank=True)
    rating = models.FloatField(null=True, blank=True)
    rating_text = models.CharField(max_length=120, blank=True)

    class Meta:
        ordering = [models.F("price_usd").asc(nulls_last=True), "id"]
        constraints = [models.UniqueConstraint(fields=["analysis", "url"], name="uniq_offer_per_analysis")]


class Video(models.Model):
    analysis = models.ForeignKey(Analysis, on_delete=models.CASCADE, related_name="videos")
    title = models.CharField(max_length=500)
    url = models.URLField(max_length=1000)
    thumbnail_url = models.URLField(max_length=1000, blank=True)
    channel = models.CharField(max_length=200, blank=True)

    class Meta:
        ordering = ["id"]
        constraints = [models.UniqueConstraint(fields=["analysis", "url"], name="uniq_video_per_analysis")]
