import "server-only";
import { complete } from "@/lib/server/llm";
import { parseLoose } from "@/lib/server/layout";
import { ICONS } from "@/prompts/director.v1";
import { BRANDS } from "@/prompts/scenes.v1";

// Building-block graphics composed by the planner: cleaned up so the phone can always draw them, checked for
// text that won't fit or pieces that collide, fixed where it can be done by rule, and sent back to the model
// for a second look where it can't.

export type Region = "side" | "chest" | "head";
export type El = Record<string, unknown> & { type: string };
export type Comp = { region: Region; elements: El[] };

const TYPES = ["text", "count", "icon", "logo", "arrow", "bars", "line", "ring", "underline", "circle", "check", "chip", "burst"];
const SIZE_ORDER = ["xs", "s", "m", "l", "xl", "xxl"] as const;
const SIZE_PX: Record<string, number> = { xs: 34, s: 44, m: 60, l: 84, xl: 120, xxl: 170 };
// The smallest each region can be (a narrow side beside a centred face), to check that text fits anywhere
const REGION_PX: Record<Region, [number, number]> = { side: [430, 480], chest: [940, 480], head: [900, 340] };

const num = (v: unknown, d: number, lo = 0, hi = 1) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : d;
};
const str = (v: unknown, max: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);

/** Makes a composition safe to draw: known pieces only, values in range, timing inside the moment */
export function cleanComp(raw: unknown, durSec: number): Comp | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as { region?: unknown; elements?: unknown };
  const region: Region = r.region === "chest" || r.region === "head" ? r.region : "side";
  // Motion rule: everything that appears stays at least 1.5 s
  const last = Math.max(0, durSec - 1.5);
  const out: El[] = [];
  for (const e0 of Array.isArray(r.elements) ? r.elements : []) {
    if (!e0 || typeof e0 !== "object") continue;
    const e = e0 as Record<string, unknown>;
    let type = String(e.type ?? "");
    if (!TYPES.includes(type)) continue;
    const el: El = { type, x: num(e.x, 0.5, 0.02, 0.98), y: num(e.y, 0.5, 0.02, 0.98), at: num(e.at, 0, 0, last) };
    if (e.size && (SIZE_ORDER as readonly string[]).includes(String(e.size))) el.size = String(e.size);
    if (["white", "accent", "accent2", "dark", "muted"].includes(String(e.color))) el.color = String(e.color);
    if (["start", "center", "end"].includes(String(e.align))) el.align = String(e.align);
    if (["pop", "rise", "slam", "type", "fade", "wipe", "drop"].includes(String(e.anim))) el.anim = String(e.anim);
    if (e.dur !== undefined) el.dur = num(e.dur, 0.8, 0.2, 3);
    if (["bold", "heavy", "regular"].includes(String(e.weight))) el.weight = String(e.weight);
    if (type === "count") {
      const v = str(e.value ?? e.text, 14);
      if (!/\d/.test(v)) { type = "text"; el.type = "text"; el.text = v; } else el.value = v;
    }
    if (type === "text" || type === "chip") el.text = str(e.text, 40);
    if ((type === "text" || type === "chip") && !el.text) continue;
    if (type === "icon" || type === "chip") {
      const n = String(e.name ?? "");
      if (n) el.name = (ICONS as readonly string[]).includes(n) ? n : "sparkle";
      if (type === "icon") el.bg = ["disc", "ring"].includes(String(e.bg)) ? String(e.bg) : "none";
    }
    if (type === "logo") {
      const b = String(e.brand ?? "").toLowerCase();
      if (!(BRANDS as readonly string[]).includes(b)) continue;
      el.brand = b;
    }
    if (type === "arrow") {
      el.x2 = num(e.x2, 0.9, 0.02, 0.98);
      el.y2 = num(e.y2, el.y as number, 0.02, 0.98);
      el.bend = num(e.bend, -0.3, -0.7, 0.7);
      el.dashed = e.dashed !== false;
      el.dot = e.dot !== false;
    }
    if (type === "bars" || type === "line") {
      const vals = (Array.isArray(e.values) ? e.values : []).map(Number).filter((n) => Number.isFinite(n) && n >= 0).slice(0, type === "bars" ? 6 : 12);
      if (vals.length < 2) continue;
      el.values = vals;
      if (type === "bars") {
        el.labels = (Array.isArray(e.labels) ? e.labels : []).slice(0, vals.length).map((l) => str(l, 10));
        if (e.mark !== undefined) el.mark = Math.round(num(e.mark, vals.length - 1, 0, vals.length - 1));
      }
      el.w = num(e.w, 0.8, 0.2, 1);
      el.h = num(e.h, 0.45, 0.15, 0.9);
    }
    if (type === "ring") {
      el.value = num(e.value, 0.7);
      if (e.text) el.text = str(e.text, 6);
    }
    if (type === "underline" || type === "circle") {
      el.w = num(e.w, 0.6, 0.1, 1);
      if (type === "circle") el.h = num(e.h, 0.2, 0.05, 0.8);
    }
    out.push(el);
    if (out.length >= 8) break;
  }
  // Motion rule: pieces enter about 6 frames (0.2 s) apart, never all at once
  const order = out.map((e, i) => i).sort((a, b) => (out[a].at as number) - (out[b].at as number));
  let prev = -1;
  for (const i of order) {
    const at = out[i].at as number;
    const next = prev < 0 ? at : Math.max(at, prev + 0.2);
    out[i].at = Math.round(Math.min(next, Math.max(last, at)) * 100) / 100;
    prev = out[i].at as number;
  }
  return out.length ? { region, elements: out } : null;
}

type BoxPx = { l: number; t: number; r: number; b: number; i: number };

/** Where each text-like piece lands in the region's smallest size (px), for checks */
function textBoxes(c: Comp): BoxPx[] {
  const [rw, rh] = REGION_PX[c.region];
  const boxes: BoxPx[] = [];
  c.elements.forEach((e, i) => {
    if (!["text", "count", "chip"].includes(e.type)) return;
    const px = SIZE_PX[String(e.size ?? "m")] ?? 60;
    const t = String(e.type === "count" ? e.value : e.text ?? "").replace(/\*/g, "");
    const w = t.length * px * (e.type === "chip" ? 0.5 : 0.6) + (e.type === "chip" ? px * 1.4 : 0);
    const x = (e.x as number) * rw, y = (e.y as number) * rh;
    const al = e.align ?? (e.type === "chip" ? "center" : "start");
    const l = al === "center" ? x - w / 2 : al === "end" ? x - w : x;
    boxes.push({ l, t: y - px * 0.55, r: l + w, b: y + px * 0.55, i });
  });
  return boxes;
}

/** What's wrong with a composition after the fixes that can be made by rule (shrinking text that won't fit) */
export function checkComp(c: Comp): string[] {
  const [rw] = REGION_PX[c.region];
  const issues: string[] = [];
  const boxes = textBoxes(c);
  // The renderer fits text to its region, so only text it would have to shrink a lot is a problem
  for (const b of boxes) if (b.r - b.l > rw * 1.7) issues.push(`element ${b.i} ("${c.elements[b.i].text ?? c.elements[b.i].value}") is far too long for the ${c.region} region: shorten it`);
  for (let a = 0; a < boxes.length; a++)
    for (let b = a + 1; b < boxes.length; b++) {
      const A = boxes[a], B = boxes[b];
      const ox = Math.min(A.r, B.r) - Math.max(A.l, B.l), oy = Math.min(A.b, B.b) - Math.max(A.t, B.t);
      if (ox > 20 && oy > 12) issues.push(`elements ${A.i} and ${B.i} overlap`);
    }
  if (c.elements.length < 2) issues.push("only one element: add a supporting label or accent");
  return issues;
}

/** A second look at compositions that still have problems: the model fixes them, and the fix is kept if it's better */
export async function reviewComps(items: { i: number; say: string; dur: number; comp: Comp; issues: string[] }[]): Promise<Map<number, Comp>> {
  const fixed = new Map<number, Comp>();
  if (!items.length) return fixed;
  try {
    const res = await complete({
      system: "You are a meticulous motion designer checking layouts before render. Reply with one JSON object only.",
      user: `These graphics float around a speaker in a vertical video. Each has problems found by a layout check. Fix each one: move, resize, shorten or drop elements so nothing overlaps or runs off its region, keeping the idea and the timing. Regions: "side" is at least 430 x 480 px, "chest" 940 x 480, "head" 900 x 340; x,y are 0-1 within the region; text sizes in px: xs 34, s 44, m 60, l 84, xl 120, xxl 170 (a heavy character is about 0.6 x the size wide).

${items.map((it) => `#${it.i} (${it.dur.toFixed(1)} s) "${it.say}"\nissues: ${it.issues.join("; ")}\ncomp: ${JSON.stringify(it.comp)}`).join("\n\n")}

Return ONLY JSON: {"fixes":[{"i":0,"comp":{"region":"","elements":[]}}]}`,
      maxTokens: 4000,
      task: "plan",
    });
    const body = parseLoose(res.text) as { fixes?: { i?: number; comp?: unknown }[] };
    for (const f of body.fixes ?? []) {
      const it = items.find((x) => x.i === f.i);
      if (!it) continue;
      const c = cleanComp(f.comp, it.dur);
      if (c && checkComp(c).length < it.issues.length) fixed.set(it.i, c);
    }
  } catch (e) {
    console.warn("composition review failed", e);
  }
  return fixed;
}
