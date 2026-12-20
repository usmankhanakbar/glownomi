"""Who is Premium and how many free AI analyses are left."""

from django.conf import settings


def is_premium(user) -> bool:
    if not getattr(user, "is_authenticated", False):
        return False
    if user.is_superuser and settings.SUPERUSERS_ARE_PREMIUM:
        return True
    sub = getattr(user, "subscription", None)
    return bool(sub and sub.is_active)


def analyses_used(user) -> int:
    from finder.models import Analysis

    # Only analyses that finished count, so an AI outage doesn't use up a free analysis.
    return Analysis.objects.filter(user=user, status="complete").count()


def analyses_left(user):
    """None means unlimited (Premium). Signed-out visitors have 0."""
    if not getattr(user, "is_authenticated", False):
        return 0
    if is_premium(user):
        return None
    return max(0, settings.FREE_ANALYSES - analyses_used(user))


def plans_payload() -> dict:
    """The Premium page's data (``frontend/src/data/premium.ts``) with this server's real limits and prices."""
    free_ai = f"{settings.FREE_ANALYSES} AI analyses"
    monthly, yearly = settings.PREMIUM_PRICE_MONTHLY_LABEL, settings.PREMIUM_PRICE_YEARLY_LABEL
    return {
        "plans": [
            {"id": "free", "name": "Free", "price": "Free", "summary": "The essentials for exploring the catalog."},
            {"id": "premium", "name": "Premium", "price": monthly, "summary": "Unlimited AI analysis and more ways to personalize."},
        ],
        "billing": [
            {"id": "monthly", "label": "Monthly", "price": monthly, "available": bool(settings.STRIPE_PRICE_MONTHLY)},
            {"id": "yearly", "label": "Yearly", "price": yearly, "available": bool(settings.STRIPE_PRICE_YEARLY)},
        ],
        "entitlements": [
            {"feature": "Finder search of the catalog", "free": "Included", "premium": "Included"},
            {"feature": "Product details and ingredient notes", "free": "Included", "premium": "Included"},
            {"feature": "Shelves, My Routine and Compare, synced to your account", "free": "Included", "premium": "Included"},
            {"feature": "AI question and photo analysis", "free": free_ai, "premium": "Unlimited"},
            {"feature": "Related videos and retailer offers", "free": "With each analysis", "premium": "With each analysis"},
        ],
        "checkoutAvailable": bool(settings.STRIPE_SECRET_KEY and (settings.STRIPE_PRICE_MONTHLY or settings.STRIPE_PRICE_YEARLY)),
    }
