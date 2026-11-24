import "server-only";
import { z } from "zod";
import { complete } from "@/lib/server/llm";
import { fitsFor, layOut, LineSchema, parseLoose, POOLS, type DirectedLine } from "@/lib/server/layout";
import { moodsFrom, SHOTS, shotMenu } from "@/lib/shots";
import { BASE_PALETTES, pickStyle } from "@/lib/styles";
import { BRANDS, SCENES_VERSION, scenesPrompt } from "@/prompts/scenes.v1";
import { checkComp, cleanComp, reviewComps, type Comp } from "@/lib/server/compose";

// The scene builder for talking-head clips: full-screen motion graphics that cut in on the words they show,
// and small brand or icon badges over the face. Times are ms from the clip's start, before pauses are cut.

export type Phrase = { text: string; startMs: number; endMs: number };
export type Beat = { i: number; text: string; startMs: number; endMs: number };
export type SceneLine = { say: string; startMs: number; endMs: number; scene: Record<string, unknown>; alts: string[] };
export type Badge = { startMs: number; endMs: number; brand: string; icon: string; label: string };
export const PERSON_LOOKS = ["number", "list", "flow", "versus", "chart", "search", "word"] as const;
export type PersonMoment = { startMs: number; endMs: number; say: string; look: string; main: string; label: string; number: string; icon: string; query: string; items: { icon: string; label: string; number: string }[]; looks: string[]; comp?: Comp };
export type ScenePlan = { lines: SceneLine[]; person: PersonMoment[]; badges: Badge[]; style: ReturnType<typeof pickStyle>; moods: string[]; source: string };

/** Which on-person looks these words can fill */
export function looksFor(m: Pick<PersonMoment, "number" | "items" | "query" | "main">) {
  const n = m.items.length, withNumbers = m.items.filter((x) => /\d/.test(x.number)).length;
  return PERSON_LOOKS.filter((l) =>
    l === "number" ? /\d/.test(m.number) :
    l === "list" ? n >= 2 :
    l === "flow" || l === "versus" ? n === 2 :
    l === "chart" ? withNumbers >= 2 :
    l === "search" ? !!(m.query || m.main) :
    true);
}

/** Speech split into beats of a few words each, every word timed by its share of its phrase */
export function beatsOf(phrases: Phrase[], clipMs: number): Beat[] {
  const beats: Beat[] = [];
  for (const p of phrases) {
    const words = p.text.split(/\s+/).filter(Boolean);
    if (!words.length || p.endMs <= p.startMs) continue;
    const weight = words.map((w) => w.length + 2);
    const total = weight.reduce((a, b) => a + b, 0);
    let acc = 0;
    const at = weight.map((w) => {
      const t = p.startMs + ((p.endMs - p.startMs) * acc) / total;
      acc += w;
      return t;
    });
    let group: number[] = [];
    const flush = (end: number) => {
      if (!group.length) return;
      const s = at[group[0]];
      if (s < clipMs) beats.push({ i: beats.length, text: group.map((k) => words[k]).join(" "), startMs: Math.max(0, Math.round(s)), endMs: Math.round(Math.min(end, clipMs)) });
      group = [];
    };
    words.forEach((w, k) => {
      group.push(k);
      // A beat ends at punctuation or after 3-4 words
      if (/[.,!?;:।]$/.test(w) || group.length >= 4 || (group.length >= 3 && w.length > 6)) flush(k + 1 < words.length ? at[k + 1] : p.endMs);
    });
    flush(p.endMs);
  }
  return beats;
}

const Graphic = z.object({ from: z.coerce.number().int(), to: z.coerce.number().int() }).passthrough();
const BadgeSchema = z.object({ at: z.coerce.number().int(), brand: z.coerce.string().catch("").default(""), icon: z.coerce.string().catch("").default(""), label: z.coerce.string().catch("").default("") });
const Reply = z.object({
  moods: z.array(z.coerce.string()).catch([]).default([]),
  graphics: z.array(z.unknown()).catch([]).default([]),
  badges: z.array(z.unknown()).catch([]).default([]),
});

/** A dark, calm colour set suits cut-ins between shots of a face best */
function clipStyle(preset?: string | null, type?: string | null, language = "en") {
  const dark = BASE_PALETTES.filter((p) => p.dark);
  const style = pickStyle(preset || dark[Math.floor(Math.random() * dark.length)]?.name, type, language);
  // Plain fades between face and graphic keep the cut clean; the graphic's own motion does the work
  style.variants.transition = [0, 2, 3][Math.floor(Math.random() * 3)];
  style.variants.camera = 0;
  return style;
}

export async function planScenes(o: { phrases: Phrase[]; clipMs: number; brief?: string; language?: string; preset?: string | null; type?: string | null }): Promise<ScenePlan> {
  const beats = beatsOf(o.phrases, o.clipMs);
  const style = clipStyle(o.preset, o.type, o.language);
  if (beats.length < 4) return { lines: [], person: [], badges: [], style, moods: [], source: "too short" };
  let reply: z.infer<typeof Reply> | null = null;
  for (let attempt = 1; attempt <= 2 && !reply; attempt++) {
    try {
      const res = await complete({
        system: "You are a short-form video editor who storyboards motion graphics. Reply with one JSON object only.",
        user: scenesPrompt(beats.map((b) => ({ i: b.i, at: b.startMs / 1000, text: b.text })), o.brief ?? "", shotMenu(POOLS)),
        maxTokens: 9000,
        task: "plan",
      });
      reply = Reply.parse(parseLoose(res.text));
    } catch (e) {
      console.error(`scene planner attempt ${attempt} failed`, e);
    }
  }
  if (!reply) return { lines: [], person: [], badges: [], style, moods: [], source: "failed" };

  // Graphics: within the clip, in order, apart from each other, 1-4.5 s long
  const last = beats.length - 1;
  const picked: { g: Record<string, unknown>; from: number; to: number }[] = [];
  for (const raw of reply.graphics) {
    const g = Graphic.safeParse(raw);
    if (!g.success) continue;
    const from = Math.max(0, Math.min(last, g.data.from));
    let to = Math.max(from, Math.min(last, g.data.to));
    while (to > from && beats[to].endMs - beats[from].startMs > 4500) to--;
    if (beats[from].startMs < 1200 || to >= last) continue;
    if (picked.some((p) => from <= p.to + 1 && to >= p.from - 1)) continue;
    picked.push({ g: raw as Record<string, unknown>, from, to });
  }
  picked.sort((a, b) => a.from - b.from);
  // On-person moments: floating around the speaker
  const person: PersonMoment[] = [];
  const clean = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);
  for (const p of picked.filter((x) => x.g.place !== "screen")) {
    const items = (Array.isArray(p.g.items) ? p.g.items : []).slice(0, 4).map((x: Record<string, unknown>) => ({ icon: clean(x?.icon, 20), label: clean(x?.label, 28), number: clean(x?.number, 12) })).filter((x) => x.label || x.number);
    const m = { number: clean(p.g.number, 14), items, query: clean(p.g.query, 40), main: clean(p.g.main, 40) };
    const looks = looksFor(m);
    const want = clean(p.g.look, 10);
    const look = (looks as string[]).includes(want) ? want : looks[0];
    const startMs = Math.max(0, beats[p.from].startMs - 100), endMs = Math.max(beats[p.from].startMs + 1500, beats[p.to].endMs + 200);
    // The composed graphic, made safe to draw; the simple look is the backup
    const comp = cleanComp(p.g.comp, (endMs - startMs) / 1000) ?? undefined;
    person.push({ startMs, endMs, say: beats.slice(p.from, p.to + 1).map((b) => b.text).join(" "), look, main: m.main, label: clean(p.g.label, 28), number: m.number, icon: clean(p.g.icon, 20), query: m.query, items, looks, comp });
  }
  // Self-check: text that won't fit or pieces that collide get fixed by rule, then a second look by the model
  const flagged = person.flatMap((m, i) => (m.comp ? [{ i, say: m.say, dur: (m.endMs - m.startMs) / 1000, comp: m.comp, issues: checkComp(m.comp) }] : [])).filter((x) => x.issues.length);
  if (flagged.length) {
    const fixed = await reviewComps(flagged);
    for (const [i, c] of fixed) person[i].comp = c;
    console.log("composition check", flagged.length, "flagged,", fixed.size, "fixed");
  }
  const directed: { line: DirectedLine; from: number; to: number }[] = [];
  for (const p of picked.filter((x) => x.g.place === "screen")) {
    const say = beats.slice(p.from, p.to + 1).map((b) => b.text).join(" ");
    const line = LineSchema.safeParse({ ...p.g, say, pace: 1, pause: 0, visual: "" });
    if (line.success) directed.push({ line: line.data, from: p.from, to: p.to });
  }
  const moods = [...new Set([...moodsFrom(o.brief ?? ""), ...reply.moods])];
  const planned = layOut(directed.map((d) => d.line), moods, { ends: false });
  const lines: SceneLine[] = planned.map((l, k) => {
    const d = directed[k];
    const startMs = Math.max(0, beats[d.from].startMs - 120);
    const endMs = Math.max(startMs + 1500, beats[d.to].endMs + 150);
    // Other shots that fit the same words, for swapping in the timeline
    const fits = fitsFor(d.line);
    const alts = [...new Set([l.scene.template, ...d.line.shots.map((x) => x.trim().toLowerCase()), ...(POOLS[l.kind] ?? POOLS.idea)])].filter((t) => t in SHOTS && t !== "illustration" && fits(t)).slice(0, 8);
    return { say: l.say, startMs, endMs, scene: l.scene, alts };
  });

  // Badges: on the face only (not during a graphic), one at a time
  const badges: Badge[] = [];
  for (const raw of reply.badges) {
    const b = BadgeSchema.safeParse(raw);
    if (!b.success || b.data.at < 0 || b.data.at > last) continue;
    const brand = (BRANDS as readonly string[]).includes(b.data.brand.toLowerCase()) ? b.data.brand.toLowerCase() : "";
    if (!brand && !b.data.icon) continue;
    const startMs = beats[b.data.at].startMs, endMs = Math.min(startMs + 2000, Math.max(startMs + 1500, beats[b.data.at].endMs + 500));
    if ([...lines, ...person].some((l) => startMs < l.endMs + 200 && endMs > l.startMs - 200)) continue;
    if (badges.some((x) => startMs < x.endMs + 2500)) continue;
    badges.push({ startMs, endMs, brand, icon: b.data.icon, label: b.data.label.slice(0, 24) });
  }
  console.log("person", person.map((m) => `${(m.startMs / 1000).toFixed(1)}-${(m.endMs / 1000).toFixed(1)}:${m.comp ? `comp/${m.comp.region}/${m.comp.elements.map((e) => e.type).join("+")}` : m.look}`).join(" "));
  console.log("scenes", lines.map((l) => `${(l.startMs / 1000).toFixed(1)}-${(l.endMs / 1000).toFixed(1)}:${l.scene.template}`).join(" "), "badges", badges.map((b) => b.brand || b.icon).join(","));
  return { lines, person, badges, style, moods, source: SCENES_VERSION };
}
