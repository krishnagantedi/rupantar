import "server-only";
import { completeWithClaude, extractJson } from "@/lib/server/llm";
import { mkdtemp, mkdir, writeFile, copyFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

// Premium AI videos rendered by HyperFrames (HTML to video, Apache 2.0, https://github.com/heygen-com/hyperframes).
// The model designs each line of the voiceover as its own scene (in parallel, so it's quick); this file puts them
// together into one composition that follows the render contract, adds the voice, fonts and transitions, and packs
// it as a project folder for AWS Lambda.

export const HF_VERSION = "0.9.91";

type Line = { say: string; startMs: number; endMs: number; scene: Record<string, unknown> };
export type Render = {
  videoId: string;
  hook?: string;
  topic?: string;
  durationMs: number;
  style?: { palette?: Record<string, unknown>; fonts?: Record<string, unknown> };
  lines?: Line[];
  audio?: string;
};
export type Scene = { css: string; html: string; js: string };

const fontFile = (f: unknown) => (f && typeof f === "object" ? String((f as { file?: string }).file ?? "") : "");
const sec = (ms: number) => +(ms / 1000).toFixed(2);

function palette(r: Render) {
  const p = r.style?.palette ?? {};
  return { bg: String(p.bg ?? "#0B0F14"), surface: String(p.surface ?? "#15201C"), ink: String(p.ink ?? "#F5F7FA"), soft: String(p.soft ?? "#A3ADA8"), a1: String(p.a1 ?? "#00E5FF"), a2: String(p.a2 ?? "#FF2BD6") };
}

/** One line's scene: the model sees the whole script for context and designs only this line */
export function scenePrompt(r: Render, i: number) {
  const lines = r.lines ?? [];
  const l = lines[i];
  const dur = sec(l.endMs - l.startMs);
  const prev = i > 0 ? lines[i - 1].scene?.template : undefined;
  return `You are a senior motion designer making ONE scene of a vertical 1080x1920 Short with HyperFrames (HTML + CSS + GSAP). A voiceover is recorded; this scene plays while this line is spoken.

THE VIDEO: "${r.hook ?? r.topic ?? ""}". The full script, for context: ${JSON.stringify(lines.map((x) => x.say))}
THIS LINE (#${i + 1} of ${lines.length}, ${dur} s): "${l.say}"
STORYBOARD for it (use its words, numbers, items and icons as the content; design the visuals yourself): ${JSON.stringify(l.scene)}
${prev ? `The previous scene used the "${prev}" layout: use a different layout.` : "This is the opening scene: make it a bold hook."}

COLOURS: only these CSS variables: var(--bg) background, var(--surface) panels, var(--ink) text, var(--soft) soft text, var(--a1) accent, var(--a2) second accent.
FONTS: font-family "Display" for headlines, "Body" for everything else.

Reply with JSON only: {"css": "...", "html": "...", "js": "..."}
- html: the scene's content (no wrapper; it goes inside a full-frame 1080x1920 box). Draw every visual with HTML/CSS/inline SVG: shapes, icons, charts, arrows. No images.
- css: scope EVERY selector under #S (replaced with the scene's id), e.g. "#S .title{...}". Position elements absolutely in px.
- js: GSAP calls on the existing paused timeline \`tl\`, with times as \`t0 + seconds\` (t0 = when this line starts). Select elements with q(".title") (scoped to this scene). Only tl.set / tl.to / tl.from / tl.fromTo animating opacity, x, y, scale, scaleX, scaleY, rotation, width, height, strokeDashoffset, visibility. Count-ups: const o={v:0}; tl.to(o,{v:200,duration:1,ease:"power2.out",onUpdate:()=>{q(".n")[0].textContent=Math.round(o.v)}},t0+0.3). No Math.random, Date, fetch or timers.

RULES:
- Safe zone: text at least 80 px from the sides, 160 px from the top, 320 px from the bottom. Big and bold: headlines 96-180 px, labels 44-64 px, at most ~6 words on screen.
- SHOW what is said: numbers count up (about 1 s), lists build item by item, comparisons split the screen, A→B moves along a drawn path, growth draws a chart.
- Motion: enter with a small overshoot (ease "back.out(1.6)" or "power4.out"), staggered about 0.2 s apart; first element by t0+0.15; nothing new after t0+${Math.max(0.5, dur - 0.5).toFixed(2)}; key visuals stay at least 1.5 s. Don't animate exits or a camera move: that is done for you.
- To rotate or scale anything inside an <svg>, give GSAP svgOrigin:"x y" in viewBox units (e.g. a clock hand turns around the clock's centre); a CSS transform-origin is ignored there.
- Accent only on the key word and the focal shape. Panels: rounded corners 24-40 px, soft shadow.`;
}

async function writeScene(r: Render, i: number, spent: { usd: number }): Promise<Scene> {
  let last: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await completeWithClaude({ system: "You design HyperFrames scenes. Reply with JSON only.", user: scenePrompt(r, i), maxTokens: 5000, task: "plan" });
      spent.usd += res.costUsd;
      const s = extractJson(res.text) as Partial<Scene>;
      const scene = { css: String(s.css ?? ""), html: String(s.html ?? ""), js: String(s.js ?? "") };
      const problems = checkScene(scene);
      if (!problems.length) return scene;
      last = new Error(problems.join("; "));
    } catch (e) {
      last = e;
    }
  }
  throw new Error(`scene ${i + 1}: ${last instanceof Error ? last.message : String(last)}`);
}

export function checkScene(s: Scene): string[] {
  const p: string[] = [];
  if (!s.html.trim()) p.push("empty scene");
  if (/<script|<img\s|<video|<audio|<link/i.test(s.html)) p.push("scripts or media in the html");
  if (/url\(\s*["']?http/i.test(s.css)) p.push("external assets in css");
  if (/Math\.random|Date\.|fetch\(|setTimeout|setInterval|requestAnimationFrame|window\.__timelines|gsap\.timeline/.test(s.js)) p.push("non-deterministic or timeline code");
  try {
    new Function("tl", "t0", "q", s.js);
  } catch {
    p.push("js doesn't parse");
  }
  return p;
}

/** The whole video: every line's scene, written in parallel */
export async function writeComposition(r: Render): Promise<{ html: string; usd: number }> {
  const lines = r.lines ?? [];
  if (!lines.length) throw new Error("no lines");
  const spent = { usd: 0 };
  const scenes = await Promise.all(lines.map((_, i) => writeScene(r, i, spent)));
  return { html: assemble(r, scenes), usd: spent.usd };
}

/** Puts the scenes into one HyperFrames composition: sections on the timeline, camera drift, transitions, voice */
export function assemble(r: Render, scenes: Scene[]) {
  const lines = r.lines ?? [];
  const pal = palette(r);
  const total = sec(r.durationMs);
  const fonts = r.style?.fonts ?? {};
  const indic = (fonts.indic as Record<string, unknown> | undefined) ?? {};
  const face = (name: string, file: string) => (file ? `@font-face{font-family:"${name}";src:url("assets/fonts/${file}");font-weight:100 900;font-display:block}` : "");
  // Each section runs from its line's start to the next line's start, so there are no gaps
  const ind = fontFile(indic.display) ? `,"Indic"` : "";
  const at = lines.map((l, i) => ({ from: i === 0 ? 0 : sec(l.startMs), to: i === lines.length - 1 ? total : sec(lines[i + 1].startMs) }));
  const css = [
    face("Display", fontFile(fonts.display) || "InterTight.ttf"),
    face("Body", fontFile(fonts.body) || "InterTight.ttf"),
    face("Indic", fontFile(indic.display)),
    `:root{--bg:${pal.bg};--surface:${pal.surface};--ink:${pal.ink};--soft:${pal.soft};--a1:${pal.a1};--a2:${pal.a2}}`,
    `*{box-sizing:border-box;margin:0;padding:0}html,body{width:1080px;height:1920px;overflow:hidden;background:var(--bg)}`,
    `#root{position:relative;width:1080px;height:1920px;overflow:hidden;background:var(--bg);color:var(--ink);font-family:"Body"${ind},sans-serif}`,
    `.clip{position:absolute;inset:0;overflow:hidden}.cam{position:absolute;inset:0}`,
    `.wipe{position:absolute;left:0;top:0;width:1080px;height:1920px;background:var(--a1);z-index:50}`,
    `h1,h2,h3,.display{font-family:"Display"${ind},sans-serif}`,
    ...scenes.map((s, i) => s.css.replace(/#S\b/g, `#s${i}`)),
  ].join("\n");
  const sections = scenes
    .map((s, i) => `<section class="clip" id="s${i}" data-start="${at[i].from}" data-duration="${+(at[i].to - at[i].from).toFixed(2)}" data-track-index="0"><div class="cam">${s.html}</div></section>`)
    .join("\n");
  const wipeAt = (i: number) => Math.max(0, at[i].from - 0.2).toFixed(2);
  const wipes = lines.slice(1).map((_, k) => `<div class="wipe clip" id="w${k + 1}" data-start="${wipeAt(k + 1)}" data-duration="0.4" data-track-index="2"></div>`).join("\n");
  const js = scenes
    .map((s, i) => {
      const { from, to } = at[i];
      const d = +(to - from).toFixed(2);
      return `// scene ${i + 1}
(function(t0){const root=document.getElementById("s${i}");const q=(sel)=>root.querySelectorAll(sel);
tl.fromTo(root.querySelector(".cam"),{scale:1},{scale:1.035,duration:${d},ease:"none"},t0);
try{${s.js}}catch(e){}
})(${from});`;
    })
    .join("\n");
  const wipeJs = lines.slice(1).map((_, k) => `tl.fromTo("#w${k + 1}",{x:-1080},{x:1080,duration:0.4,ease:"power3.inOut"},${wipeAt(k + 1)});`).join("\n");
  return `<!doctype html>
<html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=1080, height=1920">
<script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js"></script>
<style>${css}</style></head>
<body>
<div id="root" data-composition-id="main" data-start="0" data-duration="${total}" data-width="1080" data-height="1920">
<audio id="voice" src="assets/voice.wav" data-start="0" data-duration="${total}" data-track-index="1"></audio>
${sections}
${wipes}
</div>
<script>
const tl = gsap.timeline({ paused: true });
${js}
${wipeJs}
window.__timelines = window.__timelines || {};
window.__timelines["main"] = tl;
tl.seek(0);
</script>
</body></html>`;
}

/** The fonts a composition uses, so they travel with the project instead of loading mid-render */
export function fontFiles(r: Render) {
  const fonts = r.style?.fonts ?? {};
  const indic = (fonts.indic as Record<string, unknown> | undefined) ?? {};
  return [...new Set([fontFile(fonts.display) || "InterTight.ttf", fontFile(fonts.body) || "InterTight.ttf", fontFile(indic.display)].filter(Boolean))];
}

/** A HyperFrames project folder: index.html, the voice and the fonts */
export async function buildProject(r: Render, html: string, voiceWav: Buffer, fontDir = path.join(/* turbopackIgnore: true */ process.cwd(), "public/fonts/full")) {
  const dir = await mkdtemp(path.join(tmpdir(), "hf-"));
  await mkdir(path.join(dir, "assets/fonts"), { recursive: true });
  await writeFile(path.join(dir, "index.html"), html);
  await writeFile(path.join(dir, "assets/voice.wav"), voiceWav);
  for (const f of fontFiles(r)) await copyFile(path.join(fontDir, f), path.join(dir, "assets/fonts", f)).catch(() => {});
  await writeFile(path.join(dir, "hyperframes.json"), JSON.stringify({ paths: { blocks: "compositions", components: "compositions/components", assets: "assets" } }, null, 2));
  return dir;
}
