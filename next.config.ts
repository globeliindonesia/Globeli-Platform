import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The CMS is fully session-based (every admin page reads the auth cookie),
  // so we render dynamically instead of using Cache Components for now.
  // Revisit when public, cacheable pages are added.
  cacheComponents: false,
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
