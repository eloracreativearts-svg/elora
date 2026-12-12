const path = require("path");

// The API (apps/api) is bundled into this app by src/pages/api/v1, so the
// project root is the repository root, not apps/web.
const repoRoot = path.join(__dirname, "../..");

/** @type {import('next').NextConfig} */
const nextConfig = {
  turbopack: { root: repoRoot },
  outputFileTracingRoot: repoRoot,
  outputFileTracingIncludes: {
    "/api/v1/**": [
      // Read from disk at runtime by the API's PDF/Excel/PPT reports.
      "./public/logo.png",
      // Loaded through the "module-sync" export condition, which the tracer
      // misses. Without them exceljs crashes the API on Vercel.
      "../../node_modules/async-function/**",
      "../../node_modules/generator-function/**",
    ],
  },
  // The API builds some paths at runtime, which makes the tracer pull in the
  // whole repository. Keep everything it does not need out of the function.
  outputFileTracingExcludes: {
    "/api/v1/**": [
      "../mobile/**",
      "../api/.env*",
      "../api/tests/**",
      "../../.git/**",
      "../../.github/**",
      "../../.vercel/**",
      "./.next/cache/**",
    ],
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "storage.enamorimpex.com",
      },
    ],
  },
};

module.exports = nextConfig;
