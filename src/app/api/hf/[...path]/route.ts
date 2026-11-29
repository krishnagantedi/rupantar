import catalog from "@/lib/hyperframes-catalog.json";

// Serves the HyperFrames catalog (https://github.com/heygen-com/hyperframes, Apache-2.0) to the app and the
// renderers, pinned to one commit: /api/hf/blocks/data-chart/data-chart.html. Only files the catalog lists are
// served; each is fetched once from GitHub and then cached by Vercel's CDN for a year (the commit never changes).
const KNOWN = new Set((catalog.items as { files: string[] }[]).flatMap((i) => i.files));
const TYPES: Record<string, string> = {
  html: "text/html; charset=utf-8", js: "text/javascript; charset=utf-8", mjs: "text/javascript; charset=utf-8", css: "text/css; charset=utf-8",
  json: "application/json", svg: "image/svg+xml", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif",
  woff2: "font/woff2", woff: "font/woff", ttf: "font/ttf", otf: "font/otf", wav: "audio/wav", mp3: "audio/mpeg", mp4: "video/mp4", webm: "video/webm",
  glb: "model/gltf-binary", gltf: "model/gltf+json", txt: "text/plain; charset=utf-8", md: "text/markdown; charset=utf-8", wasm: "application/wasm",
};

export async function GET(_request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const path = (await params).path.join("/");
  if (!KNOWN.has(path)) return new Response("Not in the catalog", { status: 404 });
  const res = await fetch(`https://raw.githubusercontent.com/heygen-com/hyperframes/${catalog.sha}/registry/${path}`, { signal: AbortSignal.timeout(20_000) });
  if (!res.ok) return new Response("Couldn't load it", { status: 502 });
  const ext = path.split(".").pop()!.toLowerCase();
  return new Response(res.body, {
    headers: {
      "Content-Type": TYPES[ext] ?? "application/octet-stream",
      "Cache-Control": "public, max-age=31536000, s-maxage=31536000, immutable",
      "Access-Control-Allow-Origin": "*",
    },
  });
}
