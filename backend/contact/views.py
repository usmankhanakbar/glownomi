import logging

from django.conf import settings
from django.core.mail import mail_admins
from rest_framework import status
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from core.api import text, validation_failed
from domain.validation import CONTACT_TOPICS, MAX_NAME, MESSAGE_MAX, MESSAGE_MIN, contact_errors

from .models import ContactMessage

logger = logging.getLogger(__name__)


class ContactView(APIView):
    """GET the form's topics and limits; POST ``{"name", "email", "topic", "message"}`` (the frontend's rules)."""

    throttle_scope = "contact"

    def get_throttles(self):
        return [ScopedRateThrottle()] if self.request.method == "POST" else []

    def get(self, request):
        return Response({"topics": list(CONTACT_TOPICS), "message": {"min": MESSAGE_MIN, "max": MESSAGE_MAX}})

    def post(self, request):
        name, email = text(request.data, "name").strip(), text(request.data, "email").strip()
        topic, message = text(request.data, "topic"), text(request.data, "message").strip()
        errors = contact_errors(name, email, topic, message)
        if not errors and len(name) > MAX_NAME:
            errors["name"] = f"Use {MAX_NAME} characters or fewer."
        if errors:
            return validation_failed(errors)
        row = ContactMessage.objects.create(name=name, email=email, topic=topic, message=message,
                                            user=request.user if request.user.is_authenticated else None)
        if settings.ADMINS:
            try:
                mail_admins(f"Contact: {topic}", f"From {name} <{email}>\n\n{message}")
            except Exception:
                logger.exception("Couldn't email contact message %s", row.pk)
        return Response({"received": True, "id": row.pk, "topic": topic}, status=status.HTTP_201_CREATED)
