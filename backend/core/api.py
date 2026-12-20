"""Shared API helpers: one error shape for every endpoint.

Errors always look like ``{"message": str, "code": str, "errors": {field: message}}`` — ``errors`` uses the same
``Errors<K>`` shape the frontend forms render, one message per field.
"""

import logging

from django.conf import settings

from django.core.exceptions import PermissionDenied as DjangoPermissionDenied
from django.http import Http404
from rest_framework import exceptions, status
from rest_framework.response import Response
from rest_framework.views import exception_handler as drf_exception_handler

logger = logging.getLogger(__name__)


class ApiError(exceptions.APIException):
    """Raise anywhere in a view: ``raise ApiError("Message", code="x", status=409, errors={...})``."""

    def __init__(self, message: str, *, code: str = "error", status: int = 400, errors: dict | None = None, extra: dict | None = None):
        super().__init__(message, code)
        self.status_code = status
        self.code = code
        self.errors = errors or {}
        self.extra = extra or {}


def error_response(message: str, *, code: str = "error", status_code: int = 400, errors: dict | None = None, **extra) -> Response:
    return Response({"message": message, "code": code, "errors": errors or {}, **extra}, status=status_code)


def validation_failed(errors: dict, message: str = "Please check the highlighted fields.") -> Response:
    return error_response(message, code="invalid", status_code=status.HTTP_400_BAD_REQUEST, errors=errors)


def _first_message(detail):
    if isinstance(detail, list):
        return _first_message(detail[0]) if detail else ""
    if isinstance(detail, dict):
        return _first_message(next(iter(detail.values()))) if detail else ""
    return str(detail)


def exception_handler(exc, context):
    if isinstance(exc, ApiError):
        return error_response(str(exc.detail), code=exc.code, status_code=exc.status_code, errors=exc.errors, **exc.extra)
    if isinstance(exc, Http404):
        exc = exceptions.NotFound()
    elif isinstance(exc, DjangoPermissionDenied):
        exc = exceptions.PermissionDenied()

    response = drf_exception_handler(exc, context)
    if response is None:
        # Anything unexpected (a database error, a bug) still answers JSON, so the app can show what happened
        # instead of a generic failure. The details are shown only in development (DEBUG).
        logger.exception("Unhandled error in %s", context.get("view").__class__.__name__ if context.get("view") else "API")
        if settings.DEBUG:
            message = f"Server error: {type(exc).__name__}: {exc}"
            if any(m in str(exc) for m in ("no such column", "has no column named", "no such table", "does not exist")):
                message += " — the database is behind the code. Run: python manage.py migrate"
        else:
            message = "Something went wrong on our side. Please try again in a moment."
        return error_response(message, code="server_error", status_code=500)
    code = getattr(exc, "default_code", "error")
    if isinstance(exc, exceptions.ValidationError):
        detail = exc.detail if isinstance(exc.detail, dict) else {"form": exc.detail}
        errors = {key: _first_message(value) for key, value in detail.items()}
        return error_response("Please check the highlighted fields.", code="invalid", status_code=400, errors=errors)
    if isinstance(exc, exceptions.NotAuthenticated):
        return error_response("Sign in to continue.", code="login_required", status_code=401)
    if isinstance(exc, exceptions.Throttled):
        wait = int(exc.wait or 0)
        return error_response(f"Too many tries. Please wait {max(wait, 1)} seconds and try again.", code="throttled",
                              status_code=429, retryAfter=wait)
    return error_response(_first_message(response.data.get("detail", response.data)), code=code,
                          status_code=response.status_code)


def text(data, key: str, default: str = "") -> str:
    """A request field as a string, whatever the parser produced."""
    value = data.get(key, default) if hasattr(data, "get") else default
    return value if isinstance(value, str) else default if value is None else str(value)
