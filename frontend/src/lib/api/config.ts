// Whether this build talks to the Django API. Off (the default) keeps the original behaviour: mock catalog,
// browser-only saved data and demo forms. See frontend/env.example.
//
// NEXT_PUBLIC_GLOWNOMI_API=on   turns on the browser features (sign-in, sync, contact, checkout, AI Finder).
// GLOWNOMI_API_URL=http://…     where Django runs; server components fetch it directly and next.config.ts proxies
//                               the browser's /api/v1/* requests to it (same origin, so cookies and CSRF just work).

export const API_ENABLED = process.env.NEXT_PUBLIC_GLOWNOMI_API === "on";

/** Server-side only: Django's origin, or null when the catalog should come from the bundled fixtures. */
export function serverApiOrigin(): string | null {
  const url = process.env.GLOWNOMI_API_URL;
  return url ? url.replace(/\/+$/, "") : null;
}
