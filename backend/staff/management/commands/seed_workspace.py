"""Seeds the /admin workspace with the frontend demo's example records (only into empty modules).

    python manage.py seed_workspace
    python manage.py seed_workspace --owner you@example.com   # also make that account an Owner
"""

from django.contrib.auth import get_user_model
from django.core.management.base import BaseCommand, CommandError

from domain.admin import CATEGORIES
from staff.models import ActivityEntry, AdminRecord, PlatformSettings, StaffMember

SEEDS = {
    "products": (["name", "brand", "category", "status"], [["Petal Mist Toner", "Fern & Field", "Toner", "Published"], ["Harbor Night Cream", "Harbor Skin", "Moisturizer", "Needs review"], ["Nova Clear Gel", "Nova Lab", "Cleanser", "Draft"], ["Fern Daily Lotion", "Fern & Field", "Moisturizer", "Published"]]),
    "brands": (["name", "status"], [["Fern & Field", "Active"], ["Harbor Skin", "Active"], ["Nova Lab", "Paused"]]),
    "categories": (["name", "description"], [[c, f"Example {c.lower()} products."] for c in CATEGORIES]),
    "ingredients": (["name", "role"], [["Aloe Leaf Juice", "Plant extract"], ["Allantoin", "Conditioning agent"], ["Rice Starch", "Absorbent"], ["Jojoba Oil", "Emollient"]]),
    "imports": (["product", "source", "issue", "status"], [["Petal Mist Toner", "supplier-sheet-03.csv", "Ingredient list missing", "Pending"], ["Harbor Night Cream", "supplier-sheet-03.csv", "Name already in catalog", "Pending"], ["Nova Clear Gel", "supplier-sheet-02.csv", "Price missing", "Rejected"], ["Fern Daily Lotion", "supplier-sheet-02.csv", "None", "Approved"]]),
    "customers": (["name", "email", "plan", "status"], [["Rowan Example", "rowan@example.com", "Free", "Active"], ["Mika Sample", "mika@example.com", "Premium (preview)", "Active"], ["Jordan Demo", "jordan@example.com", "Free", "Suspended"], ["Ari Placeholder", "ari@example.com", "Free", "Active"]]),
    "content": (["title", "type", "status", "author"], [["Reading a partial ingredient list", "Guide", "Published", "Editorial demo"], ["Building a two-step routine", "Article", "Draft", "Editorial demo"], ["What a fictional example means here", "Article", "In review", "Editorial demo"], ["Clay masks, explained", "Video note", "Draft", "Editorial demo"]]),
    "plans": (["name", "price", "status", "description"], [["Free", "Free", "Active", "The essentials for exploring the catalog."], ["Premium", "TBD", "Draft", "Terms and features are still being decided."]]),
    "team": (["name", "email", "role", "status"], [["Quinn Admin", "quinn@example.com", "Owner", "Active"], ["Lee Catalog", "lee@example.com", "Catalog manager", "Active"], ["Sky Content", "sky@example.com", "Content manager", "Invited"]]),
}


class Command(BaseCommand):
    help = "Seed the admin workspace with example records."

    def add_arguments(self, parser):
        parser.add_argument("--owner", help="Email of an existing account to make a staff Owner.")

    def handle(self, *args, **opts):
        created = 0
        for module, (keys, rows) in SEEDS.items():
            if AdminRecord.objects.filter(module=module).exists():
                continue
            for i, values in enumerate(rows):
                AdminRecord.objects.create(module=module, key=f"{module}-seed-{i + 1}", values=dict(zip(keys, values)), position=i)
                created += 1
        PlatformSettings.load()
        if not ActivityEntry.objects.exists():
            ActivityEntry.objects.create(who="System", area="Overview", text="Loaded the example workspace data")
        if opts.get("owner"):
            user = get_user_model().objects.filter(email__iexact=opts["owner"]).first()
            if not user:
                raise CommandError(f"No account uses {opts['owner']}. Sign up first, then run this again.")
            user.is_staff = True
            user.save(update_fields=["is_staff"])
            StaffMember.objects.update_or_create(user=user, defaults={"role": "owner"})
            self.stdout.write(f"{user.email} is now a staff Owner.")
        self.stdout.write(self.style.SUCCESS(f"Workspace ready ({created} example records added)."))
