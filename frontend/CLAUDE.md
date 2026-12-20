# GlowNomi — Claude Code project instructions

## Mission
Build a high-quality, responsive **Next.js + TypeScript frontend using mock data**, informed by the existing GlowNomi prototype. This package is documentation and reference material; it contains no Next.js app. Work inside the user's chosen repository, inspect existing files before scaffolding, and preserve existing work. Do not overwrite this handoff or install packages without first understanding the repository and lockfile.

## Read in this order
1. `README.md`, then `docs/01-PRODUCT-SCOPE.md` and `docs/09-DECISIONS-AND-HANDOFF.md`.
2. `docs/02-ROUTES-AND-FLOWS.md`, `docs/03-FRONTEND-ARCHITECTURE.md`, `docs/04-MOCK-DATA-CONTRACTS.md`.
3. `docs/05-DESIGN-SYSTEM.md`, `docs/06-IMPLEMENTATION-PLAN.md`, `docs/07-QA-ACCEPTANCE.md`, `docs/08-ECC-PLAYBOOK.md`.
4. Inspect `reference-prototype/` and run it locally as a design reference. The docs take priority over stale prototype behaviors.

## Non-negotiables
- Frontend only. No real authentication, purchases, payment processing, external messaging, diagnosis, backend, LLM, or third-party integrations. Mock/preview copy must say so clearly.
- No Glow Garden / shared gamification. Do not rebuild obsolete legacy pages merely because files exist.
- Keep the established GlowNomi identity and quality; don't copy third-party reference branding or claims.
- A single canonical, typed mock catalog powers Finder, detail, comparison, shelves, and routine. Clearly label all mock data; do not invent verified ratings, safety flags or clinical advice.
- Preserve data in browser-local storage only where the specifications call for it; include reset/error handling. Do not store passwords, sensitive photos or secrets.
- Implement accessible keyboard-operable UI, loading/empty/error states, responsive mobile and desktop layouts. Avoid hydration errors from browser APIs.
- For each milestone, plan, implement, test its acceptance criteria, report results and unresolved defects; run final full regression once all milestones pass. Never report unrun tests as passed.
- Keep specifications in `docs/` authoritative and update them alongside changes. Track unresolved product decisions explicitly.
- Use ECC if installed: plan, apply its TDD and review workflows, then use its E2E testing workflow; check locally available skill names rather than inventing commands. Do not execute unfamiliar hooks/installers without reviewing them.
- Do not deploy, alter external accounts, send messages, or use actual credentials unless specifically requested later. No secrets in source or docs.

## Working defaults
Next.js App Router, React, TypeScript strict, semantic HTML; current stable compatible versions selected at implementation time and recorded with lockfile. npm is the default only for an empty repo; retain existing package manager if already present. Suggested library choices and commands are in the architecture and ECC documents; verify installed versions before use.
