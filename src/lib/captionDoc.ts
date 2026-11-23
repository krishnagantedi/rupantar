"use client";

import { FONT_SETS, PALETTES, pickStyle } from "@/lib/styles";

/* The caption editor's document: every caption of one clip, with the creator's changes. Times are ms from the clip start. */

export type CapPos = { x: number; y: number; align: "left" | "center" | "right" };
export type CapMotion = "pop" | "rise" | "stamp" | "none";
export type CapEdit = {
  text: string;
  startMs: number;
  endMs: number;
  words: string[];
  wordMs: number[];
  sentence?: boolean;
  pos?: CapPos; // unset: placed automatically (around the face)
  font?: string; // a FONT_SETS key; unset: the clip's pairing
  palette?: string; // a palette name; unset: the clip's colours
  key?: number; // the accent word: -1 none; unset: automatic
  size?: number; // 1 = normal
  motion?: CapMotion; // unset: varies by sentence
  hidden?: boolean;
};
export type CapDoc = {
  v: 1;
  startMs: number;
  endMs: number;
  font: string;
  palette: string;
  caps: CapEdit[];
  savedAt: number;
  /** Timeline edits (website): the parts of the clip kept, in order, ms from the clip start. Unset: all of it */
  keep?: [number, number][];
  /** Pictures, videos and text over the clip (website), times like the captions' */
  layers?: Layer[];
  /** Background music under the voice (website) */
  music?: Music;
  /** How one kept part goes to the next */
  transition?: "cut" | "fade" | "flash" | "zoom";
  /** Punch in on the key words */
  zoom?: "off" | "subtle" | "strong";
};

export type LayerFit = "full" | "top" | "card";
export type Layer =
  | { id: string; kind: "media"; asset: string; name: string; video: boolean; startMs: number; endMs: number; fit: LayerFit }
  | { id: string; kind: "text"; text: string; startMs: number; endMs: number; x: number; y: number; size: number; style: "title" | "box" | "plain" };
export type Music = { asset: string; name: string; volume: number; duck: boolean };

/** The parts of the clip that stay in the finished video */
export function keptOf(doc: CapDoc): [number, number][] {
  const len = doc.endMs - doc.startMs;
  const k = (doc.keep ?? [[0, len]]).map(([a, b]) => [Math.max(0, a), Math.min(len, b)] as [number, number]).filter(([a, b]) => b - a >= 100);
  return k.length ? k : [[0, len]];
}

/** Length of the finished clip after cuts, ms */
export function editedLength(doc: CapDoc) {
  return keptOf(doc).reduce((n, [a, b]) => n + b - a, 0);
}

/** Splits the kept part under t into two at t */
export function splitAt(doc: CapDoc, t: number): CapDoc {
  const keep = keptOf(doc);
  const i = keep.findIndex(([a, b]) => t > a + 150 && t < b - 150);
  if (i < 0) return doc;
  const [a, b] = keep[i];
  const at = Math.round(t);
  return { ...doc, keep: [...keep.slice(0, i), [a, at], [at, b], ...keep.slice(i + 1)] };
}

/** Removes the kept part under t (the last part can't be removed) */
export function removeAt(doc: CapDoc, t: number): CapDoc {
  const keep = keptOf(doc);
  if (keep.length < 2) return doc;
  const i = keep.findIndex(([a, b]) => t >= a && t < b);
  return i < 0 ? doc : { ...doc, keep: keep.filter((_, j) => j !== i) };
}

/**
 * The captions on the finished clip's clock: words in removed parts are dropped, the rest moved up.
 * Returns a doc whose times run 0..editedLength.
 */
export function throughCuts(doc: CapDoc): CapDoc {
  const keep = keptOf(doc);
  const at = (t: number) => {
    let acc = 0;
    for (const [a, b] of keep) {
      if (t >= a && t <= b) return acc + t - a;
      acc += b - a;
    }
    return null;
  };
  const len = editedLength(doc);
  const caps: CapEdit[] = [];
  for (const c of doc.caps) {
    const words: string[] = [];
    const wordMs: number[] = [];
    let lastSrc = c.startMs;
    c.words.forEach((w, i) => {
      const src = c.wordMs[i] ?? c.startMs;
      const m = at(src);
      if (m !== null) {
        words.push(w);
        wordMs.push(m);
        lastSrc = src;
      }
    });
    if (!words.length) continue;
    // Ends where it ended, or where the part holding its last word ends
    const part = keep.find(([a, b]) => lastSrc >= a && lastSrc <= b)!;
    const end = at(Math.min(c.endMs, part[1])) ?? wordMs[wordMs.length - 1] + 400;
    const kept = c.key !== undefined && c.key >= 0 ? words.indexOf(c.words[c.key]) : undefined;
    caps.push({ ...c, words, wordMs, text: words.join(" "), startMs: wordMs[0], endMs: Math.min(len, Math.max(end, wordMs[0] + 300)), key: kept === undefined ? c.key : kept });
  }
  // No overlaps after moving things up
  for (let i = 0; i + 1 < caps.length; i++) if (caps[i].endMs > caps[i + 1].startMs) caps[i] = { ...caps[i], endMs: Math.max(caps[i].startMs + 200, caps[i + 1].startMs) };
  // Layers keep the stretch they cover; a layer whose stretch was removed entirely goes
  const onward = (t: number) => {
    let acc = 0;
    for (const [a, b] of keep) {
      if (t <= b) return acc + Math.max(0, t - a);
      acc += b - a;
    }
    return acc;
  };
  const layers = (doc.layers ?? []).map((l) => ({ ...l, startMs: onward(l.startMs), endMs: onward(l.endMs) })).filter((l) => l.endMs - l.startMs >= 200);
  return { ...doc, caps, layers, keep: undefined };
}

const key = (projectId: string, index: number) => `rupantar.capdoc.${projectId}.${index}`;

/**
 * Saved edits brought up to date with the Make clip screen:
 * - a font or colour picked there after editing wins over the one saved with the edits
 * - the old fixed "top" spot (which could sit on the face) goes back to automatic placement around the face
 */
function current(d: CapDoc, look?: { font?: string; palette?: string }): CapDoc {
  let out = d;
  const oldTop = (c: CapEdit) => c.pos && c.pos.x === 0.5 && c.pos.y === 0.3 && c.pos.align === "center";
  if (out.caps.length && out.caps.every(oldTop)) out = { ...out, caps: out.caps.map((c) => ({ ...c, pos: undefined })) };
  if (look?.font && look.font !== out.font) out = { ...out, font: look.font, caps: out.caps.map((c) => ({ ...c, font: undefined })) };
  if (look?.palette && look.palette !== out.palette) out = { ...out, palette: look.palette, caps: out.caps.map((c) => ({ ...c, palette: undefined })) };
  return out;
}

export function loadDoc(projectId: string, index: number, startMs: number, endMs: number, look?: { font?: string; palette?: string }): CapDoc | null {
  try {
    const d = JSON.parse(localStorage.getItem(key(projectId, index)) ?? "null") as CapDoc | null;
    // Edits belong to one stretch of the video: a different length starts afresh
    return d && d.v === 1 && Math.abs(d.startMs - startMs) < 50 && Math.abs(d.endMs - endMs) < 50 ? current(d, look) : null;
  } catch {
    return null;
  }
}
export function saveDoc(projectId: string, index: number, doc: CapDoc) {
  try {
    localStorage.setItem(key(projectId, index), JSON.stringify({ ...doc, savedAt: Date.now() }));
  } catch {
    /* kept for this session only */
  }
}
export function hasDoc(projectId: string, index: number) {
  try {
    return !!localStorage.getItem(key(projectId, index));
  } catch {
    return false;
  }
}
export function clearDoc(projectId: string, index: number) {
  try {
    localStorage.removeItem(key(projectId, index));
  } catch {
    /* nothing to clear */
  }
}

/** The word that carries the meaning, as the phone picks it: the longest of five or more letters, else the last of three */
export function autoKey(words: string[]) {
  let best = -1;
  let len = 4;
  words.forEach((w, i) => {
    const letters = w.replace(/[^\p{L}\p{N}]/gu, "").length;
    if (letters > len) {
      len = letters;
      best = i;
    }
  });
  return best < 0 && words.length >= 3 ? words.length - 1 : best;
}

/** New text for a caption: words re-timed evenly across it when the count changes */
export function retext(c: CapEdit, text: string): CapEdit {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === c.words.length) return { ...c, text: words.join(" "), words };
  const span = Math.max(1, c.endMs - c.startMs);
  return { ...c, text: words.join(" "), words, wordMs: words.map((_, i) => Math.round(c.startMs + (span * i) / Math.max(1, words.length))), key: undefined };
}

/** Splits a caption at a moment: words said before it stay, the rest become a new caption */
export function split(c: CapEdit, atMs: number): [CapEdit, CapEdit] | null {
  const cut = c.wordMs.findIndex((t) => t >= atMs);
  if (cut <= 0 || cut >= c.words.length) return null;
  const a: CapEdit = { ...c, words: c.words.slice(0, cut), wordMs: c.wordMs.slice(0, cut), endMs: c.wordMs[cut], key: undefined };
  const b: CapEdit = { ...c, words: c.words.slice(cut), wordMs: c.wordMs.slice(cut), startMs: c.wordMs[cut], sentence: false, key: undefined };
  a.text = a.words.join(" ");
  b.text = b.words.join(" ");
  return [a, b];
}

/** Move captions from index `from` onward by deltaMs (words too), kept inside the clip and in order */
export function shift(caps: CapEdit[], from: number, deltaMs: number, lenMs: number): CapEdit[] {
  const mv = (v: number) => Math.max(0, Math.min(lenMs, v + deltaMs));
  const out = caps.map((c, i) => (i < from ? c : { ...c, startMs: mv(c.startMs), endMs: mv(c.endMs), wordMs: c.wordMs.map(mv) }));
  // The caption before the moved ones must not run over the first moved one
  if (from > 0 && out[from - 1].endMs > out[from].startMs) out[from - 1] = { ...out[from - 1], endMs: Math.max(out[from - 1].startMs + 200, out[from].startMs) };
  return out;
}

export function merge(a: CapEdit, b: CapEdit): CapEdit {
  const words = [...a.words, ...b.words];
  return { ...a, words, wordMs: [...a.wordMs, ...b.wordMs], text: words.join(" "), endMs: b.endMs, key: undefined };
}

/** What the phone needs to render the edits: the captions, and the fonts and colours they use */
export function renderDoc(doc: CapDoc, language: string) {
  const types = new Set(doc.caps.map((c) => c.font).filter((f): f is string => !!f && f in FONT_SETS));
  const pals = new Set(doc.caps.map((c) => c.palette).filter((p): p is string => !!p && PALETTES.some((x) => x.name === p)));
  const faces: Record<string, unknown> = {};
  for (const t of types) faces[t] = pickStyle(doc.palette || null, t, language).fonts;
  const palettes: Record<string, unknown> = {};
  for (const p of pals) palettes[p] = PALETTES.find((x) => x.name === p);
  return { caps: doc.caps, faces, palettes };
}

/** Where the kept parts meet, on the finished clip's clock (ms) */
export function joinsOf(doc: CapDoc) {
  const out: number[] = [];
  let acc = 0;
  const keep = keptOf(doc);
  keep.forEach(([a, b], i) => {
    acc += b - a;
    if (i < keep.length - 1) out.push(acc);
  });
  return out;
}

export const newId = () => Math.random().toString(36).slice(2, 10);

/** A moment of the clip (ms from its start) on the finished clip's clock, or null if that moment was cut */
export function toFinal(doc: CapDoc, t: number): number | null {
  let acc = 0;
  for (const [a, b] of keptOf(doc)) {
    if (t >= a && t <= b) return acc + t - a;
    acc += b - a;
  }
  return null;
}
