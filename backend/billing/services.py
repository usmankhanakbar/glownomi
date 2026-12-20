"""Stripe helpers: turn Stripe subscriptions into Subscription rows, and cancel billing for deleted accounts."""

import datetime as dt
import logging

from django.conf import settings
from django.contrib.auth import get_user_model

from .models import Subscription

logger = logging.getLogger(__name__)


def stripe_client():
    import stripe  # imported lazily so the API runs without Stripe installed until payments are set up

    stripe.api_key = settings.STRIPE_SECRET_KEY
    return stripe


def price_for(interval: str) -> str:
    return {"monthly": settings.STRIPE_PRICE_MONTHLY, "yearly": settings.STRIPE_PRICE_YEARLY}.get(interval, "")


def _as_dict(obj):
    return obj.to_dict() if hasattr(obj, "to_dict") else dict(obj or {})


def _period_end(sub: dict):
    ts = sub.get("current_period_end")
    if not ts:  # newer Stripe API versions keep it on the subscription items
        items = (sub.get("items") or {}).get("data") or []
        ts = items[0].get("current_period_end") if items else None
    return dt.datetime.fromtimestamp(ts, tz=dt.timezone.utc) if ts else None


def _interval(sub: dict) -> str:
    items = (sub.get("items") or {}).get("data") or []
    price = (items[0].get("price") or {}) if items else {}
    pid = price.get("id", "")
    if pid and pid == settings.STRIPE_PRICE_YEARLY:
        return "yearly"
    if pid and pid == settings.STRIPE_PRICE_MONTHLY:
        return "monthly"
    return {"year": "yearly", "month": "monthly"}.get((price.get("recurring") or {}).get("interval", ""), "")


def _find_user(sub: dict, user_id=None):
    User = get_user_model()
    uid = user_id or (sub.get("metadata") or {}).get("user_id")
    if uid and str(uid).isdigit():
        user = User.objects.filter(pk=int(uid)).first()
        if user:
            return user
    customer = sub.get("customer")
    if isinstance(customer, dict):
        customer = customer.get("id")
    row = Subscription.objects.filter(stripe_customer_id=customer).select_related("user").first() if customer else None
    return row.user if row else None


def sync_subscription(stripe_sub, user_id=None):
    sub = _as_dict(stripe_sub)
    user = _find_user(sub, user_id)
    if not user:
        logger.warning("Stripe subscription %s has no matching user", sub.get("id"))
        return None
    customer = sub.get("customer")
    if isinstance(customer, dict):
        customer = customer.get("id")
    row, _ = Subscription.objects.get_or_create(user=user)
    row.stripe_customer_id = customer or row.stripe_customer_id
    row.stripe_subscription_id = sub.get("id") or row.stripe_subscription_id
    row.status = sub.get("status") or ""
    row.interval = _interval(sub) or row.interval
    row.current_period_end = _period_end(sub)
    row.cancel_at_period_end = bool(sub.get("cancel_at_period_end"))
    row.save()
    return row


def cancel_for_deleted_user(user) -> bool:
    """Stops billing before an account is deleted. False means Stripe refused, so don't delete yet."""
    row = Subscription.objects.filter(user=user).first()
    if not (row and row.stripe_subscription_id and row.status not in ("canceled", "incomplete_expired")):
        return True
    if not settings.STRIPE_SECRET_KEY:
        return False
    stripe = stripe_client()
    try:
        stripe.Subscription.cancel(row.stripe_subscription_id)
        return True
    except stripe.InvalidRequestError:
        return True  # already gone on Stripe's side
    except stripe.StripeError as exc:
        logger.error("Couldn't cancel %s for deleted user %s: %s", row.stripe_subscription_id, user.pk, exc)
        return False
