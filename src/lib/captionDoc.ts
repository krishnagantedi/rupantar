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
export type CapDoc = { v: 1; startMs: number; endMs: number; font: string; palette: string; caps: CapEdit[]; savedAt: number };

const key = (projectId: string, index: number) => `rupantar.capdoc.${projectId}.${index}`;

export function loadDoc(projectId: string, index: number, startMs: number, endMs: number): CapDoc | null {
  try {
    const d = JSON.parse(localStorage.getItem(key(projectId, index)) ?? "null") as CapDoc | null;
    // Edits belong to one stretch of the video: a different length starts afresh
    return d && d.v === 1 && Math.abs(d.startMs - startMs) < 50 && Math.abs(d.endMs - endMs) < 50 ? d : null;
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
