from django.contrib import admin

from .models import (BeautyProfile, CheckIn, RecentComparison, Routine, RoutineSettings, RoutineStep, SavedDataState, Shelf,
                     ShelfItem)


class ShelfItemInline(admin.TabularInline):
    model = ShelfItem
    extra = 0


@admin.register(Shelf)
class ShelfAdmin(admin.ModelAdmin):
    list_display = ["name", "user", "kind", "position"]
    list_filter = ["kind"]
    search_fields = ["name", "user__email"]
    inlines = [ShelfItemInline]


class RoutineStepInline(admin.TabularInline):
    model = RoutineStep
    extra = 0


@admin.register(Routine)
class RoutineAdmin(admin.ModelAdmin):
    list_display = ["name", "user", "is_main", "created_at"]
    search_fields = ["name", "user__email"]
    inlines = [RoutineStepInline]


@admin.register(CheckIn)
class CheckInAdmin(admin.ModelAdmin):
    list_display = ["user", "routine_key", "step_key", "local_date", "kind"]
    search_fields = ["user__email"]


@admin.register(SavedDataState)
class SavedDataStateAdmin(admin.ModelAdmin):
    list_display = ["user", "revision", "slices", "updated_at"]
    readonly_fields = ["revision", "slices", "extra", "updated_at"]


admin.site.register(RoutineSettings, list_display=["user", "selected_key", "reminders_enabled", "morning", "evening"])
admin.site.register(RecentComparison, list_display=["user", "first_ref", "second_ref", "viewed_at"])
admin.site.register(BeautyProfile, list_display=["user", "skin_type", "updated_at"])
