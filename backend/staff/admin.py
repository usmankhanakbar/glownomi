from django.contrib import admin

from .models import ActivityEntry, AdminRecord, PlatformSettings, StaffMember


@admin.register(StaffMember)
class StaffMemberAdmin(admin.ModelAdmin):
    list_display = ["user", "role"]
    list_filter = ["role"]
    autocomplete_fields = ["user"]


@admin.register(AdminRecord)
class AdminRecordAdmin(admin.ModelAdmin):
    list_display = ["__str__", "module", "key", "updated_at"]
    list_filter = ["module"]


@admin.register(ActivityEntry)
class ActivityEntryAdmin(admin.ModelAdmin):
    list_display = ["at", "who", "area", "text", "user"]
    list_filter = ["area"]
    readonly_fields = ["at", "who", "area", "text", "user"]


admin.site.register(PlatformSettings)
