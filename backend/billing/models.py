from django.conf import settings
from django.db import models
from django.utils import timezone


class Subscription(models.Model):
    """One row per account: its Stripe subscription state, plus a manual "comp" switch for staff."""

    ACTIVE_STATUSES = ("active", "trialing")
    INTERVALS = [("monthly", "Monthly"), ("yearly", "Yearly")]

    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="subscription")
    stripe_customer_id = models.CharField(max_length=100, blank=True, db_index=True)
    stripe_subscription_id = models.CharField(max_length=100, blank=True, db_index=True)
    status = models.CharField(max_length=30, blank=True, help_text="Stripe status: active, trialing, past_due, canceled…")
    interval = models.CharField(max_length=10, choices=INTERVALS, blank=True)
    current_period_end = models.DateTimeField(null=True, blank=True)
    cancel_at_period_end = models.BooleanField(default=False)
    comp_premium = models.BooleanField(default=False, help_text="Give this account Premium without paying.")
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"{self.user} · {'Premium' if self.is_active else 'Free'}"

    @property
    def is_active(self) -> bool:
        if self.comp_premium:
            return True
        if self.status not in self.ACTIVE_STATUSES:
            return False
        return self.current_period_end is None or self.current_period_end > timezone.now()
