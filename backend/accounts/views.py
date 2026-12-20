"""Sign-up, sign-in, password reset and account endpoints for the Next.js forms.

Request and error shapes follow ``frontend/src/lib/validation.ts``: fields are ``name``, ``email``, ``password``,
``confirm`` and ``code``; errors come back as ``{"errors": {field: message}}`` with the frontend's wording.
"""

import logging

from django.conf import settings
from django.contrib.auth import authenticate, login, logout, update_session_auth_hash
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.core.mail import send_mail
from django.db import IntegrityError, transaction
from django.utils import timezone
from rest_framework import status
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from core.api import error_response, text, validation_failed
from core.permissions import SignedIn
from domain import validation as rules

from .models import PasswordResetCode, User

logger = logging.getLogger(__name__)


def user_payload(user) -> dict:
    from billing.plans import is_premium
    from staff.models import StaffMember

    premium = is_premium(user)
    member = StaffMember.objects.filter(user=user).first() if user.is_staff else None
    return {
        "id": user.pk,
        "name": user.name,
        "email": user.email,
        "plan": "premium" if premium else "free",
        "planLabel": "Premium" if premium else "Free",
        "isStaff": user.is_staff,
        "staffRole": member.role if member else ("owner" if user.is_superuser else None),
        "joinedAt": user.date_joined.isoformat(),
    }


def session_payload(request) -> dict:
    user = request.user
    if not user.is_authenticated:
        return {"authenticated": False, "user": None}
    return {"authenticated": True, "user": user_payload(user)}


def _password_errors(password: str, user) -> list[str]:
    try:
        validate_password(password, user)
        return []
    except ValidationError as exc:
        return list(exc.messages)


class AuthThrottled(APIView):
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth"


class SessionView(APIView):
    def get(self, request):
        return Response(session_payload(request))


class SignUpView(AuthThrottled):
    def post(self, request):
        data = request.data
        name, email = text(data, "name").strip(), text(data, "email").strip()
        password, confirm = text(data, "password"), text(data, "confirm")
        errors = rules.sign_up_errors(name, email, password, confirm)
        if "password" not in errors and "confirm" not in errors:
            problems = _password_errors(password, User(email=email, name=name))
            if problems:
                errors["password"] = problems[0]
        if "email" not in errors and User.objects.filter(email__iexact=email).exists():
            errors["email"] = "An account with this email already exists. Sign in instead."
        if errors:
            return validation_failed(errors)
        try:
            with transaction.atomic():
                user = User.objects.create_user(email=email, password=password, name=name)
        except IntegrityError:
            return validation_failed({"email": "An account with this email already exists. Sign in instead."})
        login(request, user, backend="django.contrib.auth.backends.ModelBackend")
        return Response(session_payload(request), status=status.HTTP_201_CREATED)


class SignInView(AuthThrottled):
    def post(self, request):
        email, password = text(request.data, "email").strip(), text(request.data, "password")
        errors = rules.sign_in_errors(email, password)
        if errors:
            return validation_failed(errors)
        user = authenticate(request, username=email, password=password)
        if user is None:
            return error_response("That email and password don’t match an account.", code="bad_credentials",
                                  status_code=400, errors={"password": "That email and password don’t match an account."})
        login(request, user)
        return Response(session_payload(request))


class SignOutView(APIView):
    def post(self, request):
        logout(request)
        return Response({"authenticated": False, "user": None})


class PasswordResetRequestView(APIView):
    """Step 1: email a six-digit code. Always answers the same way, so it can't reveal who has an account."""

    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "reset"

    def post(self, request):
        email = text(request.data, "email").strip()
        if not rules.is_email(email):
            return validation_failed({"email": rules.EMAIL_ERROR})
        user = User.objects.filter(email__iexact=email, is_active=True).first()
        if user:
            code = PasswordResetCode.issue(user)
            minutes = settings.PASSWORD_RESET_CODE_MINUTES
            try:
                send_mail(
                    "Your GlowNomi reset code",
                    f"Your GlowNomi password reset code is {code}.\n\nIt works once and expires in {minutes} minutes. "
                    f"If you didn’t ask for it, you can ignore this email.\n\n{settings.FRONTEND_URL}/forgot-password",
                    None, [user.email],
                )
            except Exception:  # never reveal delivery problems to the requester
                logger.exception("Couldn't send the reset code to user %s", user.pk)
        return Response({"sent": True, "message": "If an account uses that email, we’ve sent it a six-digit code."})


class PasswordResetConfirmView(APIView):
    """Step 2: the code plus a new password (fields ``email``, ``code``, ``password``, ``confirm``)."""

    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth"

    def post(self, request):
        email, code = text(request.data, "email").strip(), text(request.data, "code").strip()
        password, confirm = text(request.data, "password"), text(request.data, "confirm")
        errors = rules.new_password_errors(password, confirm)
        if not rules.is_email(email):
            errors["email"] = rules.EMAIL_ERROR
        if not code.isdigit() or len(code) != 6:
            errors["code"] = "Enter the six-digit code from the email."
        if errors:
            return validation_failed(errors)
        user = User.objects.filter(email__iexact=email, is_active=True).first()
        reset = PasswordResetCode.objects.filter(user=user, used_at__isnull=True).first() if user else None
        if not reset or not reset.verify(code):
            return validation_failed({"code": "That code doesn’t match or has expired. Ask for a new one."})
        problems = _password_errors(password, user)
        if problems:
            return validation_failed({"password": problems[0]})
        with transaction.atomic():
            user.set_password(password)
            user.save(update_fields=["password"])
            reset.used_at = timezone.now()
            reset.save(update_fields=["used_at"])
        return Response({"reset": True, "message": "Your password was changed. Sign in with the new one."})


class PasswordChangeView(APIView):
    permission_classes = [SignedIn]

    def post(self, request):
        current = text(request.data, "current")
        password, confirm = text(request.data, "password"), text(request.data, "confirm")
        errors = rules.new_password_errors(password, confirm)
        if not request.user.check_password(current):
            errors["current"] = "That isn’t your current password."
        if not errors:
            problems = _password_errors(password, request.user)
            if problems:
                errors["password"] = problems[0]
        if errors:
            return validation_failed(errors)
        request.user.set_password(password)
        request.user.save(update_fields=["password"])
        update_session_auth_hash(request, request.user)
        return Response(session_payload(request))


class AccountView(APIView):
    """PATCH ``{"name"}`` renames the account. DELETE ``{"password"}`` deletes it and everything saved with it."""

    permission_classes = [SignedIn]

    def get(self, request):
        return Response(user_payload(request.user))

    def patch(self, request):
        name = text(request.data, "name").strip()
        if not name:
            return validation_failed({"name": "Enter your name."})
        if len(name) > rules.MAX_NAME:
            return validation_failed({"name": f"Use {rules.MAX_NAME} characters or fewer."})
        request.user.name = name
        request.user.save(update_fields=["name"])
        return Response(user_payload(request.user))

    def delete(self, request):
        if not request.user.check_password(text(request.data, "password")):
            return validation_failed({"password": "That isn’t your current password."})
        from billing.services import cancel_for_deleted_user

        if not cancel_for_deleted_user(request.user):
            return error_response("We couldn’t cancel your Premium subscription, so your account wasn’t deleted. "
                                  "Please try again in a few minutes.", code="billing_unavailable", status_code=502)
        user = request.user
        logout(request)
        user.delete()  # cascades to shelves, routines, check-ins, profile, analyses and subscription
        return Response(status=status.HTTP_204_NO_CONTENT)
