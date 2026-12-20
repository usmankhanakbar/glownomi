from django.contrib import admin

from .models import Analysis, AnalysisPhoto, RetailerOffer, Video


class PhotoInline(admin.TabularInline):
    model = AnalysisPhoto
    extra = 0


class OfferInline(admin.TabularInline):
    model = RetailerOffer
    extra = 0
    fields = ["source", "title", "price_usd", "url"]


class VideoInline(admin.TabularInline):
    model = Video
    extra = 0


@admin.register(Analysis)
class AnalysisAdmin(admin.ModelAdmin):
    list_display = ["created_at", "user", "status", "provider", "photos_analyzed", "short_query", "thread"]
    list_filter = ["status", "provider"]
    search_fields = ["query", "user__email"]
    readonly_fields = ["id", "created_at", "completed_at", "result", "catalog_matches"]
    inlines = [PhotoInline, OfferInline, VideoInline]

    @admin.display(description="Question")
    def short_query(self, obj):
        return obj.query[:60]
