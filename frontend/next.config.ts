import type { NextConfig } from "next";

// When GLOWNOMI_API_URL is set, the browser's /api/v1/* requests are forwarded to Django, so the API is same-origin
// for the browser (session and CSRF cookies just work, no CORS). Django's URLs end with "/", which Next would
// otherwise redirect away, so the client calls them without it and the rewrite adds it back.
const api = process.env.GLOWNOMI_API_URL?.replace(/\/+$/, "");

const nextConfig: NextConfig = {
  async rewrites() {
    return api ? [{ source: "/api/v1/:path*", destination: `${api}/api/v1/:path*/` }] : [];
  },
};

export default nextConfig;
