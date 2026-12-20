# GlowNomi — Next.js + Django

```
frontend/   Next.js 16 app (unchanged pages, components and theme; a data layer that can talk to the API)
backend/    Django 5.2 + DRF API at /api/v1/, built to the frontend's own data contracts
```

## Run both

Terminal 1 — API on http://localhost:8000:

```bash
cd backend
sh scripts/setup.sh            # Windows: powershell -File scripts\setup.ps1
. .venv/bin/activate           # Windows: .venv\Scripts\Activate.ps1
python manage.py createsuperuser
python manage.py seed_workspace --owner you@example.com
python manage.py runserver 8000
```

Terminal 2 — app on http://localhost:3000 (Node 26.13+, as the frontend README says):

```bash
cd frontend
cp env.example .env.local      # sets GLOWNOMI_API_URL and NEXT_PUBLIC_GLOWNOMI_API=on
npm ci
npm run dev
```

Without `.env.local` the frontend runs exactly as before: mock catalog, browser-only saved data and demo forms.

## How they connect

- `frontend/next.config.ts` forwards the browser's `/api/v1/*` to Django, so the API is same-origin for the browser:
  session and CSRF cookies just work and there's no CORS to configure. Server components fetch the catalog from
  `GLOWNOMI_API_URL` directly.
- Django serves the same catalog the frontend was built with (`seed_catalog` loads an export of
  `frontend/src/data/fixtures/catalog.ts`), so ids, slugs and URLs are identical. Start Django before
  `npm run build` when the API is on, because product pages are pre-rendered from it.

## What changed in the frontend

Only the data layer and form submit handlers; no CSS, layout or component structure changed. Everything new is
switched off unless `NEXT_PUBLIC_GLOWNOMI_API=on`.

| File | Change |
|---|---|
| `next.config.ts` (new) | `/api/v1` proxy to Django |
| `src/lib/api/*` (new) | fetch client with CSRF, error shape, session store |
| `src/data/repositories/products.ts` | reads `GET /api/v1/catalog/` when `GLOWNOMI_API_URL` is set, else the fixtures |
| `src/lib/storage/server-sync.ts` (new), `useSavedData.ts` | mirrors the saved-data envelope to the signed-in account |
| `features/account/AuthForms.tsx`, `AccountDetails.tsx` (new), `app/account/page.tsx` | real sign-up, sign-in, emailed reset code, sign-out |
| `features/contact/ContactForm.tsx` | sends the message |
| `features/premium/CheckoutPreview.tsx` | opens Stripe Checkout |
| `features/finder/*` (`AiPanels.tsx`, `useAiAnalysis.ts` new) | AI answer, matched products, videos and natural care ideas in the existing tabs |
| `features/admin/AdminProvider.tsx` | loads and saves the /admin workspace via the staff API |
| `tests/unit/server-sync.test.ts` (new) | sync conflict and safety tests |

Copy changes only appear in connected mode where the demo wording would otherwise be untrue (for example
"No account is created").

## Known limits

- Curated comparison pairs and the profile's option lists still come from the bundled fixture on the client;
  Django holds the same data. Edit `frontend/src/data/fixtures/catalog.ts`, run
  `node --experimental-strip-types backend/scripts/export_catalog.mts`, then `python manage.py seed_catalog`.
- The admin Integrations panel keeps its preview buttons; real connection status is in `GET /api/v1/admin/state/`.
- Signing in on a browser that has saved data but no sync history adopts the account's copy if the account already
  has data (no merge).
