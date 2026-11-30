import "server-only";
import { parseHTML } from "linkedom";
import type { Scene } from "@/lib/server/hyperframes";
import { getBuffer, putFile } from "@/lib/server/store";
import { getChoices } from "@/lib/server/choices";

/*
  Sound that follows the picture. Each scene's animation code is replayed here (no browser: its timeline calls are
  recorded, not played), so we know when every element lands, what it is and how big. Each landing gets a short
  sound made on the spot (no library, no API, no cost): a pop for a card or chip, a swish for a headline, a pencil
  scratch for a line drawing itself, a tick-roll and ding for a count-up, a rising tone for a bar growing, a flick for
  a flip, a low thud for a big hero object. Bigger things sound lower. Sounds are kept quiet and duck under the voice.
  Idea from AgentsORG/design-engineering (MIT): cues sit on each motion's contact frame and size sets pitch.
*/

export type CueKind = "pop" | "swish" | "draw" | "rise" | "flip" | "count" | "thud";
export type Cue = { t: number; kind: CueKind; size: number; gain: number; dur: number; lead?: boolean };

const PRIORITY: Record<CueKind, number> = { thud: 7, swish: 6, count: 5, draw: 4, flip: 3, rise: 2, pop: 1 };

type Rec = { method: "to" | "from" | "fromTo" | "set"; targets: unknown[]; vars: Record<string, unknown>; fromVars?: Record<string, unknown>; start: number; dur: number; each: number };
type Meta = { tag: string; text: number; size: number };

const num = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) ? v : d);

/** A stand-in for anything the scene reaches that isn't one of its elements (library objects, drawn paths) */
function makeHole(): unknown {
  const self: unknown = new Proxy(function () {}, {
    get: (_t, k) => {
      if (k === Symbol.toPrimitive) return () => 0;
      if (k === Symbol.iterator) return function* () { yield self; };
      if (k === "then") return undefined;
      if (k === "length") return 1;
      if (k === "forEach" || k === "map") return (cb: (x: unknown, i: number) => unknown) => { try { cb(self, 0); } catch {} return [self]; };
      return self;
    },
    apply: () => self,
    construct: () => self as object,
    set: () => true,
  });
  return self;
}

/** Sizes the scene's own CSS gives each class (width, height, font size) */
function cssSizes(css: string) {
  const out = new Map<string, { w: number; h: number; fs: number }>();
  for (const m of css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const px = (p: string) => num(parseFloat(new RegExp(`(?:^|;)\\s*${p}\\s*:\\s*([\\d.]+)px`).exec(m[2])?.[1] ?? ""), 0);
    const d = { w: px("width"), h: px("height"), fs: px("font-size") || num(parseFloat(/font\s*:[^;]*?([\d.]+)px/.exec(m[2])?.[1] ?? ""), 0) };
    for (const sel of m[1].split(",")) {
      const last = sel.trim().split(/[\s>+~]+/).pop() ?? "";
      for (const c of last.match(/\.[\w-]+/g) ?? []) {
        const k = c.slice(1), o = out.get(k) ?? { w: 0, h: 0, fs: 0 };
        out.set(k, { w: Math.max(o.w, d.w), h: Math.max(o.h, d.h), fs: Math.max(o.fs, d.fs) });
      }
    }
  }
  return out;
}

/** Replays one scene's code and records its timeline calls */
function record(s: Scene, t0: number, clock: { end: number; prevStart: number; prevEnd: number }, recs: Rec[], meta: WeakMap<object, Meta>) {
  const { document } = parseHTML(`<!doctype html><html><body><div id="r">${s.html}</div></body></html>`);
  const root = document.getElementById("r");
  if (!root) return;
  const sizes = cssSizes(s.css);
  const wrapped = new Map<unknown, unknown>();
  const wrap = (node: Element) => {
    if (wrapped.has(node)) return wrapped.get(node);
    const p = makeHole() as object;
    const cls = (node.getAttribute("class") ?? "").split(/\s+/).filter(Boolean);
    let w = num(parseFloat(node.getAttribute("width") ?? ""), 0), h = num(parseFloat(node.getAttribute("height") ?? ""), 0), fs = 0;
    for (const c of cls) { const z = sizes.get(c); if (z) { w = Math.max(w, z.w); h = Math.max(h, z.h); fs = Math.max(fs, z.fs); } }
    const text = (node.textContent ?? "").trim().length;
    const tag = node.tagName.toLowerCase();
    if (/^h[12]$/.test(tag) && !fs) fs = 110;
    meta.set(p, { tag, text, size: Math.max(w, h, fs * Math.min(text, 14) * 0.55) || 120 });
    wrapped.set(node, p);
    return p;
  };
  const select = (sel: unknown): unknown[] => {
    if (typeof sel !== "string") return [];
    try { return Array.from(root.querySelectorAll(sel)).map((n) => wrap(n as Element)); } catch { return []; }
  };
  const list = (t: unknown): unknown[] => (typeof t === "string" ? select(t) : Array.isArray(t) ? t.flat() : t == null ? [] : [t]);
  const pos = (p: unknown): number => {
    if (typeof p === "number" && Number.isFinite(p)) return p;
    if (typeof p === "string") {
      const m = /^([<>])?\s*([+-]=)?\s*(-?[\d.]+)?$/.exec(p.trim());
      if (m) {
        const base = m[1] === "<" ? clock.prevStart : m[1] === ">" ? clock.prevEnd : clock.end;
        const n = num(parseFloat(m[3] ?? ""), 0);
        if (m[2]) return base + (m[2] === "+=" ? n : -n);
        if (m[1]) return base + n;
        if (m[3]) return n;
      }
    }
    return clock.end;
  };
  const add = (method: Rec["method"], target: unknown, vars: unknown, fromVars: unknown, p: unknown) => {
    const v = (vars && typeof vars === "object" ? vars : {}) as Record<string, unknown>;
    const targets = list(target);
    const dur = method === "set" ? 0 : num(v.duration, 0.5);
    const st = v.stagger as unknown;
    const each = typeof st === "number" ? st : st && typeof st === "object" ? num((st as Record<string, unknown>).each, targets.length > 1 ? num((st as Record<string, unknown>).amount, 0) / (targets.length - 1) : 0) : 0;
    const start = pos(p) + num(v.delay, 0);
    const reps = num(v.repeat, 0);
    const total = dur * (reps < 0 ? 1 : reps + 1) + each * Math.max(0, targets.length - 1);
    recs.push({ method, targets, vars: v, fromVars: fromVars && typeof fromVars === "object" ? (fromVars as Record<string, unknown>) : undefined, start, dur, each });
    clock.prevStart = start;
    clock.prevEnd = start + total;
    clock.end = Math.max(clock.end, clock.prevEnd);
  };
  const tl: Record<string, unknown> = {};
  Object.assign(tl, {
    set: (a: unknown, v: unknown, p: unknown) => (add("set", a, v, undefined, p), tl),
    to: (a: unknown, v: unknown, p: unknown) => (add("to", a, v, undefined, p), tl),
    from: (a: unknown, v: unknown, p: unknown) => (add("from", a, v, undefined, p), tl),
    fromTo: (a: unknown, f: unknown, v: unknown, p: unknown) => (add("fromTo", a, v, f, p), tl),
  });
  const hole = makeHole();
  try {
    const run = new Function("tl", "q", "t0", "report", "rough", "flubber", "Zdog", "frame", "gsap", "document", "window", "globalThis", "self", "parent", "top", "frames", s.js);
    run(tl, select, t0, () => {}, hole, hole, hole, () => {});
  } catch {
    // What was recorded before the error still counts (the browser stops at the same place)
  }
}

/** What kind of sound a recorded animation makes, or none */
function kindOf(r: Rec, m: Meta | undefined, isPlain: boolean): CueKind | null {
  const v = r.vars, f = r.fromVars ?? {};
  if (r.method === "set" || v.yoyo || num(v.repeat, 0) !== 0) return null; // idle loops stay silent
  if (isPlain) return typeof v.onUpdate === "function" ? "count" : null;
  if ("strokeDashoffset" in v) return "draw";
  const zero = (o: Record<string, unknown>) => o.opacity === 0 || o.autoAlpha === 0;
  if (r.method === "to" && (zero(v) || v.scale === 0)) return null; // an exit
  const enter = r.method === "from" ? v : r.method === "fromTo" ? f : null;
  const keys = Object.keys(enter ?? v);
  const grows = ["width", "height", "scaleX", "scaleY"].some((k) => keys.includes(k)) && !keys.includes("scale");
  if (!enter && !grows && !(v.opacity === 1 || v.autoAlpha === 1 || v.scale === 1)) return null; // small moves after the entrance
  if (grows) return "rise";
  const turn = Math.max(Math.abs(num((enter ?? {}).rotationY, 0)), Math.abs(num((enter ?? {}).rotationX, 0)), Math.abs(num((enter ?? {}).rotation, 0)));
  if (turn >= 60) return "flip";
  if (!m) return "pop";
  if (m.text > 3 && (/^h[12]$/.test(m.tag) || m.size >= 560)) return "swish";
  if (m.text <= 3 && m.size >= 600) return "thud";
  return "pop";
}

/**
 * Cues for a whole composition. `at` is each scene's time on the video; `skip` holds scenes not shown (lines drawn by
 * Rupantar's own scenes). Scene changes already have their whoosh, so cues keep clear of them.
 */
export function motionCues(scenes: Scene[], at: { from: number; to: number }[], skip: Set<number> = new Set()): Cue[] {
  const clock = { end: 0, prevStart: 0, prevEnd: 0 };
  const out: Cue[] = [];
  scenes.forEach((s, i) => {
    const recs: Rec[] = [];
    const meta = new WeakMap<object, Meta>();
    record(s, at[i].from, clock, recs, meta);
    if (skip.has(i)) return;
    const raw: Cue[] = [];
    for (const r of recs) {
      let first = true;
      r.targets.forEach((target, k) => {
        const isObj = !!target && (typeof target === "object" || typeof target === "function");
        const m = isObj ? meta.get(target as object) : undefined;
        const plain = isObj && typeof target === "object" && !m && Object.getPrototypeOf(target) === Object.prototype;
        const kind = kindOf(r, m, plain);
        if (!kind) return;
        const start = r.start + k * r.each;
        // A pop lands near the end of its move (the contact frame); a swish, draw, rise or roll starts with it
        const t = kind === "pop" || kind === "thud" || kind === "flip" ? start + Math.min(r.dur * 0.6, 0.35) : start;
        raw.push({ t, kind, size: m?.size ?? 200, gain: 1, dur: r.dur, lead: first });
        first = false;
      });
    }
    out.push(...pick(raw, at[i], i));
  });
  return out.sort((a, b) => a.t - b.t);
}

/** Keeps the cues that matter: merged where they bunch up, a few per second at most, clear of the scene change */
function pick(raw: Cue[], at: { from: number; to: number }, i: number): Cue[] {
  const lo = at.from + (i === 0 ? 0.12 : 0.18), hi = at.to - 0.25;
  const sorted = raw.filter((c) => c.t >= lo && c.t <= hi).sort((a, b) => a.t - b.t);
  const merged: Cue[] = [];
  for (const c of sorted) {
    const last = merged[merged.length - 1];
    // A row of the same thing arriving together (bars, strokes) is one sound, a little louder
    if (last && c.t - last.t < (last.kind === c.kind && c.kind !== "pop" ? 0.16 : 0.09)) {
      if (last.kind === c.kind) last.gain = Math.min(1.5, last.gain * 1.15);
      else if (PRIORITY[c.kind] > PRIORITY[last.kind]) merged[merged.length - 1] = { ...c, gain: Math.max(c.gain, last.gain), lead: c.lead || last.lead };
      continue;
    }
    merged.push({ ...c });
  }
  // One thud a scene; then the most important cues, at most about 1.6 a second
  let thuds = 0;
  const one = merged.filter((c) => c.kind !== "thud" || thuds++ === 0);
  const cap = Math.round(Math.min(9, 2 + (at.to - at.from) * 1.6));
  if (one.length <= cap) return one;
  // Every group that enters keeps its first sound before any group gets a second
  const keep = new Set([...one].sort((a, b) => Number(!!b.lead) - Number(!!a.lead) || PRIORITY[b.kind] - PRIORITY[a.kind] || b.size - a.size).slice(0, cap));
  return one.filter((c) => keep.has(c));
}

/** Fewer cues ("few" sound effects): headlines, counts, draws and every other pop */
export function fewer(cues: Cue[]): Cue[] {
  let n = 0;
  return cues.filter((c) => c.kind !== "pop" || n++ % 2 === 0);
}

// ---------- Synthesis ----------

function rng(seed: number) {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A band-pass filter (state-variable), one sample at a time */
function svf() {
  let low = 0, band = 0;
  return (x: number, fc: number, q: number, rate: number) => {
    const f = 2 * Math.sin((Math.PI * Math.min(fc, rate / 6)) / rate);
    low += f * band;
    const high = x - low - band / q;
    band += f * high;
    return band;
  };
}

/** One cue's sound, at the given sample rate */
export function synth(c: Cue, rate: number, seed: number): Float32Array {
  const rnd = rng(seed);
  const noise = () => rnd() * 2 - 1;
  const len = (s: number) => Math.max(1, Math.round(s * rate));
  const pitch = Math.max(330, Math.min(1000, 1100 - c.size * 0.9));
  let out: Float32Array;
  let ph = 0;
  switch (c.kind) {
    case "pop": {
      out = new Float32Array(len(0.12));
      for (let i = 0; i < out.length; i++) {
        const t = i / rate;
        ph += (2 * Math.PI * pitch * (1 + 0.7 * Math.exp(-t / 0.012))) / rate;
        out[i] = 0.15 * ((1 - Math.exp(-t / 0.002)) * Math.exp(-t / 0.028) * Math.sin(ph) + 0.25 * noise() * Math.exp(-t / 0.0015));
      }
      break;
    }
    case "swish": {
      const T = 0.26, bp = svf();
      out = new Float32Array(len(T));
      for (let i = 0; i < out.length; i++) {
        const u = i / out.length;
        const fc = 700 * Math.pow(3200 / 700, u);
        out[i] = 0.16 * bp(noise(), fc, 1.3, rate) * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.7)), 2);
      }
      break;
    }
    case "draw": {
      const T = Math.max(0.2, Math.min(0.5, c.dur)), bp = svf();
      out = new Float32Array(len(T));
      for (let i = 0; i < out.length; i++) {
        const t = i / rate, u = i / out.length;
        const edge = Math.min(1, t / 0.03) * Math.min(1, (1 - u) * T / 0.08);
        out[i] = 0.07 * bp(noise(), 2800, 2, rate) * (0.6 + 0.4 * Math.sin(2 * Math.PI * 23 * t)) * edge;
      }
      break;
    }
    case "rise": {
      const T = 0.2, f0 = Math.max(380, pitch * 0.7);
      out = new Float32Array(len(T));
      for (let i = 0; i < out.length; i++) {
        const t = i / rate, u = i / out.length;
        ph += (2 * Math.PI * f0 * (1 + 0.6 * u)) / rate;
        out[i] = 0.08 * Math.min(1, t / 0.01) * (1 - u) * (Math.sin(ph) + 0.2 * Math.sin(2 * ph));
      }
      break;
    }
    case "flip": {
      out = new Float32Array(len(0.08));
      let lp = 0;
      for (let i = 0; i < out.length; i++) {
        const t = i / rate;
        lp += 0.33 * (noise() - lp);
        ph += (2 * Math.PI * 160) / rate;
        out[i] = 0.12 * (lp * 1.6 * Math.exp(-t / 0.012) + 0.6 * Math.sin(ph) * Math.exp(-t / 0.025));
      }
      break;
    }
    case "count": {
      const D = Math.max(0.4, Math.min(1.2, c.dur)), N = 8;
      out = new Float32Array(len(D + 0.5));
      for (let j = 0; j < N; j++) {
        const at = Math.round(D * (1 - Math.pow(1 - j / N, 2)) * rate);
        let p = 0;
        for (let i = 0; i < len(0.03) && at + i < out.length; i++) {
          const t = i / rate;
          p += (2 * Math.PI * 2200) / rate;
          out[at + i] += 0.05 * (Math.sin(p) * Math.exp(-t / 0.005) + 0.4 * noise() * Math.exp(-t / 0.002));
        }
      }
      const at = Math.round(D * rate);
      for (let i = 0; at + i < out.length; i++) {
        const t = i / rate;
        out[at + i] += 0.07 * Math.min(1, t / 0.003) * Math.exp(-t / 0.18) * (Math.sin(2 * Math.PI * 1318.5 * t) + 0.5 * Math.sin(2 * Math.PI * 1975.5 * t));
      }
      break;
    }
    case "thud": {
      out = new Float32Array(len(0.22));
      for (let i = 0; i < out.length; i++) {
        const t = i / rate;
        ph += (2 * Math.PI * (55 + 55 * Math.exp(-t / 0.05))) / rate;
        out[i] = 0.22 * (Math.min(1, t / 0.003) * Math.exp(-t / 0.06) * Math.sin(ph) + 0.15 * noise() * Math.exp(-t / 0.002));
      }
      break;
    }
  }
  const g = Math.min(1.5, c.gain);
  for (let i = 0; i < out.length; i++) out[i] *= g;
  return out;
}

/** Lays the cues into a mono 16-bit WAV (base64), ducked under the voice, softly limited so nothing clips */
export function mixCues(wavBase64: string, cues: Cue[]): string {
  if (!cues.length) return wavBase64;
  const wav = Buffer.from(wavBase64, "base64");
  if (wav.length < 64 || wav.toString("ascii", 0, 4) !== "RIFF" || wav.readUInt16LE(22) !== 1 || wav.readUInt16LE(34) !== 16) return wavBase64;
  const rate = wav.readUInt32LE(24);
  // The data chunk (normally right after a 44-byte header)
  let off = 12, data = -1, size = 0;
  while (off + 8 <= wav.length) {
    const id = wav.toString("ascii", off, off + 4), n = wav.readUInt32LE(off + 4);
    if (id === "data") { data = off + 8; size = Math.min(n, wav.length - data); break; }
    off += 8 + n + (n & 1);
  }
  if (data < 0) return wavBase64;
  const n = Math.floor(size / 2);
  const x = new Float32Array(n);
  for (let i = 0; i < n; i++) x[i] = wav.readInt16LE(data + i * 2) / 32768;
  // Loudness of what's already there, in 20 ms steps, for ducking under the voice
  const step = Math.round(rate * 0.02), rms = new Float32Array(Math.ceil(n / step));
  for (let b = 0; b < rms.length; b++) {
    let e = 0, c = 0;
    for (let i = b * step; i < Math.min(n, (b + 1) * step); i++, c++) e += x[i] * x[i];
    rms[b] = c ? Math.sqrt(e / c) : 0;
  }
  const y = Float32Array.from(x);
  cues.forEach((c, k) => {
    const s = synth(c, rate, 1000 + k * 7919);
    const at = Math.round(c.t * rate);
    if (at >= n) return;
    let loud = 0;
    for (let b = Math.floor(at / step); b <= Math.min(rms.length - 1, Math.floor((at + s.length) / step)); b++) loud = Math.max(loud, rms[b]);
    const duck = 1 / (1 + 5 * loud);
    for (let i = 0; i < s.length && at + i < n; i++) y[at + i] += s[i] * duck;
  });
  const out = Buffer.from(wav);
  for (let i = 0; i < n; i++) {
    let v = y[i];
    const a = Math.abs(v);
    if (a > 0.9) v = Math.sign(v) * (0.9 + 0.1 * Math.tanh((a - 0.9) / 0.1));
    out.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(v * 32767))), data + i * 2);
  }
  return out.toString("base64");
}

/**
 * Mixes the cues into the video's kept voice track (renders/<user>/<video>.json), so the phone renders with them.
 * The track as the voice step made it is kept as audioBase, so designing the scenes again never stacks sounds twice.
 */
export async function keepMotionSound(userId: string, videoId: string, cues: Cue[]): Promise<number> {
  const key = `renders/${userId}/${videoId}.json`;
  const file = await getBuffer(key).catch(() => null);
  if (!file) return 0;
  const r = JSON.parse(file.toString()) as Record<string, unknown>;
  const base = typeof r.audioBase === "string" ? r.audioBase : r.audio;
  if (typeof base !== "string" || (r.format && r.format !== "wav")) return 0;
  // Videos made before the voice step recorded this follow the sound-effects choice
  const sound = typeof r.sound === "string" ? r.sound : (await getChoices()).sfx === "off" ? "off" : "on";
  const use = sound === "off" ? [] : sound === "few" ? fewer(cues) : cues;
  const audio = use.length ? mixCues(base, use) : base;
  if (audio === r.audio && r.motionSound === use.length) return use.length;
  await putFile(key, JSON.stringify({ ...r, audioBase: base, audio, motionSound: use.length }), "application/json");
  return use.length;
}
