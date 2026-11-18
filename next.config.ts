import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Static export lets the UI be previewed without a server.
  // Remove `output` when auth, jobs and webhooks are added (module 2+).
  output: "export",
  // Set NEXT_PUBLIC_BASE_PATH=/rupantar to host the test build in a subfolder (GitHub Pages).
  basePath: process.env.NEXT_PUBLIC_BASE_PATH || "",
  trailingSlash: true,
  images: { unoptimized: true },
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
