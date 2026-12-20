"""Loads the catalog the Next.js app was built with (catalog/fixtures/catalog.json), safely re-runnable.

The JSON is exported straight from ``frontend/src/data/fixtures/catalog.ts``, so the API starts with exactly the
products, ids and ingredient lists the frontend's tests expect. Re-run it after changing the fixture:

    python manage.py seed_catalog            # create or update
    python manage.py seed_catalog --prune    # also remove catalog rows that aren't in the file
"""

import json
from decimal import Decimal
from pathlib import Path

from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from catalog.models import (Brand, Category, Concern, CuratedComparison, Ingredient, Product, ProductConcern, ProductImage,
                            ProductIngredient)

DEFAULT_FILE = Path(__file__).resolve().parents[2] / "fixtures" / "catalog.json"


class Command(BaseCommand):
    help = "Create or update the catalog from the frontend's fixture export."

    def add_arguments(self, parser):
        parser.add_argument("--file", default=str(DEFAULT_FILE))
        parser.add_argument("--prune", action="store_true", help="Delete products and curated pairs not in the file.")

    @transaction.atomic
    def handle(self, *args, **opts):
        path = Path(opts["file"])
        if not path.exists():
            raise CommandError(f"No catalog file at {path}")
        data = json.loads(path.read_text(encoding="utf-8"))

        for b in data["brands"]:
            Brand.objects.update_or_create(id=b["id"], defaults={"name": b["name"]})
        for i, c in enumerate(data["categories"]):
            Category.objects.update_or_create(id=c["id"], defaults={"name": c["name"], "position": i})
        for i, c in enumerate(data["concerns"]):
            Concern.objects.update_or_create(id=c["id"], defaults={"label": c["label"], "position": i})
        for ing in data["ingredients"]:
            Ingredient.objects.update_or_create(id=ing["id"], defaults={
                "name": ing["name"], "mock_role": ing.get("mockRole", ""), "mock_description": ing.get("mockDescription", "")})

        for pos, p in enumerate(data["products"]):
            price, rating = p.get("price"), p.get("rating")
            product, _ = Product.objects.update_or_create(id=p["id"], defaults={
                "slug": p["slug"], "brand_id": p["brandId"], "name": p["name"], "category_id": p["categoryId"],
                "summary": p["summary"], "ingredients_completeness": p["ingredients"]["completeness"],
                "skin_types": list(p.get("skinTypes", [])),
                "price_amount": Decimal(str(price["amount"])) if price else None,
                "rating_value": Decimal(str(rating["value"])) if rating else None,
                "rating_count": rating["count"] if rating else None,
                "is_example": True, "benefits": list(p.get("mockBenefits", [])), "cautions": list(p.get("mockConcerns", [])),
                "tags": list(p.get("tags", [])), "is_published": True, "position": pos,
            })
            product.full_clean()
            ProductIngredient.objects.filter(product=product).delete()
            ProductIngredient.objects.bulk_create(
                [ProductIngredient(product=product, ingredient_id=iid, position=i) for i, iid in enumerate(p["ingredients"]["ids"])])
            ProductConcern.objects.filter(product=product).delete()
            ProductConcern.objects.bulk_create(
                [ProductConcern(product=product, concern_id=cid, position=i) for i, cid in enumerate(p.get("concerns", []))])
            product.images.all().delete()
            images = ([p["image"]] if p.get("image") else []) + list(p.get("additionalImages") or [])
            ProductImage.objects.bulk_create([
                ProductImage(product=product, position=i, shape=img["shape"], tone=img["tone"], view=img.get("view", ""))
                for i, img in enumerate(images)])

        for i, c in enumerate(data.get("curatedComparisons", [])):
            CuratedComparison.objects.update_or_create(first_id=c["firstId"], second_id=c["secondId"],
                                                       defaults={"title": c["title"], "position": i})

        if opts["prune"]:
            ids = [p["id"] for p in data["products"]]
            removed = Product.objects.exclude(id__in=ids).filter(source_name="").delete()[0]  # keeps imported real products
            pairs = {(c["firstId"], c["secondId"]) for c in data.get("curatedComparisons", [])}
            for c in CuratedComparison.objects.all():
                if (c.first_id, c.second_id) not in pairs:
                    c.delete()
            self.stdout.write(f"Pruned {removed} rows.")

        from catalog import services
        services.invalidate()
        # Real products from scripts/scrape_products.py, when that file exists.
        from django.conf import settings
        from django.core.management import call_command
        if settings.SCRAPED_PRODUCTS_DB.exists():
            call_command("import_scraped_products", stdout=self.stdout)
        else:
            self.stdout.write(self.style.WARNING(
                f"No scraped products file at {settings.SCRAPED_PRODUCTS_DB}, so only the example products are loaded. "
                "Run scripts/scrape_products.py first (or set SCRAPED_PRODUCTS_DB in .env)."))
        shown = services.apply_example_visibility()
        real = Product.objects.filter(is_example=False, is_published=True).count()
        self.stdout.write(self.style.SUCCESS(
            f"Catalog ready: {real} real products and {shown} of {len(data['products'])} example products shown "
            f"(SHOW_EXAMPLE_PRODUCTS={settings.SHOW_EXAMPLE_PRODUCTS})."))
