// Bundles the engine into one file the phone can open: node build.mjs
import esbuild from "esbuild";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
const out = new URL("../public/studio/engine.js", import.meta.url).pathname;
await esbuild.build({
  entryPoints: [new URL("./src/main.tsx", import.meta.url).pathname], bundle: true, minify: true, outfile: out, format: "iife",
  target: "chrome100", jsx: "automatic", define: { "process.env.NODE_ENV": '"production"' }, legalComments: "none", logLevel: "warning",
});
const js = readFileSync(out);
// The page asks for engine.js?v=<this>, so a phone never keeps an old engine
writeFileSync(new URL("../src/lib/studio/rev.ts", import.meta.url), `// Written by studio/build.mjs\nexport const STUDIO_REV = "${createHash("sha1").update(js).digest("hex").slice(0, 10)}";\n`);
console.log(`engine.js ${(js.length / 1e6).toFixed(2)} MB`);
