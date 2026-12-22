import { STUDIO_REV } from "@/lib/studio/rev";

/** The page the phone films and the screen previews: a Studio video's data and the engine that draws it. It answers the same calls as a HyperFrames page. */
export function studioPage(edit: object): string {
  const data = JSON.stringify(edit).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Rupantar Studio</title><style>html,body{margin:0;background:#000}#root{position:relative;width:1080px;height:1920px;overflow:hidden}</style></head><body><div id="root"></div><script>/* window.__timelines is set by the engine */window.__EDIT=${data}</script><script src="/studio/engine.js?v=${STUDIO_REV}"></script></body></html>`;
}

/** The cover as a page: 2 to 4 words over the presenter, split so the last line carries the colour */
export function coverPage(text: string, o: { tone?: "dark" | "paper" | "red"; pose?: string; sticker?: string } = {}): string {
  const ws = text.trim().split(/\s+/).filter(Boolean);
  const lines = ws.length <= 2 ? ws : ws.length === 3 ? [`${ws[0]} ${ws[1]}`, ws[2]] : [ws.slice(0, Math.ceil(ws.length / 2)).join(" "), ws.slice(Math.ceil(ws.length / 2)).join(" ")];
  return studioPage({ format: "9:16", fps: 30, theme: { font: "InterTight" }, segments: [{ scene: "cover", duration: 3, data: { tone: o.tone ?? "dark", lines, pose: o.pose ?? "shocked", sticker: o.sticker || undefined } }] });
}
