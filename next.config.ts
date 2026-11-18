import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Runs on Vercel with server routes (sign-in, account deletion, jobs).
  trailingSlash: true,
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
