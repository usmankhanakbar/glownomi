"""Premium plans and Stripe Checkout for the Next.js /premium and /premium/checkout pages."""

import logging

from django.conf import settings
from django.http import HttpResponse, HttpResponseBadRequest, HttpResponseRedirect
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_GET, require_POST
from rest_framework.response import Response
from rest_framework.views import APIView

from core.api import ApiError, text
from core.permissions import SignedIn

from .models import Subscription
from .plans import analyses_left, is_premium, plans_payload
from .services import price_for, stripe_client, sync_subscription

logger = logging.getLogger(__name__)


def _api_base(request) -> str:
    """Stripe sends people back through the app's own origin, where /api/v1 is proxied to Django."""
    return settings.FRONTEND_URL + "/api/v1/billing"


class PlansView(APIView):
    def get(self, request):
        return Response(plans_payload())


class BillingStatusView(APIView):
    permission_classes = [SignedIn]

    def get(self, request):
        row = Subscription.objects.filter(user=request.user).first()
        return Response({
            "plan": "premium" if is_premium(request.user) else "free",
            "status": row.status if row else "",
            "interval": row.interval if row else "",
            "comp": bool(row and row.comp_premium) or (request.user.is_superuser and settings.SUPERUSERS_ARE_PREMIUM),
            "currentPeriodEnd": row.current_period_end.isoformat() if row and row.current_period_end else None,
            "cancelAtPeriodEnd": bool(row and row.cancel_at_period_end),
            "canManage": bool(row and row.stripe_customer_id and settings.STRIPE_SECRET_KEY),
            "analysesLeft": analyses_left(request.user),
        })


class CheckoutView(APIView):
    """POST ``{"interval": "monthly" | "yearly"}`` → ``{"url"}`` of Stripe's hosted payment page."""

    permission_classes = [SignedIn]

    def post(self, request):
        interval = text(request.data, "interval", "monthly")
        if interval not in ("monthly", "yearly"):
            raise ApiError("Choose monthly or yearly billing.", code="invalid", errors={"interval": "Choose monthly or yearly."})
        price = price_for(interval)
        if not (settings.STRIPE_SECRET_KEY and price):
            raise ApiError("Payments aren’t set up on this server yet.", code="payments_unavailable", status=503)
        row, _ = Subscription.objects.get_or_create(user=request.user)
        if row.is_active:
            raise ApiError("You already have Premium.", code="already_premium", status=409)
        stripe = stripe_client()
        params = {
            "mode": "subscription",
            "line_items": [{"price": price, "quantity": 1}],
            "client_reference_id": str(request.user.pk),
            "metadata": {"user_id": str(request.user.pk)},
            "subscription_data": {"metadata": {"user_id": str(request.user.pk)}},
            "allow_promotion_codes": True,
            "success_url": _api_base(request) + "/return?session_id={CHECKOUT_SESSION_ID}",  # no slash: Next would redirect it
            "cancel_url": settings.FRONTEND_URL + "/premium/checkout?canceled=1",
        }
        if row.stripe_customer_id:
            params["customer"] = row.stripe_customer_id
        else:
            params["customer_email"] = request.user.email
        try:
            session = stripe.checkout.Session.create(**params)
        except stripe.StripeError as exc:
            logger.warning("Stripe checkout failed for user %s: %s", request.user.pk, exc)
            raise ApiError("We couldn’t open the payment page. Please try again in a moment.", code="stripe_error", status=502)
        return Response({"url": session.url})


class PortalView(APIView):
    """POST → ``{"url"}`` of Stripe's page for changing the card or cancelling."""

    permission_classes = [SignedIn]

    def post(self, request):
        row = Subscription.objects.filter(user=request.user).first()
        if not (settings.STRIPE_SECRET_KEY and row and row.stripe_customer_id):
            raise ApiError("There’s no subscription on this account to manage.", code="no_subscription", status=404)
        stripe = stripe_client()
        try:
            session = stripe.billing_portal.Session.create(customer=row.stripe_customer_id,
                                                           return_url=settings.FRONTEND_URL + "/account")
        except stripe.StripeError as exc:
            logger.warning("Stripe portal failed for user %s: %s", request.user.pk, exc)
            raise ApiError("We couldn’t open subscription settings. Please try again shortly.", code="stripe_error", status=502)
        return Response({"url": session.url})


@require_GET
def checkout_return(request):
    """Stripe redirects here after paying. Confirm at once (so Premium works before the webhook), then go to /premium."""
    session_id = request.GET.get("session_id", "")
    outcome = "pending"
    if settings.STRIPE_SECRET_KEY and session_id.startswith("cs_") and request.user.is_authenticated:
        stripe = stripe_client()
        try:
            session = stripe.checkout.Session.retrieve(session_id, expand=["subscription"]).to_dict()
            if session.get("client_reference_id") == str(request.user.pk) and session.get("subscription"):
                sub = session["subscription"]
                if isinstance(sub, str):
                    sub = stripe.Subscription.retrieve(sub).to_dict()
                row = sync_subscription(sub, user_id=request.user.pk)
                outcome = "success" if row and row.is_active else "pending"
        except stripe.StripeError as exc:
            logger.warning("Couldn't confirm checkout %s: %s", session_id, exc)
    return HttpResponseRedirect(f"{settings.FRONTEND_URL}/premium?checkout={outcome}")


@csrf_exempt
@require_POST
def webhook(request):
    """Stripe calls this when a subscription starts, renews, fails or is cancelled."""
    if not (settings.STRIPE_WEBHOOK_SECRET and settings.STRIPE_SECRET_KEY):
        return HttpResponseBadRequest("Webhook not configured")
    stripe = stripe_client()
    try:
        event = stripe.Webhook.construct_event(
            request.body, request.META.get("HTTP_STRIPE_SIGNATURE", ""), settings.STRIPE_WEBHOOK_SECRET).to_dict()
    except (ValueError, stripe.SignatureVerificationError):
        return HttpResponseBadRequest("Invalid signature")
    kind = event.get("type", "")
    obj = (event.get("data") or {}).get("object") or {}
    if kind == "checkout.session.completed" and obj.get("mode") == "subscription" and obj.get("subscription"):
        sub = obj["subscription"]
        if isinstance(sub, str):
            sub = stripe.Subscription.retrieve(sub).to_dict()
        sync_subscription(sub, user_id=obj.get("client_reference_id"))
    elif kind in ("customer.subscription.created", "customer.subscription.updated", "customer.subscription.deleted"):
        sync_subscription(obj)
    return HttpResponse(status=200)
