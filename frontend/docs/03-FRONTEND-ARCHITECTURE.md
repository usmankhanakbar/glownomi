# Frontend architecture

## Baseline
Next.js App Router + React + TypeScript strict. Start from a current stable supported Next.js release compatible with the selected Node LTS; pin exact versions and commit the lockfile. Existing repository conventions win over defaults if a repo is supplied. npm for a new repo; no forced installation of global tools. CSS Modules plus design tokens is the default; Tailwind or a component library is acceptable only if the team chooses and visual consistency/accessibility are preserved. Favor small composable primitives over introducing many dependencies. Suggested tests: Vitest + React Testing Library for logic/components; Playwright for critical E2E across mobile/desktop Chromium, with Firefox/WebKit where installed. Versions must be chosen and recorded at build time.

## Proposed structure
```
src/app/                  # routes, metadata, layouts, not business logic
src/components/ui/        # button, dialog, field, tabs, toast, product image
src/components/layout/    # header, nav, footer, shell
src/features/{finder,products,compare,shelves,routines,profile,premium,admin}/
src/data/fixtures/        # canonical typed mock records
src/data/repositories/    # async interfaces, mock adapters
src/lib/                  # storage, validation, time, format
src/styles/               # tokens, global styles
public/assets/            # approved reference assets
specs/ or docs/           # this handoff, updated as decisions evolve
tests/{unit,integration,e2e}/
```
Use static/server-renderable components where possible and client islands for interactivity; browser storage and image APIs must only be accessed after mount. Server and client initial render must agree. Browser storage should be behind a provider with a loading state and validated, versioned schema. Do not use module-scope `window` or `localStorage`.

## Boundaries
- Components call domain repositories/hooks, never import data from rendered HTML or make ad-hoc external fetches. Stable type-safe interfaces return structured `Result`/error or typed exceptions; mock implementations can be synchronous internally but present async boundary for future API integration.
- Canonical product fixtures own title, brand, category, ingredient IDs, images and mock metadata; display context may use subsets only when marked as a preview. Comparison and detail must derive from the same fixtures. No duplicate hard-coded mock facts.
- User state (routines, shelves, check-ins, preferences, recent comparisons) belongs to browser; do not encode personal concerns, photos, credentials or routine notes in URLs. Derive counts; use stable IDs. Version each persisted envelope and offer migration/reset for invalid or incompatible data. Handle quota/disabled storage visibly without pretending to save. Avoid corrupting existing saved state by overwriting on hydration failure.
- Define time semantics explicitly: local calendar day for check-ins; every-other-day anchored to creation's local calendar date; selected weekdays user locale; as-needed/custom are flexible and labelled rather than implying automatic scheduling. Time zone and DST cases require tests. All state changes atomic at app level and errors surfaced.
- `sessionStorage` may preserve Finder query/supporting filters within tab; do not persist optional demographic/health data or photos without a product/privacy decision. User should see what was retained. localStorage is device/browser-specific and not secure.
- Share snapshot must be sanitized, bounded, schema-validated, versioned, safe against script injection, exclude notes/health/profile; fallback if Web Share/clipboard unsupported. A link may only work for users with access to the hosted site. No social post is sent automatically.

## Suggested commands, once configured
`npm run dev`, `npm run build`, `npm run lint`, `npm run typecheck`, `npm run test`, `npm run test:e2e`. Define scripts in package.json and execute what actually exists; distinguish browser download/setup failures from test failures. No blanket 100% coverage requirement: prioritize meaningful behavioral tests and documented gate coverage. CI should run lint, types, unit, build and Playwright smoke; avoid flaky time/network dependencies.

## Future backend boundary
Later Django API owns auth, sensitive data, user-scoped persistence, security, actual product/ingredient records, scoring, retailer/video/review/LLM integrations. Replace mock adapters via dependency injection and contract tests. Do not expose backend credentials in client bundles. Choose actual API paths, versions, authentication, consent and data protection during integration discovery. Vercel development and GCP production are future targets, not configured commitments. Keep App Router server features possible; do not force static export without an explicit hosting decision.
