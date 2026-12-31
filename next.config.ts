import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // Polices du PDF (lues sur le disque par @react-pdf/renderer) : à embarquer avec la route.
  outputFileTracingIncludes: {
    "/factures/*/pdf": ["./src/lib/invoicing/fonts/*.woff"],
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
