from django.contrib import admin, messages
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin

from .forms import UserChangeForm, UserCreationForm
from .models import PasswordResetCode, User


@admin.register(User)
class UserAdmin(BaseUserAdmin):
    form = UserChangeForm
    add_form = UserCreationForm
    ordering = ["-date_joined"]
    list_display = ["email", "name", "plan", "is_staff", "is_active", "date_joined"]
    actions = ["give_premium", "remove_premium"]
    search_fields = ["email", "name"]
    list_filter = ["is_staff", "is_active", "is_superuser"]
    fieldsets = (
        (None, {"fields": ("email", "password")}),
        ("Profile", {"fields": ("name",)}),
        ("Permissions", {"fields": ("is_active", "is_staff", "is_superuser", "groups", "user_permissions")}),
        ("Dates", {"fields": ("last_login", "date_joined")}),
    )
    add_fieldsets = ((None, {"classes": ("wide",), "fields": ("email", "name", "password1", "password2")}),)

    @admin.display(description="Plan")
    def plan(self, obj):
        from billing.plans import is_premium

        return "Premium" if is_premium(obj) else "Free"

    def _set_comp(self, request, queryset, value: bool):
        from billing.models import Subscription

        for user in queryset:
            row, _ = Subscription.objects.get_or_create(user=user)
            row.comp_premium = value
            row.save(update_fields=["comp_premium", "updated_at"])
        self.message_user(request, f"{'Gave' if value else 'Removed'} complimentary Premium for {queryset.count()} account(s).",
                          messages.SUCCESS)

    @admin.action(description="Give complimentary Premium")
    def give_premium(self, request, queryset):
        self._set_comp(request, queryset, True)

    @admin.action(description="Remove complimentary Premium")
    def remove_premium(self, request, queryset):
        self._set_comp(request, queryset, False)


@admin.register(PasswordResetCode)
class PasswordResetCodeAdmin(admin.ModelAdmin):
    list_display = ["user", "created_at", "expires_at", "attempts", "used_at"]
    readonly_fields = ["user", "code_hash", "created_at", "expires_at", "attempts", "used_at"]
