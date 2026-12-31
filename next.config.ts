import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // Polices du PDF (lues sur le disque par @react-pdf/renderer) : à embarquer avec la route.
  outputFileTracingIncludes: {
    "/factures/*/pdf": ["./src/views/pdf/fonts/*.woff"],
    "/transactions/export": ["./src/views/pdf/fonts/*.woff"],
  },
  poweredByHeader: false,
  // En-têtes de sécurité sur toutes les réponses (HSTS est ajouté par Vercel).
  headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), browsing-topics=()" },
        ],
      },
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
