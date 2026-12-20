"""What the catalog holds, for when products don't appear on the site.

    python manage.py catalog_status

Shows the scraped products file (where it is, how many products it has per Explore section), what is in the database
(real and example products, published or hidden), what the API serves, and the Explore types with no products.
"""

import sqlite3
from collections import Counter

from django.conf import settings
from django.core.management.base import BaseCommand

from catalog import services
from catalog.models import Product
from domain import taxonomy


class Command(BaseCommand):
    help = "Show what the catalog and the scraped products file contain."

    def handle(self, *args, **opts):
        out, ok, warn = self.stdout.write, self.style.SUCCESS, self.style.WARNING
        path = settings.SCRAPED_PRODUCTS_DB
        out(f"Scraped products file: {path}")
        if path.exists():
            db = sqlite3.connect(path)
            try:
                rows = dict(db.execute("SELECT category, COUNT(*) FROM products GROUP BY category").fetchall())
            except sqlite3.Error as exc:
                rows = {}
                out(warn(f"  can't read it: {exc}"))
            db.close()
            sections = Counter()
            for category, n in rows.items():
                item = taxonomy.BY_ID.get(taxonomy.LEGACY_IDS.get(category, category))
                sections[item.section if item else "other"] += n
            out(f"  {sum(rows.values())} products: " + ", ".join(f"{k} {v}" for k, v in sorted(sections.items())))
        else:
            out(warn("  not found. Run: python scripts/scrape_products.py --contact you@example.com"))

        real = Product.objects.filter(is_example=False)
        examples = Product.objects.filter(is_example=True)
        out("Database:")
        out(f"  real products: {real.filter(is_published=True).count()} published, {real.filter(is_published=False).count()} hidden")
        out(f"  example products: {examples.filter(is_published=True).count()} shown, {examples.filter(is_published=False).count()} hidden"
            f"  (SHOW_EXAMPLE_PRODUCTS={settings.SHOW_EXAMPLE_PRODUCTS})")
        if path.exists() and not real.exists():
            out(warn("  The file has products but none are imported. Run: python manage.py import_scraped_products"))

        services.invalidate()
        served = services.public_catalog()["products"]
        in_use = Counter(p["categoryId"] for p in served)
        out(f"API (/api/v1/catalog/): {len(served)} products")
        empty = [i.label for i in taxonomy.SCRAPABLE if not in_use.get(i.id)]
        live = len(taxonomy.SCRAPABLE) - len(empty)
        out((ok if not empty else warn)(f"Explore menu: {live} of {len(taxonomy.SCRAPABLE)} product types have products"))
        if empty:
            out("  empty: " + ", ".join(empty))
        out("The website re-reads the catalog at most a minute after it changes (or restart npm run dev).")
