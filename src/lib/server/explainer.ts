import "server-only";
import { z } from "zod";
import { jsonrepair } from "jsonrepair";
import type { LangId, WritingStyle } from "@/lib/prefs";
import { EXPLAINER_VERSION, explainerPrompt, FX, GRAPHIC_ICONS, GRAPHICS, MOVES } from "@/prompts/explainer.v1";
import { complete, extractJson } from "@/lib/server/llm";
import type { TimedWord } from "@/lib/server/scribe";

/* ---------- the plan ---------- */

const ItemSchema = z.object({
  icon: z.coerce.string().catch("").default(""),
  label: z.coerce.string().catch("").default(""),
  value: z.coerce.string().catch("").default(""),
  sub: z.coerce.string().catch("").default(""),
});
const GraphicSchema = z.object({
  type: z.enum(GRAPHICS).catch("none"),
  title: z.coerce.string().catch("").default(""),
  items: z.array(z.unknown()).catch([]).default([]).transform((xs) =>
    xs
      .map((x) => ItemSchema.safeParse(typeof x === "string" ? { label: x } : x))
      .filter((r) => r.success)
      .map((r) => {
        const it = r.data!;
        return {
          icon: (GRAPHIC_ICONS as readonly string[]).includes(it.icon) ? it.icon : "sparkle",
          label: it.label.trim().slice(0, 28),
          value: it.value.trim().slice(0, 14),
          sub: it.sub.trim().slice(0, 28),
        };
      })
      .filter((it) => it.label || it.value)
      .slice(0, 5),
  ),
});
export type Graphic = z.infer<typeof GraphicSchema>;

/** A graphic needs enough to show; otherwise none */
function usable(g: Graphic | undefined): Graphic {
  if (!g) return { type: "none", title: "", items: [] };
  const n = g.items.length;
  const ok =
    (g.type === "stat" && n >= 1 && Boolean(g.items[0].value || g.items[0].label)) ||
    (g.type === "chip" && n >= 1) ||
    (["icons", "cards", "checks", "flow"].includes(g.type) && n >= 2);
  return ok ? { ...g, items: g.type === "stat" || g.type === "chip" ? g.items.slice(0, 1) : g.items.slice(0, g.type === "icons" ? 5 : 4) } : { type: "none", title: "", items: [] };
}

const ShotSchema = z.object({
  text: z.coerce.string(),
  scene: z.coerce.number().int().catch(0),
  move: z.enum(MOVES).catch("push"),
  focus: z.coerce.string().catch("").default(""),
  fx: z.enum(FX).catch("none"),
  key: z.coerce.string().catch("").default(""),
  graphic: z.unknown().optional().transform((g) => usable(GraphicSchema.safeParse(g ?? {}).data)),
});
const LineSchema = z.object({
  say: z.string().min(2),
  pace: z.coerce.number().catch(1),
  pause: z.coerce.number().catch(300),
  shots: z.array(z.unknown()).catch([]).transform((xs) => xs.map((x) => ShotSchema.safeParse(x)).filter((r) => r.success).map((r) => r.data!)),
});
const PlanSchema = z.object({
  topic: z.coerce.string().catch("").default(""),
  world: z.coerce.string().catch("").default(""),
  scenes: z
    .array(z.object({ visual: z.coerce.string().min(4), labels: z.array(z.coerce.string()).catch([]).default([]) }))
    .min(1),
  lines: z
    .array(z.unknown())
    .transform((ls) => ls.map((l) => LineSchema.safeParse(l)).filter((r) => r.success).map((r) => r.data!))
    .refine((ls) => ls.length >= 2, "too few usable lines"),
});

export type Shot = z.infer<typeof ShotSchema>;
export type ExplainerLine = { say: string; pace: number; pause: number; style: string; shots: Shot[] };
export type ExplainerScene = { visual: string; labels: string[] };
export type ExplainerPlan = { topic: string; world: string; scenes: ExplainerScene[]; lines: ExplainerLine[]; source: string };

const words = (s: string) => s.trim().split(/\s+/).filter(Boolean);

/** The shots of a line must cover its words exactly, in order: re-cut them from the line if they don't */
function fitShots(say: string, shots: Shot[], sceneCount: number, last: number): Shot[] {
  const all = words(say);
  const given = shots.filter((s) => words(s.text).length > 0);
  const fallback: Shot = { text: say, scene: last, move: "push", focus: "", fx: "none", key: "", graphic: { type: "none", title: "", items: [] } };
  if (!given.length) return [fallback];
  const counts = given.map((s) => words(s.text).length);
  const total = counts.reduce((a, b) => a + b, 0);
  const out: Shot[] = [];
  let at = 0;
  given.forEach((s, i) => {
    // Keep the model's proportions when its words drifted from the line
    const n = i === given.length - 1 ? all.length - at : Math.max(1, Math.round((counts[i] / total) * all.length));
    const take = all.slice(at, at + n);
    at += take.length;
    if (!take.length) return;
    const text = take.join(" ");
    const key = s.key && take.some((w) => strip(w) === strip(s.key)) ? s.key : "";
    out.push({ ...s, text, key, scene: Math.min(sceneCount - 1, Math.max(0, s.scene)) });
  });
  return out.length ? out : [fallback];
}

const strip = (w: string) => w.toLowerCase().replace(/[^\p{L}\p{N}%$₹]/gu, "");

const DELIVERY = ["excited and intriguing, grabs attention", "clear, curious and confident, explaining something fascinating", "warm and persuasive, a friendly push"];

export async function directExplainer(language: LangId, style: WritingStyle, short: { hook: string; body: string; cta: string }, maxScenes: number): Promise<ExplainerPlan> {
  const deadline = Date.now() + 75_000;
  let lastError: unknown = null;
  let feedback = "";
  for (let attempt = 1; attempt <= 3 && Date.now() < deadline; attempt++) {
    try {
      const res = await complete({
        system: "You are a director of premium 3D explainer Shorts for Indian creators. Reply with one JSON object only.",
        user: explainerPrompt(language, style, short, maxScenes) + feedback,
        maxTokens: 14000, // Telugu and Hindi lines take many tokens; 7000 cut plans off mid-way
        task: "plan",
      });
      const plan = PlanSchema.parse(parseLoose(res.text));
      const said = plan.lines.reduce((n, l) => n + l.say.length, 0);
      const script = short.hook.length + short.body.length + short.cta.length;
      if (said < script * 0.5) {
        feedback = `\n\nIMPORTANT: your previous answer left most of the script out (its lines held ${said} of the script's ${script} characters). The lines must carry EVERY point of the hook, body and closing line.`;
        throw new Error(`plan covers only ${said}/${script} characters`);
      }
      const scenes = plan.scenes.slice(0, maxScenes).map((s) => ({ visual: s.visual.slice(0, 260), labels: s.labels.map((l) => l.trim().slice(0, 24)).filter(Boolean).slice(0, 3) }));
      let last = 0;
      const lines = plan.lines.map((l, i) => {
        const shots = fitShots(l.say, l.shots, scenes.length, last);
        last = shots[shots.length - 1].scene;
        return { say: l.say, pace: l.pace, pause: l.pause, style: DELIVERY[i === 0 ? 0 : i === plan.lines.length - 1 ? 2 : 1], shots };
      });
      return { topic: plan.topic || short.hook, world: plan.world, scenes, lines, source: EXPLAINER_VERSION };
    } catch (e) {
      lastError = e;
      console.error(`explainer attempt ${attempt} failed`, e);
    }
  }
  throw lastError ?? new Error("explainer failed");
}

function parseLoose(text: string): unknown {
  try {
    return extractJson(text);
  } catch {
    const body = text.replace(/<think>[\s\S]*?<\/think>/g, "").replace(/```(?:json)?/g, "");
    const start = body.indexOf("{");
    return JSON.parse(jsonrepair(start >= 0 ? body.slice(start) : body));
  }
}

/* ---------- timing: words, shots and captions on the voice's clock ---------- */

type Word = { text: string; startMs: number; endMs: number };

function weight(w: string) {
  // Roughly how long a word takes to say: letters, with a floor for short words and a bit for digits
  const letters = [...w.replace(/[^\p{L}\p{N}]/gu, "")].length;
  return Math.max(2, letters) + (/\d/.test(w) ? 3 : 0) + (/[,.!?;:।]$/.test(w) ? 2 : 0);
}

/** Spreads words over stretches of speech in proportion to their length */
function spread(ws: string[], speech: [number, number][]): Word[] {
  const total = ws.reduce((n, w) => n + weight(w), 0);
  const talk = speech.reduce((n, [a, b]) => n + Math.max(1, b - a), 0);
  const at = (into: number) => {
    for (const [a, b] of speech) {
      const d = Math.max(1, b - a);
      if (into <= d) return a + into;
      into -= d;
    }
    return speech[speech.length - 1][1];
  };
  let before = 0;
  return ws.map((w) => {
    const startMs = Math.round(at((talk * before) / total));
    before += weight(w);
    return { text: w, startMs, endMs: Math.round(at((talk * before) / total)) };
  });
}

/**
 * Each spoken word's moment. With Scribe's words for the voice track, the line's own words are laid
 * onto what was heard (one to one when the counts match); without, they're spread over the line.
 */
export function timeWords(lines: { say: string }[], timings: { startMs: number; endMs: number }[], heard: TimedWord[] | null): Word[][] {
  return lines.map((l, i) => {
    const ws = words(l.say);
    const { startMs, endMs } = timings[i];
    const inLine = (heard ?? []).filter((h) => h.startMs >= startMs - 120 && h.startMs < endMs + 60);
    if (inLine.length === ws.length) return ws.map((w, k) => ({ text: w, startMs: inLine[k].startMs, endMs: inLine[k].endMs }));
    if (inLine.length >= 2) return spread(ws, inLine.map((h) => [h.startMs, h.endMs] as [number, number]));
    // The voice has a little silence at each end of a line
    return spread(ws, [[startMs + 60, Math.max(startMs + 120, endMs - 90)]]);
  });
}

export type CaptionGroup = { startMs: number; endMs: number; words: { text: string; at: number; key: boolean }[] };
export type TimedShot = Shot & { startMs: number; endMs: number; itemsAt: number[] };

/** Shots and caption groups (1-4 words, cut at punctuation) on the voice's clock */
export function layOutTimes(lines: ExplainerLine[], timed: Word[][], totalMs: number) {
  const shots: TimedShot[] = [];
  const groups: CaptionGroup[] = [];
  lines.forEach((l, li) => {
    const ws = timed[li];
    let at = 0;
    for (const s of l.shots) {
      const n = words(s.text).length;
      const mine = ws.slice(at, at + n);
      at += n;
      if (!mine.length) continue;
      // Each graphic item appears when its word is said, otherwise one after another through the shot
      const span = Math.max(600, (mine[mine.length - 1].endMs - mine[0].startMs) * 0.8);
      const itemsAt = s.graphic.items.map((it, k) => {
        const firstWord = strip(words(it.label || it.value)[0] ?? "");
        const hit = firstWord ? mine.find((w) => strip(w.text) === firstWord || (firstWord.length > 3 && strip(w.text).startsWith(firstWord.slice(0, 4)))) : undefined;
        return hit ? hit.startMs : Math.round(mine[0].startMs + 150 + (span * k) / Math.max(1, s.graphic.items.length));
      });
      // Never earlier than the item before it
      for (let k = 1; k < itemsAt.length; k++) itemsAt[k] = Math.max(itemsAt[k], itemsAt[k - 1] + 150);
      shots.push({ ...s, startMs: Math.max(0, mine[0].startMs - 120), endMs: 0, itemsAt });
      // Caption groups inside the shot
      let cur: Word[] = [];
      const flush = () => {
        if (!cur.length) return;
        const keyIdx = s.key ? cur.findIndex((w) => strip(w.text) === strip(s.key)) : -1;
        groups.push({ startMs: cur[0].startMs, endMs: 0, words: cur.map((w, k) => ({ text: w.text, at: w.startMs, key: k === keyIdx })) });
        cur = [];
      };
      for (const w of mine) {
        const chars = cur.reduce((c, x) => c + x.text.length + 1, 0) + w.text.length;
        if (cur.length >= 4 || (cur.length >= 2 && chars > 24)) flush();
        cur.push(w);
        if (/[,.!?;:।]$/.test(w.text) && cur.length >= 2) flush();
      }
      flush();
    }
  });
  // Each shot runs until the next begins; each caption until the next one (or a short hold after a line ends)
  shots.forEach((s, i) => (s.endMs = i + 1 < shots.length ? shots[i + 1].startMs : totalMs));
  if (shots.length) shots[0].startMs = 0;
  groups.forEach((g, i) => {
    const lastWord = g.words[g.words.length - 1];
    const next = i + 1 < groups.length ? groups[i + 1].startMs : totalMs;
    // Across a pause between lines the caption clears after a beat instead of hanging on
    g.endMs = next - lastWord.at > 1600 ? lastWord.at + 1100 : next;
  });
  return { shots, groups };
}
