# QA strategy and acceptance

## Evidence rules
Every claim of pass must identify actual tested build/commit, environment, data state, test steps and observed outcome. Track `PASS`, `FAIL`, `BLOCKED`, `NOT RUN`; do not substitute source review for an interaction test. Use isolated disposable fixtures and never delete real user data. Record a defect with severity, reproduce steps, expected/actual, screenshots when useful, and retest result. Final completion requires zero unexplained P0/P1 defects, or owner explicitly accepts them.

## Regression matrix
| Domain | Required tests |
|---|---|
| Shell | nav dropdown click/keyboard/touch, link direct entry and browser history, skip link, responsive layouts, unknown route, logo/footer. |
| Finder | blank, matching and no-match queries, unsupported multiple concerns, filter combinations, clear, result tabs, back from product preserves supported session state, input focus and label spacing, upload validation without sending data. |
| Products | all detail tabs, gallery, ingredient drawer open/close/escape/focus, unavailable image/list, save/add duplicate and multiple destination flows, invalid product. |
| Compare | 0/1/2 selection, third blocked, replace, search/no results, deep links, same or missing IDs, tab content, canonical ingredient parity, curated and recent dedup, reload, history. |
| Shelves | create/edit/empty/search/sort/status, add duplicate, filtered select-all, clear selection on filter change, move to existing/new with duplicate handling, remove confirmation, destination/source after reload, profile card links. |
| Routines | create/switch/main/rename, last routine guard, deletion confirm/cancel and promotion in isolated disposable data, add both and duplicate, per-period edit/notes/apply-both, pause/reorder, time schedule incl timezone/DST, checkin and progress, stale product, storage failure and reload. |
| Share | preview variants/title, copy fallback, sanitized snapshot decode/invalid data/long data, no notes or profile in URL, availability disclosure, download behavior if supported. |
| Account/Premium | valid/invalid demo fields, no password storage, password visibility/strength, all sections, no real social requests; preview checkout including explicit no payment. |
| Admin | navigation plus local mock CRUD and filtering of catalog, customers, content, membership, team, integrations/settings/activity; verify labels are simulations and no actual access/security/connection is implied. |
| Quality | unit/domain/integration, E2E desktop+mobile, a11y keyboard/screen-reader semantics/axe where feasible, hydration/console/network errors, 200% zoom, storage disabled/quota/invalid JSON, reduced motion, supported browser engines. |

## Prior prototype observations — open, not automatically fixed
- Product details and comparison show different fictional ingredient sets for Daily Dew. Single fixture must supply all surfaces.
- Reminder Lab appears accessible despite old premium comparison calling it paid. Label entitlement undecided pending owner decision.
- Earlier focused checks passed the search-to-routine and shelf move flow, but they were performed on the static prototype, not on the future Next.js implementation.
- Prior checks did not verify full mobile/other browsers, final deletion, shelf removal, all profile links, detailed admin CRUD/roles. Treat these as explicit untested items, not passes.
- The prototype's data and integrations are fictional/unconnected. Its admin page has no real authorization; a production backend must enforce authorization.

## Completion report
List tests actually executed, commands/versions, viewport/browser coverage, outcomes and outstanding defects or blockers. Distinguish unimplemented integrations from broken frontend behavior and distinguish static mock acceptance from production readiness. Never label the whole system fully tested when real APIs or payment/auth delivery don't exist.
