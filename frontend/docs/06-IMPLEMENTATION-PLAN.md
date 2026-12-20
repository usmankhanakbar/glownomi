# Implementation plan and delivery gates

Do not implement the entire app in one uninterrupted change. After each milestone, run its checks and produce an evidence-based status. The owner wants frontend first with mock data and a final end-to-end QA run. Estimates below are sequencing, not promised dates.

## Phase 0 — discovery and project setup
Inspect this package and any existing repository, identify source provenance and whether new prototype changes exist, document deviations. Confirm only decisions that materially block progress; use defaults elsewhere. Scaffold Next.js App Router + TypeScript, select package manager and compatible versions, create CI scripts, baseline route shell, tokens, lint/type/unit/build. Deliver a running blank shell, architecture summary and prioritized task list. Do not deploy.

## Phase 1 — foundations and canonical fixtures
Design primitives and accessible header/footer; build typed deterministic catalog + brands/categories/ingredients fixtures and repositories; local persistence/provider with validation and reset; product image placeholders and truthful mock badges. Test fixture referential integrity, storage failure/version handling, responsive shell, keyboard menus. Gate: all tests, types and build pass.

## Phase 2 — Finder and product journey
Implement home/Finder including optional context and honest unsupported filters; result lists, product detail/gallery/tabs/ingredient drawer. Restore Finder session on return, but do not persist sensitive attributes without a decision. Cover clear filters, no results, unknown product, drawer focus, browser back/forward. Gate: query → result → detail → return E2E + per-view responsive visual checks.

## Phase 3 — shelves and profile
Default shelves and custom create/edit; add/save product, statuses, search/sort, selection/move/remove with safety confirmation; profile cards deep-link to shelf. Test unique membership, duplicates, selection filtered set, reload persistence, error state, missing product and path navigation. Gate: product → save → profile card → shelf → select/move on desktop and mobile.

## Phase 4 — routine and check-ins
Build CRUD, selected/main routine, add AM/PM/both, frequency/notes/pause/order, selected-routine handoff; Today checklist, progress and reminder preference preview. Test last-routine protection, delete confirmation and promotion, per-routine storage isolation, duplicates, linked/unlinked AM/PM updates, schedule dates, persistence failures. Gate: create → add → edit → check in → progress → delete isolated fixture E2E with evidence.

## Phase 5 — comparison and sharing
Build landing, picker, two-product result tabs, curated/recent, robust invalid links, export/share preview. Gate: select 0/1/2/3, remove/replace, compare reload/deep link, browser back/forward, canonical ingredient consistency, recent history and safe shared-snapshot tests.

## Phase 6 — secondary pages
Skin tools, account/auth demos, premium checkout preview, About/Contact, profile. P2 admin pages after P0/P1 are stable. Clearly mark simulation and implement navigation/validation but no real transport. Tests for local-only messages and no secret persistence. Admin mock CRUD/role preview should be tested separately; document there is no real authorization.

## Phase 7 — final audit and handoff
Execute `docs/07-QA-ACCEPTANCE.md` across screen sizes and installed browser engines. Record each scenario: environment, data, steps, expected, actual, pass/fail/blocked, evidence, bug ID and retest. Capture accessibility keyboard/focus, responsive screenshots, browser console/network, seeded and empty states, production build, hydration, persistence. Fix defects and rerun relevant tests then regression. Deliver code with exact run commands, assumptions, known gaps, decisions and unexecuted tests. Do not claim cross-browser or release readiness based on one environment.
