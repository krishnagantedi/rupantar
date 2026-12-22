import "server-only";
import { getBuffer, listFiles, putFile } from "@/lib/server/store";
import { lufs } from "@/lib/server/loudness";
import { notPcm, soft, type Track } from "@/lib/server/music";
import type { SoundCue, TimedWord } from "@/lib/server/studio";
import { fetchPcm } from "@/lib/server/freeMusic";

/*
  Sound for Studio Shorts, by the owner's editing rules: Kevin MacLeod music (CC BY 4.0, safe on monetised videos, credit
  line in the description), Mixkit effects on what moves (never made with AI), and a check of the finished track.
  Mixkit's licence allows the sounds in videos but not handing the files around, so they are fetched from Mixkit once and
  kept in the app's private storage, never in the repository.
*/

const RATE = 24000;

/* ---------- music ---------- */

const INCOMPETECH = "https://incompetech.com/music/royalty-free/";
type Piece = { title: string; filename: string; length: string; feel?: string; genre?: string; instruments?: string; bpm?: string };
const MOODS: Record<string, { label: string; want: RegExp; avoid?: RegExp }> = {
  suspense: { label: "Suspense", want: /mysterious|suspense|dark|eerie|unnerving|tense|driving/i, avoid: /comedy|holiday|polka|horror/i },
  tech: { label: "Tech", want: /electron|driving|grooving|synth/i, avoid: /holiday|comedy|polka|waltz/i },
  upbeat: { label: "Upbeat", want: /bright|uplifting|bouncy|grooving/i, avoid: /holiday|polka|dark/i },
  calm: { label: "Calm", want: /calming|relaxed|mystical/i, avoid: /holiday|horror|dark/i },
  epic: { label: "Epic", want: /epic|action|intense|driving/i, avoid: /comedy|holiday|polka/i },
};
export const STUDIO_MUSIC = Object.entries(MOODS).map(([id, m]) => ({ id, label: m.label }));

const seconds = (length: string) => String(length).split(":").reduce((s, p) => s * 60 + (Number(p) || 0), 0);
export const macleodCredit = (title: string) => `Music: "${title}" Kevin MacLeod (incompetech.com)\nLicensed under Creative Commons: By Attribution 4.0 License\nhttp://creativecommons.org/licenses/by/4.0/`;

async function catalogue(): Promise<Piece[]> {
  const kept = await getBuffer("studio/music/pieces.json").catch(() => null);
  if (kept) return JSON.parse(kept.toString()) as Piece[];
  const res = await fetch(`${INCOMPETECH}pieces.json`, { headers: { "User-Agent": "Rupantar/1.0 (rupantar.vercel.app)" }, signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new Error(`incompetech ${res.status}`);
  const all = ((await res.json()) as Piece[]).filter((p) => p.title && p.filename).map(({ title, filename, length, feel, genre, instruments, bpm }) => ({ title, filename, length, feel, genre, instruments, bpm }));
  await putFile("studio/music/pieces.json", JSON.stringify(all), "application/json").catch(() => {});
  return all;
}

/** A Kevin MacLeod track for this mood, with its credit line. Each track is downloaded once, then kept. */
export async function macleod(mood: string): Promise<Track & { title: string }> {
  const m = MOODS[mood] ?? MOODS.suspense;
  const about = (p: Piece) => `${p.feel ?? ""} ${p.genre ?? ""}`;
  const fits = (await catalogue()).filter((p) => {
    const s = seconds(p.length);
    return s >= 60 && s <= 330 && m.want.test(about(p)) && !m.avoid?.test(about(p)) && !/vocal|voice|choir|sing/i.test(p.instruments ?? "");
  });
  if (!fits.length) throw new Error(`no music for ${mood}`);
  // The ones that match the mood in most words, one of them at random so videos don't share a track
  const score = (p: Piece) => (about(p).match(new RegExp(m.want.source, "gi")) ?? []).length;
  const pool = fits.sort((a, b) => score(b) - score(a)).slice(0, 24);
  const keyOf = (p: Piece) => `studio/music/${p.filename.replace(/[^\w.-]+/g, "_")}.pcm`;
  const track = (p: Piece, pcm: Buffer) => ({ pcm, title: p.title, credit: macleodCredit(p.title) });
  const one = async (p: Piece) => {
    const kept = await getBuffer(keyOf(p)).catch(() => null);
    if (kept && !notPcm(kept)) return track(p, kept);
    // The first two minutes are plenty (it loops), and the site can be slow with whole files
    const pcm = await fetchPcm(`${INCOMPETECH}mp3-royaltyfree/${encodeURIComponent(p.filename)}`, { firstBytes: 4_800_000, ms: 22_000 });
    const why = notPcm(pcm);
    if (why) throw new Error(why);
    await putFile(keyOf(p), pcm, "application/octet-stream").catch(() => {});
    return track(p, pcm);
  };
  const next = () => pool.splice(Math.floor(Math.random() * pool.length), 1);
  // Two at once, the first to arrive is used; then one already kept for this mood
  const all = [...pool];
  const first = await Promise.any([...next(), ...next()].map((p) => one(p).catch((e) => { console.warn("macleod track failed", p.title, (e as Error).message); throw e; }))).catch(() => null);
  if (first) return first;
  const have = new Set((await listFiles("studio/music/").catch(() => [])).map((f) => f.pathname));
  const kept = all.find((p) => have.has(keyOf(p)));
  if (kept) return one(kept);
  throw new Error("no track could be fetched");
}

/* ---------- effects ---------- */

// Mixkit numbers from the editor's own pack
const FX: Record<SoundCue["kind"], number[]> = { whoosh: [1490, 1491, 1461, 3115], pop: [2358, 2364, 2354], impact: [2182, 498, 788], riser: [790], click: [1109, 2568, 3124] };
const LEVEL: Record<SoundCue["kind"], number> = { whoosh: 0.13, pop: 0.16, impact: 0.24, riser: 0.18, click: 0.12 };
const LONGEST: Record<SoundCue["kind"], number> = { whoosh: 1.1, pop: 0.6, impact: 1.8, riser: 2.2, click: 0.35 };

async function effect(id: number): Promise<Int16Array | null> {
  const key = `studio/sfx/mixkit-${id}.pcm`;
  let pcm: Buffer | null = await getBuffer(key).catch(() => null);
  if (!pcm || notPcm(pcm)) {
    pcm = await fetchPcm(`https://assets.mixkit.co/active_storage/sfx/${id}/${id}-preview.mp3`, { ms: 15_000 }).catch((e) => (console.warn("mixkit", id, (e as Error).message), null));
    if (!pcm || pcm.length < 2000) return null;
    await putFile(key, pcm, "application/octet-stream").catch(() => {});
  }
  // Starts at the sound itself: an MP3 opens with a few hundredths of a second of silence
  const x = new Int16Array(pcm.buffer.slice(pcm.byteOffset, pcm.byteOffset + (pcm.length & ~1)));
  let peak = 1;
  for (const v of x) peak = Math.max(peak, Math.abs(v));
  let a = 0;
  while (a < x.length && Math.abs(x[a]) < peak * 0.04) a++;
  return x.subarray(Math.max(0, a - 120));
}

/** The effects a list of cues needs, one recording of each kind per video */
export async function effectsFor(cues: { kind: SoundCue["kind"] }[]): Promise<Partial<Record<SoundCue["kind"], Int16Array>>> {
  const kinds = [...new Set(cues.map((c) => c.kind))];
  const got = await Promise.all(kinds.map((k) => effect(FX[k][Math.floor(Math.random() * FX[k].length)]).then((x) => x ?? effect(FX[k][0]))));
  return Object.fromEntries(kinds.flatMap((k, i) => (got[i] ? [[k, got[i]]] : [])));
}

/** Lays the effects into 24 kHz mono PCM. A whoosh peaks on its cut; the rest start on their moment. */
export function layEffects(pcm: Buffer, cues: { atMs: number; kind: SoundCue["kind"] }[], set: Partial<Record<SoundCue["kind"], Int16Array>>): Buffer {
  const n = Math.floor(pcm.length / 2);
  const mix = new Float32Array(n);
  for (let i = 0; i < n; i++) mix[i] = pcm.readInt16LE(i * 2) / 32768;
  for (const c of cues) {
    const fx = set[c.kind];
    if (!fx) continue;
    const len = Math.min(fx.length, Math.round(LONGEST[c.kind] * RATE));
    let peak = 1, top = 0;
    for (let i = 0; i < len; i++) if (Math.abs(fx[i]) > peak) { peak = Math.abs(fx[i]); top = i; }
    const at = Math.round((c.atMs / 1000) * RATE) - (c.kind === "whoosh" || c.kind === "riser" ? top : 0);
    const g = LEVEL[c.kind] / peak, fade = Math.min(len, Math.round(RATE * 0.12));
    for (let i = 0; i < len; i++) if (at + i >= 0 && at + i < n) mix[at + i] += fx[i] * g * Math.min(1, (len - i) / fade);
  }
  const out = Buffer.alloc(n * 2);
  for (let i = 0; i < n; i++) out.writeInt16LE(Math.round(soft(mix[i]) * 32767), i * 2);
  return out;
}

/* ---------- the voice's shape ---------- */

/** The voice's loudness 30 times a second, 0 to 9: it moves the presenter's mouth */
export function mouth(voice: Buffer): number[] {
  const hop = RATE / 30, n = Math.floor(voice.length / 2), out: number[] = [];
  for (let s = 0; s < n; s += hop) {
    let e = 0, c = 0;
    for (let i = Math.round(s); i < Math.min(n, Math.round(s + hop)); i++, c++) e += voice.readInt16LE(i * 2) ** 2;
    out.push(Math.sqrt(e / Math.max(1, c)));
  }
  const loud = [...out].sort((a, b) => a - b)[Math.floor(out.length * 0.9)] || 1;
  return out.map((v) => { const k = Math.max(0, Math.min(9, Math.round((v / loud) ** 0.7 * 9))); return k < 2 ? 0 : k; });
}

/**
 * Cuts long unplanned silences down to a breath and moves the words with them (the editor's rule: no dead air).
 * Silence is where the voice sits 34 dB under its loud parts; only the middle of a gap is removed, never a word's edge.
 */
export function tighten(voice: Buffer, words: TimedWord[][], keepMs = 260): { pcm: Buffer; words: TimedWord[][]; cutMs: number } {
  const n = Math.floor(voice.length / 2), hop = RATE / 100;
  const lv: number[] = [];
  for (let s = 0; s + hop <= n; s += hop) { let e = 0; for (let i = s; i < s + hop; i++) e += voice.readInt16LE(i * 2) ** 2; lv.push(Math.sqrt(e / hop)); }
  const loud = [...lv].sort((a, b) => a - b)[Math.floor(lv.length * 0.95)] || 1;
  const cuts: [number, number][] = []; // in samples
  const keep = (keepMs / 10) | 0;
  for (let i = 0; i < lv.length; ) {
    if (lv[i] > loud * 0.02) { i++; continue; }
    let j = i;
    while (j < lv.length && lv[j] <= loud * 0.02) j++;
    const lead = i === 0, tail = j >= lv.length;
    const k = lead ? 6 : tail ? 45 : keep;
    if (j - i > k + 6) cuts.push(lead ? [0, (j - k) * hop] : tail ? [(i + k) * hop, n] : [(i + k / 2) * hop, (j - k / 2) * hop]);
    i = j;
  }
  if (!cuts.length) return { pcm: voice, words, cutMs: 0 };
  const parts: Buffer[] = [];
  let pos = 0;
  for (const [a, b] of cuts) { parts.push(voice.subarray(Math.round(pos) * 2, Math.round(a) * 2)); pos = b; }
  parts.push(voice.subarray(Math.round(pos) * 2, n * 2));
  const move = (ms: number) => { const s = (ms / 1000) * RATE; let d = 0; for (const [a, b] of cuts) d += s >= b ? b - a : s > a ? s - a : 0; return Math.max(0, Math.round(((s - d) / RATE) * 1000)); };
  return { pcm: Buffer.concat(parts), words: words.map((l) => l.map((w) => ({ ...w, startMs: move(w.startMs), endMs: Math.max(move(w.startMs) + 30, move(w.endMs)) }))), cutMs: Math.round((cuts.reduce((s, [a, b]) => s + b - a, 0) / RATE) * 1000) };
}

/* ---------- the check before it is drawn ---------- */

export type AudioCheck = { ok: boolean; notes: string[]; lufs: number; peak: number; silence: number; over: number | null };

/** The editor's audio check: loudness, clipping, dead air, and how far the voice sits over the music */
export function checkAudio(final: Buffer, voice: Buffer, bed: Buffer | null, endMs = 0): AudioCheck {
  const n = Math.floor(final.length / 2);
  const x = new Float32Array(n);
  let peak = 0;
  for (let i = 0; i < n; i++) { x[i] = final.readInt16LE(i * 2) / 32768; peak = Math.max(peak, Math.abs(x[i])); }
  const loud = lufs(x, RATE);
  // The longest stretch with nothing to hear, before the end card
  let run = 0, silence = 0;
  const hop = RATE / 20;
  for (let s = 0; s + hop <= n - RATE * (0.6 + endMs / 1000); s += hop) { let e = 0; for (let i = s; i < s + hop; i++) e += x[i] * x[i]; if (Math.sqrt(e / hop) < 0.0056) { run += 0.05; silence = Math.max(silence, run); } else run = 0; }
  let over: number | null = null;
  if (bed) {
    // While someone is speaking: voice level against music level, middle value of all moments
    const d: number[] = [];
    const m = Math.min(Math.floor(voice.length / 2), Math.floor(bed.length / 2)), h = RATE / 4;
    for (let s = 0; s + h <= m; s += h) {
      let v = 0, b = 0;
      for (let i = s; i < s + h; i++) { v += voice.readInt16LE(i * 2) ** 2; b += bed.readInt16LE(i * 2) ** 2; }
      if (Math.sqrt(v / h) > 900) d.push(10 * Math.log10((v + 1) / (b + 1)));
    }
    over = d.length ? d.sort((a, b) => a - b)[Math.floor(d.length / 2)] : null;
  }
  const notes: string[] = [];
  if (Math.abs(loud + 14) > 1.5) notes.push(`Loudness is ${loud.toFixed(1)} LUFS (YouTube wants -14).`);
  if (peak >= 0.999) notes.push("The loudest moments clip.");
  if (silence >= 1) notes.push(`There is a silent gap of ${silence.toFixed(1)} s.`);
  if (over !== null && over < 9) notes.push(`The music is loud: the voice is only ${over.toFixed(0)} dB above it.`);
  if (over !== null && over > 28) notes.push("The music is so quiet it can't be heard.");
  return { ok: notes.length === 0, notes, lufs: +loud.toFixed(1), peak: +(20 * Math.log10(Math.max(peak, 1e-6))).toFixed(1), silence: +silence.toFixed(2), over: over === null ? null : +over.toFixed(1) };
}
