"""Imports real products from the scraper's SQLite file into the catalog.

    python manage.py import_scraped_products                     # data/scraped_products.sqlite3
    python manage.py import_scraped_products --file other.sqlite3
    python manage.py import_scraped_products --hide-examples     # also unpublish the fictional example products
    python manage.py import_scraped_products --remove             # take imported products out again

Safe to re-run: products are matched by barcode and updated. Product ids look like "obf-<barcode>", so shelves and
routines that hold them keep working after a refresh. seed_catalog runs this automatically when the file exists.
"""

import json
import sqlite3
from pathlib import Path

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.db.models import Max

from catalog import services
from catalog.models import Brand, Category, Concern, Ingredient, Product, ProductConcern, ProductImage, ProductIngredient
from domain import taxonomy
from domain.importing import to_catalog_product

SOURCE = "Open Beauty Facts"


def read_rows(path: Path) -> list[dict]:
    db = sqlite3.connect(f"file:{path}?mode=ro", uri=True)
    db.row_factory = sqlite3.Row
    try:
        rows = [dict(r) for r in db.execute("SELECT * FROM products ORDER BY category, rowid")]
    finally:
        db.close()
    for row in rows:
        row["labels"] = json.loads(row.get("labels") or "[]")
        row["categories_tags"] = json.loads(row.get("categories_tags") or "[]")
    return rows


def _unique_name(model, field, wanted: str, own_id: str) -> str:
    """Brand and ingredient names are unique; a different id with the same name gets a suffix."""
    name, n = wanted, 2
    while model.objects.filter(**{field: name}).exclude(pk=own_id).exists():
        name = f"{wanted} ({n})"
        n += 1
    return name


class Command(BaseCommand):
    help = "Import real products from the scraper's SQLite file into the catalog."

    def add_arguments(self, parser):
        parser.add_argument("--file", default=str(settings.SCRAPED_PRODUCTS_DB))
        parser.add_argument("--hide-examples", action="store_true", help="Unpublish the fictional example products.")
        parser.add_argument("--show-examples", action="store_true", help="Publish the fictional example products again.")
        parser.add_argument("--remove", action="store_true", help="Delete all imported products.")
        parser.add_argument("--quiet-if-missing", action="store_true", help=SUPPRESS_HELP)

    @transaction.atomic
    def handle(self, *args, **opts):
        if opts["remove"]:
            removed = Product.objects.filter(source_name=SOURCE).delete()[0]
            services.invalidate()
            self.stdout.write(self.style.SUCCESS(f"Removed imported products ({removed} rows)."))
            return
        path = Path(opts["file"])
        if not path.exists():
            if opts["quiet_if_missing"]:
                return
            raise CommandError(f"No scraped products at {path}. Run: python scripts/scrape_products.py")
        try:
            rows = read_rows(path)
        except sqlite3.DatabaseError as exc:
            raise CommandError(f"{path} isn't a scraped-products database: {exc}")

        concerns = set(Concern.objects.values_list("id", flat=True))
        # One category per Explore menu item, so each item can link to its products.
        for i, item in enumerate(taxonomy.ITEMS):
            Category.objects.update_or_create(id=item.id, defaults={"name": item.label, "position": 100 + i})
        position = (Product.objects.aggregate(m=Max("position"))["m"] or 0) + 1
        known_ingredients = set(Ingredient.objects.values_list("id", flat=True))  # fewer queries for big imports
        imported = skipped = 0
        for row in rows:
            p = to_catalog_product(row)
            if not p:
                skipped += 1
                continue
            brand = Brand.objects.filter(pk=p["brand"]["id"]).first() or Brand.objects.create(
                id=p["brand"]["id"], name=_unique_name(Brand, "name", p["brand"]["name"], p["brand"]["id"]))
            ingredient_ids = []
            for ing in p["ingredients"]:
                if ing["id"] not in known_ingredients:
                    Ingredient.objects.create(id=ing["id"], name=_unique_name(Ingredient, "name", ing["name"], ing["id"]))
                    known_ingredients.add(ing["id"])
                if ing["id"] not in ingredient_ids:
                    ingredient_ids.append(ing["id"])
            existing = Product.objects.filter(pk=p["id"]).first()
            product, _ = Product.objects.update_or_create(id=p["id"], defaults={
                "slug": p["slug"], "brand": brand, "name": p["name"], "category_id": p["category"]["id"],
                "summary": p["summary"], "ingredients_completeness": "partial" if ingredient_ids else "unknown",
                "skin_types": p["skinTypes"], "price_amount": None, "rating_value": None, "rating_count": None,
                "is_example": False, "benefits": p["benefits"], "cautions": [], "tags": p["tags"],
                "is_published": existing.is_published if existing else True,
                "position": existing.position if existing else position,
                "source_name": SOURCE, "source_url": p["source"]["url"],
            })
            if not existing:
                position += 1
            ProductIngredient.objects.filter(product=product).delete()
            ProductIngredient.objects.bulk_create(
                [ProductIngredient(product=product, ingredient_id=iid, position=i) for i, iid in enumerate(ingredient_ids)])
            ProductConcern.objects.filter(product=product).delete()
            ProductConcern.objects.bulk_create(
                [ProductConcern(product=product, concern_id=c, position=i) for i, c in enumerate(p["concerns"]) if c in concerns])
            product.images.all().delete()
            ProductImage.objects.create(product=product, position=0, kind="photo", url=p["image"]["url"])
            imported += 1

        if opts["hide_examples"] or opts["show_examples"]:
            Product.objects.filter(is_example=True).update(is_published=bool(opts["show_examples"]))
            services.invalidate()
            if settings.SHOW_EXAMPLE_PRODUCTS != ("true" if opts["show_examples"] else "false"):
                self.stdout.write(self.style.WARNING(
                    "Note: seed_catalog applies SHOW_EXAMPLE_PRODUCTS from .env again on its next run; set it there "
                    f"to {'true' if opts['show_examples'] else 'false'} to keep this."))
            examples = Product.objects.filter(is_example=True, is_published=True).count()
        else:
            examples = services.apply_example_visibility()
        self.stdout.write(self.style.SUCCESS(
            f"Imported {imported} real products from {path.name} ({skipped} skipped: no photo, brand or usable category). "
            f"Example products shown: {examples}."))


SUPPRESS_HELP = "==SUPPRESS=="
