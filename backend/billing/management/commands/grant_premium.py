"""Give an account complimentary Premium (no payment), optionally creating it first.

    python manage.py grant_premium ana@example.com                       # existing account
    python manage.py grant_premium ana@example.com --create --name Ana   # new account (asks for a password)
    python manage.py grant_premium boss@example.com --create --superuser # new Premium superuser
    python manage.py grant_premium ana@example.com --revoke              # back to Free
"""

import getpass

from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from billing.models import Subscription
from billing.plans import is_premium


class Command(BaseCommand):
    help = "Give (or remove) complimentary Premium for an account."

    def add_arguments(self, parser):
        parser.add_argument("email")
        parser.add_argument("--create", action="store_true", help="Create the account if it doesn't exist.")
        parser.add_argument("--name", default="", help="Name for a new account.")
        parser.add_argument("--superuser", action="store_true", help="Make the account a superuser (and staff).")
        parser.add_argument("--password", help="Password for a new account (prompted if omitted; avoid in shared shells).")
        parser.add_argument("--revoke", action="store_true", help="Remove complimentary Premium instead.")

    @transaction.atomic
    def handle(self, *args, **opts):
        User = get_user_model()
        email = User.objects.normalize_email(opts["email"])
        user = User.objects.filter(email__iexact=email).first()
        if not user:
            if not opts["create"]:
                raise CommandError(f"No account uses {email}. Add --create to make one.")
            password = opts["password"] or self._ask_password()
            candidate = User(email=email, name=opts["name"])
            try:
                validate_password(password, candidate)
            except ValidationError as exc:
                raise CommandError(" ".join(exc.messages))
            user = User.objects.create_user(email=email, password=password, name=opts["name"])
            self.stdout.write(f"Created {email}.")
        if opts["superuser"]:
            user.is_staff = user.is_superuser = True
            user.save(update_fields=["is_staff", "is_superuser"])
            self.stdout.write(f"{email} is a superuser.")

        row, _ = Subscription.objects.get_or_create(user=user)
        row.comp_premium = not opts["revoke"]
        row.save(update_fields=["comp_premium", "updated_at"])
        user.refresh_from_db()
        state = "Premium" if is_premium(user) else "Free"
        self.stdout.write(self.style.SUCCESS(f"{email} is now on {state}."))
        if opts["revoke"] and state == "Premium":
            self.stdout.write("They're still Premium: superusers are Premium while SUPERUSERS_ARE_PREMIUM=True, "
                              "or they have a paid Stripe subscription.")

    def _ask_password(self) -> str:
        first = getpass.getpass("Password: ")
        if first != getpass.getpass("Password (again): "):
            raise CommandError("The two passwords don’t match.")
        return first
