# GlowNomi API (Django)

The backend for the GlowNomi Next.js app in `../frontend`. It is a JSON API under `/api/v1/` whose data shapes,
validation rules and error messages are taken from the frontend's own TypeScript, so the UI works against it
unchanged. It replaces the earlier template-rendered "Soleil Skin" Django site; the AI analyzer, retailer search,
YouTube and Stripe code from that project are kept and exposed to the app.

## Run it

```bash
sh scripts/setup.sh                 # Windows: powershell -File scripts\setup.ps1
. .venv/bin/activate                # Windows: .venv\Scripts\Activate.ps1
python manage.py createsuperuser
python manage.py seed_workspace --owner you@example.com   # makes that account an /admin Owner
python manage.py runserver 8000
python manage.py test               # API tests + domain unit tests
```

Setup creates a virtualenv, installs `requirements.txt`, copies `.env.example` to `.env`, migrates, loads the
catalog and seeds the admin workspace. The migration files are included; after changing a model, run
`python manage.py makemigrations` and commit the new file (startup warns with `glownomi.W001` if you forget).
Django admin is at http://localhost:8000/django-admin/.

## Real products (Open Beauty Facts)

The fictional example products are hidden automatically once real products are imported (`SHOW_EXAMPLE_PRODUCTS=auto`
in `.env`; set `true` or `false` to always show or hide them).

```bash
python scripts/scrape_products.py --contact you@example.com     # every Explore type, ~24 each -> data/scraped_products.sqlite3
python scripts/scrape_products.py --list                        # the 95 Explore types and how many are collected
python scripts/scrape_products.py --section Haircare            # one section (Skincare, Makeup, Haircare, Bath & Body)
python scripts/scrape_products.py --only shampoos,mascaras      # some types (ids or labels)
python scripts/scrape_products.py --per-type 40 --refresh       # more per type, collecting full types again
python manage.py import_scraped_products                        # or seed_catalog, which imports it automatically
python manage.py catalog_status                                 # what's in the file, the database and the API
python manage.py import_scraped_products --remove               # take the real products out again
```

The scraper fills every product type in the site's Explore menu (`domain/taxonomy.py`, kept label-for-label in step
with the frontend's `explore-categories.ts` by a test). 81 of the 95 types are collected; "Other ..." items, tools and
prescriptions have no source and stay "Preview". For each type it searches Open Beauty Facts category tags, then
falls back to a text search whose results must name the type (a hair serum is never filed as a face serum).

It uses Open Beauty Facts' official JSON API (an open cosmetics database; data under ODbL, photos under CC BY-SA),
identifies itself, and stays under its limit of 10 searches a minute, so a full run takes roughly 30-60 minutes. It
saves after every type: stop it with Ctrl+C and run it again to carry on (full types are skipped). Files from the
earlier six-category scraper are converted automatically.

Each product's category is its Explore type, so the Explore menu links straight to it (`/?category=shampoos`). The
importer (`domain/importing.py`) cleans names and ingredient lists (first 20 ingredients) and matches concerns, skin
types and tags from ingredients and labels with simple keyword rules; hair, colour makeup, fragrance and nail
products get no skin concerns. Imported products have ids like `obf-<barcode>`, real photos, no prices (retailer
offers come with AI answers), and an Open Beauty Facts credit on every product page. Re-running either command
updates products in place.

## How it matches the frontend

| Frontend source | Backend |
|---|---|
| `src/data/types.ts`, `fixtures/catalog.ts` | `catalog` models; `catalog/fixtures/catalog.json` is exported from the fixture and loaded by `seed_catalog` |
| `repositories/products.ts` | `GET /catalog/` (all at once, ETag) and `GET /products/…` |
| `features/finder/search.ts` | `domain/finder.py` (same tokens, stop words, plural rule) |
| `lib/storage/saved-data.ts` envelope | `userdata` tables + `GET/PUT/DELETE /me/saved-data/` with revision checks |
| `data/shelves.ts`, `routines.ts`, `comparisons.ts`, `profile.ts` | `domain/*.py` ports, used by the envelope and the per-feature endpoints |
| `data/tools.ts` | `domain/tools.py`, `GET /tools/…` |
| `lib/validation.ts` | `domain/validation.py` (same password rules and messages) |
| `features/admin/admin-data.ts` | `domain/admin.py` + `staff` app; roles enforced server-side |
| Finder tabs: analysis, videos, natural care | `finder` app: Kimi K3 vision / Ollama, YouTube, retailers |
| `/premium/checkout` | `billing` app: Stripe Checkout, portal, webhook |
| `/contact` | `contact` app |

`domain/` is plain Python (no Django). `domain/tests/parity/run.sh` runs the frontend's TypeScript functions and
the Python ports on the same inputs and diffs the results (needs Node 22.6+); it reports 0 differences.

## Endpoints (all under `/api/v1/`)

Errors always look like `{"message", "code", "errors": {field: message}}`. Unsafe methods need the `X-CSRFToken`
header (cookie from `GET auth/csrf/`), signed in or not.

| Area | Endpoints |
|---|---|
| Health | `GET health/`, `GET site/` (announcement, maintenance) |
| Auth | `GET auth/csrf/`, `GET auth/session/`, `POST auth/sign-up/ {name,email,password,confirm}`, `POST auth/sign-in/`, `POST auth/sign-out/`, `POST auth/password-reset/ {email}` (emails a 6-digit code), `POST auth/password-reset/confirm/ {email,code,password,confirm}`, `POST auth/password/change/`, `GET/PATCH/DELETE auth/account/` |
| Catalog | `GET catalog/`, `GET products/?q=&concern=&skinType=&sort=&ids=`, `GET products/<slug>/`, `GET products/<id>/related/?limit=`, `GET compare/<first>/<second>/` |
| Tools | `GET tools/`, `GET tools/ingredients/?id=`, `GET tools/alternatives/?product=`, `GET tools/flags/?ingredient=…` or `?fromProfile=1` |
| Saved data (signed in) | `GET/PUT/DELETE me/saved-data/` — PUT `{version:1, data, baseRevision}`; 409 with `current` when another device saved first |
| Shelves | `GET/POST me/shelves/`, `PATCH/DELETE me/shelves/<id>/`, `POST/DELETE me/shelves/<id>/items/`, `PATCH me/shelves/<id>/items/<productId>/ {status}`, `POST me/shelves/<id>/move/ {to, productIds}` |
| Routines | `GET/POST me/routines/`, `PUT me/routines/reminders/`, `PATCH/DELETE me/routines/<id>/`, `POST …/main/`, `POST …/select/`, `POST …/steps/ {productId, periods, today}`, `PATCH/DELETE …/steps/<stepId>/`, `POST …/steps/<stepId>/move/ {delta}`, `POST …/check-ins/ {stepId, localDate}`, `GET …/today/?date=`, `GET …/progress/?today=` |
| Other saved data | `GET/POST me/recent-comparisons/`, `GET/PUT me/profile/` |
| Finder AI | `GET finder/` (availability, options, analyses left), `POST finder/analyses/` (202; JSON or multipart with `photos`, `photoLabels`, `consent`), `POST finder/analyses/<id>/follow-ups/ {message}` (202; continues the conversation), `GET finder/analyses/<id>/`, `DELETE finder/analyses/<id>/` (the whole conversation) |
| Billing | `GET billing/plans/`, `GET billing/status/`, `POST billing/checkout/ {interval}`, `POST billing/portal/`, `GET billing/return`, `POST billing/webhook/` |
| Contact | `GET/POST contact/` |
| Staff | `GET admin/state/`, `GET/POST admin/records/<module>/`, `PATCH admin/records/<module>/<id>/`, `GET/PUT admin/settings/`, `GET admin/activity/` |

## Notes

- **Saved data.** The browser stays the copy the app reads; the API mirrors it per account. Unknown slices from
  newer app versions are kept untouched. Product ids in shelves and routines are plain strings, so removing a
  product from the catalog never breaks saved data.
- **Dates.** Check-ins and "today" are the browser's local calendar day; the server never decides a user's date.
- **AI.** `AI_PROVIDER=auto` uses Kimi K3 (photos) when `MOONSHOT_API_KEY` is set, else Ollama (text only). Analyses
  run on a small in-process thread pool and the app polls; use a task queue (Celery/RQ) to scale. Photos are
  re-encoded (EXIF/GPS stripped) before sending.
- **Follow-ups.** Each answer can be continued with follow-up questions (up to `FINDER_MAX_FOLLOW_UPS`). The AI
  gets the earlier questions plus a recap of its earlier answers, replies to the follow-up directly (`reply`) and
  returns a complete updated answer. Photos are kept `FINDER_PHOTO_HOURS` (default 24) so follow-ups can reuse
  them, then deleted (automatically, or with `python manage.py purge_finder_photos`). Free accounts get
  `FREE_ANALYSES` completed answers, follow-ups included; Premium is unlimited.
- **Catalog cache.** The catalog is cached and refreshed on any admin change; with several workers, set
  `REDIS_URL` so they share it (otherwise other workers refresh within 5 minutes).
- **Old data.** This API uses an email-based custom user model, so it starts with a fresh database; the old
  `db.sqlite3` (Soleil Skin analyses and test photos) isn't migrated.
