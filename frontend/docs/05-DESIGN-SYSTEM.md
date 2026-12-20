# Design and content system

## Visual direction
Use the bundled prototype as the primary visual reference: warm ivory backgrounds, muted sage/forest green, dusty rose, soft neutral cards, editorial serif headlines with approachable sans-serif body, generous whitespace and fine borders. The included GlowNomi logo and imagery are design assets for reference; verify rights before deployment. Inspect `reference-prototype/style.css`, the module CSS and assets to extract exact values; don't treat unrelated legacy pages as approved features. Avoid purple/black third-party screenshot styling, copying text or competing-brand imagery. Preserve GlowNomi personality while improving layout and focus states.

## Components and behaviors
Shared header with accessible Explore and Tools menus, responsive navigation, footer, breadcrumbs, cards, buttons, chips, tabs, dialogs/drawers, inputs, select, textarea, status messages, skeletons, empty states, confirmations, illustrations and disclosures. Use consistent spacing, rounded corners and typography across all modules; retain readable contrast, visible focus and touch targets. Product visual placeholders should explicitly say illustrative.

Dialogs: accessible name, initial focus, focus trap, Escape to close, return focus to opener and scroll lock without layout jump; never allow nested unusable overlays. Menus: keyboard, hover, focus and touch; pointer exit should not strand keyboard users. Tabs: correct ARIA selection, keyboard navigation and no hidden panels in tab order. Icon-only buttons need names. Respect reduced motion and avoid autoplay controls obstructing content. Inputs: visible labels, inline error, non-overlapping hint/label, no search focus outline crossing container. Use CSS responsive layout rather than fixed screenshot dimensions.

## Viewports and visuals
Baseline acceptance at 360×800, 390×844, 768×1024, 1024×768 and 1440×900, plus 200% zoom: no clipped primary controls, accidental horizontal scroll, overlapped labels or off-screen dialog actions; mobile drawers/dialogs scroll independently and footer actions remain reachable. Confirm using real browser screenshots and keyboard tests. Use these as test targets, not assertions already achieved. Handle long names, missing assets, empty lists and slow/missing fonts.

## Copy and integrity
Voice: warm, inclusive, concise, clear. All example facts are labelled fictional; no diagnoses or 'safe for you' claims. No copied ratings or unverified health promises. Planned features say 'Preview' or 'Coming later'; do not imply they send messages, analyze photos, transact payments or sync across devices. Include an educational-not-medical disclaimer in relevant contexts without using it to justify medical claims.
