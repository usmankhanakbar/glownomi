from django.contrib import admin

from .models import ContactMessage


@admin.register(ContactMessage)
class ContactMessageAdmin(admin.ModelAdmin):
    list_display = ["created_at", "topic", "name", "email", "handled"]
    list_filter = ["topic", "handled"]
    list_editable = ["handled"]
    search_fields = ["name", "email", "message"]
    readonly_fields = ["name", "email", "topic", "message", "user", "created_at"]
