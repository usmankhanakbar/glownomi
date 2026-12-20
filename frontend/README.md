# GlowNomi frontend

A responsive Next.js and TypeScript frontend for GlowNomi, an inclusive beauty discovery platform. It runs entirely on fictional mock data and the browser's own storage: there is no backend, real account, payment, messaging or AI.

## Requirements

- Git.
- **Node.js 26.13 or a later 26.x release** (the Node 26 LTS line; `package.json` enforces `>=26.13.0 <27` as a warning). npm 11 comes with it.
- On the main development PC, use the project's own runtime at `D:\work\Projects\glownomi-runtime\node-v26.13.1-win-x64`. The system Node on that PC (26.12.1) predates the LTS release, so don't use it.

## Set up

PowerShell, from the repository root:

```powershell
$env:Path = "D:\work\Projects\glownomi-runtime\node-v26.13.1-win-x64;" + $env:Path
$env:NEXT_TELEMETRY_DISABLED = "1"   # optional: turns off Next.js usage telemetry
npm ci
npx playwright install chromium      # once per machine, for the end-to-end tests
```

In Git Bash, the PATH line is `export PATH="/d/work/Projects/glownomi-runtime/node-v26.13.1-win-x64:$PATH"`. On other machines, install Node 26.13 or later from nodejs.org and skip the PATH line.

## Run and check

| Command | What it does |
|---|---|
| `npm run dev` | Development server at http://localhost:3000 |
| `npm run build`, then `npm run start` | Production build and server at http://localhost:3000 |
| `npm run lint` | ESLint |
| `npm run typecheck` | Generates Next.js route types, then runs `tsc --noEmit` |
| `npm run test` | Unit tests (Vitest with jsdom) |
| `npm run test:e2e` | Builds the app, serves it on port 3100 and runs the Playwright smoke tests on desktop and mobile Chromium |

Playwright uses two workers; more have exhausted memory on the 16 GB development PC.

## Project layout

```
src/app/                routes and the root layout
src/components/ui/      shared components: button, confirm dialog, text field, tabs, status message, badge, product image
src/components/layout/  header, navigation menus, footer, saved-data notice, page placeholder
src/data/               typed fictional catalog and its async repository
src/lib/storage/        versioned browser storage
src/styles/             design tokens and global styles
tests/unit/             Vitest tests
tests/e2e/              Playwright smoke tests
docs/                   specification, decisions and current status
reference-prototype/    static design reference (not part of the app)
```

## Connecting to the Django API

The Django API lives in `../backend`. Copy `env.example` to `.env.local` to turn on real accounts, synced shelves and
routines, the AI Finder, contact, Premium checkout and the staff admin; see the repository's root `README.md`.
Without it, everything below still holds.

## Data and privacy

Every product, brand, price, rating and ingredient list is fictional and labelled as an example. One catalog in `src/data` feeds every product view. Anything the app saves stays in this browser's `localStorage`, in one versioned entry named `glownomi:saved-data`, and nothing is sent to a server. If the browser blocks storage or the saved data can't be read, the site says so and offers a reset instead of overwriting it.

## Documentation

Read `CLAUDE.md` first. The documents in `docs/` are the specification. `docs/STATUS.md` records the current milestone, verification results and open decisions, and `docs/09-DECISIONS-AND-HANDOFF.md` records decisions and deviations. When the prototype and the documents disagree, follow the decision log, and ask the owner when a product decision is needed. Update the relevant document in the same change as the code.

## Reference prototype

To view it, open a terminal in `reference-prototype/` and run `py -m http.server 4173` on Windows (or `python3 -m http.server 4173` elsewhere), then open http://localhost:4173/. It must be served from that folder. Its pages use URLs such as `/?view=my-routine`, `/?view=shelves`, `/?view=compare-products` and `/?view=product&id=1`. Legacy files in it, including Glow Garden, are out of scope.

The prototype is visual and behavioural evidence, not a source of truth for product facts or feature promises. Reference snapshot: source commit `8ae745394753c36fe71e7c4527aa67ddd42d7654`, inspected 18 Nov 2026. Copying its images, logo or fonts into the app needs a rights review first.
