"""Scraper -> SQLite -> import -> catalog API, against a fake Open Beauty Facts server (no internet needed).

The fake products below are test data shaped like Open Beauty Facts API v2 search results.
"""

import io
import json
import sqlite3
import sys
import tempfile
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

from django.core.management import call_command
from django.test import TestCase, override_settings

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import scrape_products  # noqa: E402

IMG = "https://images.openbeautyfacts.org/images/products/{}/front_en.3.400.jpg"


def fake(code, name, brand, ingredients="", labels=(), image=True, categories=("en:face-creams",)):
    return {"code": code, "product_name": name, "brands": brand, "categories_tags": list(categories),
            "ingredients_text": ingredients, "image_front_url": IMG.format(code) if image else "", "labels_tags": list(labels),
            "quantity": "50 ml"}


PAGES = {
    "face-creams": [
        fake("1000000000001", "BARRIER REPAIR CREAM", "Test Brand", "Aqua, Glycerin, Ceramide NP, Sodium Hyaluronate", ["en:fragrance-free"]),
        fake("1000000000002", "Mattifying Gel Cream for oily skin", "Other Test Co, Parent Group", "Aqua, Zinc PCA, Niacinamide"),
        fake("1000000000003", "No Photo Cream", "Test Brand", "Aqua", image=False),
    ],
    "facial-cleansers": [fake("2000000000001", "Gentle Foaming Cleanser", "Test Brand", "Aqua, Glycerin, Salicylic Acid")],
    "shampoos": [fake("3000000000001", "Hydrating Shampoo for dry hair", "Hair Co", "Aqua, Sodium Laureth Sulfate, Glycerin",
                      categories=("en:shampoos",))],
}
# Text searches (used when a type's tags find too few products); results are checked for the type's words.
TEXT = {
    "shampoo": [
        fake("3000000000002", "Gentle Daily Shampoo", "Hair Co", "Aqua, Coco-Glucoside", categories=()),
        fake("3000000000003", "Silky Body Lotion", "Hair Co", "Aqua", categories=()),  # doesn't mention shampoo: skipped
    ],
}
REQUESTS = []


class FakeOBF(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_GET(self):
        q = parse_qs(urlparse(self.path).query)
        assert self.headers["User-Agent"].startswith("GlowNomi-catalog-import/"), "identifies itself"
        REQUESTS.append(self.path)
        if "search_terms" in q:
            products = TEXT.get(q["search_terms"][0], []) if q.get("page") == ["1"] else []
        else:
            products = PAGES.get(q["categories_tags_en"][0], []) if q.get("page") == ["1"] else []
        body = json.dumps({"count": len(products), "page": 1, "page_size": 50, "products": products}).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(body)


class RealProductsTests(TestCase):
    @classmethod
    def setUpClass(cls):
        super().setUpClass()
        cls.server = ThreadingHTTPServer(("127.0.0.1", 0), FakeOBF)
        threading.Thread(target=cls.server.serve_forever, daemon=True).start()
        cls.tmp = tempfile.TemporaryDirectory()
        cls.db = Path(cls.tmp.name) / "scraped.sqlite3"
        cls.base = f"http://127.0.0.1:{cls.server.server_address[1]}"
        code = scrape_products.main(["--out", str(cls.db), "--delay", "0", "--only", "general-moisturizers,Face Cleansers,shampoos",
                                     "--base-url", cls.base])
        assert code == 0

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.tmp.cleanup()
        super().tearDownClass()

    def test_scraper_keeps_usable_products(self):
        db = sqlite3.connect(self.db)
        rows = dict(db.execute("SELECT code, category FROM products").fetchall())
        self.assertEqual(rows, {"1000000000001": "general-moisturizers", "1000000000002": "general-moisturizers",
                                "2000000000001": "face-cleansers", "3000000000001": "shampoos", "3000000000002": "shampoos"})
        self.assertEqual(dict(db.execute("SELECT key, value FROM meta"))["source"], "Open Beauty Facts")

    def test_import_into_catalog_and_api(self):
        with override_settings(SCRAPED_PRODUCTS_DB=self.db):
            call_command("seed_catalog", stdout=io.StringIO())  # imports the file automatically
        catalog = self.client.get("/api/v1/catalog/").json()
        real = {p["id"]: p for p in catalog["products"] if p["id"].startswith("obf-")}
        self.assertEqual(set(real), {"obf-1000000000001", "obf-1000000000002", "obf-2000000000001", "obf-3000000000001",
                                     "obf-3000000000002"})
        categories = {c["id"]: c["name"] for c in catalog["categories"]}
        self.assertEqual(categories["general-moisturizers"], "General Moisturizers")  # one per Explore item
        self.assertEqual(categories["bb-cc-tinted-moisturizers"], "BB, CC, Tinted Moisturizers")
        shampoo = real["obf-3000000000001"]
        self.assertEqual(shampoo["categoryId"], "shampoos")
        self.assertEqual((shampoo["concerns"], shampoo["skinTypes"]), ([], []))  # no skin concerns on hair products
        self.assertTrue(shampoo["summary"].startswith("A shampoo from Hair Co"))
        cream = real["obf-1000000000001"]
        self.assertEqual(cream["name"], "Barrier Repair Cream")
        self.assertEqual(cream["image"], {"kind": "photo", "url": IMG.format("1000000000001"), "tone": "#f4efe9"})
        self.assertEqual(cream["ingredients"]["completeness"], "partial")
        self.assertIn("dryness", cream["concerns"])
        self.assertFalse(cream["isExample"])
        self.assertEqual(cream["source"]["name"], "Open Beauty Facts")
        self.assertIsNone(cream["price"])
        self.assertIn("other-test-co", {b["id"] for b in catalog["brands"]})
        # Finder word search finds a real product
        found = self.client.get("/api/v1/products/", {"q": "barrier cream"}).json()
        self.assertIn("obf-1000000000001", [d["product"]["id"] for d in found["items"]])
        detail = self.client.get(f"/api/v1/products/{cream['slug']}/").json()
        self.assertEqual(detail["brand"]["name"], "Test Brand")

    def test_examples_follow_the_setting_and_seed_keeps_them_hidden(self):
        from catalog.models import Product
        shown = lambda: Product.objects.filter(is_example=True, is_published=True).count()  # noqa: E731
        with override_settings(SCRAPED_PRODUCTS_DB=Path(self.tmp.name) / "missing.sqlite3"):
            out = io.StringIO()
            call_command("seed_catalog", stdout=out)
        self.assertIn("No scraped products file at", out.getvalue())
        self.assertEqual(shown(), 10)  # auto: no real products yet, so the examples stay
        with override_settings(SCRAPED_PRODUCTS_DB=self.db):
            call_command("seed_catalog", stdout=io.StringIO())
            self.assertEqual(shown(), 0)  # auto: real products imported, examples hidden
            call_command("seed_catalog", stdout=io.StringIO())
            self.assertEqual(shown(), 0)  # and seeding again doesn't bring them back
            with override_settings(SHOW_EXAMPLE_PRODUCTS="true"):
                call_command("seed_catalog", stdout=io.StringIO())
                self.assertEqual(shown(), 10)
        status = io.StringIO()
        with override_settings(SCRAPED_PRODUCTS_DB=self.db):
            call_command("catalog_status", stdout=status)
        self.assertIn("real products: 5 published", status.getvalue())
        self.assertIn("Explore menu: 3 of 81 product types have products", status.getvalue())

    def test_reimport_is_idempotent_and_examples_can_be_hidden(self):
        from catalog.models import Product
        call_command("seed_catalog", stdout=io.StringIO())
        call_command("import_scraped_products", "--file", str(self.db), stdout=io.StringIO())
        call_command("import_scraped_products", "--file", str(self.db), "--hide-examples", stdout=io.StringIO())
        self.assertEqual(Product.objects.filter(source_name="Open Beauty Facts").count(), 5)
        ids = [p["id"] for p in self.client.get("/api/v1/catalog/").json()["products"]]
        self.assertTrue(ids and all(i.startswith("obf-") for i in ids))
        call_command("seed_catalog", "--prune", stdout=io.StringIO())  # prune never deletes imported products
        self.assertEqual(Product.objects.filter(source_name="Open Beauty Facts").count(), 5)
        call_command("import_scraped_products", "--remove", stdout=io.StringIO())
        self.assertFalse(Product.objects.filter(source_name="Open Beauty Facts").exists())


class ScraperRunTests(TestCase):
    """Resuming, and files from the earlier six-category scraper."""

    def setUp(self):
        self.server = ThreadingHTTPServer(("127.0.0.1", 0), FakeOBF)
        threading.Thread(target=self.server.serve_forever, daemon=True).start()
        self.base = f"http://127.0.0.1:{self.server.server_address[1]}"
        self.tmp = tempfile.TemporaryDirectory()
        self.db = Path(self.tmp.name) / "scraped.sqlite3"

    def tearDown(self):
        self.server.shutdown()
        self.tmp.cleanup()

    def run_scraper(self, *args):
        return scrape_products.main(["--out", str(self.db), "--delay", "0", "--base-url", self.base, *args])

    def test_a_second_run_skips_types_that_are_full(self):
        self.assertEqual(self.run_scraper("--only", "face-cleansers", "--per-type", "1"), 0)
        REQUESTS.clear()
        self.assertEqual(self.run_scraper("--only", "face-cleansers", "--per-type", "1"), 0)
        self.assertEqual(REQUESTS, [])  # already has 1: nothing to fetch
        self.run_scraper("--only", "face-cleansers", "--per-type", "1", "--refresh")
        self.assertTrue(REQUESTS)

    def test_old_category_ids_are_renamed(self):
        self.run_scraper("--categories", "cleanser")  # the old option still works
        db = sqlite3.connect(self.db)
        db.execute("UPDATE products SET category = 'cleanser'")  # as an earlier version saved it
        db.commit()
        db.close()
        self.run_scraper("--list")
        db = sqlite3.connect(self.db)
        self.assertEqual(db.execute("SELECT DISTINCT category FROM products").fetchall(), [("face-cleansers",)])

    def test_unknown_type_is_reported(self):
        with self.assertRaises(SystemExit):
            self.run_scraper("--only", "rocket-fuel")
