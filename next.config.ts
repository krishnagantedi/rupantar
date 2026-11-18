import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Static export lets the UI be previewed without a server.
  // Remove `output` when auth, jobs and webhooks are added (module 2+).
  output: "export",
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
