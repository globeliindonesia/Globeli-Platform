import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The CMS is fully session-based (every admin page reads the auth cookie),
  // so we render dynamically instead of using Cache Components for now.
  // Revisit when public, cacheable pages are added.
  cacheComponents: false,
  // The request service was renamed from "Titip Beli" to "Minta Beliin" (2026-12-16).
  // Old links (shared on social media, in emails) keep working; the query string is kept.
  // Temporary (307) so the name can still change without browsers caching the redirect.
  async redirects() {
    return [
      { source: "/titip-beli", destination: "/minta-beliin", permanent: false },
      { source: "/titip-beli/:path*", destination: "/minta-beliin/:path*", permanent: false },
      // The Company Portal sign-in moved from /login to /companyportal (2026-12-17); old bookmarks still work.
      { source: "/login", destination: "/companyportal", permanent: false },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
