#!/usr/bin/env python3
"""Collects real beauty products from Open Beauty Facts into a SQLite file the GlowNomi API imports.

It fills every product type in the site's Explore menu (skincare, makeup, haircare, bath & body: 81 types).

    python scripts/scrape_products.py --contact you@example.com    # ~24 per type -> data/scraped_products.sqlite3
    python scripts/scrape_products.py --list                       # the types and what is already collected
    python scripts/scrape_products.py --only shampoos,mascaras     # just some types (ids or labels)
    python scripts/scrape_products.py --section Haircare           # one Explore section
    python manage.py import_scraped_products                       # put them in the catalog (seed_catalog does too)

A full run makes roughly 200-400 searches, which at the site's limit (10 a minute) takes about 30-60 minutes. It saves
after every type, so you can stop it with Ctrl+C and run it again: types that already have enough products are skipped
(use --refresh to collect them again).

Source: Open Beauty Facts (https://world.openbeautyfacts.org), an open database of cosmetics. Its data is under the
Open Database License (ODbL) and its photos under CC BY-SA, so the app credits it on every imported product.
The script uses the official JSON API, identifies itself, and keeps to Open Beauty Facts' limit for search requests.
It only needs the Python standard library.
"""

from __future__ import annotations

import argparse
import json
import sqlite3
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))  # the backend folder, for domain.taxonomy
from domain.taxonomy import BY_ID, ITEMS, LEGACY_IDS, SCRAPABLE, Item, fits_section, fold, mentions_term  # noqa: E402

DEFAULT_BASE = "https://world.openbeautyfacts.org"
DEFAULT_OUT = Path(__file__).resolve().parents[1] / "data" / "scraped_products.sqlite3"
FIELDS = ("code,product_name,product_name_en,brands,categories_tags,ingredients_text,ingredients_text_en,"
          "image_front_url,image_url,labels_tags,quantity,lang")

SCHEMA = """
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS products (
    code             TEXT PRIMARY KEY,
    name             TEXT NOT NULL,
    brand            TEXT NOT NULL,
    category         TEXT NOT NULL,   -- GlowNomi category id it was collected for
    quantity         TEXT,
    ingredients_text TEXT,
    image_url        TEXT NOT NULL,
    labels           TEXT NOT NULL,   -- JSON list of Open Beauty Facts label tags
    categories_tags  TEXT NOT NULL,   -- JSON list of Open Beauty Facts category tags
    source_url       TEXT NOT NULL,
    fetched_at       TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS products_category ON products (category);
"""


def log(message: str) -> None:
    print(message, file=sys.stderr, flush=True)


class Client:
    def __init__(self, base: str, contact: str, delay: float, retries: int = 3, timeout: float = 30):
        self.base, self.delay, self.retries, self.timeout = base.rstrip("/"), delay, retries, timeout
        self.user_agent = f"GlowNomi-catalog-import/1.0 ({contact})"
        self.last_call = 0.0

    def search(self, tag: str, page: int, page_size: int) -> dict:
        query = urllib.parse.urlencode({"categories_tags_en": tag, "page": page, "page_size": page_size,
                                        "fields": FIELDS, "sort_by": "unique_scans_n"})
        return self._get(f"{self.base}/api/v2/search?{query}")

    def text_search(self, terms: str, page: int, page_size: int) -> dict:
        query = urllib.parse.urlencode({"search_terms": terms, "search_simple": 1, "action": "process", "json": 1,
                                        "page": page, "page_size": page_size, "fields": FIELDS, "sort_by": "unique_scans_n"})
        return self._get(f"{self.base}/cgi/search.pl?{query}")

    def _get(self, url: str) -> dict:
        for attempt in range(1, self.retries + 1):
            wait = self.delay - (time.monotonic() - self.last_call)
            if wait > 0:
                time.sleep(wait)  # stay inside the site's rate limit for searches
            self.last_call = time.monotonic()
            request = urllib.request.Request(url, headers={"User-Agent": self.user_agent, "Accept": "application/json"})
            try:
                with urllib.request.urlopen(request, timeout=self.timeout) as response:
                    return json.loads(response.read().decode("utf-8"))
            except urllib.error.HTTPError as exc:
                if exc.code in (429, 500, 502, 503, 504) and attempt < self.retries:
                    log(f"  server busy ({exc.code}); waiting before retry {attempt + 1}/{self.retries}")
                    time.sleep(self.delay * 2 * attempt)
                    continue
                raise
            except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as exc:
                if attempt < self.retries:
                    log(f"  request failed ({exc}); retrying")
                    time.sleep(self.delay * attempt)
                    continue
                raise
        raise RuntimeError("unreachable")


def usable(raw: dict, base: str) -> dict | None:
    """Keeps products that have a name, a brand and a front photo; returns the row to store."""
    code = str(raw.get("code") or "").strip()
    name = (raw.get("product_name_en") or raw.get("product_name") or "").strip()
    brand = (raw.get("brands") or "").strip()
    image = (raw.get("image_front_url") or raw.get("image_url") or "").strip()
    if not code.isdigit() or not name or not brand or not image.startswith("https://"):
        return None
    return {
        "code": code,
        "name": name[:250],
        "brand": brand[:250],
        "quantity": (raw.get("quantity") or "")[:60],
        "ingredients_text": (raw.get("ingredients_text_en") or raw.get("ingredients_text") or "")[:4000],
        "image_url": image,
        "labels": json.dumps([t for t in raw.get("labels_tags") or [] if isinstance(t, str)][:30]),
        "categories_tags": json.dumps([t for t in raw.get("categories_tags") or [] if isinstance(t, str)][:30]),
        "source_url": f"{base}/product/{code}",
    }


def collect(client: Client, item: Item, target: int, page_size: int, max_pages: int, seen: set[str], text_search: bool):
    """Up to ``target`` new products for one Explore item: its category tags first, then a text search."""
    found: list[dict] = []

    def keep(products, check_words: bool) -> None:
        for raw in products:
            if len(found) >= target:
                return
            row = usable(raw, client.base)
            if not row or row["code"] in seen:
                continue
            if check_words:
                texts = (row["name"], *json.loads(row["categories_tags"]))
                if not mentions_term(item, *texts) or not fits_section(item, *texts):
                    continue
            seen.add(row["code"])
            found.append({**row, "category": item.id})

    searches = [(tag, False) for tag in item.tags]
    if text_search:
        searches += [(term, True) for term in item.terms[:2]]
    for query, is_text in searches:
        for page in range(1, max_pages + 1):
            if len(found) >= target:
                return found
            try:
                data = client.text_search(query, page, page_size) if is_text else client.search(query, page, page_size)
            except Exception as exc:  # one failing search shouldn't stop the whole run
                log(f"    {query} page {page}: {exc}")
                break
            products = data.get("products") or []
            keep(products, check_words=is_text)
            log(f"    {'text' if is_text else 'tag'} \"{query}\" page {page}: {len(products)} listed, {len(found)} kept")
            if len(products) < page_size:
                break  # last page
    return found


def save(db: sqlite3.Connection, rows: list[dict]) -> None:
    now = datetime.now(timezone.utc).isoformat(timespec="seconds")
    db.executemany(
        """INSERT INTO products (code, name, brand, category, quantity, ingredients_text, image_url, labels,
                                 categories_tags, source_url, fetched_at)
           VALUES (:code, :name, :brand, :category, :quantity, :ingredients_text, :image_url, :labels,
                   :categories_tags, :source_url, :fetched_at)
           ON CONFLICT(code) DO UPDATE SET name=excluded.name, brand=excluded.brand, category=excluded.category,
               quantity=excluded.quantity, ingredients_text=excluded.ingredients_text, image_url=excluded.image_url,
               labels=excluded.labels, categories_tags=excluded.categories_tags, source_url=excluded.source_url,
               fetched_at=excluded.fetched_at""",
        [{**r, "fetched_at": now} for r in rows])
    db.commit()


def pick_items(only: str, section: str) -> list[Item]:
    items = list(SCRAPABLE)
    if section:
        wanted = {fold(x.strip()) for x in section.split(",") if x.strip()}
        items = [i for i in items if fold(i.section) in wanted]
        if not items:
            raise SystemExit(f"No section called {section!r}. Sections: {', '.join(sorted({i.section for i in ITEMS}))}")
    if only:
        chosen = []
        for name in (x.strip() for x in only.split(",") if x.strip()):
            match = BY_ID.get(name) or next((i for i in SCRAPABLE if fold(i.label) == fold(name)), None)
            if not match or not match.scrapable:
                raise SystemExit(f"Unknown or unscrapable type {name!r}. See --list.")
            chosen.append(match)
        items = [i for i in items if i in chosen]
    return items


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--out", default=str(DEFAULT_OUT), help="SQLite file to write (default: data/scraped_products.sqlite3)")
    parser.add_argument("--per-category", "--per-type", dest="per_type", type=int, default=24,
                        help="products to keep per product type (default 24)")
    parser.add_argument("--only", default="", help="comma-separated type ids or labels (default: all)")
    parser.add_argument("--section", default="", help="only these Explore sections: Skincare, Makeup, Haircare, Bath & Body")
    parser.add_argument("--refresh", action="store_true", help="collect types again even if they already have enough")
    parser.add_argument("--no-text-search", action="store_true", help="only use category tags")
    parser.add_argument("--list", action="store_true", help="show the product types and how many are collected, then stop")
    parser.add_argument("--page-size", type=int, default=50)
    parser.add_argument("--max-pages", type=int, default=2, help="pages to read per search (default 2)")
    parser.add_argument("--delay", type=float, default=6.5, help="seconds between requests (Open Beauty Facts allows 10 searches a minute)")
    parser.add_argument("--contact", default="https://github.com/glownomi", help="email or URL put in the User-Agent, as the site asks")
    parser.add_argument("--base-url", default=DEFAULT_BASE, help=argparse.SUPPRESS)  # for tests
    parser.add_argument("--categories", default="", help=argparse.SUPPRESS)  # old name for --only
    args = parser.parse_args(argv)

    items = pick_items(args.only or ",".join(LEGACY_IDS.get(c.strip(), c.strip()) for c in args.categories.split(",") if c.strip()),
                       args.section)
    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    db = sqlite3.connect(out)
    db.executescript(SCHEMA)
    for old, new in LEGACY_IDS.items():  # files from earlier versions used six broad categories
        db.execute("UPDATE products SET category = ? WHERE category = ?", (new, old))
    db.commit()
    have = dict(db.execute("SELECT category, COUNT(*) FROM products GROUP BY category").fetchall())

    if args.list:
        section = None
        for item in ITEMS:
            if item.section != section:
                section = item.section
                print(f"\n{section}")
            status = f"{have.get(item.id, 0):4d} collected" if item.scrapable else "   - not collected (no source)"
            print(f"  {status}  {item.id:30s} {item.group} / {item.label}")
        print(f"\nTotal: {sum(have.values())} products in {out}")
        return 0

    client = Client(args.base_url, args.contact, args.delay)
    total, skipped = 0, 0
    for n, item in enumerate(items, 1):
        already = have.get(item.id, 0)
        if already >= args.per_type and not args.refresh:
            skipped += 1
            continue
        target = args.per_type if args.refresh else args.per_type - already
        # Codes already filed under another type aren't taken again; refreshing a type may re-collect its own.
        seen = {row[0] for row in db.execute("SELECT code FROM products WHERE category != ?", (item.id,))}
        if not args.refresh:
            seen |= {row[0] for row in db.execute("SELECT code FROM products WHERE category = ?", (item.id,))}
        log(f"[{n}/{len(items)}] {item.section} / {item.label} (have {already}, looking for {target})")
        rows = collect(client, item, target, args.page_size, args.max_pages, seen, not args.no_text_search)
        save(db, rows)
        total += len(rows)
        have[item.id] = already + len(rows) if not args.refresh else len(rows) + already
    meta = {"source": "Open Beauty Facts", "source_url": args.base_url, "license": "ODbL 1.0 (data), CC BY-SA 3.0 (photos)",
            "fetched_at": datetime.now(timezone.utc).isoformat(timespec="seconds")}
    db.executemany("INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", meta.items())
    db.commit()
    count = db.execute("SELECT COUNT(*) FROM products").fetchone()[0]
    empty = [i.label for i in items if not db.execute("SELECT 1 FROM products WHERE category = ? LIMIT 1", (i.id,)).fetchone()]
    db.close()
    if skipped:
        log(f"Skipped {skipped} types that already had {args.per_type}+ products (use --refresh to collect them again).")
    log(f"Saved {total} products this run; {count} in {out}.")
    if empty:
        log(f"No products found for {len(empty)} types: {', '.join(empty)}. They stay 'Preview' in the Explore menu.")
    log("Next: python manage.py import_scraped_products")
    return 0 if total or skipped else 1


if __name__ == "__main__":
    sys.exit(main())
