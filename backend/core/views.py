from django.conf import settings
from django.db import connection
from django.middleware.csrf import get_token
from django.utils import timezone
from django.views.decorators.csrf import ensure_csrf_cookie
from django.utils.decorators import method_decorator
from rest_framework.response import Response
from rest_framework.views import APIView


class HealthView(APIView):
    authentication_classes = []

    def get(self, request):
        try:
            connection.ensure_connection()
            db = "ok"
        except Exception:  # pragma: no cover - reported, not raised
            db = "unavailable"
        return Response({"status": "ok" if db == "ok" else "degraded", "database": db, "time": timezone.now().isoformat()})


@method_decorator(ensure_csrf_cookie, name="dispatch")
class CsrfView(APIView):
    """Sets the ``csrftoken`` cookie. The client calls this once before its first POST."""

    authentication_classes = []

    def get(self, request):
        return Response({"csrfToken": get_token(request)})


class ApiIndexView(APIView):
    authentication_classes = []

    def get(self, request):
        return Response({
            "name": "GlowNomi API",
            "version": 1,
            "frontend": settings.FRONTEND_URL,
            "docs": "See backend/README.md for every endpoint.",
        })
