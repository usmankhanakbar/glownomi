# Decisions, risks and provenance

## Confirmed from user direction
- Build frontend first with mock data using Next.js; owner plans Claude Code + ECC; no claim that Claude/ECC is already installed.
- Keep GlowNomi style, use reference images for behavior not copied brand. My Routine and Shelves and Compare are core; Tools dropdown links to each.
- Replace top-level My Progress with Shelves while retaining routine's progress view; remove Glow Garden.
- Require stepwise implementation with QA after each milestone followed by a genuine full flow regression.

## Recommended defaults, subject to implementation review
TypeScript, App Router, npm for greenfield, server-rendered shell + client interactive islands, CSS Modules, Vitest/RTL and Playwright, stable mock adapter boundaries, browser-local data with explicit no-sync, USA/USD example. Select versions at build time; no claim these are pre-installed. Use normal Next server build for flexibility, not static export by default. Owner chooses typography/asset licensing, final free/premium boundary and API details before live integration.

## Carry-over findings
See `07-QA-ACCEPTANCE.md` for exact tested vs untested boundaries and the two consistency issues. The provided reference is a static HTML/CSS/JS app with sample products and browser localStorage, not production Next.js or a secured admin panel. Some orphan files still mention removed experiences; absence of a linked UI is not proof those features are gone. Do not reproduce them. Destructive actions should use controlled disposable test data, and actual user data should never be erased in QA.

## Open items for the owner
1. Confirm ECC means affaan-m/ECC and whether it is already installed; do not reconfigure existing setup blindly.
2. Confirm any newer visual prototype/version and rights to images, logos and fonts before deployment. Resolved for the prototype assets on 2026-11-21: the owner approved the logo and authorized publishing the prototype photos, banner and icon the app uses (see "Prototype imagery and sample data in production").
3. Decide free/premium entitlements; keep Reminder Lab as a clearly labelled preview until decided.
4. Determine whether and when public routine sharing is in scope, including privacy and destination access.
5. Decide final product data sources, real-content rights, backend/API contracts, auth and payment providers at a later integration stage.
6. Production copy: the hero eyebrow "Your intelligent beauty finder" is the prototype's wording, kept for visual parity. The Finder is a word and tag match, not AI. Decide the production wording before launch.
7. Reminder Lab: the prototype also asks for a preferred channel (In-site, Email, SMS, Calendar) and "Respect quiet hours". The app's saved reminder data has only on/off and two times, and no messages are sent. Decide whether to add these preference-only fields to the data contract (docs/04).

## Source evidence
- Static reference snapshot: GlowNomi source commit `8ae745394753c36fe71e7c4527aa67ddd42d7654`; the archive contains `dist` only, no Git metadata, user-local storage, secrets or backend. Reference preview previously deployed as a private site. The snapshot reflects this conversation's latest inspected state; check for newer updates before implementation.
- ECC official repository: https://github.com/affaan-m/ECC (installation/commands change; verify current README).
- Claude Code project instructions: https://code.claude.com/docs/en/memory
- Next.js component boundaries: https://nextjs.org/docs/app/getting-started/server-and-client-components

## Package ownership
The docs are a starting baseline; evolve them in the development repo, with a change note and date. Do not treat external site screenshots or prototype content as authority for medical/product claims. If requested functionality contradicts a user decision, flag it before implementing.

## Change notes

### 2026-11-18: Phase 0 deviations
Details and evidence are in `docs/STATUS.md`.
- **Repository:** the frontend is built on local branch `frontend/phase-0`, created from `main` of `Bytealis/glownomi.com` at `519ccee`. The owner chose this to keep the repository's history (Assignment 1 had proposed a fresh history). The handoff package was copied to the repository root unchanged (73 files, SHA-256 verified), and the original handoff folder is untouched.
- **Superseded inherited files:** this package's `CLAUDE.md` replaces the old root `CLAUDE.md`. These stay on disk, superseded, until the owner decides: `handoff/` (the earlier specification), `.claude/settings.json` (Ruflo and claude-flow settings), `.claude/rules/ecc/**` (ECC common and TypeScript rules) and `.mcp.json` (no servers). They were read as text only and not activated. The inherited ECC testing rule demands 80% coverage; doc 03 (no blanket coverage threshold) governs unless the owner decides otherwise.
- **Node:** the build uses Node 26.13.1 LTS ("Lithium") from a project-specific folder outside the repository, because the system's Node 26.12.1 predates Node 26's LTS release. `package.json` requires `>=26.13.0 <27`.
- **Tool versions:** TypeScript 5.9.3 and ESLint 9.39.5 follow the ranges set by `create-next-app` 16.4.6. TypeScript 7 and ESLint 10 are not used: Next's ESLint plugins do not accept ESLint 10. npm marks ESLint 9 as no longer supported.
- **Design:** system fonts replace the prototype's Google Fonts until font rights are confirmed. Body text uses a 16px base instead of the prototype's 9–13px. Muted text uses `#5c6b62` instead of the prototype's `#718277`, which reaches only 3.8:1 on cream and fails WCAG AA for small text.
- **Icon:** the app declares an empty icon, so browsers don't request a missing `/favicon.ico`. The real GlowNomi icon waits for the asset rights review.
- **Reference assets:** no prototype images, logo or fonts are in the app, and there is no `public/` folder yet.

### 2026-11-18: Phase 1 decisions and deviations
Details and evidence are in `docs/STATUS.md`.
- **Owner decisions applied:** Daily Dew has the partial fictional list Water, Glycerin, Ceramide NP. Everyday Mineral SPF's ingredient information is unknown. This settles the product-page and comparison mismatch for these two products. No colour tones or safety scale are used anywhere.
- **Catalog:** 10 fictional products. Six follow the prototype's `finder.js` entries; four are new (two masks, a gel moisturizer with a deliberately long name, and a balm with no image, price or rating). Ratings are per product, marked mock, and some are empty. No ingredient list claims to be complete.
- **Navigation (proposal):**
  - Explore holds Discover products, Skin tools, About GlowNomi and Contact; Tools keeps the three fixed items.
  - The prototype's Explore panel browsed categories; category browsing joins Explore with the Finder in Phase 2.
  - `/tools`, `/about` and `/contact` exist as placeholders so no menu link is dead.
  - Sign-in, sign-up and Premium stay out of the header until the auth and entitlement decisions are made.
- **Menus:** built as disclosures (a button with a list of links), not ARIA application menus. Hover opens them for mouse users, and a click, tap or keyboard press pins them. Only one is open at a time.
- **Storage:**
  - Everything saved lives in one versioned entry, `glownomi:saved-data`, at version 1 with no feature data yet.
  - Unreadable or newer data is never overwritten, and a reset needs confirmation.
  - Older versions will migrate when version 2 exists; a version below 1 is treated as unreadable.
- **Components deferred** until a phase needs them: toast, select, textarea, chips, skeleton, empty state and drawer. Status messages cover in-page notices for now.
- **Settings retired:** the Ruflo and claude-flow configuration left in `.claude/settings.json` after commit `519ccee` disabled Ruflo, and the empty `.mcp.json`. Kept: the `.env` read-deny rules and the ECC rules in `.claude/rules/ecc/`. The old `handoff/` folder is a document, not a setting, so it stays pending.
- **Testing:** Playwright runs Chromium only, on a desktop (1440×900) and a mobile (Pixel 7) project. Firefox and WebKit are left for the Phase 7 audit.

### 2026-11-18: Phase 2 decisions and deviations
Details and evidence are in `docs/STATUS.md`.
- **Matching:** a transparent word match, not semantic search.
  - Case-insensitive, over name, brand, category, concern labels, skin types, ingredient names and tags.
  - Common words are skipped and a basic plural rule applies.
  - Every known word must match; words no example product mentions are ignored and shown.
  - Concerns match any selection, skin types match any selection, and the two groups combine.
- **Result tabs** follow the prototype: Question analysis (the default), Relevant products, Relevant videos, Natural care ideas, Review insights. The last three are labelled "Preview only" and show nothing.
- **Unsupported concerns (proposal):** Fine lines, Redness and Uneven texture can be picked, but no example product is tagged with them, so they are shown as not changing the results. They are never stored.
- **Context fields:** body area, how long, gender and age range come from the prototype. They are optional, don't affect matching, are kept in page memory only, and are never stored or put in a URL. The prototype's "Self-describe" free-text gender option is omitted, to avoid collecting free text.
- **Search memory:** the query, supported filters and selected result tab live in `sessionStorage` for the current tab only, are validated on load, and are cleared by Start over. URLs carry no search state.
- **Photo:** a page-only preview of a JPEG, PNG or WebP up to 10 MB. Never analysed, uploaded or stored.
- **Product page:** tabs are Overview, Ingredients, Benefits, Concerns and Reviews (preview only). Ingredients open a modal drawer. Save, Add to Routine and Compare are not shown, only a note that they come later.

### 2026-11-18: Phase 3 decisions
- **Default shelves:** Owned, Wishlist, Liked and Disliked, from the prototype. They always exist and can't be renamed.
- **Custom shelves:** can be created and edited, with names required, at most 40 characters and unique ignoring case. Deleting custom shelves isn't built yet.
- **Shelf entries:** a status per entry (Unopened, In use, Empty), with new entries starting as Unopened. A product can appear once per shelf and on any number of shelves.
- **Storage:** shelves are the `shelves` slice of `glownomi:saved-data`, still version 1 because the slice is additive. Each change is one write; an unreadable slice is reported, never overwritten.
- **Moves:** when the destination already holds a product, the destination entry and its status are kept and the source entry is removed.
- **Product page:** offers a "Save to shelves" checkbox per shelf. Add to Routine and Compare stay deferred.

### 2026-11-18: Phase 4 decisions
Details and evidence are in `docs/STATUS.md`. Items marked *proposal* are choices the brief left open; the owner can reverse them.
- **Storage:** routines are the `routine` slice of `glownomi:saved-data`, still version 1 because the slice is additive and shelves are untouched. The slice holds the selected routine, the routines with their steps, the check-ins and the Reminder Lab preferences.
  - Until the user saves something, a default "My routine" (main) is shown; it is written on the first change.
  - Every change re-reads storage and saves with one write, so a failed write changes nothing and shows "This browser couldn’t save the change, so your routine is unchanged."
  - Any malformed field makes the whole entry unreadable; it is reported and never overwritten. The parser does repair three things that could only come from older or tampered data: it keeps exactly one main routine (the earliest-created one marked main, otherwise the earliest-created), drops a repeated routine id, and drops a second step for the same product and period.
- **Routines:** names are required, at most 40 characters and unique ignoring case; descriptions are optional. A new routine becomes the selected one, and the main one only when "Make this my main routine" is ticked.
- **Deleting:** the confirmation says the routine, its steps and its check-in history will be removed and can’t be restored, and names the routine that will become main. The last routine can’t be deleted (the button is disabled, with the reason shown). Deleting the main routine promotes the earliest-created routine left, by creation time rather than list order. Removing a single step keeps its past check-ins.
- **Selection *(proposal)*:** the routine switcher saves the selected routine. "View My Routine" links carry the routine and step in the URL; that routine is shown until the user picks one, without changing the saved selection, so the product page keeps defaulting to the routine the user last chose. A plain link to `/routine` starts fresh on Today.
- **Adding products:** the product page and the builder share one control.
  - On the product page it defaults to the selected routine, and the user can choose another. The control offers AM, PM or Both.
  - A product already in a period is never added twice. The message names the period, and "View My Routine" opens the builder with that existing step marked "From the product page" and focused.
  - Adding Both when one period exists adds only the missing period and leaves the existing step exactly as it was.
  - New steps are daily, last in their period, and dated with the local date they were added.
- **Editing steps:**
  - Each step has its own editor for how often, the weekdays, a custom label and notes, with an explicit Save. Pause or Resume, Move up or down, and Remove act at once.
  - Removing a step asks no confirmation *(proposal)*: the step can be added again, and its history is kept.
  - "Apply these changes to both AM and PM" appears only when the same product is in the other period. It starts unticked, and when ticked it copies only the fields changed in that edit.
- **Scheduling:**
  - Dates are local calendar days ("YYYY-MM-DD"). Day arithmetic runs on those strings in UTC, so daylight-saving changes can't shift it.
  - Today re-renders at the next local midnight, including 23- and 25-hour days.
  - "Every other day" counts from the date the step was added, even if the frequency is changed later. "Specific days" needs at least one weekday.
  - "As needed" and "Custom" are flexible: never due, listed separately on Today, saved as flexible check-ins and counted separately.
  - Rotating or interchangeable products appear only as a disabled "Rotate between products (coming later)" option.
- **Check-ins and progress:** a check-in is saved per routine, step and local date, with its kind (scheduled or flexible) fixed when it is made. Progress counts recorded check-ins for the last seven local dates, so later schedule edits can't change past days.
- **Reminder Lab:** one set of preferences (on or off, morning time, evening time) saved in this browser, labelled "Preview · final availability TBD", and saying that no notifications are sent. Not per routine *(proposal)*.
- **Kept out of Phase 4:** notification delivery, Premium enforcement, routine sharing and Glow Garden. Compare stays deferred to Phase 5.

### 2026-11-18: Phase 5 decisions
Details and evidence are in `docs/STATUS.md`. Items marked *proposal* are choices the brief left open; the owner can reverse them.
- **Routes:** `/compare` is the picker. `/compare/[first]/[second]` takes catalog product ids, as doc 02 says, in the order given.
- **Picker:**
  - Search uses the Finder's word matching over the same catalog fields; an empty search lists every product.
  - The choices are kept in the URL (`?first=…&second=…`) without adding history entries. So the product page's "Compare with another product" link (`?first=<id>`) opens the picker with that product chosen, and Back from a comparison returns to both choices. Unknown or repeated ids in the link are ignored *(proposal)*.
  - With two chosen, the other products' Add buttons stay focusable but are marked unavailable; using one explains "You can compare two products at a time. Remove or replace one to choose another."
  - Replace keeps the product's position (first or second); Keep cancels it. Remove frees the slot.
- **Comparison page:**
  - Tabs: At a glance (the default), Ingredients, Benefits, Concerns, Reviews, Retailer preview, Alternatives and Similar comparisons.
  - The chosen tab isn't kept in the URL, so a reload or another comparison opens on At a glance *(proposal)*.
  - Every value comes from the same catalog records as the product pages. The ingredient panel is one shared component, so Daily Dew's partial list and Everyday Mineral SPF's "unavailable" note read the same on both pages.
  - Reviews and Retailer preview are labelled "Preview only" and show only the fictional rating or price.
  - Alternatives are the other catalog products in the same category, labelled as not recommendations. Similar comparisons are curated pairs that share a product or a category.
- **Links that can't be compared:**
  - The same product twice, or an id that isn't in the catalog, opens "These products can’t be compared". It explains which, and offers the picker with any known product already chosen. Unknown ids are shown as text, shortened to 40 characters.
  - The page is titled "Comparison not available" and marked not to be indexed. It returns status 200 rather than 404 *(proposal)*, because a 404 would replace the recovery with the generic not-found page.
- **Curated examples:** five fictional pairs, `curatedComparisons` in the catalog fixtures. Unit tests check that each names two different existing products and that no pair repeats.
- **Recent comparisons:**
  - They are the `recentComparisons` slice of `glownomi:saved-data`, still version 1. Only a valid comparison page records a view.
  - A/B and B/A are one entry. The list is newest first, in the order last viewed, and keeps at most 6 *(proposal)*.
  - Entries for products no longer in the catalog are hidden. There is no "clear history" button *(proposal)*.
  - The list is history only: unreadable entries are dropped when read. A slice that isn't a list makes the whole entry unreadable, like any other slice.
  - A failed write leaves storage unchanged, and the page says the comparison couldn't be saved to the recent list.
- **Routine image export:**
  - It lives in My Routine under "Export as an image". "Preview image" opens:
    - a title field: the routine name by default, at most 70 characters, as in the prototype;
    - a List or Cover layout choice;
    - the canvas preview, with a plain-text list of exactly what the image includes;
    - "Download image": a PNG, 1,080 px wide, named `glownomi-routine.png`.
  - The image model holds only the chosen title and product names grouped by AM and PM, in routine order. Notes, schedules, check-ins, reminders, photos and anything personal are never passed to the drawing code.
  - Paused steps and products no longer in the catalog are left out, and the preview says how many *(proposal)*.
  - Edge cases:
    - An empty routine explains why there is nothing to export.
    - A blank title shows an error and disables the download.
    - Long titles wrap to three lines (List) or four (Cover), ending with "…".
    - Any drawing or encoding failure says "This browser couldn’t create the image, so nothing was downloaded."
  - The image is made in the browser: nothing is uploaded and no link is created.
- **Linked AM/PM steps (correction to Phase 4):**
  - Phase 4 linked any AM and PM steps for the same product, so "Apply these changes to both AM and PM" also appeared for steps added separately.
  - Steps added together with "Both" now share a pair id (doc 04's `pairId`, named after the first step's id), and only those are linked.
  - A period added later stays independent *(proposal)*. That includes the missing half added by a "Both" partial add.
  - Removing one half leaves the other on its own.
  - Steps saved before Phase 5 have no pair id, so pairs made then are now treated as independent. Such data exists only in development browsers.
- **Tabs:** on screens 48rem and wider, a tab row that doesn't fit now wraps instead of scrolling sideways; the comparison page has eight tabs. Narrower screens still scroll.
- **Kept out of Phase 5:** public routine links and snapshot URLs, uploads, Web Share and copy-link actions, and anything beyond the brief.

### 2026-11-19: Migration to `D:\work\Projects\glownomi.com`
- **Before:** the target wasn't a Git repository and held only the original `GlowNomi_Claude_Code_Handoff/` package. The Phase 5 work was still in `D:\work\Projects\glownomi-frontend` (branch `frontend/phase-0`, HEAD `519ccee`), unchanged since the Phase 5 final tree `5259d2f`.
- **Backups:** both folders were backed up first and verified by extraction and sha256, in `glownomi-snapshots\migration-2026-11-19`:
  - `glownomi-frontend`: 1,606 files, including `.git`, all uncommitted work and the test traces. It leaves out `node_modules` and `.next`, which can be rebuilt.
  - `glownomi.com`: 73 files.
- **Copy:** `robocopy` without mirror or purge, so nothing in the target was deleted or overwritten.
  - It brought `.git`, every uncommitted change, `node_modules` and `test-results`. Only the `.next` build output was left out and rebuilt.
  - No path existed in both folders, so there were no conflicting edits.
  - Every copied file matches the backup by sha256 except `.git/config`. VS Code's Git extension added a `vscode-merge-base` line to it seconds after the copy; it is local editor metadata and was left as it is.
  - The old checkout is intact.
- **Handoff folders:**
  - `/GlowNomi_Claude_Code_Handoff/` and `/handoff/` are now in `.gitignore`.
  - `handoff/` had 17 files tracked since the old clone. They were removed from the index with `git rm --cached` and stay on disk. That is a staged change, not a commit; `git restore --staged handoff` undoes it.
  - Neither folder now has tracked files.
- **Snapshot after migrating:** the Phase 5 state as migrated is tree `8938b2d`, 203 files, in `glownomi-snapshots\phase-5-post-migration-2026-11-19`. It differs from `5259d2f` only by those 17 untracked files and the 4 `.gitignore` lines, and it is the base of the Phase 6-only diff.
- **Not done:** adding the original handoff folder to ESLint's ignores. ECC's config-protection hook blocked the edit to `eslint.config.mjs`. `npm run lint` therefore reports 18 warnings (0 errors) from `GlowNomi_Claude_Code_Handoff/reference-prototype/`.
- **Found:** Vitest fails every test file ("Cannot read properties of undefined (reading 'config')") when Node's working folder starts with a lowercase `d:`. That is how this workspace opens shells, and it would affect `npm test` in a VS Code terminal. From `D:\…` it passes, and Playwright and Next are not affected. *Proposal:* reopen the workspace as `D:\work\Projects\glownomi.com`.

### 2026-11-19: Phase 6 decisions
Details and evidence are in `docs/STATUS.md`. Items marked *proposal* are choices the brief left open; the owner can reverse them.
- **Account:**
  - The account details (name, email, plan) are fictional, read-only and never stored *(proposal)*.
  - Only the documented `BeautyProfile` is saved, as the `beautyProfile` slice of `glownomi:saved-data`, still version 1. Unknown choices are dropped when it is read, and a value that isn't an object is reported like any other unreadable slice.
  - The choices come from the catalog (skin types, concerns, ingredients), plus five fictional interests *(proposal)*. They don't change Finder results.
- **Profile:** shows a summary of the preferences and keeps the shelf cards and their links.
- **Sign-in, sign-up and reset demos** (`/sign-in`, `/sign-up`, `/forgot-password`):
  - The inputs have no `name` attribute and live only in component state, which is cleared when a demo finishes. Nothing is stored, sent, logged or put in a URL, and every screen says no account is created and no email is sent.
  - Strength feedback (sign-up and new password) uses the prototype's rules: 12 or more characters, a letter, a number and a symbol.
  - The reset shows its fixed demo code, 123456, on screen *(proposal)*.
- **Contact:** checks the name, email, a topic from five *(proposal)* and a message of 20–1,000 characters. The preview says nothing was sent or saved, and nothing is.
- **About:** original copy about GlowNomi and this prototype.
- **Skin tools:**
  - Routes: `/tools`, plus `/tools/ingredients`, `/tools/alternatives` and `/tools/flags` as one route; any other tool is a 404.
  - Every result is labelled illustrative and repeats that example ingredient lists are partial. A product whose list is unavailable is shown as "can’t check".
  - The flags tool uses the saved "Ingredients to avoid" list only when asked.
- **Premium:** `/premium` and `/premium/checkout`.
  - Prices show "Price TBD".
  - Reminder Lab and longer ingredient explanations show "Preview · final availability TBD", and search limits are TBD. Which rows count as disputed is a *proposal*.
  - Features not built show "Coming later · availability TBD".
  - There are no payment fields, no requests, no activation and no feature gating.
- **Admin demo:** `/admin` plus eight sections: Catalog (products, brands, categories, ingredients and import review), Customers, Content, Memberships, Team, Integrations, Settings and Activity.
  - **Data:** separate fictional seeds with their own product and brand names. They are held in memory by the admin layout only, start over on reload and never touch `glownomi:saved-data`.
  - **Roles:** Owner, Catalog manager, Content manager and Viewer, labelled as a preview. The demo's rules check them, but nothing enforces them.
  - **Changes:** every change goes to Activity, with times shown in UTC so the page renders the same everywhere. Integrations always show "Not connected".
  - The admin isn't linked from the customer navigation *(proposal)*, and its pages are marked not to be indexed.
- **Kept out of Phase 6:** real sign-in, email, payments and feature gating; real admin access control; saving admin data.

### 2026-11-19: Phase 7 decisions (acceptance run)
Details and evidence are in `docs/STATUS.md`. Items marked *proposal* are choices the brief left open; the owner can reverse them.
- **Scope settled by the brief:** local PNG export is the approved sharing scope. Public routine links, copy fallback and snapshot decoding are outside the acceptance criteria.
- **Fixes:**
  - The admin Integrations buttons' accessible names now contain their visible text.
  - Product pickers on shelf and routine pages no longer push a 360px screen sideways.
  - The Explore and Tools menu buttons focus themselves when clicked, so Escape closes a menu opened by mouse in Safari too.
  - Storage-failure tests now wait for the app's first saved-data read before breaking storage.
- **Cross-browser testing:** Firefox 159.0 and WebKit 27.2 (the builds matching Playwright 1.65.1) are installed and were run, but they aren't in the project's Playwright config; their config is kept with the Phase 7 evidence. Adding them to regular runs is for the owner to decide.
- **WebKit findings kept as they are *(proposal)*:**
  - Cancelled link prefetches reported as page errors: the tests are left strict, and the owner can choose a narrow filter.
  - Safari's Tab skipping links by default.
  - Focus returning to the page after a mouse-opened dialog closes in Safari (keyboard users are unaffected).
- **Product media gallery:** not built. docs/02 lists a "Product media gallery", but the docs/04 contract has one `image` per product. Each product shows one labelled image or placeholder until the owner decides.
- **Navigation stall:** the cause and severity stay open. The new server-side timestamps place the delay between the browser and the server process, not in rendering, and the stall appears in Chromium and WebKit but not Firefox. A second environment is still needed.
- **Unchanged and still blocked:** the ESLint ignore for the handoff copy (config-protection) and coverage measurement (it needs a coverage dependency).

### 2026-11-19: Phase 7 closeout decisions
Details and results are in `docs/STATUS.md`.
- **Product gallery (D4 closed):**
  - The contract adds `MockImage.view` and `Product.additionalImages`, allowed only with an `image`.
  - The gallery uses the app's own local illustrations. The prototype's photos stay unused until image rights are approved (docs/04).
  - Products with one image or none render as before.
- **Safari focus (D2 closed):** the shared `Button` and the ingredient buttons focus themselves on click, so dialogs, drawers and menus return focus in Safari as in other browsers.
- **WebKit prefetch errors (D3 closed):** only the traced case is set aside: the cancellation message for a same-origin `_rsc` prefetch while a full-page navigation is pending. A self-check test proves genuine errors are still reported.
- **Keyboard tests:** they check whether Tab reaches links, and only WebKit may skip them.
- **Coverage:** `@vitest/coverage-v8` 5.1.1 was added as an exact dev dependency, run as `npm run test:coverage`. The result, 33.81% of lines, fails the 80% gate, and that is recorded as a commit blocker.
- **ESLint:** the owner added both handoff folders to `globalIgnores` in `eslint.config.mjs`, with config-protection left on. Lint now reports 0 problems.
- **Navigation stall (D1):** accepted as a limitation for local demos, by owner decision.
  - A Linux container had 0 stalls in 588 executions, against stalls on Windows.
  - AVG was confirmed to intercept HTTPS from the Docker VM. For package installs, npm trusted AVG's public root certificate, with certificate checks left on.
  - Docker Desktop and the owner's `moneyprinterturbo` containers are left running.
  - The container command was:
    `docker run --rm --init --ipc=host -e CYCLES=3 -e IDLE=120 -v "D:/work/Projects/glownomi.com:/src:ro" -v "<scratchpad>:/work:ro" -v "D:/work/Projects/glownomi-snapshots/phase-7-closeout/docker-run:/out" mcr.microsoft.com/playwright:v1.65.1-noble bash /work/docker/run.sh`
    In Git Bash it needs `MSYS_NO_PATHCONV=1`. A copy of `/work/docker` and `/work/scripts` is in `glownomi-snapshots\phase-7-closeout\`, while `reqlog.cjs` is in `phase-7-stall-traces\scripts\`.
- **Still open:** real Safari, screen readers, real zoom in Firefox and WebKit, Vitest from lowercase `d:\`, commit identity, and the 50-line rule.

### 2026-11-19: Visual parity with the reference prototype (local branch `visual-parity`, in progress)
The owner asked for pixel parity with `reference-prototype/`. Documented decisions and accessibility still win; each resulting difference is reported in `docs/STATUS.md`. Milestone 1 covers the shared shell and the homepage.
- **Reversed by the owner on 2026-11-19:**
  - Text sizes follow the prototype (15px body, 8–13px labels) instead of the Phase 0 16px base.
  - Typefaces are the prototype's DM Sans and Playfair Display. Both use the SIL Open Font License; `next/font` downloads them at build time and the site serves them itself, with the prototype's weights and no italic files, so italics are synthesized as in the prototype.
  - The header shows Sign in, Sign up, My account and Premium, as in the prototype (reverses the Phase 1 proposal). Their pages stay demos.
- **Kept for accessibility (open differences):**
  - Text colours below WCAG AA at their size use the nearest darker shade that reaches 4.5:1. Each is marked `contrast: prototype #…` in the CSS.
  - Focus rings stay ink; the prototype's `#c38d86` is 2.7:1.
  - The hero carousel adds a pause/play button (WCAG 2.2.2), and its dots keep 24px targets, so they sit 24px apart instead of 16px (WCAG 2.5.8). Autoplay never starts by itself with reduced motion.
  - The skip link stays.
- **Kept for documented scope (open differences):**
  - Explore shows the four site destinations as cards. The prototype's category browser (Makeup, Haircare, Bath & Body and their subcategories) has no catalog behind it.
  - Finder: concern chips come from the catalog plus the three unsupported ones; skin type stays multi-select chips (Phase 2); Start over stays. The prototype's optional filters (budget, shopping platform, product type, ingredients to avoid) aren't added, because they wouldn't filter anything.
  - In the homepage benefits grid, videos and natural care ideas say "Coming later".
- **Disclosure:** the header's "Prototype preview" strip is gone. The footer says "Concept prototype with fictional examples", the Finder results keep the prototype's preview notice, and pages keep their own mock labels.
- **Reference assets:** the logo, icon and photos stay out of Git and deployments until their rights are cleared (open item 2). A local build made with `NEXT_PUBLIC_REFERENCE_ASSETS=1`, after copying `reference-prototype/assets/` into the ignored `public/reference-assets/`, shows them for comparison (`src/lib/referenceAssets.ts`). Other builds show a text wordmark and plain image panels.
- **Footer:** the prototype's columns. Privacy and Affiliate disclosure open short notes in a dialog. `/profile` is linked from "Edit skin profile" in the Finder results, since the header no longer has a Profile link.
- **Tooling:** `scripts/parity/` screenshots the prototype and the app in the same state and writes side-by-side, overlay and pixel-diff images with `sharp` (already installed with Next.js). Besides the strict count, it reports an offset-tolerant count that forgives identical content pushed down by an earlier section.

### 2026-11-20: Visual parity milestone 2 (Explore, search results, product detail)
Details and figures are in `docs/STATUS.md`.
- **Explore:** the prototype's category browser is back: four category cards, the selected category's groups in four columns, and the browse bar. It opens on Skincare, and a category is chosen by hover or click.
  - Catalog-backed items link to a Finder search through `/?q=…#results`: Face Cleansers, Wash Off Masks, Overnight Masks, Serums, General Moisturizers and Sunscreens. The Finder reads `q` once on load, then removes it.
  - Every other item is a preview. Preview items are italic, and categories or groups with nothing in the catalog carry a "Preview" tag that doesn't move the layout.
  - Group rows are 24px instead of 23px, for target size.
- **Prototype defect, not copied:** at 1100px and below, the prototype's Explore panel is fixed at y = 844 on a 390×844 screen, so it opens off-screen. The app keeps its panel visible.
- **Search results:** a search now opens the Relevant products tab, as the prototype's `search()` does.
  - The toolbar shows the count and "for '…'" plus a Sort select (suggested, price both ways, name). Products without a price sort last.
  - Result cards follow the prototype's `.finder-product`. Their one link, "View details", is named "View details for <product>" for screen readers.
  - No matches shows the prototype's "No examples found" block with "Clear filters & search".
- **Illustrations:** `ProductImage` draws the prototype's pack art: a cream pack shaped by `MockImage.shape` on the product's tone, rotated −4° and scaled per context. The accessible names are unchanged; the caption reads "Illustrative product".
- **Product page:** laid out like the prototype: breadcrumb, notice, a gallery with a thumbnail column, the intro, inline tabs with Compare and Find alternatives, and "Often compared with".
  - Related products are the first four other products in catalog order (`productRepository.listRelated`).
  - Saving is in a "Save this product" dialog. Shelf tiles still save the moment they change; the dialog's button reads "Done", because nothing is waiting to be committed. A new shelf can be created there and the product saved to it.
  - The dialog's Routines tab and the "+ Add to routine" button use the same add-to-routine logic, in the prototype's dialog layout. Its period labels read AM, PM and AM + PM; their accessible names are Morning (AM), Evening (PM) and AM + PM (both).
  - Share copies the page link, or shows it if copying isn't allowed.
- **Left out of the product page, as before:** the match score, the retailer list and Shop button, the "What's inside" free-from marks, and coloured ingredient tones. Each would add a suitability, retailer or safety claim (docs/01 and earlier docs/09 decisions). The prototype's photo thumbnails also stay out (asset rights).
- **Ingredient drawer:** the prototype's 550px side panel, with an eyebrow, a notice, "At a glance" rows and short honest sections.

### 2026-11-20: Visual parity milestone 3 (product finish, comparison)
Details and figures are in `docs/STATUS.md`.
- **Product sticky bar:** follows the prototype (`updateProductSticky`). It sits under the site header and turns compact once the page tab row has passed under the header, showing the art, brand, name and the mock rating and price, the actions, and the section tabs.
  - Actions are "Save" and "+ Routine". They open the same dialogs as the page buttons, through a window event, and are named "Save product" and "Add to routine" for screen readers.
  - No Shop button, as with the page (retailer exception).
  - While compact, the bar raises the page scroll padding, so keyboard focus scrolls clear of it. An e2e test checks the bar against the header and focused controls.
- **Product title row:** 8px gap and 12px Save and Share at 700px and below. The Compare and alternatives pills are right-aligned between 701 and 1100px.
- **Routine dialog:** a 30px title with 32px padding at every width, as measured in the prototype.
- **Comparison landing:** the prototype intro, with a toolkit card linking to the ingredient checker, My Routine, Shelves and Find alternatives.
  - The picker is the prototype "Let us compare" dialog, opened by "Choose products to compare". It opens by itself when the URL carries `?first=` or `?second=`, so product-page and recovery links still land in it.
  - Existing behaviour stays: two choices at most, Replace and Remove, the limit message on the disabled Add buttons, choices kept in the URL, and search.
  - Placeholders read "1. Choose a product" and "2. Choose a product"; the footer shows "N of 2 selected" and "Compare products".
- **Popular and recent:** Popular comparisons show the curated fixture as prototype pair cards. There are five, not the prototype's three, and the prototype's Cloud Comfort vs Daily Dew pair isn't curated; the fixture is unchanged. Recent comparisons keep their text links inside the prototype's box.
- **Comparison result:** back link, breadcrumb (with "Change products"), notice and a two-product card with the VS badge. The h1 is visually hidden; the prototype shows only h2 product names.
  - The tab row is sticky under the header, with a compact pair summary above it once the card has scrolled away.
  - At a glance is a real table styled as the prototype's two columns, with each cell's label above its value.
  - The prototype's "Formula and ethical attributes" ticks and "View example retailers" buttons are left out (claims and retailer exceptions). The "Where to buy" tab stays "Retailer preview".

### 2026-11-20: Visual parity milestone 3 close-out
- **Comparison landing below 1440:** the prototype's own breakpoints, measured at 1440, 1024, 768, 390 and 360: shell 90% wide (max 1250px), h1 `clamp(45px, 5vw, 70px)`, one column at 800px with the toolkit links in two columns, and 43px h1, 22px toolkit padding and one pair column at 520px.
- **Phone picker:** dialog 36px narrower than the viewport, as in the prototype. Head, body and footer padding drop to 23/18, 8/18 and 14/18 at 520px, and chips go to 10px. The example list scrolls inside a `min(340px, 38dvh)` area that also holds its label. The status line takes no room until it has something to say, and it shows the limit note whenever both slots are filled, as the prototype does.
- **Dialogs on touch screens:** the reserved scrollbar gutter while a dialog is open applies only to fine pointers. Touch screens have overlay scrollbars, and the gutter was narrowing dialogs by 15px.
- **Product title and tabs at 768:** the hero grid is `1fr 1fr`, the prototype's own columns; the earlier `minmax(0, 1fr)` columns put the right column 0.08px off.
- **Routine dialog title:** uses the prototype's straight apostrophe ("you'll").
- **Compact comparison header:** the prototype's tinted halves (`#f2ede7` and `#eaf1ea`) with a divider. Its small text is darkened to `#756a61` to pass 4.5:1 on the tints.
- **Phone sticky product bar:** the summary text takes the free width (`flex: 1`), so the actions stay on its row, and its tabs are 20px apart, as in the prototype.
- **Harness:** sticky bars are cropped from the viewport screenshot instead of captured as elements, which scrolled them away. A control missing in one build is now reported as a gap and no longer stops the run.

### 2026-11-20: Visual parity milestone 4 (Shelves and My Routine)
Details and figures are in `docs/STATUS.md`. Storage, data shapes and behaviour are unchanged. Only layout, copy and the way controls are reached changed.
- **Shelves overview:** the prototype page, with "Your shelves.", "+ New shelf" opening a Create a shelf dialog, cards of four product tiles with "N saved", and the footnote. The profile page keeps its text cards.
  - Tile art is the prototype's colour-and-pack illustration, using the catalog colour. It is decorative; names are always text.
- **Shelf detail:** breadcrumb, "+ Add products" (search dialog with Add / On shelf), "Edit shelf" (dialog), search, sort and the prototype's Select mode. Checkboxes and the sticky selection bar (Select all, Move to…, Remove) appear only while selecting.
  - The status tabs (All, In use, Unopened, Empties) are toggle buttons, not ARIA tabs, because they filter one list.
  - Move to… is the prototype's destination list. It also offers a new shelf by name, and says when a product is already on a shelf: that shelf keeps its own entry and status, as before.
  - The empty state is the prototype's "Nothing here yet". An empty shelf says how to add, and a filter with no matches offers "Clear search and status".
  - Kept from the app: Remove asks first; sort offers Recent and Name A–Z / Z–A (not the prototype's Brand); counts of shown and selected products are announced to screen readers.
  - Default shelves keep their descriptions and can't be renamed, so they have no Edit shelf button (the prototype shows one and "Your collection, all in one place.").
- **My Routine:** the prototype's routine page: breadcrumb, "My routines", "+ New routine", and underline tabs Today, My routine, Progress and Reminder Lab.
  - Today, Progress and Reminder Lab use the prototype's dashboard: heading, "Manage routine ↗", the active routine bar, and a card plus an aside. "Manage routine" and "Change or edit" open My routine and move focus to the routine's name.
  - Today lists due steps in one checklist (morning first) with "N / N done", then "Use when needed" for flexible steps. The sentence with the scheduled count stays for screen readers.
  - Progress shows active days, steps checked and the seven-day row. Each day carries its scheduled and flexible counts for screen readers, replacing the table.
  - Reminder Lab is a form with "Save preferences", like the prototype, instead of saving on every change. Its saved message says delivery isn't connected.
  - My routine is the prototype builder: a routine card with "+ Add product", Share (the image export), Settings (rename, describe, make main, delete) and a routine switcher; then Morning and Evening lists with numbered steps and icon buttons. Editing a step opens a dialog with the same fields as before.
  - Kept from the app: a Pause/Resume button on each step (the prototype pauses inside its edit dialog), "apply to both", flexible and custom schedules, the export.
  - The avatar shows "G", the prototype's fallback when no account name is known; the app keeps no account name.
- **Approved logo (2026-11-21):** the owner approved the GlowNomi logo. A byte-identical copy of the prototype's `glownomi-logo.png` (1640×520, transparent) is tracked at `public/brand/glownomi-logo.png`. The header and footer always show it at the prototype's sizes, whatever the local-assets switch says. The prototype's photos, banners and icon stay local until cleared (open item 2).
- **Dialog focus in Safari:** Safari doesn't focus a clicked button, and WebKit doesn't always restore focus when a dialog closes. The shared `Modal` never treats `<body>` as the opener, and takes an optional `returnFocusId` that it focuses from its own close handler. Routine settings use it so that focus returns to the Settings button after a delete.
- **Contrast:** the prototype's light greys are darkened to the nearest shade that passes 4.5:1, and each CSS comment names the prototype colour. The shelf empty-state heading keeps the prototype grey, because at 25px it is large text and passes 3:1.

### 2026-11-21: Prototype imagery and sample data in production
The owner authorized publishing the prototype assets the app needs and the fictional sample data. The local-assets switch (`NEXT_PUBLIC_REFERENCE_ASSETS`, `src/lib/referenceAssets.ts`) is removed: every build serves the same files.
- **Tracked assets:** each is a byte-identical copy from `reference-prototype/assets/`.
  - `public/images/`: the five hero slides (`beauty-campaign`, `beauty-serum`, `beauty-lipstick`, `beauty-hair`, `beauty-sunscreen`, in that order), `beauty-editorial` and `banner-skin-tools`.
  - `public/brand/`: `glownomi-icon.png`, which is the favicon, as on the prototype's pages. The approved logo stays where it was.
- **Hero carousel:** unchanged apart from the image source. It keeps the prototype's 3-second advance and 900ms mosaic, the dots, the pause control (WCAG 2.2.2), and no autoplay for reduced motion.
- **Page banners:** the prototype's `.subhero` on the pages where the current prototype shows it.
  - Skin tools and Contact use `banner-skin-tools`; About uses `beauty-campaign`. Gradients, crops and the 700px breakpoint follow the prototype.
  - Each banner uses the prototype's copy, because the copy's length sets the banner height and so the photo's crop.
  - Not used: `banner-my-routine` and `banner-my-progress`. In the current prototype they are reachable only from its obsolete standalone `my-routine.html` and `my-progress.html`. Its My Routine view renders the routine module without a banner, and My Progress redirects to Shelves. They aren't tracked.
- **Sample data:** before any search, the Finder's "Relevant products" tab lists the whole fictional example catalog ("10 example products to explore"), as the prototype lists its six. This replaces the earlier empty blank state. Product pages and the curated example comparisons were already public.
  - No sample routine or shelf is added. The prototype starts both empty, so the demo already matches, and nothing personal is created unless the visitor saves something.
  - Saved shelves and routines are untouched; a test checks that the sample flows leave them byte-identical.

### 2026-12-05: Django API integration
- **Backend:** `../backend` is a Django 5.2 + DRF API built to docs/04's contracts. Its rules are Python ports of
  `data/*.ts`, `features/finder/search.ts`, `lib/validation.ts` and `features/admin/admin-data.ts`; a parity script
  (`backend/domain/tests/parity/run.sh`) runs both on the same inputs and reports 0 differences.
- **Opt-in:** every connected feature is off unless `NEXT_PUBLIC_GLOWNOMI_API=on`; the catalog comes from Django only when
  `GLOWNOMI_API_URL` is set. With both unset the app, its tests and its copy are unchanged.
- **Transport:** `next.config.ts` proxies `/api/v1/*` to Django, so cookies and CSRF are same-origin. The client calls
  paths without a trailing slash and the rewrite adds Django's.
- **Saved data:** the browser envelope stays the copy the app reads. When signed in it is mirrored to
  `/api/v1/me/saved-data` with a revision: first sync uploads, a browser that never synced (or is behind) adopts the
  account's copy, a stale write gets 409 and adopts the newer copy, and unreadable local data is never overwritten.
  Sign-out removes this browser's copy only.
- **Forms:** sign-up, sign-in, reset (emailed six-digit code, replacing the fixed demo code), contact and checkout call
  the API; their copy changes only where the demo wording would be untrue.
- **Finder:** the Question analysis, Relevant videos and Natural care ideas tabs show the AI analysis (Kimi K3 or
  Ollama) when connected. The photo preview still isn't uploaded from the Finder UI; the API accepts photos.
- **Admin:** `/admin` loads and saves through the staff API; the role comes from the account and is enforced by the server.
- **Not changed:** curated pairs and profile option lists still import the fixture on the client (Django serves the same
  data); the Integrations panel keeps its preview buttons.

### 2026-12-05: Finder conversation, camera and Search button
- **AI conversation:** the Question analysis tab is now a conversation. After the first answer the person can keep
  asking follow-ups (typed, or suggestions: Make it simpler, Fragrance-free options, More budget-friendly, What should I
  avoid?). Each follow-up gets a direct reply plus a complete updated answer; earlier answers collapse, and the
  products, videos and natural care tabs follow the latest answer. "Start a new question" begins again.
- **Photos:** an included photo is kept on the server for a day so follow-ups can use it, then deleted.
- **Take a photo:** opens a live camera (getUserMedia, after the browser's permission prompt) with Capture, Switch camera
  and Cancel. It falls back to the device's camera app only where the live camera isn't available (no HTTPS, old browser).
- **Search:** "Start over" is replaced by a Search button that submits the Finder form; Search, Beauty Finder and the
  concern shortcuts scroll to the results and move focus to their heading.
- **Beauty Finder asks the AI (connected mode):** Beauty Finder and Search with a question of 3+ characters open Question
  analysis and start the AI answer at once; filter-only searches and the Try-a-concern shortcuts show products without
  using an AI answer. The word-match card moves under Relevant products as "How these products were matched". Photo
  consent is a checkbox under the photo ("Use this photo in my AI answer"), unticked until the person ticks it.

### 2026-12-19: Real products from Open Beauty Facts
- `backend/scripts/scrape_products.py` collects real skincare products from Open Beauty Facts' API into SQLite;
  `import_scraped_products` (also run by `seed_catalog`) adds them to the catalog with ids `obf-<barcode>`.
- `Product.image` can now be a `PhotoImage` (`kind: "photo"`, `url`, `tone`) besides the illustration. Real products carry
  `isExample: false` and `source`; the product card, product page, ingredient list, Finder counts and footer drop their
  "example"/"fictional" wording for them and credit Open Beauty Facts (ODbL data, CC BY-SA photos).
- **Review insights (connected mode):** shows only what stores report for the products found with an AI answer (star
  ratings, positive-review shares, seller feedback), with an average and "Read reviews" links. GlowNomi never writes or
  summarises reviews itself; without retailer keys the tab says no ratings were reported.
- **Often compared with:** ranks the catalog by similarity (same category, then shared concerns, skin types and
  ingredients; real products win ties) instead of a fixed sample list. On real products the Reviews tab links to
  video reviews and the source page rather than showing a preview placeholder.
- **Explore menu, connected mode:** every Explore item is a catalog category (id = slug of its label, shared with
  backend/domain/taxonomy.py). Items link to `/?category=<id>`, which the Finder shows as a removable type chip;
  items without products stay "Preview". The catalog is cached in server memory for 60 s (it can exceed Next's 2 MB
  fetch-cache limit), so connected pages render per request and scraped product pages render on first visit.
