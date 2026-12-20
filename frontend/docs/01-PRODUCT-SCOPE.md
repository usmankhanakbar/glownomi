# Product scope and priority

## Vision
GlowNomi is an inclusive beauty discovery experience: one question should eventually help users explore products, ingredients, reviews, videos and natural care ideas together. Brand: **GlowNomi**; tagline: **Discover. Personalize. Glow Your Way.** Audience: all genders and ages; US-first, USD for illustrative data. It is an educational discovery platform, not a medical diagnosis or discussion forum.

## Current build objective
Rebuild the existing visual prototype as a maintainable, responsive Next.js frontend with realistic, clearly labelled mock data. Build functioning frontend interactions and navigation using typed mocks and browser-local state. Prepare interfaces for a future Django/LLM-backed API without implementing or claiming that integration now.

## Priority
- **P0 — release gate for this frontend:** shared shell and navigation, homepage/Finder, product detail, comparison landing/picker/result, shelves, My Routine (builder, today, progress, reminder preference preview), profile/account demo, meaningful empty/error states and responsive/accessibility coverage. All supported data must remain coherent across modules.
- **P1 — complete after P0:** sign-in/sign-up/forgot-password and Premium checkout *demo only*, skin tools, routine share preview, About/Contact, profile-to-shelf links, curated/recent comparisons.
- **P2 — prototype administration:** admin overview, catalog/brands/categories/ingredients/import review, users, content, memberships, staff, integrations, settings, activity. Simulate only; separately navigable and marked demo; no actual access controls or business operations. P2 is included in full prototype scope, but must not block P0 milestone demos.
- **Later, not implemented:** AI/LLM, real accounts or social OAuth, payment or subscriptions, recommendations, retailer/affiliate and video APIs, genuine reviews, uploads to servers, shared social features, scheduled delivery of reminders, image analysis, analytics and admin security. Keep adapter interfaces only when useful; never present these as connected.

## Fixed decisions
- Replace legacy My Progress top-level destination with **Shelves**. Routine's own Progress remains inside My Routine.
- Main Tools dropdown includes My Routine, Compare Products and Shelves. Compare Products opens its landing page, then picker, then result. Include Popular and Recent comparisons in landing and result.
- Profile shelf cards navigate to the corresponding shelf. User originally requested routine scheduling (morning/evening/both, frequency and notes), editing, pause, ordering, switching and sharing.
- Remove Glow Garden; do not restore collaborative/gamified features from stale files.
- UI must avoid copying screenshot provider brand/copy; adapt the layout to GlowNomi's own voice and style.

## Pending decisions: record proposals, do not silently represent them as approved
- Free vs Premium entitlements, particularly Reminder Lab; preview is accessible while old premium table calls it paid. Use `Preview / final availability TBD` for disputed rows and don't enforce fake paywalls.
- Canonical final catalog, image licensing, real claims, review sources, prices, region variants and eligibility criteria.
- Public routine sharing, moderation, privacy, retention, live backend/auth/payment and deployment decisions. Frontend snapshots remain local/shareable only with clear disclosure and no implied server.
- Next.js major version, hosting runtime, exact CSS/component libraries and package manager are technical defaults to validate at project start, not existing approved constraints.
