import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Runs on Vercel with server routes (sign-in, account deletion, jobs).
  trailingSlash: true,
  // Loaded from node_modules at run time: its optional web-worker code can't be bundled
  serverExternalPackages: ["linkedom", "@hyperframes/aws-lambda", "@hyperframes/producer", "mpg123-decoder", "@wasm-audio-decoders/common", "@eshaz/web-worker"],
  // Premium renders pack the video's fonts into the HyperFrames project
  outputFileTracingIncludes: { "/api/hyperframes": ["./public/fonts/full/**"] },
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
