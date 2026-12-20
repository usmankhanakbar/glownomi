# Routes and user journeys

Proposed canonical routes; implement App Router links with direct-load, refresh, back/forward and accessible error handling. Stable slugs and IDs should be fixture-based. Route decisions are frontend proposals, not deployed API paths.

| Route | Required behavior |
|---|---|
| `/` | Homepage, hero, Finder query, concern chips, body area, duration, optional demographic, skin type and photo controls; results tabs; mock disclosure. |
| `/products/[slug]` | Product media gallery, save, share, add to routine, mock rating/pricing labels, Overview, Ingredients + detail drawer, Benefits, Concerns, Reviews, compare/alternatives. |
| `/compare` | Original GlowNomi intro; searchable two-product picker with recent examples, selected chips, explicit two limit; curated examples and browser-local recent history. |
| `/compare/[first]/[second]` | Two distinct valid product IDs; at-a-glance, ingredients, benefits, concerns, reviews, retailer preview, alternatives, similar comparisons; curated/recent below. Duplicate or unknown IDs -> helpful recoverable state. URLs are shareable routes but do not imply real external data. |
| `/shelves` and `/shelves/[id]` | Grid of default + custom shelves; create/edit; details with product search, status tabs, sort, selection, move and remove. Links from profile land on correct shelf. |
| `/routine` | Today, My Routine, Progress, Reminder Lab. Create/edit/switch/delete routines, main routine, add/search product, morning/evening/both, frequency, day selection, optional notes, pause, ordering, share preview. |
| `/profile`, `/account` | Demo profile (including shelf cards); account details and beauty preferences. Explicit local-only state. Auth simulations separate. |
| `/sign-in`, `/sign-up`, `/forgot-password` | Separate demo forms; validation, password visibility and strength without storing passwords; no real email, OAuth or session guarantees. |
| `/premium` | Feature preview and non-transacting checkout simulation; prices TBD; no gateway requests or payment fields. |
| `/tools`, `/tools/ingredients`, `/tools/alternatives`, `/tools/flags` | Tool index, illustrative outputs and clear unconnected states. Do not infer personal suitability. |
| `/about`, `/contact` | Informational pages; contact form cannot claim delivery. |
| `/admin` and subroutes | Owner-facing demo screens listed in product scope; each clearly warns no real access control. Never enter real credentials. |

## Primary flows and acceptance
1. **Finder → product → return:** enter query and optional concerns; filter sample catalog; select product; return preserves query, active filters and result tab in current session. Optional non-filter attributes must not be silently presented as influencing results. Photos remain ephemeral and explicitly unanalysed. Unsupported concerns produce honest message; no-results state can clear all relevant filters.
2. **Product → shelf:** Save opens shelf selector; add/remove allowed per shelf, duplicate prevention and visible persistence after refresh; shelf counts and profile cards agree. Owned status is per-shelf item; product may exist on multiple shelves.
3. **Product → routine:** select routine and AM/PM/both; if already present per period show a clear duplicate/partial-add result, never duplicate. View Routine opens the selected routine's builder and displays the step.
4. **Comparison:** search catalog, pick exactly two distinct products, remove/replace a choice, submit, browse result tabs without losing selection. Recent comparisons update only after opening valid comparison, deduplicate unordered pairs, are browser-local, and allow invalid IDs to recover.
5. **Routine:** create with valid name and main toggle; edit description; set AM/PM, everyday/every-other-day/specific days/as-needed/custom, notes and pause; arrange steps, switch routines; delete only after in-app confirmation with last-routine protection and deterministic main promotion. Check-ins reflect scheduled non-paused steps; progress reflects those check-ins. Unsupported alternation must be disabled and labelled coming later. Reminder preferences save locally but never send notifications.
6. **Shelf detail:** search + sort + status filters. In selection mode `Select all` means all *currently visible* items, selection is cleared when the visible set changes, move removes from source and adds once to destination, and remove requires explicit confirmation. Empty, no matches, duplicate and last-item states are clear.
7. **Share routine:** preview list/cover, edit title, copy a clearly disclosed snapshot URL or export a client-rendered image. No notes/profile/health details in URL; URL disclosure tells user what is included. A private reference site's access restrictions must not be presented as public link availability.
8. **Profile and premium:** demo profile changes visible after refresh; shelf cards go to their corresponding shelf. Premium shows preview-only pricing/features, no charge and no activation; demo auth never persists a password.

## Legacy reference compatibility
Existing prototype uses `/?view=...` and query `id`, `a`, `b` plus hash tabs. These are design references, not automatically valid Next.js routes. Provide redirects only where feasible with selected deployment mode; otherwise document migration/mapping. Never treat `my-progress` as shelves data migration without verified format. Historical Glow Garden entry points should not be exposed.
