from rest_framework.permissions import BasePermission


class SignedIn(BasePermission):
    """Like IsAuthenticated, but named for what the frontend says: "Sign in to continue"."""

    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated)
