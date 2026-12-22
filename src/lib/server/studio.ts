import "server-only";
import { jsonrepair } from "jsonrepair";
import { complete, extractJson } from "@/lib/server/llm";
import { lookOf, SHOTS, type Family, type StudioLook } from "@/lib/studio/looks";
import { claimsIn, figureSaid, plain, saidNumbers, wordsOf } from "@/lib/studio/words";

/*
  Studio Shorts: the owner's Claude video editor inside Rupantar. The script is split into beats (one screen each);
  Gemini fills one scene per beat from the chosen look's menu; this file checks every word and number it wrote against
  the script, puts each element on the moment its word is spoken, and builds the page the phone films.
*/

export type TimedWord = { text: string; startMs: number; endMs: number };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Raw = Record<string, any>;
export type SoundCue = { at: number; kind: "whoosh" | "pop" | "impact" | "riser" | "click" };

/* ---------- cleaning what the AI wrote ---------- */

const str = (v: unknown, max: number): string => {
  const t = String(v ?? "").replace(/\s+/g, " ").replace(/[—–]/g, "-").trim();
  if (!t || t === "undefined" || t === "null") return "";
  if (t.length <= max) return t;
  // Whole words only: a cut word on screen looks like a mistake
  const cut = t.slice(0, max + 1).replace(/\s+\S*$/, "").replace(/[,;:\-\s]+$/, "");
  return cut.length >= Math.min(4, max / 2) ? cut : "";
};
const list = (v: unknown): Raw[] => (Array.isArray(v) ? v.map((x) => (x && typeof x === "object" ? (x as Raw) : { text: x })) : []);
const num = (v: unknown): number | null => {
  const n = typeof v === "number" ? v : Number(String(v ?? "").replace(/[,\s]/g, ""));
  return Number.isFinite(n) && String(v ?? "").trim() !== "" ? n : null;
};
const pick = <T extends string>(v: unknown, of: readonly T[], or: T): T => (of.includes(v as T) ? (v as T) : or);

/** One beat's words with their times (seconds into the beat), and what may be written on screen for it */
class Beat {
  readonly words: { w: string; at: number; end: number }[];
  constructor(readonly text: string, words: TimedWord[], readonly start: number, readonly dur: number, readonly claims: readonly number[]) {
    this.words = words.map((w) => ({ w: w.text, at: Math.max(0, w.startMs / 1000 - start), end: Math.max(0.05, w.endMs / 1000 - start) }));
  }
  /** When a cue word (or short phrase) is spoken; `or` when it isn't in this beat */
  at(cue: unknown, or: number, end = false): number {
    const want = wordsOf(String(cue ?? "")).map(plain).filter(Boolean);
    if (want.length) {
      const mine = this.words.map((w) => plain(w.w));
      for (let i = 0; i + want.length <= mine.length; i++) {
        if (want.every((x, k) => mine[i + k] === x || (x.length > 3 && mine[i + k].startsWith(x)))) return +(end ? this.words[i + want.length - 1].end : this.words[i].at).toFixed(3);
      }
    }
    return +Math.max(0, Math.min(or, this.dur)).toFixed(3);
  }
  /** The same, but early enough that what appears is on screen for `hold` seconds */
  on(cue: unknown, or: number, hold = 1): number {
    return +Math.max(0, Math.min(this.at(cue, or), this.dur - hold)).toFixed(3);
  }
  has(cue: unknown) {
    const w = plain(String(cue ?? ""));
    return Boolean(w) && this.words.some((x) => plain(x.w) === w);
  }
  /** Text for the screen: trimmed to fit, its numbers at the size the script says, dropped when it states one the script doesn't */
  say(v: unknown, max: number): string {
    return saidNumbers(str(v, max), this.claims) ?? "";
  }
  /** A bare number (a year, a percentage, a count) the script states */
  number(v: unknown): number | null {
    const n = num(v);
    return n !== null && figureSaid(n, "", this.claims)?.full === n ? n : null;
  }
  /** A figure with the letters after it, at the size the script says: 189 for "189 million" comes back as 189 and "M" */
  figure(v: unknown, suffix: unknown, max: number) {
    const n = num(v);
    return n === null ? null : figureSaid(n, str(suffix, max), this.claims);
  }
  /** The word that carries this beat: a number, else the longest word that isn't a filler */
  get strong(): string {
    const real = this.words.filter((x) => plain(x.w).length > 3 && !FILLER.has(plain(x.w)));
    const n = this.words.find((x) => /\d/.test(x.w));
    return (n ?? real.sort((a, b) => plain(b.w).length - plain(a.w).length)[0] ?? this.words[this.words.length - 1])?.w ?? "";
  }
}
const FILLER = new Set("this that with from they them their there these those have will your youre what when where which because about just only into after before then than very also been being could would should does doing every still ever never even much more most some such here".split(" "));

const bare = (w: string) => w.replace(/^[^\p{L}\p{N}₹$€]+|[^\p{L}\p{M}\p{N}%?!]+$/gu, "");

/* ---------- the looks: what the AI is offered, and how its answer becomes a scene ---------- */

type Built = { segment: Raw; moments?: Raw[]; hideCaptions?: boolean; cues?: SoundCue[] };
type LookDef = { menu: (look: StudioLook) => string; build: (raw: Raw, b: Beat, i: number, all: number, look: StudioLook, voice: number[]) => Built };

const POSES = ["idle", "point", "think", "shocked", "wave", "cheer", "phone", "sad"] as const;
const TONES = ["paper", "dark", "red"] as const;

const poses = (raw: Raw, b: Beat, hook: boolean) => {
  const got = list(raw.poses).map((p, k) => ({ pose: pick(p.pose ?? p.text, POSES, "point"), at: k === 0 ? 0 : b.on(p.cue, (b.dur * k) / 2, 0.5) })).slice(0, 2);
  return got.length ? got : [{ pose: hook ? "shocked" : "point", at: 0 }];
};

/** The cards of the presenter look; null when the AI's card can't be shown truthfully or completely */
function mythCard(c: Raw, b: Beat): Raw | null {
  const at = b.on(c.cue, 0.25, 1.3);
  const type = String(c.type ?? "");
  if (type === "number") {
    const f = b.figure(c.value, c.suffix, 8);
    if (!f) return null;
    const { value, suffix } = f;
    const label = b.say(c.label, 40);
    if (!label) return null;
    const on = Math.min(at, 0.4);
    return { type, at: on, value, decimals: Number.isInteger(value) ? 0 : Math.min(2, String(value).split(".")[1]?.length ?? 1), prefix: str(c.prefix, 2), suffix, label, bar: b.say(c.bar, 34), badge: b.say(c.badge, 14).toUpperCase() || "✓", land: +Math.max(on + 0.6, Math.min(b.dur - 0.3, b.at(c.land ?? c.cue, 1, true))).toFixed(3) };
  }
  if (type === "news") {
    const head = list(c.head).map((r) => ({ text: b.say(r.text, 60), ...(r.cue ? { at: b.on(r.cue, 0.8, 0.5) } : {}) })).filter((r) => r.text);
    const joined = head.map((r) => r.text).join(" ");
    if (joined.length < 8 || joined.length > 84) return null;
    head.forEach((r, k) => { if (k < head.length - 1) r.text += " "; });
    const body = b.say(c.body, 96);
    return { type, at, kicker: b.say(c.kicker, 26).toUpperCase() || "THE STORY", date: b.say(c.date, 14), head, ...(body ? { body: [{ text: body }] } : {}), source: b.say(c.source, 44), h: 300 + (joined.length > 42 ? 70 : 0) + (body ? (body.length > 52 ? 110 : 70) : 0) };
  }
  if (type === "versus") {
    const rows = list(c.rows).map((r, k) => ({ left: b.say(r.left, 12), right: b.say(r.right, 12), at: b.on(r.cue, 0.3 + k * 0.6, 0.6) })).filter((r) => r.left && r.right).slice(0, 3);
    return rows.length ? { type, at: Math.min(at, rows[0].at), rows, bar: b.say(c.bar, 30) } : null;
  }
  if (type === "checklist") {
    const steps = list(c.steps).map((r, k) => ({ label: b.say(r.label ?? r.text, 30), note: b.say(r.note, 34) || undefined, at: b.on(r.cue, 0.5 + k * 0.5, 0.4) })).filter((r) => r.label).slice(0, 4);
    return steps.length >= 2 ? { type, at: Math.min(at, 0.3), heading: b.say(c.heading, 28), steps } : null;
  }
  if (type === "myth") {
    const text = b.say(c.text, 34).replace(/\?+$/, "");
    const strike = wordsOf(text).find((w) => plain(w) === plain(String(c.strike ?? "")));
    if (!text || !strike) return null;
    return { type, at: Math.min(at, 0.3), text, strike: strike.replace(/\W/g, ""), strikeAt: b.on(c.strikeCue ?? c.cue, 1.2, 0.5), tag: (b.say(c.tag, 12) || "THE CLAIM").toUpperCase(), kicker: b.say(c.kicker, 26) || "you might think" };
  }
  if (type === "calendar") {
    const year = b.number(c.year), month = num(c.month), from = num(c.from);
    if (year === null || !month || month < 1 || month > 12 || !from || from < 1 || from > 31) return null;
    const to = Math.max(from, Math.min(31, num(c.to) ?? from));
    if (b.number(from) === null) return null;
    const mark = b.on(c.cue, 1, 0.6);
    return { type, at: 0.2, year, month, from, to, label: b.say(c.label, 24), ...(c.cancelled ? { strikeAt: mark } : { circleAt: mark, badge: b.say(c.badge, 14).toUpperCase() || "MARK IT" }) };
  }
  if (type === "comments") {
    const lines = list(c.lines).map((l) => b.say(l.text, 34)).filter(Boolean).slice(0, 2);
    const reply = b.say(c.reply, 30);
    return lines.length && reply ? { type, at, lines, reply } : null;
  }
  if (type === "gauge") {
    const total = b.number(c.total), score = b.number(c.score);
    if (!total || total > 12 || score === null || score > total) return null;
    const items = list(c.items).map((l) => b.say(l.text, 24)).filter(Boolean).slice(0, 4);
    return items.length >= 2 ? { type, at, total, score, items, bar: b.say(c.bar, 28), pass: "PASS ✓", fail: "NOT YET" } : null;
  }
  if (type === "prompt") {
    const text = b.say(c.text, 70);
    return text ? { type: "terminal", at, text, bar: b.say(c.bar, 24) || "prompt", lead: b.say(c.lead, 34) || "typing", typeFor: Math.max(0.6, Math.min(1.8, b.dur - at - 0.8)) } : null;
  }
  return null;
}

const mythTitle = (v: Raw, b: Beat) => {
  let text = b.say(v.text, 24).toUpperCase();
  if (!text) text = bare(b.strong).toUpperCase();
  if (!text) return null;
  const ws = text.split(" ");
  const accent = Math.max(0, ws.findIndex((w) => plain(w) === plain(String(v.accent ?? ""))));
  // Typed letter by letter: it must finish with time left to read it
  const typing = text.replace(/ /g, "").length * 0.067;
  return { text, accent: v.accent ? accent : ws.length - 1, at: +Math.max(0, Math.min(b.at(v.cue, 0), b.dur - typing - 0.45)).toFixed(3) };
};

const GLOW = ["full", "split"] as const;

/** Something is on screen from the first moment: the small lines at once, the big word on its cue */
const opens = (at: number, lines: boolean) => (lines ? { at: 0.03, bigAt: Math.max(0.2, at) } : { at: Math.min(at, 0.35), bigAt: Math.min(at, 0.35) });

/** A side word that only repeats its own row says nothing */
const fresh = (side: string, row: string) => (row.toLowerCase().includes(side.toLowerCase()) ? "" : side);
const TIME = /^(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|mon|tue|wed|thu|fri|sat|sun|q[1-4]|(19|20)\d\d|'?\d\ds?$|\d{1,2}(am|pm)$)/i;

function glowGraphic(g: Raw, b: Beat): Raw | null {
  const type = String(g.type ?? "");
  const at = b.on(g.cue, 0.15, 1);
  if (type === "number") {
    const f = b.figure(g.value, g.suffix, 5);
    if (!f) return null;
    const big = `${str(g.prefix, 2)}${f.value.toLocaleString("en-US")}${f.suffix}`;
    const sub = b.say(g.sub, 28);
    // Rolled out in full: 189 million as 189,000,000. Billions stay short, and so do figures with their own unit.
    const own = f.full === f.value ? f.suffix : f.suffix.trim().replace(/^[a-z]+/i, "");
    if (Number.isInteger(f.full) && f.full >= 100 && f.full < 1e9 && !own) return { type: "odometer", head: b.say(g.head, 26), big: "", sub, value: f.full, prefix: str(g.prefix, 2), at: 0.05, countAt: Math.max(0, at - 0.3), dur: 0.8, bigY: 380, y: 620, size: String(f.full).length > 8 ? 78 : String(f.full).length > 7 ? 86 : 118 };
    return { type: "bignum", head: b.say(g.head, 26), big, sub, ...opens(at, Boolean(g.head || sub)), bigSize: big.length > 7 ? 180 : big.length > 4 ? 230 : 280 };
  }
  if (type === "word") {
    const big = b.say(g.text, 12);
    return big ? { type: "bignum", head: b.say(g.head, 26), sub: b.say(g.sub, 28), big, ...opens(at, Boolean(g.head || g.sub)), bigSize: big.length > 9 ? 140 : big.length > 6 ? 180 : 240 } : null;
  }
  if (type === "strike") {
    const word = b.say(g.word, 11), next = b.say(g.next, 11);
    return word ? { type, word, at: b.on(g.cue, 0.5, 1), next, nextAt: b.on(g.nextCue, 1, 0.6) } : null;
  }
  if (type === "rows") {
    const items = list(g.items).map((r, k) => ({ text: b.say(r.text, 28), note: b.say(r.note, 34), right: fresh(b.say(r.right, 9), `${r.text} ${r.note}`), icon: str(r.icon, 2), at: b.on(r.cue, 0.2 + k * 0.45, 0.5) })).filter((r) => r.text).slice(0, 4);
    return items.length >= 2 ? { type, items } : null;
  }
  if (type === "vs") {
    const a = list(g.a ? [g.a] : [])[0], z = list(g.b ? [g.b] : [])[0];
    const side = (x?: Raw) => [b.say(x?.label ?? x?.text, 14).toUpperCase(), b.say(x?.value, 10)] as const;
    const A = side(a), B = side(z);
    return A[0] && A[1] && B[0] && B[1] ? { type, a: A, b: B, at: 0.1, bAt: b.on(g.cue, 0.8, 0.8), mid: b.say(g.mid, 14) } : null;
  }
  if (type === "ratio") {
    const pct = b.number(g.pct);
    const whole = list(g.whole ? [g.whole] : [])[0], part = list(g.part ? [g.part] : [])[0];
    if (pct === null || pct > 100) return null;
    const W = [b.say(whole?.label, 16), b.say(whole?.value, 7)], P = [b.say(part?.label, 16), b.say(part?.value, 7)];
    return W[0] && P[0] && W[1] && P[1] ? { type, pct, whole: W, part: P, at: 0.1, partAt: b.on(g.cue, 0.6, 0.9) } : null;
  }
  if (type === "calendar") {
    const year = b.number(g.year), month = num(g.month), day = num(g.day);
    if (year === null || !month || month < 1 || month > 12 || !day || b.number(day) === null) return null;
    const hiAt = b.on(g.cue, 0.8, 0.9);
    return { type, year, month, day, at: 0.05, hiAt, stamp: b.say(g.stamp, 12).toUpperCase() };
  }
  if (type === "timeline") {
    const tiles = list(g.tiles).map((l) => b.say(l.text, 6).toUpperCase()).filter(Boolean).slice(0, 6);
    const value = b.say(g.value, 6);
    return tiles.length >= 3 && value && tiles.every((t) => TIME.test(t)) ? { type: "months", tiles, value, big: b.say(g.big, 9), sub: b.say(g.sub, 28), at: 0.05, tilesAt: 0.25, hiAt: b.on(g.cue, 1, 0.8) } : null;
  }
  if (type === "globe") {
    const badge = b.say(g.badge, 9);
    return badge ? { type, badge, label: b.say(g.label, 18).toUpperCase(), at: 0.05, badgeAt: b.on(g.cue, 0.7, 0.8) } : null;
  }
  if (type === "comment") {
    const text = b.say(g.text, 24);
    return text ? { type, text, at: 0.1 } : null;
  }
  return null;
}

function swissArt(a: Raw, b: Beat, k: number): Raw | null {
  const type = String(a.type ?? "");
  const at = k === 0 ? 0 : b.on(a.cue, b.dur * 0.5, 0.9);
  if (type === "big") {
    const lines = list(a.lines).map((l) => ({ t: b.say(l.t ?? l.text, 16), red: Boolean(l.red), grey: Boolean(l.grey) })).filter((l) => l.t).slice(0, 4);
    return lines.length ? { type, at, lines } : null;
  }
  if (type === "num") {
    const f = b.figure(a.value, a.suffix, 6);
    if (!f) return null;
    const { value, suffix } = f;
    // It counts from another figure only when that one was said at the same size
    const from = a.from === undefined ? 0 : b.figure(a.from, suffix, 6)?.suffix === suffix ? num(a.from)! : 0;
    return { type, at, value, from, decimals: Number.isInteger(value) ? 0 : 1, prefix: str(a.prefix, 2), suffix, note: b.say(a.note, 60), red: a.red !== false, land: +Math.max(0.5, Math.min(b.dur - at - 0.3, b.at(a.land ?? a.cue, at + 0.9, true) - at)).toFixed(3) };
  }
  if (type === "vs") {
    const side = (x: unknown) => { const [t, note] = Array.isArray(x) ? x : [(x as Raw)?.label ?? (x as Raw)?.text, (x as Raw)?.note]; return [b.say(t, 18), b.say(note, 40)]; };
    const A = side(a.a), B = side(a.b);
    return A[0] && B[0] ? { type, at, a: A, b: B, red: a.red === "a" ? "a" : "b", second: Math.max(0.3, b.on(a.second ?? a.cue, at + 0.8, 0.7) - at) } : null;
  }
  if (type === "rows") {
    const items = list(a.items).map((r, j) => ({ left: b.say(r.left ?? r.text, r.right ? 16 : 26), right: b.say(r.right, 20) || undefined, red: Boolean(r.red), at: +Math.max(0, b.on(r.cue, at + 0.2 + j * 0.4, 0.5) - at).toFixed(3) })).filter((r) => r.left).slice(0, 5);
    return items.length >= 2 ? { type, at, title: b.say(a.title, 40), items } : null;
  }
  if (type === "bars") {
    const items = list(a.items).map((r) => {
      const f = b.figure(r.value, "", 1);
      const show = b.say(r.show, 9) || (f ? `${f.value}${f.suffix}` : "");
      // The bar's length follows the figure that is shown ("$49M" against "$1"), not the bare number
      const shown = Math.max(0, ...claimsIn(show));
      return { label: b.say(r.label ?? r.text, 24), value: shown || null, show, red: Boolean(r.red) };
    }).filter((r) => r.label && r.value !== null && r.value > 0).slice(0, 4) as { label: string; value: number; show: string; red: boolean }[];
    return items.length >= 2 ? { type, at, items: items.map((i) => ({ ...i, show: i.show || undefined })), note: b.say(a.note, 60) } : null;
  }
  if (type === "quote") {
    const text = b.say(a.text, 130);
    return text ? { type, at, text: `“${text.replace(/^["“]|["”]$/g, "")}”`, by: b.say(a.by, 44) } : null;
  }
  if (type === "circle") {
    const label = b.say(a.label, 14);
    return label ? { type, at, label, note: b.say(a.note, 60) } : null;
  }
  if (type === "stamps") {
    const n = b.number(a.n);
    return n !== null && n >= 2 && n <= 48 ? { type, at, n, note: b.say(a.note, 60) } : null;
  }
  if (type === "trend") {
    const start = b.say(a.start, 12), end = b.say(a.end, 9);
    // Drawn as a direction only, so the script has to say it moved: "worth over $113 billion" alone is not a rise
    const moved = a.down ? /\b(fell|fall|falls|falling|drop|dropped|drops|crash|crashed|lost|lose|losing|down|sank|slid|shrank|plunged|cut|collapsed|wiped)/i : /\b(rose|rise|rises|rising|grew|grow|grows|growing|growth|climbed|climbs|jumped|soared|doubled|tripled|surged|gained|gains|up|higher|from)\b/i;
    if (!end || !moved.test(b.text)) return null;
    const points = a.down ? [9, 8.4, 8.7, 6.9, 6.2, 4, 3.1, 1.6] : [1.6, 2.2, 2, 3.4, 4.1, 5.8, 7, 9];
    return { type, at, points, start, end, note: b.say(a.note, 60), red: true };
  }
  if (type === "chapter") {
    const title = b.say(a.title, 24);
    const n = str(a.n, 2);
    return title && /^\d{1,2}$/.test(n) ? { type, at, n: n.padStart(2, "0"), title } : null;
  }
  return null;
}

const swissFallback = (b: Beat): Raw => {
  const strong = bare(b.strong);
  const ws = wordsOf(b.text).map(bare).filter(Boolean);
  const i = Math.max(0, ws.findIndex((w) => plain(w) === plain(strong)));
  const lines = [ws.slice(Math.max(0, i - 2), i).join(" "), strong].filter((t) => t && t.length <= 18).map((t) => ({ t, red: t === strong }));
  return { type: "big", at: 0, lines: lines.length ? lines : [{ t: strong.slice(0, 18) || "…" }] };
};

const PACK_ICONS = ["check", "cross", "clock", "spark", "warning", "play", "bolt", "mic", "cut", "bookmark", "chat", "file"] as const;
const icon = (v: unknown) => (PACK_ICONS.includes(v as (typeof PACK_ICONS)[number]) ? (v as string) : undefined);

function packBlock(x: Raw, b: Beat): Raw | null {
  const type = String(x.type ?? "");
  const countEnd = b.at(x.cue, 1.2, true);
  if (type === "steps") {
    const items = list(x.items).map((r) => ({ title: b.say(r.title ?? r.text, 22), note: b.say(r.note, 28) || undefined, badge: b.say(r.badge, 10) || undefined, icon: icon(r.icon), active: Boolean(r.active) })).filter((r) => r.title).slice(0, 4);
    return items.length >= 2 ? { type, items, layout: "list" } : null;
  }
  if (type === "stats") {
    const items = list(x.items).map((r, k) => ({ value: b.say(r.value, 8), label: b.say(r.label, 22), color: k ? "accent2" : "accent" })).filter((r) => r.value && r.label).slice(0, 2);
    return items.length ? { type, items, heading: b.say(x.heading, 28) || undefined, countEnd } : null;
  }
  if (type === "ring") {
    const value = b.say(x.value, 6);
    const n = num(value.replace(/%$/, ""));
    return value && n !== null ? { type, value, label: b.say(x.label, 22), progress: /%$/.test(value) ? Math.min(1, n / 100) : 1, countEnd } : null;
  }
  if (type === "toggles") {
    const items = list(x.items).map((r) => ({ title: b.say(r.title ?? r.text, 22), note: b.say(r.note, 28) || undefined, on: r.on !== false })).filter((r) => r.title).slice(0, 4);
    return items.length >= 2 ? { type, items } : null;
  }
  if (type === "verdict") {
    const text = b.say(x.text, 40);
    return text ? { type, text, kicker: b.say(x.kicker, 20) || undefined, icon: icon(x.icon) ?? "spark", chips: list(x.chips).map((c) => b.say(c.text, 14)).filter(Boolean).slice(0, 2) } : null;
  }
  return null;
}

const shotMenuFor = (style: string) => (SHOTS[style] ?? []).map((s) => `  - "${s.shot}": ${s.use}. ${s.text ? `text {${Object.entries(s.text).map(([k, n]) => `${k}: up to ${n} letters`).join(", ")}}` : ""}${s.list ? ` list {${Object.entries(s.list).map(([k, [c, n]]) => `${k}: ${c} items up to ${n} letters`).join(", ")}}` : ""}`).join("\n");

/** A rebuilt reference shot with every slot filled, or null (a slot left out would show the sample's words) */
function shotScene(raw: Raw, b: Beat, style?: string): Raw | null {
  const all = style ? SHOTS[style] ?? [] : Object.values(SHOTS).flat();
  const spec = all.find((s) => s.shot === String(raw.shot ?? "").replace(/^ref:/, ""));
  if (!spec) return null;
  const text: Record<string, string> = {}, lists: Record<string, string[]> = {};
  for (const [k, n] of Object.entries(spec.text ?? {})) {
    const v = b.say(raw.text?.[k], n);
    // Small helper slots may stay empty; the words that carry the shot may not
    if (!v && !/^(tail|joiner|note|handle|tagA|tagB|meter|badge|chart|app|over)$/.test(k)) return null;
    text[k] = v || "\u00a0";
  }
  for (const [k, [count, n]] of Object.entries(spec.list ?? {})) {
    const v = (Array.isArray(raw.list?.[k]) ? raw.list[k] : []).map((x: unknown) => b.say(x, n)).filter(Boolean).slice(0, count);
    if (v.length < Math.min(2, count)) return null;
    lists[k] = v;
  }
  return { scene: `ref:${spec.shot}`, data: { text, list: lists } };
}

const TALK_ICONS = PACK_ICONS;
function talkMoment(m: Raw, b: Beat): Raw | null {
  const type = String(m.type ?? "");
  const start = b.on(m.cue, 0.1, 1);
  const T = { start: +(b.start + start).toFixed(3), end: +(b.start + b.dur).toFixed(3) };
  const inside = (cue: unknown, or: number) => +Math.max(0, b.on(cue, or, 0.5) - start).toFixed(3);
  if (type === "headline") {
    const lines = list(m.lines).map((l) => ({ text: b.say(l.text, 26), as: pick(l.as, ["lead", "hero", "tail", "script"] as const, "lead") })).filter((l) => l.text).slice(0, 3);
    if (!lines.some((l) => l.as === "hero")) { const long = lines[lines.length - 1]; if (long) long.as = "hero"; }
    return lines.length ? { type, ...T, lines, y: 0.4 } : null;
  }
  if (type === "chips" || type === "rows") {
    const items = list(m.items).map((r, k) => ({ text: b.say(r.text, type === "rows" ? 22 : 16), icon: TALK_ICONS.includes(r.icon) ? r.icon : undefined, active: Boolean(r.active), at: inside(r.cue, start + 0.15 + k * 0.4) })).filter((r) => r.text).slice(0, type === "rows" ? 4 : 3);
    return items.length >= 2 ? { type, ...T, items, ...(type === "chips" ? { layout: "tiles", y: 0.4 } : { y: 0.38 }) } : null;
  }
  if (type === "counter") {
    const value = b.say(m.value, 9);
    return value && /\d/.test(value) ? { type, ...T, value, label: b.say(m.label, 26), countEnd: +(b.start + Math.max(start + 0.5, b.at(m.land ?? m.cue, start + 0.9, true))).toFixed(3), y: 0.38 } : null;
  }
  if (type === "news") {
    const head = list(m.head).map((r) => ({ text: `${b.say(r.text, 50)} `, ...(r.cue ? { at: inside(r.cue, 0.8) } : {}) })).filter((r) => r.text.trim());
    return head.length ? { type, ...T, kicker: b.say(m.kicker, 22).toUpperCase() || "THE STORY", date: b.say(m.date, 14), head, source: b.say(m.source, 40), y: 0.36 } : null;
  }
  if (type === "diagram") {
    const items = list(m.items).map((r, k) => ({ text: b.say(r.text, 16), icon: TALK_ICONS.includes(r.icon) ? r.icon : undefined, at: inside(r.cue, start + 0.2 + k * 0.4) })).filter((r) => r.text).slice(0, 4);
    return items.length >= 2 ? { type, ...T, shape: pick(m.shape, ["tree", "flow", "umbrella"] as const, "flow"), title: b.say(m.title, 22) || undefined, items, y: 0.4 } : null;
  }
  return null;
}

/** A stage with only small captions looks empty: the beat's own words, its strongest one big */
function plainHeadline(b: Beat): Raw {
  const ws = b.words.map((w) => w.w);
  const at = Math.max(0, ws.indexOf(b.strong));
  const near = (a: number, z: number) => str(ws.slice(Math.max(0, a), z).join(" "), 26);
  const lines = [{ text: near(at - 4, at), as: "lead" }, { text: str(b.strong, 16) || b.strong, as: "hero" }, { text: near(at + 1, at + 5), as: "tail" }].filter((l) => l.text);
  return { type: "headline", start: +(b.start + 0.04).toFixed(3), end: +(b.start + b.dur).toFixed(3), lines, y: 0.42 };
}

const DEFS: Record<Exclude<Family, "mix">, LookDef> = {
  mythkit: {
    menu: () => `LOOK "Presenter story". A cartoon presenter stands at the bottom; the narration builds as the headline by itself. For each beat give:
{"i":1,"tone":"paper|dark|red","chapter":"2-4 word section name in lower case, the same for 2-4 beats in a row","accent":"the ONE stressed word, copied from the beat","energy":"high|normal","poses":[{"pose":"idle|point|think|shocked|wave|cheer|phone|sad"},{"pose":"...","cue":"word"}],"card":{...} OR "title":{"text":"1-3 words","accent":"one of them","cue":"word"}}
Tones: switch between paper and dark every beat or two; red only for one or two peak beats (a date, a verdict, the closing question). Poses: shocked on the hook and reveals, think on doubts, point at cards, cheer on wins, sad on bad news.
Beat 1 always uses "title" with the stake in 1-2 words ending in "?". Use a card on most other beats, never the same type twice in a row. Cards:
- {"type":"number","value":19,"prefix":"$","suffix":"%","label":"what it counts","bar":"where or what","badge":"1-2 words","cue":"word where the card appears","land":"the word where the number is said"} (value is a plain number)
- {"type":"news","kicker":"SHORT TAG","date":"year or date said","head":[{"text":"headline part"},{"text":"key part","cue":"word"}],"body":"one short line","source":"who said it, if the script says","cue":"word"}
- {"type":"versus","bar":"what is compared","rows":[{"left":"Claude","right":"free","cue":"word"},{...}]} (each side is a thing or an amount that makes sense read alone: "salary" and "$1", never "the real" or "clever")
- {"type":"checklist","heading":"...","steps":[{"label":"...","note":"...","cue":"word"},...2 to 4]}
- {"type":"myth","text":"the false claim, 3-6 words","strike":"the wrong word in it","strikeCue":"word","tag":"MYTH"}
- {"type":"calendar","year":2027,"month":2,"from":14,"to":16,"cue":"word","cancelled":false} (only when the script says the day)
- {"type":"comments","lines":["what people said"],"reply":"the answer"}
- {"type":"prompt","text":"something typed into a search box or an AI"}`,
    build: (raw, b, i, all, _look, voice) => {
      const hook = i === 0;
      const tone = pick(raw.tone, TONES, i % 2 ? "dark" : "paper");
      const accent = b.has(raw.accent) ? plain(String(raw.accent)) : plain(b.strong);
      let used = false;
      const words = b.words.map((w) => { const hit = !used && plain(w.w) === accent; if (hit) used = true; return { w: w.w, at: +w.at.toFixed(3), ...(hit ? { accent: true } : {}) }; });
      const card = !hook && raw.card ? mythCard(raw.card, b) : null;
      const title = card ? null : mythTitle(raw.title ?? {}, b);
      const stress = words.find((w) => w.accent)?.at ?? 0;
      const high = raw.energy === "high" || hook;
      return {
        segment: { scene: "shk", data: { tone, chapter: str(raw.chapter, 26).toLowerCase(), noBrand: true, words, ...(card ? { card } : {}), ...(title ? { title } : {}), ...(high ? { punch: stress } : {}), presenter: { poses: poses(raw, b, hook), w: 500, level: voice } } },
        hideCaptions: true,
        cues: [...(i ? [{ at: 0, kind: "whoosh" as const }] : []), ...(card ? [{ at: card.at as number, kind: card.type === "number" ? ("impact" as const) : ("pop" as const) }] : high && i ? [{ at: stress, kind: "pop" as const }] : [])],
      };
    },
  },
  swiss: {
    menu: () => `LOOK "Swiss". A paper page with a strict grid, giant black type (lower case reads best) and ONE red element. For each beat give:
{"i":1,"ink":false,"kicker":"2-4 word technical note, lower case","arts":[ one or two of the arts below ]}
"ink": true makes the page black: use it for the hook and at most two more beats. A second art replaces the first when its cue is said: use two arts on beats with two ideas. Never the same art type on neighbouring beats, except "big". Arts:
- {"type":"big","lines":[{"t":"pay"},{"t":"attention.","red":true}],"cue":"word"} (1-3 lines, up to 16 letters each)
- {"type":"num","value":66,"from":0,"prefix":"$","suffix":"s","note":"what it is","red":true,"cue":"word","land":"word where the number is said"}
- {"type":"vs","a":["one side","short note"],"b":["other side","short note"],"red":"b","second":"word where side b is said"}
- {"type":"rows","title":"...","items":[{"left":"company","right":"tutor intelligence","cue":"word"},...2 to 5]}
- {"type":"bars","items":[{"label":"...","value":11,"show":"11 min"},{"label":"...","value":2,"show":"2 min","red":true}],"note":"..."}
- {"type":"quote","text":"exact words from the script","by":"who said it"}
- {"type":"circle","label":"one short word","note":"what it is"}
- {"type":"stamps","n":8,"note":"what is being counted"}
- {"type":"trend","down":false,"start":"2016","end":"$5T","note":"..."} (only when the beat says something rose, or fell with "down": true)`,
    build: (raw, b, i, all) => {
      const arts = list(raw.arts).map((a, k) => swissArt(a, b, k)).filter((a): a is Raw => Boolean(a)).slice(0, 3);
      if (arts.length) arts[0].at = 0;
      const ok = arts.filter((a, k) => k === 0 || a.at - arts[k - 1].at > 0.7);
      const shown = ok.length ? ok : [swissFallback(b)];
      return {
        segment: { scene: "swiss", data: { ink: i === 0 || Boolean(raw.ink), n: `${String(i + 1).padStart(2, "0")}/${String(all).padStart(2, "0")}`, kicker: b.say(raw.kicker, 34).toLowerCase(), arts: shown } },
        hideCaptions: true,
        cues: [...(i ? [{ at: 0, kind: "whoosh" as const }] : []), ...shown.flatMap((a): SoundCue[] => (a.type === "num" ? [{ at: +(a.at + a.land).toFixed(2), kind: "impact" as const }] : a.at > 0 ? [{ at: a.at as number, kind: "click" as const }] : []))],
      };
    },
  },
  glow: {
    menu: () => `LOOK "Orange glow". Near-black grid, glowing orange cards; captions are added by themselves. For each beat give:
{"i":1,"layout":"split|full","title":"0-4 word pill at the top, or empty","energy":"high|normal","poses":[{"pose":"shocked|point|think|cheer|idle|sad"}],"g":{...}}
"split" shows the graphic on top and the cartoon presenter below: use it for about half of the beats, "full" for the big moments. Graphics:
- {"type":"number","value":92,"prefix":"$","suffix":"%","head":"small line above","sub":"small orange line","cue":"word where the number is said"}
- {"type":"word","text":"one big word","head":"...","sub":"..."}
- {"type":"rows","items":[{"text":"...","note":"...","right":"FREE","cue":"word"},...2 to 4]}
- {"type":"vs","a":{"label":"CLAUDE","value":"$20"},"b":{"label":"EDITOR","value":"$500"},"mid":"costs","cue":"word where b is said"}
- {"type":"strike","word":"the wrong word","next":"the right word","cue":"word","nextCue":"word"}
- {"type":"ratio","pct":8.1,"whole":{"label":"subscribers","value":"12M"},"part":{"label":"members","value":"1M"},"cue":"word"}
- {"type":"timeline","tiles":["JAN","FEB","MAR"],"value":"1.2M","big":"","sub":"","cue":"word"}
- {"type":"calendar","year":2026,"month":11,"day":27,"stamp":"LAUNCHED","cue":"word"} (only when the script says the day)
- {"type":"globe","badge":"#1","label":"in the world","cue":"word"}
- {"type":"comment","text":"what to comment"} (closing beat only)`,
    build: (raw, b, i, _all, _look, voice) => {
      const g = glowGraphic(raw.g ?? {}, b) ?? { type: "bignum", big: bare(b.strong).slice(0, 13), at: 0.1, bigSize: bare(b.strong).length > 9 ? 130 : bare(b.strong).length > 6 ? 170 : 240 };
      // Tall graphics need the whole screen
      const tall = ["rows", "calendar", "months", "globe", "ratio", "vs"].includes(g.type) && !(g.type === "rows" && g.items.length <= 3);
      const layout = tall ? "full" : pick(raw.layout, GLOW, i % 2 ? "full" : "split");
      const stress = b.at(b.strong, 0.4);
      const enter = i === 0 ? "none" : ["black", "flash", "whip", "blur"][i % 4];
      return {
        segment: { scene: "shg", data: { layout, enter, title: b.say(raw.title, 22), g, ...(raw.energy === "high" ? { shake: [stress] } : {}), ...(layout === "split" ? { presenter: { poses: poses(raw, b, i === 0), level: voice } } : {}) } },
        hideCaptions: true,
        cues: [...(i ? [{ at: 0, kind: "whoosh" as const }] : []), { at: (g.at as number) ?? 0.1, kind: g.type === "odometer" ? ("impact" as const) : ("pop" as const) }],
      };
    },
  },
  pack: {
    menu: () => `LOOK "Editorial slides". Each beat is one slide; captions are added by themselves. For each beat give:
{"i":1,"tone":"main|alt","kicker":"1-3 word chip","title":"headline of 2-5 words with the *key word* between stars","subtitle":"one short line","block":{...} or null}
Use "alt" on the hook and one more beat. Use a block on most beats, never the same type twice in a row. Blocks:
- {"type":"steps","items":[{"title":"...","note":"...","icon":"check|cross|clock|spark|warning|play|bolt|chat|file"},...2 to 4]}
- {"type":"stats","items":[{"value":"66%","label":"..."},{"value":"3x","label":"..."}],"cue":"word where the number is said"}
- {"type":"ring","value":"92%","label":"...","cue":"word"}
- {"type":"toggles","items":[{"title":"...","note":"...","on":true},...2 to 4]}
- {"type":"verdict","text":"the point in up to 40 letters","kicker":"...","icon":"spark","chips":["..."]}`,
    build: (raw, b, i, _all, look) => {
      let title = str(raw.title, 40);
      title = saidNumbers(title, b.claims) ?? "";
      if (!title) title = `*${bare(b.strong)}*`;
      if ((title.match(/\*/g)?.length ?? 0) !== 2) title = `*${title.replace(/\*/g, "")}*`;
      // Two lines of about 14 letters read best at this size
      const ws = title.split(" ");
      if (title.length > 16 && ws.length > 1) { let at = 1, best = 99; for (let k = 1; k < ws.length; k++) { const d = Math.abs(ws.slice(0, k).join(" ").length - ws.slice(k).join(" ").length); if (d < best) { best = d; at = k; } } title = `${ws.slice(0, at).join(" ")}\n${ws.slice(at).join(" ")}`; }
      const block = raw.block ? packBlock(raw.block, b) : null;
      return {
        segment: { scene: "pack", pack: look.style, data: { tone: look.style !== "midnight-violet" && (raw.tone === "alt" || i === 0) ? "alt" : "main", kicker: b.say(raw.kicker, 18), title, subtitle: b.say(raw.subtitle, 40), ...(block ? { block } : {}) } },
        cues: [...(i ? [{ at: 0, kind: "whoosh" as const }] : []), ...(block ? [{ at: 0.45, kind: "pop" as const }] : [])],
      };
    },
  },
  talk: {
    menu: (look) => `LOOK "${look.name}". A designed stage with big stacked words; captions are added by themselves unless the beat is a "shot". For each beat give ONE of:
A) {"i":1,"shot":"name","text":{...},"list":{...}} a ready-made shot. Fill EVERY slot with words from the beat, within the letter limits, so that read top to bottom it says the beat's point. Shots:
${shotMenuFor(look.style!)}
B) {"i":1,"moment":{...}} a graphic on the stage:
- {"type":"headline","lines":[{"text":"small words","as":"lead"},{"text":"BIG","as":"hero"},{"text":"small","as":"tail"}],"cue":"word"}
- {"type":"counter","value":"3,000","label":"...","cue":"word","land":"word where it is said"}
- {"type":"rows","items":[{"text":"...","active":false,"cue":"word"},...2 to 4]}
- {"type":"chips","items":[{"text":"...","icon":"check|cross|clock|spark|warning|play|bolt|chat|file","cue":"word"},...2 or 3]}
- {"type":"news","kicker":"TAG","date":"...","head":[{"text":"headline part"},{"text":"key part","cue":"word"}],"source":"..."}
- {"type":"diagram","shape":"tree|flow|umbrella","title":"...","items":[{"text":"...","icon":"spark","cue":"word"},...2 to 4]}
Use a shot on about half of the beats, only on short beats of up to 9 words, never the same shot twice.`,
    build: (raw, b, i, _all, look) => {
      const shot = raw.shot ? shotScene(raw, b, look.style) : null;
      const cues: SoundCue[] = i ? [{ at: 0, kind: "whoosh" }] : [];
      if (shot) return { segment: { ...shot, talk: look.style }, hideCaptions: true, cues: [...cues, { at: 0.2, kind: "pop" }] };
      const m = (raw.moment ? talkMoment(raw.moment, b) : null) ?? plainHeadline(b);
      return { segment: { backdrop: true, talk: look.style }, moments: [m], cues: [...cues, { at: +(m.start - b.start).toFixed(2), kind: m.type === "counter" ? "impact" : "pop" }] };
    },
  },
};

const MIX_MENU = () => `MIX: every beat picks the look that shows it best. Start each object with "use": "mythkit", "swiss", "glow" or "shot", then that look's fields. Beat 1 is always "mythkit". Use the presenter looks (mythkit, glow split) for the story, swiss for big numbers and comparisons, a shot for one short punchy beat. Stay in one look for 1 to 3 beats, then change. At most 3 shots in the whole video.

"mythkit" -> ${DEFS.mythkit.menu(lookOf("mythkit"))}

"swiss" -> ${DEFS.swiss.menu(lookOf("swiss"))}

"glow" -> ${DEFS.glow.menu(lookOf("glow"))}

"shot" -> {"i":1,"use":"shot","shot":"name","text":{...},"list":{...}} Fill EVERY slot with the beat's words. Shots:
${Object.keys(SHOTS).map(shotMenuFor).join("\n")}`;

/* ---------- asking for the scenes ---------- */

export type Direction = { topic: string; beats: Raw[] };

/** Gemini chooses and fills one scene per beat. An empty answer still makes a video (each beat has a plain scene). */
export async function directStudio(lookId: string, beats: string[], opts: { notes?: string; language?: string } = {}): Promise<Direction> {
  const look = lookOf(lookId);
  const menu = look.family === "mix" ? MIX_MENU() : DEFS[look.family].menu(look);
  const user = `The voiceover, cut into ${beats.length} beats. Each beat is one screen:
${beats.map((t, i) => `${i + 1}. ${t}`).join("\n")}

${menu}

Rules:
- One object per beat, in order, ${beats.length} in total.
- A "cue" (and "land") is one or two words copied exactly from THAT beat: the element appears when they are spoken.
- Everything on screen must be said in the script. Never add a number, name, date, price or claim that is not in it. Write numbers as digits on screen ("nineteen" becomes 19).
- On-screen text is short: a few words, not the sentence again. Use the script's own words${opts.language && opts.language !== "en" ? ", in the script's own language and letters" : ""}.
- Match the picture to the meaning: a comparison gets two sides, steps get a list, a number gets counted, a quote gets quoted.
${opts.notes ? `- The creator asked: ${opts.notes}\n` : ""}
Reply with one JSON object only: {"topic":"2-4 words","beats":[...]}`;
  let last: unknown;
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const res = await complete({ system: "You are a motion designer who plans vertical Shorts, screen by screen. Reply with one JSON object only.", user, maxTokens: 9000, task: "plan", purpose: "premium" });
      const raw = loose(res.text) as Raw;
      const got = list(Array.isArray(raw) ? raw : raw.beats);
      if (got.length < Math.ceil(beats.length * 0.6)) throw new Error(`${got.length} scenes for ${beats.length} beats`);
      // By their own number when they carry one, else in order
      const by = new Map(got.map((g, k) => [Number(g.i) || k + 1, g]));
      return { topic: str((raw as Raw).topic, 40), beats: beats.map((_, i) => by.get(i + 1) ?? {}) };
    } catch (e) {
      last = e;
      console.warn(`studio director attempt ${attempt} failed`, (e as Error).message.slice(0, 300));
    }
  }
  console.error("studio director failed, using plain scenes", last);
  return { topic: "", beats: beats.map(() => ({})) };
}

function loose(text: string): unknown {
  try {
    return extractJson(text);
  } catch {
    const body = text.replace(/<think>[\s\S]*?<\/think>/g, "").replace(/```(?:json)?/g, "");
    const start = body.search(/[[{]/);
    return JSON.parse(jsonrepair(start >= 0 ? body.slice(start) : body));
  }
}

/* ---------- the finished video's data ---------- */

export type StudioVideo = { edit: Raw; cues: { atMs: number; kind: SoundCue["kind"] }[]; plain: number };

/**
 * Puts the scenes on the voice's clock. `words` are the script's own words with the moment each is spoken, one list per
 * beat; `level` is the voice's loudness 30 times a second (0-9), which moves the presenter's mouth.
 */
export function buildStudio(lookId: string, beats: string[], direction: Direction, words: TimedWord[][], totalMs: number, level: number[], script: string, opts: { notice?: string; endMs?: number } = {}): StudioVideo {
  const look = lookOf(lookId);
  const FPS = 30;
  const claims = claimsIn(script);
  const snap = (ms: number) => Math.round((ms / 1000) * FPS) / FPS;
  // A beat starts on its first word (a frame early, so nothing is ever late)
  const starts = beats.map((_, i) => (i === 0 ? 0 : Math.max(0, snap((words[i][0]?.startMs ?? 0) - 34))));
  for (let i = 1; i < starts.length; i++) starts[i] = Math.max(starts[i], starts[i - 1] + 0.3);
  const end = Math.max(snap(totalMs - (opts.endMs ?? 0)), starts[starts.length - 1] + 0.5);
  const segments: Raw[] = [], moments: Raw[] = [], hide: { start: number; end: number }[] = [];
  const cues: StudioVideo["cues"] = [];
  let bare = 0;
  beats.forEach((text, i) => {
    const start = starts[i];
    const dur = +((starts[i + 1] ?? end) - start).toFixed(4);
    const b = new Beat(text, words[i], start, dur, claims);
    const raw = direction.beats[i] ?? {};
    if (!Object.keys(raw).length) bare++;
    const voice = level.slice(Math.round(start * FPS), Math.round((start + dur) * FPS));
    let built: Built | null = null;
    const use = look.family === "mix" ? String(raw.use ?? "") : look.family;
    if (look.family === "mix" && use === "shot") {
      const shot = shotScene(raw, b);
      if (shot) built = { segment: shot, hideCaptions: true, cues: [{ at: 0, kind: "whoosh" }] };
    }
    const family = (use in DEFS ? use : "mythkit") as Exclude<Family, "mix">;
    built ??= DEFS[family].build(raw, b, i, beats.length, look.family === "mix" ? lookOf(family) : look, voice);
    segments.push({ ...built.segment, duration: dur });
    moments.push(...(built.moments ?? []));
    if (built.hideCaptions) hide.push({ start: +start.toFixed(3), end: +(start + dur).toFixed(3) });
    for (const c of built.cues ?? []) cues.push({ atMs: Math.round((start + c.at) * 1000), kind: c.kind });
  });
  if (opts.endMs) {
    segments.push({ scene: "end", duration: opts.endMs / 1000, data: END[look.id] ?? END.mythkit });
    hide.push({ start: +end.toFixed(3), end: +(end + opts.endMs / 1000).toFixed(3) });
    cues.push({ atMs: Math.round(end * 1000) + 60, kind: "pop" });
  }
  chapters(segments);
  // The presenter look changes tone with a dot wipe
  segments.forEach((s, i) => { const p = segments[i - 1]; if (s.scene === "shk" && p?.scene === "shk" && p.data.tone !== s.data.tone) s.data.prevTone = p.data.tone; });
  const captions = {
    words: words.flatMap((ws) => ws.map((w, k) => ({ text: w.text, start: +(w.startMs / 1000).toFixed(3), end: +(w.endMs / 1000).toFixed(3), ...(k === ws.length - 1 ? { line_end: true } : {}) }))),
    hide,
  };
  const theme: Raw = look.family === "pack" ? { pack: look.style } : look.family === "talk" ? { talk: look.style } : { font: "InterTight" };
  return { edit: { format: "9:16", fps: FPS, theme, segments, moments, captions, ...(opts.notice ? { notice: opts.notice } : {}) }, cues: quiet(cues), plain: bare };
}

const END: Record<string, Raw> = {
  mythkit: { bg: "#151515", ink: "#F1EFEA", accent: "#E5341D" }, mix: { bg: "#151515", ink: "#F1EFEA", accent: "#E5341D" },
  swiss: { bg: "#F2F0EA", ink: "#111111", accent: "#E30613" }, glow: { bg: "#0A0A0B", ink: "#FFFFFF", accent: "#E07A4F" },
  sage: { bg: "#EEF3E3", ink: "#1F2E19", accent: "#5B7F2B" }, violet: { bg: "#0F0E29", ink: "#F0EFFD", accent: "#7C6AFD" }, yellow: { bg: "#F6F5F0", ink: "#111111", accent: "#FFD400", onAccent: "#111111" },
  noir: { bg: "#050605", ink: "#FFFFFF", accent: "#E6FF3C", onAccent: "#111300" }, navy: { bg: "#0A2247", ink: "#FFFFFF", accent: "#3C8CFF" }, lime: { bg: "#EDE6EE", ink: "#0B0B0C", accent: "#C8FF1A", onAccent: "#101204" },
  sun: { bg: "#F0F2EA", ink: "#141414", accent: "#F8F818", onAccent: "#151500" }, gold: { bg: "#FFF3C4", ink: "#B01124", accent: "#B01124" }, red: { bg: "#FFFFFF", ink: "#C1121F", accent: "#E30613" }, street: { bg: "#17324A", ink: "#FFFFFF", accent: "#FF7A00" },
};

/** "// 02 - the speed run" and "STORY 2/4" on the presenter look, counted over the finished list */
function chapters(segments: Raw[]) {
  const mine = segments.filter((s) => s.scene === "shk");
  const names: string[] = [];
  let last = "";
  for (const s of mine) {
    const name = s.data.chapter || last || "the story";
    if (name !== last) names.push(name);
    last = name;
    s.data.chapter = `// ${String(names.length).padStart(2, "0")} - ${name}`;
    s.data.counter = String(names.length);
  }
  for (const s of mine) s.data.counter = `STORY ${s.data.counter}/${names.length}`;
}

/** At most one sound every 1.6 seconds, the strongest first (the editor's rule: effects only on what moves, never a wall) */
function quiet(cues: StudioVideo["cues"]) {
  const rank = { impact: 4, riser: 3, pop: 2, click: 1, whoosh: 0 };
  const kept: StudioVideo["cues"] = [];
  for (const c of [...cues].sort((a, b) => rank[b.kind] - rank[a.kind] || a.atMs - b.atMs)) if (kept.every((k) => Math.abs(k.atMs - c.atMs) >= 1600)) kept.push(c);
  return kept.sort((a, b) => a.atMs - b.atMs);
}
