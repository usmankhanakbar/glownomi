"""Session authentication that checks CSRF on every unsafe request, signed in or not.

DRF's own SessionAuthentication only checks CSRF once a user is signed in, which leaves sign-in and sign-up open to
login CSRF. The Next.js client always sends ``X-CSRFToken`` (from the ``csrftoken`` cookie), so checking every
POST/PUT/PATCH/DELETE costs nothing.
"""

from django.middleware.csrf import CsrfViewMiddleware
from rest_framework import exceptions
from rest_framework.authentication import SessionAuthentication

SAFE_METHODS = ("GET", "HEAD", "OPTIONS", "TRACE")


class _CSRFCheck(CsrfViewMiddleware):
    def _reject(self, request, reason):
        return reason


def enforce_csrf(request) -> None:
    def dummy_get_response(_request):  # pragma: no cover - never called
        return None

    check = _CSRFCheck(dummy_get_response)
    check.process_request(request)
    reason = check.process_view(request, None, (), {})
    if reason:
        raise exceptions.PermissionDenied(f"CSRF failed: {reason}")


class CsrfSessionAuthentication(SessionAuthentication):
    def authenticate(self, request):
        if request.method not in SAFE_METHODS and not getattr(request._request, "_glownomi_csrf_exempt", False):
            enforce_csrf(request._request)
        user = getattr(request._request, "user", None)
        if not user or not user.is_active:
            return None
        return (user, None)

    def authenticate_header(self, request):
        # Makes DRF answer 401 (not 403) for "not signed in", so the client can tell the two apart.
        return 'Session realm="api"'
