"use client";

import { autoKey, type CapDoc, type CapEdit } from "@/lib/captionDoc";
import { FONT_SETS, PALETTES, type FontSet, type FontSpec, type Palette } from "@/lib/styles";

/*
  Captions drawn on a 1080x1920 canvas, the same way the Android app draws them (StyledCaptions.java):
  big words in the clip's font pairing, the key word in the accent font and colour, the word being said
  lighting up, a quick entrance per caption, placed in one of a few spots per sentence.
*/

export const W = 1080;
export const H = 1920;

/* ---------- fonts: the app's own font files, loaded once per page ---------- */

const loaded = new Map<string, Promise<void>>();
export const fam = (file: string) => `rf-${file.replace(/\.ttf$/, "")}`;

export function loadFont(file: string) {
  return load(file);
}
function load(file: string) {
  let p = loaded.get(file);
  if (!p) {
    const face = new FontFace(fam(file), `url(/fonts/full/${file})`, { weight: "100 900" });
    p = face.load().then((f) => {
      document.fonts.add(f);
    });
    // A failed load isn't kept, so the next try fetches it again
    p.catch(() => loaded.delete(file));
    loaded.set(file, p);
  }
  return p;
}

/**
 * Loads a video's fonts and refuses to go on without the ones it can't do without (the Indian-script fonts
 * and the headline font): rendering early would quietly draw Telugu or Hindi in a default font. One retry each.
 */
export async function requireFonts(files: string[], essential: string[]) {
  const all = [...new Set(files.filter(Boolean))];
  const tryLoad = (f: string) => load(f).then(() => true, () => false);
  const first = await Promise.all(all.map(tryLoad));
  const failed = all.filter((_, i) => !first[i]);
  const second = await Promise.all(failed.map(tryLoad));
  const missing = failed.filter((f, i) => !second[i] && essential.includes(f));
  if (missing.length) throw new Error("The fonts for this video didn't load. Check your internet connection and try again.");
  await document.fonts.ready;
}

type Faces = { display: string; accent: string; dWght: number; aWght: number; spacing: number; accentScale: number; box: boolean; minimal: boolean };

function setOf(type: string): FontSet {
  return (FONT_SETS[type] ?? FONT_SETS.keynote).set;
}

/** CSS font for canvas: the Latin face first, then the Indian-script face for Telugu, Hindi or Tamil letters */
function stack(spec: FontSpec, indic?: FontSpec) {
  return `"${fam(spec.file)}"${indic ? `, "${fam(indic.file)}"` : ""}, sans-serif`;
}

function facesFor(type: string, language: string): Faces {
  const set = setOf(type);
  const ind = set.indic[language as "te" | "hi" | "ta"];
  const minimal = !!set.minimal;
  return {
    display: stack(set.display, ind?.display),
    accent: stack(set.accent, ind?.accent ?? ind?.display),
    dWght: set.display.wght ?? 400,
    aWght: set.accent.wght ?? 400,
    spacing: Math.max(-0.05, Math.min(0.06, set.spacing)),
    accentScale: minimal ? 1 : Math.max(1.1, Math.min(1.4, (set.accentScale ?? 1.12) + 0.12)),
    box: !!set.highlight,
    minimal,
  };
}

/** Loads every font file the captions of this doc use */
export async function loadFonts(doc: CapDoc, language: string, extra: string[] = []) {
  const types = new Set([doc.font, ...extra, ...doc.caps.map((c) => c.font).filter((f): f is string => !!f)]);
  const files = new Set<string>();
  for (const t of types) {
    const set = setOf(t);
    const ind = set.indic[language as "te" | "hi" | "ta"];
    for (const s of [set.display, set.accent, ind?.display, ind?.accent]) if (s?.file) files.add(s.file);
  }
  // Captions in Telugu, Hindi or Tamil must use their own font: no drawing until it's in
  const essential = [...types].map((t) => setOf(t).indic[language as "te" | "hi" | "ta"]?.display?.file).filter((f): f is string => !!f);
  await requireFonts([...files], essential);
}

/* ---------- colours ---------- */

/** The palette's most colourful accent that's bright enough to read on video; else warm yellow */
export function accentOf(p?: Palette) {
  let pick = "#FFD84D";
  let best = 0.35;
  for (const hex of p ? [p.a1, p.a2, p.a3] : []) {
    const n = parseInt(hex.slice(1), 16);
    const r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
    if (0.2126 * r + 0.7152 * g + 0.0722 * b < 0.22) continue;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    const score = (max === 0 ? 0 : (max - min) / max) * (0.6 + 0.4 * max);
    if (score > best) {
      best = score;
      pick = hex;
    }
  }
  return pick;
}
function luminance(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  return (0.2126 * (n >> 16) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255;
}

/* ---------- layout ---------- */

// Centre Y (share of height), left edge, width, alignment (-1 left, 0 centre, 1 right)
const SPOTS: [number, number, number, number][] = [
  [0.72, 70, 940, 0], // lower third
  [0.62, 70, 940, 0], // lower middle
  [0.22, 70, 940, 0], // top
  [0.66, 64, 700, -1], // left
  [0.66, 316, 700, 1], // right
  [0.5, 70, 940, 0], // middle
];
const ORDER = [0, 0, 3, 1, 0, 4, 2, 0, 5, 1];
const MOTIONS = ["pop", "rise", "stamp"] as const;

type Token = { text: string; font: string; size: number; key: boolean; x: number; baseline: number; width: number; line: number; startMs: number; endMs: number; appearMs: number };
type Plan = { tokens: Token[]; motion: string; faces: Faces; accent: string; boxText: string };

export type Painter = { draw: (ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, tMs: number) => void };

/**
 * A painter for one clip's captions. faceAt (optional) gives the face box at a moment, as shares of the frame,
 * so automatic spots avoid it.
 */
export function captionPainter(
  doc: CapDoc,
  language: string,
  opts: { faceAt?: (tMs: number) => { x: number; y: number; h: number } | null; bottom?: boolean; mix?: string[] } = {},
): Painter {
  const { faceAt, bottom, mix } = opts;
  const caps = doc.caps.filter((c) => !c.hidden);
  const sentenceOf: number[] = [];
  let sn = -1;
  caps.forEach((c, i) => {
    if (i === 0 || c.sentence) sn++;
    sentenceOf[i] = Math.max(0, sn);
  });
  const plans = new Map<number, Plan>();
  const sentenceSpot = new Map<number, number>();
  const measure = new OffscreenCanvas(8, 8).getContext("2d")!;

  function spotFor(i: number, t: number) {
    if (bottom) return 0;
    const s = sentenceOf[i];
    const known = sentenceSpot.get(s);
    if (known !== undefined) return known;
    let box: { l: number; t: number; r: number; b: number } | null = null;
    for (let dt = 0; faceAt && dt <= 1600; dt += 400) {
      const f = faceAt(t + dt);
      if (!f || f.h <= 0.02) continue;
      const fh = f.h * H, fw = fh * 0.85;
      const r = { l: f.x * W - fw * 0.8, t: f.y * H - fh * 0.75, r: f.x * W + fw * 0.8, b: f.y * H + fh * 1.05 };
      box = box ? { l: Math.min(box.l, r.l), t: Math.min(box.t, r.t), r: Math.max(box.r, r.r), b: Math.max(box.b, r.b) } : r;
    }
    let spot = 0;
    let found = false;
    for (let k = 0; k < ORDER.length; k++) {
      const o = ORDER[(s + k) % ORDER.length];
      if (o === 2 && t < 3200) continue;
      const [cy, x0, w] = SPOTS[o];
      const r = { l: x0, t: cy * H - 130, r: x0 + w, b: cy * H + 130 };
      if (!box || r.r < box.l || r.l > box.r || r.b < box.t || r.t > box.b) {
        spot = o;
        found = true;
        break;
      }
    }
    if (!found && box) spot = (box.t + box.b) / 2 > H * 0.5 ? 2 : 0;
    sentenceSpot.set(s, spot);
    return spot;
  }

  function layout(i: number, c: CapEdit, t: number): Plan {
    // Mixed pairings take turns by sentence; a caption given its own font keeps it
    const pairing = c.font || (mix?.length ? [doc.font, ...mix][sentenceOf[i] % (mix.length + 1)] : doc.font);
    const faces = facesFor(pairing, language);
    const accent = accentOf(PALETTES.find((p) => p.name === (c.palette || doc.palette)));
    const words = c.words.length ? c.words : c.text.trim().split(/\s+/);
    const key = c.key === undefined ? autoKey(words) : c.key < words.length ? c.key : -1;
    const motion = c.motion ?? (faces.minimal ? "rise" : MOTIONS[sentenceOf[i] % MOTIONS.length]);

    let x0: number, width: number, align: number, centreY: number;
    if (c.pos) {
      align = c.pos.align === "left" ? -1 : c.pos.align === "right" ? 1 : 0;
      width = 880;
      const ax = c.pos.x * W;
      x0 = Math.max(30, Math.min(W - 30 - width, align < 0 ? ax : align > 0 ? ax - width : ax - width / 2));
      centreY = c.pos.y * H;
    } else {
      const sp = SPOTS[spotFor(i, t)];
      [centreY, x0, width, align] = [sp[0] * H, sp[1], sp[2], sp[3]];
    }

    let base = (faces.minimal ? 80 : 104) * (c.size ?? 1);
    let tokens: Token[] = [];
    for (let attempt = 0; attempt < 8; attempt++) {
      tokens = [];
      let line = 0, lineW = 0;
      for (let k = 0; k < words.length; k++) {
        const isKey = k === key;
        const size = isKey ? base * faces.accentScale : base;
        const font = `${isKey ? faces.aWght : faces.dWght} ${size}px ${isKey ? faces.accent : faces.display}`;
        measure.font = font;
        measure.letterSpacing = `${isKey ? 0 : faces.spacing * size}px`;
        // Italic and script accent fonts lean into their neighbours: a little room either side
        const w = measure.measureText(words[k]).width + (faces.box || (faces.minimal && isKey) ? size * 0.3 : isKey ? size * 0.14 : 0);
        if (lineW > 0 && lineW + base * 0.24 + w > width) {
          line++;
          lineW = 0;
        }
        lineW += (lineW > 0 ? base * 0.24 : 0) + w;
        tokens.push({ text: words[k], font, size, key: isKey, x: 0, baseline: 0, width: w, line, startMs: 0, endMs: 0, appearMs: 0 });
      }
      if (line <= 1 && !tokens.some((tk) => tk.width > width)) break;
      base *= 0.88;
    }
    const lines = tokens.length ? tokens[tokens.length - 1].line + 1 : 0;
    const heights = new Array(lines).fill(0);
    for (const tk of tokens) heights[tk.line] = Math.max(heights[tk.line], tk.size * 1.04);
    const total = heights.reduce((a, b) => a + b, 0);
    let y = Math.max(60, Math.min(H - 80 - total, centreY - total / 2));
    for (let l = 0; l < lines; l++) {
      const row = tokens.filter((tk) => tk.line === l);
      const rowW = row.reduce((a, tk) => a + tk.width, 0) + base * 0.24 * Math.max(0, row.length - 1);
      let x = align < 0 ? x0 : align > 0 ? x0 + width - rowW : x0 + (width - rowW) / 2;
      for (const tk of row) {
        tk.x = x;
        tk.baseline = y + heights[l] * 0.8;
        x += tk.width + base * 0.24;
      }
      y += heights[l];
    }
    tokens.forEach((tk, k) => {
      tk.startMs = c.wordMs[k] ?? c.startMs + ((c.endMs - c.startMs) * k) / Math.max(1, tokens.length);
      tk.appearMs = c.startMs + k * 30;
    });
    tokens.forEach((tk, k) => (tk.endMs = k + 1 < tokens.length ? tokens[k + 1].startMs : c.endMs));
    return { tokens, motion, faces, accent, boxText: luminance(accent) > 0.55 ? "#0D0D11" : "#FFFFFF" };
  }

  const ease = (x: number) => 1 - (1 - x) ** 3;
  const backOut = (x: number) => 1 + 2.70158 * (x - 1) ** 3 + 1.70158 * (x - 1) ** 2;

  function drawToken(ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, tk: Token, t: number, p: Plan, out: number) {
    const since = t - (tk.appearMs - 40);
    if (since < 0) return;
    const k = p.motion === "none" ? 1 : Math.min(1, since / 180);
    const active = t >= tk.startMs - 60 && t < tk.endMs - 30;
    let scale = 1, dy = 0;
    if (p.motion === "rise") dy = (1 - ease(k)) * 40;
    else if (p.motion === "stamp") scale = 1.45 - 0.45 * ease(k);
    else if (p.motion !== "none") scale = 0.62 + 0.38 * backOut(k);
    if (active && !p.faces.minimal) scale *= tk.key ? 1.08 : 1.05;
    const alpha = Math.min(1, k * 1.8) * out;
    if (alpha <= 0) return;
    const f = p.faces;
    const pad = f.box || (f.minimal && tk.key) ? tk.size * 0.15 : tk.key ? tk.size * 0.07 : 0;
    const cx = tk.x + tk.width / 2, cy = tk.baseline - tk.size * 0.35;
    ctx.save();
    ctx.translate(cx, cy + dy);
    ctx.scale(scale, scale);
    ctx.translate(-cx, -cy);
    ctx.font = tk.font;
    ctx.letterSpacing = `${tk.key ? 0 : f.spacing * tk.size}px`;
    ctx.textBaseline = "alphabetic";
    if (f.minimal) {
      const said = t >= tk.startMs - 60;
      ctx.globalAlpha = alpha * (said ? 1 : 0.55);
      ctx.shadowColor = "rgba(0,0,0,.67)";
      ctx.shadowBlur = tk.size * 0.22;
      ctx.shadowOffsetY = tk.size * 0.04;
      ctx.fillStyle = "#fff";
      ctx.fillText(tk.text, tk.x + pad, tk.baseline);
      ctx.shadowColor = "transparent";
      if (tk.key) {
        const sw = Math.max(2.5, tk.size * 0.035);
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = p.accent;
        ctx.fillStyle = p.accent;
        ctx.lineWidth = sw;
        const top = tk.baseline - tk.size * 0.86, bottom = tk.baseline + tk.size * 0.24;
        ctx.strokeRect(tk.x, top, tk.width, bottom - top);
        for (const [hx, hy] of [[tk.x, top], [tk.x + tk.width, bottom]]) {
          ctx.beginPath();
          ctx.arc(hx, hy, sw * 2.4, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else if (f.box && active) {
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.accent;
      const r = tk.size * 0.16;
      ctx.beginPath();
      ctx.roundRect(tk.x, tk.baseline - tk.size * 0.84, tk.width, tk.size * 1.06, r);
      ctx.fill();
      ctx.fillStyle = p.boxText;
      ctx.fillText(tk.text, tk.x + pad, tk.baseline);
    } else {
      ctx.globalAlpha = alpha * 0.92;
      ctx.lineJoin = "round";
      ctx.lineWidth = tk.size * 0.15;
      ctx.strokeStyle = "#060608";
      ctx.strokeText(tk.text, tk.x + pad, tk.baseline);
      ctx.globalAlpha = alpha;
      ctx.shadowColor = "rgba(0,0,0,.6)";
      ctx.shadowBlur = tk.size * 0.14;
      ctx.shadowOffsetY = tk.size * 0.05;
      ctx.fillStyle = tk.key || (active && !f.box) ? p.accent : "#fff";
      ctx.fillText(tk.text, tk.x + pad, tk.baseline);
    }
    ctx.restore();
  }

  return {
    draw(ctx, t) {
      const i = caps.findIndex((c) => t >= c.startMs - 40 && t < c.endMs);
      if (i < 0) return;
      const c = caps[i];
      let p = plans.get(i);
      if (!p) {
        p = layout(i, c, t);
        plans.set(i, p);
      }
      const nextFollows = i + 1 < caps.length && caps[i + 1].startMs - c.endMs < 100;
      const out = nextFollows ? 1 : Math.max(0, Math.min(1, (c.endMs - t) / 120));
      for (const tk of p.tokens) drawToken(ctx, tk, t, p, out);
    },
  };
}
