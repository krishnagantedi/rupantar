import "server-only";
import { complete } from "@/lib/server/llm";
import { parseLoose } from "@/lib/server/layout";

// Changing a finished video by typing: the model reads the plan and the request, and returns small changes to
// the plan (a number, a headline, a colour, a graphic removed). Nothing is made again but the drawing.

export type Change = { op?: "set" | "remove"; path: string; value?: unknown };

/** Which parts of a plan an edit may touch, by kind of video */
const ALLOWED: Record<string, RegExp> = {
  ai: /^(lines\.\d+\.scene(\.[\w]+(\.\d+(\.[\w]+)?)?)?|style\.palette\.(a1|a2|a3|bg|surface|ink|soft)|style\.variants\.(camera|transition|tempo))$/,
  explainer: /^(scenes\.\d+(\.[\w]+(\.\d+(\.[\w]+)?)?)?|shots\.\d+\.(graphic(\.[\w]+(\.\d+(\.[\w]+)?)?)?|focus|move|fx)|mood\.(accent|bg))$/,
  clip: /^((lines|person|badges)\.\d+(\.[\w]+(\.[\w]+)?(\.\d+(\.[\w]+)?)?)?|style\.palette\.(a1|a2|a3|bg|surface|ink|soft))$/,
};

/** Applies changes to a copy of the plan; returns the copy and how many were applied */
export function applyChanges<T>(plan: T, kind: keyof typeof ALLOWED, changes: Change[]): { plan: T; applied: number } {
  const copy = JSON.parse(JSON.stringify(plan)) as Record<string, unknown>;
  let applied = 0;
  // Removals last and from the end, so earlier indexes stay right
  const sorted = [...changes].sort((a, b) => (a.op === "remove" ? 1 : 0) - (b.op === "remove" ? 1 : 0) || (b.op === "remove" ? b.path.localeCompare(a.path, undefined, { numeric: true }) : 0));
  for (const ch of sorted) {
    const path = String(ch.path ?? "").trim();
    if (!ALLOWED[kind].test(path)) continue;
    // Spoken lines and timing can't change without a new voice
    if (/\.(say|startMs|endMs|start|end)$/.test(path)) continue;
    const keys = path.split(".");
    let node: unknown = copy;
    for (const k of keys.slice(0, -1)) {
      if (node === null || typeof node !== "object") { node = undefined; break; }
      node = (node as Record<string, unknown>)[k];
    }
    if (node === null || typeof node !== "object") continue;
    const last = keys[keys.length - 1];
    if (ch.op === "remove") {
      if (Array.isArray(node) && /^\d+$/.test(last) && kind !== "ai") { node.splice(Number(last), 1); applied++; }
      continue;
    }
    let v = ch.value;
    if (/^(a1|a2|a3|bg|surface|ink|soft|accent)$/.test(last) && (typeof v !== "string" || !/^#[0-9a-fA-F]{6}$/.test(v))) continue;
    if (typeof v === "string") v = v.slice(0, 80);
    if (v !== null && typeof v === "object" && JSON.stringify(v).length > 4000) continue;
    (node as Record<string, unknown>)[last] = v;
    applied++;
  }
  // A new background decides light or dark: text and panels follow it, unless the edit set them too
  const pal = (copy.style as { palette?: Record<string, unknown> } | undefined)?.palette;
  const bgSet = changes.some((c) => /palette\.bg$/.test(c.path)) && pal && typeof pal.bg === "string";
  if (bgSet) {
    const n = parseInt(String(pal.bg).slice(1), 16);
    const lum = (0.2126 * (n >> 16) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255;
    const dark = lum < 0.5;
    pal.dark = dark;
    const set = (k: string, v: string) => { if (!changes.some((c) => c.path.endsWith(`palette.${k}`))) pal[k] = v; };
    set("ink", dark ? "#F7F8F7" : "#0C1310");
    set("soft", dark ? "#A3ADA8" : "#4D5652");
    set("surface", dark ? "#15201C" : "#FFFFFF");
  }
  return { plan: copy as T, applied };
}

/** Asks the model for the changes this request needs. Returns the changes and a one-line reply for the user. */
export async function planEdit(kind: "ai" | "explainer" | "clip", view: unknown, request: string) {
  const res = await complete({
    system: "You edit short-video plans precisely. Reply with one JSON object only.",
    user: `A creator wants to change a finished vertical video. Here is the video's plan as JSON (what's on screen, the colours, the timing; times are in ms):
${JSON.stringify(view)}

Their request: "${request.slice(0, 400)}"

Make the smallest set of changes to the plan that does exactly what they asked. Each change is {"op":"set","path":"dot.path.to.field","value":...} or {"op":"remove","path":"array.index"}.
- Paths use the plan's own field names and array indexes, e.g. "lines.2.scene.number", "lines.0.scene.main", "person.1.comp.elements.0.value", "style.palette.a1", "scenes.3.title".
- Colours are hex like "#D4AF37" (gold). "a1" is the main accent, "a2" the second; for a different background change "bg" (and "surface" a little lighter).
- On-screen text keeps the plan's style: *stars* around the key word, the same length or shorter. Keep everything on screen consistent with the change (adding a fourth point to a list headed "Three changes" → "Four changes").
- Changing a number in a graphic: change it everywhere it's shown in that graphic (value, number, items, labels).
- You can't change what is spoken, its timing, or the voice: if that's what they want, return no changes and say in "reply" that it needs a new video.
${kind === "ai" ? "- In this video graphics can't be removed (the voice runs under them); change them instead.\n" : "- You can remove a graphic or a logo (lines, person, badges).\n"}
Return ONLY JSON: {"changes":[{"op":"set","path":"","value":""}],"reply":"one short sentence of what you changed, for the creator"}`,
    maxTokens: 2500,
    task: "plan",
  });
  const body = parseLoose(res.text) as { changes?: Change[]; reply?: string };
  return { changes: Array.isArray(body.changes) ? body.changes.slice(0, 40) : [], reply: String(body.reply ?? "").slice(0, 300) };
}

/** What the model sees of an AI video: everything but the voice audio and long caption timings */
export function viewOf(render: Record<string, unknown>) {
  const { audio: _audio, captions: _captions, fonts: _fonts, ...rest } = render;
  void _audio;
  void _captions;
  void _fonts;
  return rest;
}
