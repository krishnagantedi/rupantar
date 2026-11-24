"use client";

import { drawIcon } from "@/lib/web/icons";
import { fam, requireFonts } from "@/lib/web/paint";
import type { FontSpec } from "@/lib/styles";

/*
  Motion-graphics AI videos in the browser, in the spirit of the Android app's KeynoteRenderer: every spoken
  line gets a scene from the layout library (statements, numbers, gauges, charts, lists, timelines, hubs,
  word-led titles, the closing call to action), timed to the voice, in the video's palette and font pairing.
  Scenes are laid out on a 720x1280 grid and drawn at 1080x1920.
*/

export const OUT_W = 1080;
export const OUT_H = 1920;
const W = 720, H = 1280, M = 60;
// Pixels per layout unit: set from the canvas on every frame, so the same painter draws a full-size video or a small preview
let SCALE = OUT_W / W;
type C = OffscreenCanvasRenderingContext2D;

type Item = { icon: string; label: string; number: string; sub: string };
export type MotionLine = {
  say: string;
  startMs: number;
  endMs: number;
  scene: { template?: string; alt?: string; icon?: string; kicker?: string; main?: string; sub?: string; number?: string; label?: string; value?: number; good?: boolean; count?: number; notify?: string; items?: Partial<Item>[] };
};
type Line = { say: string; start: number; end: number; sceneEnd: number; template: string; icon: string; kicker: string; main: string; sub: string; number: string; label: string; value: number; good: boolean; count: number; items: Item[]; image: ImageBitmap | null };
type FontSet = { display: FontSpec; bold: FontSpec; body: FontSpec; accent: FontSpec; spacing?: number; highlight?: boolean; accentScale?: number; indic?: { display?: FontSpec; body?: FontSpec; accent?: FontSpec } | null };
export type MotionStyle = { palette: { name: string; bg: string; surface: string; ink: string; soft: string; a1: string; a2: string; a3: string; dark: boolean }; fonts: FontSet; variants?: Record<string, number> };

/* ---------- colour ---------- */

const hexN = (h: string) => parseInt(h.replace("#", "").slice(0, 6), 16);
const rgba = (hex: string, a: number) => {
  const n = hexN(hex);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${Math.max(0, Math.min(1, a))})`;
};
function mix(a: string, b: string, k: number) {
  const x = hexN(a), y = hexN(b);
  const ch = (s: number) => Math.round(((x >> s) & 255) * (1 - k) + ((y >> s) & 255) * k);
  return `#${((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, "0")}`;
}
const lum = (h: string) => {
  const n = hexN(h);
  return (0.2126 * (n >> 16) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255;
};

/** Layouts that show the line's AI picture; without one they fall back to the planned text layout */
const PHOTO = new Set(["illustration", "photo_mask", "photo_split", "photo_strip"]);

/* ---------- timing ---------- */

const clamp = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);

export async function motionFonts(style: MotionStyle) {
  const f = style.fonts;
  const files = [f.display, f.bold, f.body, f.accent, f.indic?.display, f.indic?.body, f.indic?.accent].filter((x): x is FontSpec => !!x?.file).map((x) => x.file);
  files.push("SpaceMono-Bold.ttf");
  // The headline font and the Indian-script fonts must be ready before a single frame is drawn
  await requireFonts(files, [f.display?.file, f.indic?.display?.file, f.indic?.body?.file].filter((x): x is string => !!x));
}

export function motionPainter(input: MotionLine[], totalMs: number, style: MotionStyle, images: Map<number, ImageBitmap>) {
  const pal = style.palette;
  const v = style.variants ?? {};
  const dark = pal.dark;
  const bg = pal.bg, surface = pal.surface, ink = pal.ink, soft = pal.soft;
  const GREEN = pal.a1, LIME = pal.a2, CORAL = pal.a3;
  const GREEN_DEEP = mix(GREEN, "#000000", 0.35);
  const mid = mix(GREEN, LIME, 0.5);
  const tileTop = mix(GREEN, "#ffffff", 0.18), tileBottom = mix(GREEN, "#000000", 0.38);
  const tileIcon = lum(GREEN) > 0.62 ? "#111111" : "#ffffff";
  const accent = dark ? LIME : GREEN, accent2 = CORAL;
  // Accent-coloured words on a light background: a deeper shade when the accent is too pale to read
  const accentInk = !dark && lum(accent) > 0.55 ? mix(accent, "#000000", 0.45) : accent;
  const faint = dark ? "rgba(255,255,255,.13)" : "rgba(12,19,16,.1)";
  const cardEdge = dark ? "rgba(255,255,255,.2)" : "rgba(12,19,16,.12)";
  const tempo = v.tempo === 1 ? 0.75 : v.tempo === 2 ? 1.25 : 1;
  const ease = (x: number) => (v.ease === 1 ? 1 - (1 - x) ** 5 : v.ease === 2 ? (x >= 1 ? 1 : 1 - 2 ** (-10 * x)) : 1 - (1 - x) ** 3);
  const easeBack = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : 1 + 2.5 * (x - 1) ** 3 + 1.5 * (x - 1) ** 2);
  const rise = (s: number, delay: number) => ease(clamp((s - delay * 0.7 * tempo) / (0.3 * tempo)));
  const headSpacing = style.fonts.spacing ?? -0.045;
  const highlightBox = !!style.fonts.highlight;
  const accentScale = style.fonts.accentScale ?? 1.12;

  const stack = (spec: FontSpec, ind?: FontSpec) => `"${fam(spec.file)}"${ind?.file ? `, "${fam(ind.file)}"` : ""}, sans-serif`;
  const ind = style.fonts.indic ?? undefined;
  const F = {
    black: { fam: stack(style.fonts.display, ind?.display), w: style.fonts.display.wght ?? 800 },
    bold: { fam: stack(style.fonts.bold, ind?.display), w: style.fonts.bold.wght ?? 700 },
    medium: { fam: stack(style.fonts.body, ind?.body), w: style.fonts.body.wght ?? 500 },
    serif: { fam: stack(style.fonts.accent, ind?.accent ?? ind?.display), w: style.fonts.accent.wght ?? 400 },
    mono: { fam: `"${fam("SpaceMono-Bold.ttf")}", ui-monospace, monospace`, w: 700 },
  };
  type Face = (typeof F)[keyof typeof F];
  const font = (f: Face, size: number) => `${f.w} ${size}px ${f.fam}`;

  const lines: Line[] = input.map((o) => {
    const s = o.scene ?? {};
    let template = s.template ?? "quote";
    if (PHOTO.has(template) && !images.has(input.indexOf(o))) template = s.alt && s.alt !== "illustration" ? s.alt : "statement";
    return {
      say: o.say ?? "",
      start: o.startMs / 1000,
      end: o.endMs / 1000,
      sceneEnd: 0,
      template,
      icon: s.icon ?? "",
      kicker: s.kicker ?? "",
      main: s.main ?? "",
      sub: s.sub ?? "",
      number: s.number ?? "",
      label: s.label ?? "",
      value: Math.max(0, Math.min(1, s.value ?? 0.5)),
      good: s.good ?? true,
      count: s.count ?? 0,
      items: (s.items ?? []).slice(0, 8).map((x) => ({ icon: x.icon || "sparkle", label: x.label ?? "", number: x.number ?? "", sub: x.sub ?? "" })).filter((x) => x.label || x.number),
      image: images.get(input.indexOf(o)) ?? null,
    };
  });
  const total = totalMs / 1000;
  lines.forEach((l, i) => (l.sceneEnd = i + 1 < lines.length ? lines[i + 1].start : Infinity));

  let c!: C;

  /* ---------- text ---------- */

  type Run = { text: string; acc: number }; // acc: -1 plain, else accent index
  function runsOf(s: string): Run[] {
    const out: Run[] = [];
    let on = false, n = 0;
    for (const part of s.split("*")) {
      if (part) out.push({ text: part, acc: on ? n : -1 });
      if (on) n++;
      on = !on;
    }
    return out;
  }
  type Word = { text: string; acc: number; w: number };
  type Laid = { rows: { words: Word[]; w: number }[]; size: number; lh: number; height: number; base: Face; align: "left" | "center" };
  function measureWord(t: string, acc: number, size: number, base: Face) {
    c.font = acc >= 0 ? font(F.serif, size * (highlightBox ? 1 : accentScale)) : font(base, size);
    c.letterSpacing = acc >= 0 ? "0px" : `${(base === F.black ? headSpacing : -0.015) * size}px`;
    // Italic accent words lean into their neighbours: a little room either side
    return c.measureText(t).width + (acc >= 0 ? size * (highlightBox ? 0.3 : 0.14) : 0);
  }
  /** Wraps text into lines; *stars* mark accent words. Steps the size down until it fits in maxLines without breaking words. */
  function lay(s: string, size: number, base: Face, width: number, maxLines: number, align: "left" | "center" = "left"): Laid {
    const min = Math.max(14, size * 0.5);
    for (let sz = size; ; sz = Math.max(min, sz * 0.9)) {
      const words: Word[] = [];
      for (const r of runsOf(s)) for (const t of r.text.split(/\s+/).filter(Boolean)) words.push({ text: t, acc: r.acc, w: measureWord(t, r.acc, sz, base) });
      c.font = font(base, sz);
      const space = c.measureText(" ").width;
      const rows: { words: Word[]; w: number }[] = [];
      let row: Word[] = [], rw = 0;
      for (const w of words) {
        if (row.length && rw + space + w.w > width) {
          rows.push({ words: row, w: rw });
          row = [];
          rw = 0;
        }
        rw += (row.length ? space : 0) + w.w;
        row.push(w);
      }
      if (row.length) rows.push({ words: row, w: rw });
      const fits = rows.length <= maxLines && words.every((w) => w.w <= width);
      if (fits || sz <= min) {
        const kept = rows.slice(0, maxLines);
        const lh = sz * 1.05;
        return { rows: kept, size: sz, lh, height: kept.length * lh, base, align };
      }
    }
  }
  function drawLaid(L: Laid, x: number, y: number, width: number, color: string, a: number) {
    if (a <= 0) return;
    c.save();
    c.globalAlpha = a;
    c.textBaseline = "alphabetic";
    c.font = font(L.base, L.size);
    const space = c.measureText(" ").width;
    L.rows.forEach((row, i) => {
      let xx = L.align === "center" ? x + (width - row.w) / 2 : x;
      const by = y + i * L.lh + L.size * 0.82;
      for (const w of row.words) {
        if (w.acc >= 0) {
          if (highlightBox) {
            c.fillStyle = GREEN;
            c.beginPath();
            c.roundRect(xx, by - L.size * 0.82, w.w, L.size * 1.0, L.size * 0.12);
            c.fill();
          }
          c.font = font(F.serif, L.size * (highlightBox ? 1 : accentScale));
          c.letterSpacing = "0px";
          c.fillStyle = highlightBox ? tileIcon : w.acc % 2 === 0 ? accentInk : accent2;
          c.fillText(w.text, xx + L.size * (highlightBox ? 0.15 : 0.07), by);
        } else {
          c.font = font(L.base, L.size);
          c.letterSpacing = `${(L.base === F.black ? headSpacing : -0.015) * L.size}px`;
          c.fillStyle = color;
          c.fillText(w.text, xx, by);
        }
        xx += w.w + space;
      }
    });
    c.restore();
  }
  /** Largest size (up to max) at which the text fits in maxLines without splitting a word */
  const fitBlock = (s: string, base: Face, max: number, maxLines: number) => lay(s, max, base, W - 2 * M, maxLines).size;
  function fit(s: string, f: Face, size: number, maxW: number) {
    c.font = font(f, size);
    const w = c.measureText(s.replace(/\*/g, "")).width;
    return w > maxW ? Math.max(40, (size * maxW) / w) : size;
  }
  function text(s: string, x: number, y: number, size: number, f: Face, color: string, a: number, align: CanvasTextAlign, maxW: number) {
    if (!s || a <= 0) return;
    c.save();
    c.font = font(f, size);
    c.letterSpacing = `${(size > 70 ? -0.045 : -0.02) * size}px`;
    let shown = s;
    while (shown.length > 1 && c.measureText(shown).width > maxW) shown = shown.slice(0, -2) + "…";
    c.globalAlpha = a;
    c.fillStyle = color;
    c.textAlign = align;
    c.fillText(shown, x, y + (1 - a) * 24);
    c.restore();
  }

  /* ---------- stacks of pieces, centred vertically ---------- */

  type Piece = { h: number; gap: number; draw: (y: number) => void };
  class Stack {
    p: Piece[] = [];
    add(h: number, gap: number, draw: (y: number) => void) {
      this.p.push({ h, gap: this.p.length ? gap : 0, draw });
      return this;
    }
    text(s: string, size: number, f: Face, color: string, align: "left" | "center", maxLines: number, a: number, gap: number) {
      if (!s?.trim()) return this;
      const L = lay(s, size > 60 ? fitBlock(s, f, size, maxLines) : size, f, W - 2 * M, maxLines, align);
      return this.add(L.height, gap, (y) => drawLaid(L, M, y + (1 - a) * 28, W - 2 * M, color, a));
    }
    tag(s: string, a: number, align: "left" | "center") {
      if (!s?.trim()) return this;
      const plain = s.replace(/\*/g, "");
      return this.add(56, 0, (y) => {
        if (a <= 0) return;
        c.save();
        c.font = font(F.medium, 28);
        const w = Math.min(W - 2 * M, c.measureText(plain).width + 70);
        const x = align === "center" ? (W - w) / 2 : M;
        const yy = y + (1 - a) * 20;
        c.globalAlpha = a;
        c.fillStyle = dark ? "rgba(255,255,255,.1)" : "rgba(12,19,16,.08)";
        c.beginPath();
        c.roundRect(x, yy, w, 52, 26);
        c.fill();
        c.strokeStyle = dark ? "rgba(255,255,255,.2)" : "rgba(12,19,16,.13)";
        c.lineWidth = 1.5;
        c.stroke();
        c.fillStyle = accent;
        c.beginPath();
        c.arc(x + 28, yy + 26, 6, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = ink;
        c.fillText(plain, x + 46, yy + 36, w - 60);
        c.restore();
      });
    }
    draw() {
      const total = this.p.reduce((n, x) => n + x.h + x.gap, 0);
      let y = Math.max(110, H * 0.47 - total / 2);
      for (const x of this.p) {
        y += x.gap;
        x.draw(y);
        y += x.h;
      }
    }
  }

  /* ---------- drawing helpers ---------- */

  function glow(x: number, y: number, rad: number, color: string, a: number) {
    const g = c.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, rgba(color, a));
    g.addColorStop(1, rgba(color, 0));
    c.fillStyle = g;
    c.beginPath();
    c.arc(x, y, rad, 0, Math.PI * 2);
    c.fill();
  }
  function tile(x: number, y: number, size: number, icon: string, a: number, top = tileTop, bottom = tileBottom) {
    if (a <= 0) return;
    c.save();
    c.globalAlpha = a;
    c.shadowColor = "rgba(0,0,0,.4)";
    c.shadowBlur = 18;
    c.shadowOffsetY = 10;
    const g = c.createLinearGradient(x, y, x + size * 0.4, y + size);
    g.addColorStop(0, top);
    g.addColorStop(1, bottom);
    c.fillStyle = g;
    c.beginPath();
    c.roundRect(x, y, size, size, size * 0.26);
    c.fill();
    c.restore();
    drawIcon(c, icon || "sparkle", x + size * 0.25, y + size * 0.25, size * 0.5, rgba(tileIcon, a));
  }
  function card(x: number, y: number, w: number, h: number, rad: number, a: number) {
    c.save();
    c.globalAlpha = a;
    c.fillStyle = dark ? "rgba(255,255,255,.07)" : "rgba(255,255,255,.7)";
    c.beginPath();
    c.roundRect(x, y, w, h, rad);
    c.fill();
    c.lineWidth = 1.5;
    c.strokeStyle = cardEdge;
    c.stroke();
    c.restore();
  }
  const icon = (name: string, x: number, y: number, s: number, color: string) => drawIcon(c, name || "sparkle", x, y, s, color);
  const numberOf = (s: string) => parseFloat((/\d[\d,]*(?:\.\d+)?/.exec(s ?? "")?.[0] ?? "0").replace(/,/g, "")) || 0;
  function countUp(s: string, k: number) {
    const m = /^([^\d]*)(\d[\d,]*(?:\.\d+)?)(.*)$/.exec(s ?? "");
    if (!m || k >= 1) return s ?? "";
    const d = m[2];
    const dec = d.includes(".") ? d.length - d.indexOf(".") - 1 : 0;
    const val = parseFloat(d.replace(/,/g, "")) * k;
    const shown = d.includes(",") ? val.toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec }) : val.toFixed(dec);
    return m[1] + shown + m[3];
  }
  const SAT = ["sparkle", "chart", "bulb", "target", "rocket", "users", "star", "heart"];
  const hash = (s: string) => [...s].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) | 0, 7);

  /* ---------- word-led art: a glowing icon tile with rings and orbiting icons ---------- */

  function orbit(l: Line, s: number, top: number, h: number) {
    const cx = W / 2, cy = top + h / 2;
    const a = rise(s, 0);
    glow(cx, cy, 260, GREEN, dark ? 0.3 : 0.2);
    const outer = Math.min(215, h / 2 - 44), inner = outer * 0.7;
    c.save();
    c.lineWidth = 2;
    c.setLineDash([6, 10]);
    c.lineDashOffset = -s * 20;
    c.strokeStyle = dark ? `rgba(255,255,255,${0.33 * a})` : `rgba(12,19,16,${0.27 * a})`;
    c.beginPath();
    c.arc(cx, cy, inner * (0.8 + 0.2 * a), 0, Math.PI * 2);
    c.stroke();
    c.setLineDash([]);
    c.strokeStyle = dark ? `rgba(255,255,255,${0.15 * a})` : `rgba(12,19,16,${0.12 * a})`;
    c.beginPath();
    c.arc(cx, cy, outer * (0.8 + 0.2 * a), 0, Math.PI * 2);
    c.stroke();
    c.restore();
    for (let i = 0; i < 3; i++) {
      const k = rise(s, 0.25 + i * 0.12);
      const sat = i < l.items.length ? l.items[i].icon : SAT[(Math.abs(hash(l.icon + l.main)) + i) % SAT.length];
      const ang = s * (i % 2 === 0 ? 0.45 : -0.35) + i * 2.1;
      const rad = i === 1 ? outer : inner;
      const x = cx + Math.cos(ang) * rad, y = cy + Math.sin(ang) * rad * 0.92;
      c.save();
      c.globalAlpha = k;
      c.shadowColor = "rgba(0,0,0,.33)";
      c.shadowBlur = 12;
      c.shadowOffsetY = 6;
      c.fillStyle = surface;
      c.beginPath();
      c.arc(x, y, 38, 0, Math.PI * 2);
      c.fill();
      c.restore();
      icon(sat, x - 20, y - 20, 40, rgba(i === 1 ? accent2 : accent, k));
    }
    c.fillStyle = rgba(LIME, 0.6 * a);
    for (let i = 0; i < 8; i++) {
      const ph = (s * 0.25 + i * 0.13) % 1;
      c.beginPath();
      c.arc(cx - 200 + i * 57, cy + 150 - ph * 300, 3 * (1 - ph) + 1, 0, Math.PI * 2);
      c.fill();
    }
    const k = easeBack(clamp((s - 0.05) / 0.4));
    const size = Math.min(150, inner * 1.05) * k;
    if (size > 1) tile(cx - size / 2, cy - size / 2 + 6 * Math.sin(s * 2), size, l.icon || "sparkle", clamp(k));
  }

  /* ---------- scenes ---------- */

  const mainOf = (l: Line) => l.main || l.say;

  function statement(l: Line, s: number) {
    const st = new Stack().add(500, 0, (y) => orbit(l, s, y, 500)).tag(l.kicker, rise(s, 0.1), "left");
    const L = lay(mainOf(l), 112, F.black, W - 2 * M, 2);
    const a = rise(s, 0.2);
    st.add(L.height, 30, (y) => {
      drawLaid(L, M, y + (1 - a) * 36, W - 2 * M, ink, a);
      const w = Math.min(W - 2 * M, L.rows[L.rows.length - 1]?.w ?? 0);
      c.fillStyle = accent;
      c.beginPath();
      c.roundRect(M, y + L.height + 10, Math.max(1, w * ease(clamp((s - 0.4) / 0.45))), 8, 4);
      c.fill();
    });
    st.text(l.sub, 44, F.bold, soft, "left", 3, rise(s, 0.45), 46).draw();
  }

  function quote(l: Line, s: number) {
    const words = mainOf(l).split(/\s+/);
    const shown = Math.min(words.length, 1 + Math.floor(s / 0.12));
    const L = lay(mainOf(l), mainOf(l).length > 42 ? 64 : 80, F.black, W - 2 * M, 4, "center");
    new Stack()
      .add(440, 0, (y) => orbit(l, s, y, 440))
      .tag(l.kicker, rise(s, 0.1), "center")
      .add(L.height, 30, (y) => {
        // words arrive one after another: the rest wait faintly
        let n = 0;
        const dim: Laid = { ...L, rows: L.rows.map((r) => ({ ...r, words: r.words.map((w) => ({ ...w })) })) };
        drawLaid(dim, M, y, W - 2 * M, rgba(ink, 0.12), 1);
        const lit: Laid = { ...L, rows: L.rows.map((r) => ({ ...r, words: r.words.map((w) => (n++ < shown ? w : { ...w, text: "" })) })) };
        drawLaid(lit, M, y, W - 2 * M, ink, 1);
      })
      .text(l.sub, 40, F.medium, soft, "center", 2, rise(s, 0.5), 36)
      .draw();
  }

  function growth(l: Line, s: number, top: number, h: number) {
    const a = rise(s, 0.15);
    const x0 = M, x1 = W - M, y0 = top, y1 = top + h;
    card(x0, y0, x1 - x0, h, 36, a);
    c.strokeStyle = faint;
    c.lineWidth = 1.5;
    for (let i = 1; i <= 3; i++) {
      c.beginPath();
      c.moveTo(x0 + 30, y0 + (h * i) / 4);
      c.lineTo(x1 - 30, y0 + (h * i) / 4);
      c.stroke();
    }
    const n = 6, bw = (x1 - x0 - 60 - (n - 1) * 18) / n, base = y1 - 40;
    const hs = [0.22, 0.3, 0.38, 0.52, 0.68, 0.9];
    const pts: [number, number][] = [];
    for (let i = 0; i < n; i++) {
      const bh = (h - 90) * hs[i] * ease(clamp((s - 0.25 - i * 0.08) / 0.5));
      const bx = x0 + 30 + i * (bw + 18);
      const g = c.createLinearGradient(0, base - bh, 0, base);
      g.addColorStop(0, rgba(i === n - 1 ? LIME : mid, a));
      g.addColorStop(1, rgba(GREEN_DEEP, a * 0.6));
      c.fillStyle = g;
      c.beginPath();
      c.roundRect(bx, base - bh, bw, Math.max(1, bh), 14);
      c.fill();
      pts.push([bx + bw / 2, base - (h - 90) * hs[i] - 26]);
    }
    polyline(pts, ease(clamp((s - 0.3) / 0.9)), ink, 5, a);
    if (s > 1.2) {
      const [px, py] = pts[n - 1];
      glow(px, py, 40 * (1 + 0.25 * Math.abs(Math.sin(s * 4))), LIME, 0.55);
      c.fillStyle = LIME;
      c.beginPath();
      c.arc(px, py, 10, 0, Math.PI * 2);
      c.fill();
    }
    icon(l.icon || "chart", x0 + 34, y0 + 30, 40, rgba(accent, a));
  }

  /** draws the first k (0..1) of a polyline */
  function polyline(pts: [number, number][], k: number, color: string, width: number, a: number) {
    if (pts.length < 2 || k <= 0) return;
    const segs = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]));
    let left = segs.reduce((x, y) => x + y, 0) * k;
    c.save();
    c.strokeStyle = color.startsWith("#") ? rgba(color, a) : color;
    c.lineWidth = width;
    c.lineCap = "round";
    c.lineJoin = "round";
    c.beginPath();
    c.moveTo(pts[0][0], pts[0][1]);
    for (let i = 0; i < segs.length && left > 0; i++) {
      const f = Math.min(1, left / segs[i]);
      c.lineTo(pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f);
      left -= segs[i];
    }
    c.stroke();
    c.restore();
  }

  function bigNumber(l: Line, s: number) {
    const num = l.number || mainOf(l).replace(/\*/g, "");
    const size = fit(num, F.black, 210, W - 2 * M);
    const k = ease(clamp((s - 0.05) / 0.7));
    new Stack()
      .tag(l.kicker, rise(s, 0), "left")
      .add(size * 0.95, 24, (y) => {
        glow(M + 220, y + size * 0.45, 300, GREEN, dark ? 0.3 : 0.2);
        c.save();
        c.font = font(F.black, size);
        c.letterSpacing = `${-0.05 * size}px`;
        const g = c.createLinearGradient(0, y, 0, y + size);
        g.addColorStop(0, ink);
        g.addColorStop(1, mix(ink, LIME, 0.55));
        c.fillStyle = g;
        c.globalAlpha = rise(s, 0);
        c.fillText(countUp(num, k), M, y + size * 0.78);
        c.restore();
      })
      .text(l.label ? `*${l.label.replace(/\*/g, "")}*` : "", 54, F.medium, ink, "left", 2, rise(s, 0.3), 6)
      .add(420, 60, (y) => growth(l, s, y, 420))
      .draw();
  }

  function gauge(l: Line, s: number) {
    const num = l.number || mainOf(l).replace(/\*/g, "");
    const size = fit(num, F.black, 180, W - 2 * M);
    const st = new Stack().tag(l.kicker, rise(s, 0), "left");
    if (num) st.add(size * 0.9, 20, (y) => text(countUp(num, ease(clamp(s / 1.0))), M, y + size * 0.76, size, F.black, ink, rise(s, 0), "left", W));
    st.text(l.label, 52, F.bold, ink, "left", 2, rise(s, 0.15), 8).add(330, 60, (y) => {
      const cx = W / 2, cy = y + 300, rad = 250;
      c.save();
      c.lineWidth = 38;
      c.lineCap = "round";
      c.strokeStyle = faint;
      c.beginPath();
      c.arc(cx, cy, rad, Math.PI, Math.PI * 2);
      c.stroke();
      const val = l.value * ease(clamp((s - 0.25) / 0.8));
      const g = c.createLinearGradient(cx - rad, cy, cx + rad, cy);
      g.addColorStop(0, GREEN_DEEP);
      g.addColorStop(1, LIME);
      c.strokeStyle = g;
      c.beginPath();
      c.arc(cx, cy, rad, Math.PI, Math.PI + Math.PI * Math.max(0.01, val));
      c.stroke();
      c.fillStyle = soft;
      for (let i = 0; i <= 12; i++) {
        const a = Math.PI + (Math.PI * i) / 12;
        c.beginPath();
        c.arc(cx + Math.cos(a) * (rad - 58), cy + Math.sin(a) * (rad - 58), 3.5, 0, Math.PI * 2);
        c.fill();
      }
      const a = Math.PI + Math.PI * val;
      c.lineWidth = 9;
      c.strokeStyle = ink;
      c.beginPath();
      c.moveTo(cx, cy);
      c.lineTo(cx + Math.cos(a) * (rad - 78), cy + Math.sin(a) * (rad - 78));
      c.stroke();
      c.fillStyle = ink;
      c.beginPath();
      c.arc(cx, cy, 22, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = LIME;
      c.beginPath();
      c.arc(cx, cy, 10, 0, Math.PI * 2);
      c.fill();
      c.restore();
    });
    st.draw();
  }

  /** Rows of icon tiles and labels in a glass card: steps (with a progress line), checklists, numbered lists, rules */
  function rows(l: Line, s: number, kind: "steps" | "checklist" | "numbered" | "rules") {
    const items = l.items.length ? l.items : [{ icon: l.icon || "sparkle", label: mainOf(l), number: "", sub: "" }];
    const n = Math.min(5, items.length), rowH = 116, h = n * rowH + 40;
    const start = 0.3, step = 0.35;
    new Stack()
      .tag(l.kicker, rise(s, 0), "left")
      .text(l.main && l.items.length ? l.main : "", 64, F.black, ink, "left", 2, rise(s, 0.1), 20)
      .add(h, 36, (y) => {
        const a = rise(s, start - 0.1);
        card(M - 10, y, W - 2 * M + 20, h, 40, a);
        const filled = clamp((s - start) / Math.max(0.9, n * step)) * n;
        if (kind === "steps" && n > 1) {
          c.fillStyle = faint;
          c.beginPath();
          c.roundRect(M + 54, y + 20 + rowH / 2, 8, rowH * (n - 1), 4);
          c.fill();
          c.fillStyle = LIME;
          c.beginPath();
          c.roundRect(M + 54, y + 20 + rowH / 2, 8, Math.max(1, rowH * Math.max(0, Math.min(n - 1, filled - 0.6))), 4);
          c.fill();
        }
        for (let i = 0; i < n; i++) {
          const it = items[i];
          const k = kind === "steps" ? 0.3 + 0.7 * clamp(filled - i) : rise(s, start + i * step);
          const ry = y + 20 + i * rowH;
          const slide = kind === "steps" ? 0 : (1 - k) * 50;
          if (kind === "numbered") {
            c.save();
            c.globalAlpha = k;
            c.fillStyle = GREEN;
            c.beginPath();
            c.arc(M + 58 - slide, ry + 58, 44, 0, Math.PI * 2);
            c.fill();
            c.restore();
            text(String(i + 1), M + 58 - slide, ry + 76, 50, F.black, tileIcon, k, "center", 90);
          } else if (kind === "rules") {
            const good = !/^(no|don'?t|never|avoid|stop)\b|❌|✗/i.test(it.label) && (i < n - 1 || l.good);
            tile(M + 12 - slide, ry + 12, 92, good ? "check" : "cross", k, good ? tileTop : mix(CORAL, "#ffffff", 0.15), good ? tileBottom : mix(CORAL, "#000000", 0.35));
          } else tile(M + 12 - slide, ry + 12, 92, it.icon, k);
          const L = lay(it.label || it.number, 44, F.bold, W - 2 * M - 200, 2);
          drawLaid(L, M + 132 - slide, ry + 58 - L.height / 2, W - 2 * M - 200, ink, k);
          if (it.number && it.label) text(countUp(it.number, clamp((s - start - i * step) / 1.0)), W - M - 20, ry + 72, 40, F.black, accentInk, k, "right", 160);
          else if (kind === "checklist" && k >= 1) icon("check", W - M - 52, ry + 40, 32, accent);
        }
      })
      .draw();
  }

  /** A vertical line of milestones; journey winds, timeline runs straight */
  function timeline(l: Line, s: number, winding: boolean) {
    const items = l.items.length ? l.items.slice(0, 5) : [{ icon: l.icon, label: mainOf(l), number: "", sub: "" }];
    const n = items.length, gap = 150;
    new Stack()
      .tag(l.kicker, rise(s, 0), "left")
      .text(l.main && l.items.length ? l.main : "", 64, F.black, ink, "left", 2, rise(s, 0.1), 16)
      .add(n * gap, 40, (y) => {
        const x = M + 50;
        const k = ease(clamp((s - 0.2) / (0.4 * n)));
        const pts: [number, number][] = items.map((_, i) => [x + (winding ? (i % 2 ? 60 : 0) : 0), y + 40 + i * gap]);
        c.save();
        c.setLineDash(winding ? [4, 14] : []);
        polyline(pts, 1, faint, 6, 1);
        c.setLineDash([]);
        polyline(pts, k, GREEN, 6, 1);
        c.restore();
        items.forEach((it, i) => {
          const a = rise(s, 0.25 + i * 0.3);
          const [px, py] = pts[i];
          glow(px, py, 60, GREEN, 0.3 * a);
          c.fillStyle = rgba(i <= k * (n - 1) + 0.01 ? LIME : soft, a);
          c.beginPath();
          c.arc(px, py, 16, 0, Math.PI * 2);
          c.fill();
          const tx = px + 50 + (1 - a) * 30;
          if (it.number) text(it.number, tx, py - 8, 30, F.medium, accentInk, a, "left", 400);
          const L = lay(it.label || it.number, 42, F.bold, W - tx - M, 2);
          drawLaid(L, tx, py - (it.number ? 2 : L.height / 2 + 4), W - tx - M, ink, a);
        });
      })
      .draw();
  }

  /** Days filling a month, or a count of dots/tiles filling up */
  function grid(l: Line, s: number, kind: "calendar" | "dots" | "tiles" | "bucket") {
    const num = l.number || "";
    const total = kind === "calendar" ? 30 : kind === "tiles" ? Math.max(3, Math.min(12, l.count || numberOf(num) || 7)) : 100;
    const lit = kind === "calendar" ? Math.max(1, Math.min(30, l.count || Math.round(numberOf(num)) || 7)) : kind === "tiles" ? total : Math.round(100 * (l.value || numberOf(num) / 100 || 0.5));
    const cols = kind === "calendar" ? 7 : kind === "tiles" ? Math.min(4, total) : 10;
    const rowsN = Math.ceil(total / cols);
    const cell = Math.min(90, (W - 2 * M) / cols - 10);
    const st = new Stack().tag(l.kicker, rise(s, 0), "left");
    if (num) st.add(150, 10, (y) => text(countUp(num, ease(clamp(s / 1.0))), M, y + 130, 150, F.black, ink, rise(s, 0), "left", W - 2 * M));
    st.text(l.label || (num ? "" : mainOf(l)), 52, F.bold, ink, "left", 2, rise(s, 0.1), 8);
    st.add(rowsN * (cell + 10) + 40, 40, (y) => {
      const k = ease(clamp((s - 0.3) / 1.2));
      const gx = (W - cols * (cell + 10) + 10) / 2;
      for (let i = 0; i < total; i++) {
        const r = Math.floor(i / cols), col = i % cols;
        const x = gx + col * (cell + 10), yy = y + 20 + r * (cell + 10);
        const on = i < lit * k;
        if (kind === "tiles") tile(x, yy, cell, l.items[i % Math.max(1, l.items.length)]?.icon || l.icon, rise(s, 0.3 + i * 0.08));
        else if (kind === "calendar") {
          c.fillStyle = on ? GREEN : faint;
          c.beginPath();
          c.roundRect(x, yy, cell, cell, 14);
          c.fill();
          text(String(i + 1), x + cell / 2, yy + cell * 0.62, cell * 0.38, F.medium, on ? tileIcon : soft, 1, "center", cell);
        } else {
          c.fillStyle = on ? (i % 9 === 0 ? LIME : GREEN) : faint;
          c.beginPath();
          if (kind === "bucket") c.roundRect(x, yy, cell, cell, 8);
          else c.arc(x + cell / 2, yy + cell / 2, cell * 0.42, 0, Math.PI * 2);
          c.fill();
        }
      }
    });
    st.draw();
  }

  function values(l: Line) {
    const xs = l.items.map((it) => numberOf(it.number || it.label));
    return xs.length >= 2 ? xs : [3, 5, 4, 7, 9];
  }

  function bars(l: Line, s: number) {
    const vals = values(l), max = Math.max(...vals, 1);
    const labels = l.items.length >= 2 ? l.items : vals.map(() => ({ label: "", number: "", icon: "", sub: "" }));
    const h = 520;
    new Stack()
      .tag(l.kicker, rise(s, 0), "left")
      .text(l.main || l.label || "", 64, F.black, ink, "left", 2, rise(s, 0.05), 16)
      .add(h, 40, (y) => {
        const n = vals.length, gap = 26, bw = (W - 2 * M - (n - 1) * gap) / n, base = y + h - 70;
        vals.forEach((val, i) => {
          const k = ease(clamp((s - 0.2 - i * 0.12) / 0.6));
          const bh = (h - 150) * (val / max) * k;
          const x = M + i * (bw + gap);
          const best = val === max;
          const g = c.createLinearGradient(0, base - bh, 0, base);
          g.addColorStop(0, best ? LIME : mid);
          g.addColorStop(1, GREEN_DEEP);
          c.fillStyle = g;
          c.beginPath();
          c.roundRect(x, base - bh, bw, Math.max(1, bh), 16);
          c.fill();
          text(countUp(labels[i].number || String(val), k), x + bw / 2, base - bh - 16, 34, F.black, best ? accentInk : ink, k, "center", bw + gap);
          text(labels[i].label, x + bw / 2, base + 44, 26, F.medium, soft, rise(s, 0.3 + i * 0.1), "center", bw + gap - 4);
        });
      })
      .draw();
  }

  function lineChart(l: Line, s: number, area: boolean) {
    const vals = values(l), max = Math.max(...vals, 1), min = Math.min(...vals, 0);
    const h = 480;
    new Stack()
      .tag(l.kicker, rise(s, 0), "left")
      .text(l.main || l.label || "", 64, F.black, ink, "left", 2, rise(s, 0.05), 16)
      .add(h, 40, (y) => {
        card(M - 10, y, W - 2 * M + 20, h, 36, rise(s, 0.1));
        const x0 = M + 30, x1 = W - M - 30, y0 = y + 50, y1 = y + h - 70;
        const pts: [number, number][] = vals.map((val, i) => [x0 + ((x1 - x0) * i) / (vals.length - 1), y1 - ((y1 - y0) * (val - min)) / Math.max(1e-6, max - min)]);
        const k = ease(clamp((s - 0.2) / 1));
        if (area) {
          c.save();
          c.beginPath();
          c.rect(x0 - 10, y0 - 40, (x1 - x0 + 20) * k, y1 - y0 + 60);
          c.clip();
          const g = c.createLinearGradient(0, y0, 0, y1);
          g.addColorStop(0, rgba(GREEN, 0.55));
          g.addColorStop(1, rgba(GREEN, 0));
          c.fillStyle = g;
          c.beginPath();
          c.moveTo(pts[0][0], y1);
          pts.forEach((p) => c.lineTo(p[0], p[1]));
          c.lineTo(pts[pts.length - 1][0], y1);
          c.fill();
          c.restore();
        }
        polyline(pts, k, LIME, 6, 1);
        pts.forEach((p, i) => {
          if (i / (pts.length - 1) > k) return;
          c.fillStyle = i === pts.length - 1 ? LIME : ink;
          c.beginPath();
          c.arc(p[0], p[1], 9, 0, Math.PI * 2);
          c.fill();
          text(l.items[i]?.label ?? "", p[0], y1 + 46, 24, F.medium, soft, 1, "center", 140);
        });
        const last = pts[pts.length - 1];
        if (k >= 1) glow(last[0], last[1], 50 * (1 + 0.2 * Math.sin(s * 4)), LIME, 0.5);
      })
      .draw();
  }

  function donut(l: Line, s: number) {
    const num = l.number || `${Math.round(l.value * 100)}%`;
    const val = l.value * ease(clamp((s - 0.2) / 0.9));
    new Stack()
      .tag(l.kicker, rise(s, 0), "left")
      .text(l.main && !/^\d/.test(l.main) ? l.main : "", 64, F.black, ink, "left", 2, rise(s, 0.05), 16)
      .add(460, 40, (y) => {
        const cx = W / 2, cy = y + 230, rad = 190;
        glow(cx, cy, 300, GREEN, 0.25);
        c.save();
        c.lineWidth = 56;
        c.strokeStyle = faint;
        c.beginPath();
        c.arc(cx, cy, rad, 0, Math.PI * 2);
        c.stroke();
        const g = c.createLinearGradient(cx - rad, cy - rad, cx + rad, cy + rad);
        g.addColorStop(0, LIME);
        g.addColorStop(1, GREEN);
        c.strokeStyle = g;
        c.lineCap = "round";
        c.beginPath();
        c.arc(cx, cy, rad, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0.005, val));
        c.stroke();
        c.restore();
        const ns = fit(num, F.black, 110, rad * 1.45);
        text(countUp(num, ease(clamp((s - 0.2) / 1.0))), cx, cy + ns * 0.32, ns, F.black, ink, rise(s, 0.1), "center", rad * 1.6);
      })
      .text(l.label ? `*${l.label.replace(/\*/g, "")}*` : l.sub, 48, F.bold, ink, "center", 2, rise(s, 0.4), 30)
      .draw();
  }

  function bento(l: Line, s: number) {
    const items = l.items.slice(0, 4);
    const n = Math.max(1, items.length);
    const cols = 2, rowsN = Math.ceil(n / cols), gap = 22, cw = (W - 2 * M - gap) / cols, ch = 240;
    new Stack()
      .tag(l.kicker, rise(s, 0), "left")
      .text(l.main || "", 64, F.black, ink, "left", 2, rise(s, 0.05), 16)
      .add(rowsN * (ch + gap), 36, (y) => {
        items.forEach((it, i) => {
          const a = rise(s, 0.2 + i * 0.15);
          const x = M + (i % cols) * (cw + gap) + (1 - a) * 0, yy = y + Math.floor(i / cols) * (ch + gap) + (1 - a) * 40;
          const wide = n === 3 && i === 2;
          card(x, yy, wide ? W - 2 * M : cw, ch, 32, a);
          tile(x + 26, yy + 26, 70, it.icon, a);
          if (it.number) text(countUp(it.number, clamp((s - 0.3 - i * 0.15) / 1.0)), x + 26, yy + 160, 64, F.black, i === 0 ? accentInk : ink, a, "left", (wide ? W - 2 * M : cw) - 52);
          text(it.label, x + 26, yy + (it.number ? 210 : 175), 32, F.bold, it.number ? soft : ink, a, "left", (wide ? W - 2 * M : cw) - 52);
        });
      })
      .draw();
  }

  /** A centre tile with the items around it on spokes; org is a tree, hub/radial a wheel */
  function hub(l: Line, s: number, kind: "hub" | "radial" | "org") {
    const items = l.items.slice(0, kind === "org" ? 4 : 6);
    const n = Math.max(1, items.length);
    new Stack()
      .tag(l.kicker, rise(s, 0), "center")
      .text(l.main || "", 60, F.black, ink, "center", 2, rise(s, 0.05), 16)
      .add(560, 30, (y) => {
        const cx = W / 2, cy = kind === "org" ? y + 90 : y + 280;
        const k0 = easeBack(clamp(s / 0.4));
        const pos = items.map((_, i) => {
          if (kind === "org") return [M + 70 + ((W - 2 * M - 140) * i) / Math.max(1, n - 1) + (n === 1 ? (W - 2 * M - 140) / 2 : 0), y + 400] as [number, number];
          const ang = -Math.PI / 2 + (Math.PI * 2 * i) / n + (kind === "radial" ? s * 0.08 : 0);
          return [cx + Math.cos(ang) * 225, cy + Math.sin(ang) * 225] as [number, number];
        });
        pos.forEach(([x, yy], i) => {
          const a = rise(s, 0.25 + i * 0.15);
          c.save();
          c.strokeStyle = rgba(GREEN, 0.7 * a);
          c.lineWidth = 3;
          c.setLineDash(kind === "radial" ? [6, 10] : []);
          c.beginPath();
          if (kind === "org") {
            c.moveTo(cx, cy + 60);
            c.lineTo(cx, cy + 150);
            c.lineTo(x, cy + 150);
            c.lineTo(x, yy - 50);
          } else {
            c.moveTo(cx, cy);
            c.lineTo(cx + (x - cx) * a, cy + (yy - cy) * a);
          }
          c.stroke();
          c.restore();
          c.save();
          c.globalAlpha = a;
          c.fillStyle = surface;
          c.beginPath();
          c.arc(x, yy, 50, 0, Math.PI * 2);
          c.fill();
          c.strokeStyle = cardEdge;
          c.lineWidth = 2;
          c.stroke();
          c.restore();
          icon(items[i].icon, x - 22, yy - 22, 44, rgba(i % 2 ? accent2 : accent, a));
          text(items[i].label, x, yy + 90, 28, F.bold, ink, a, "center", kind === "org" ? (W - 2 * M) / n : 200);
        });
        tile(cx - 60 * k0, cy - 60 * k0, 120 * Math.max(0.01, k0), l.icon || "sparkle", clamp(k0));
      })
      .draw();
  }

  /* word-led titles */

  function kinetic(l: Line, s: number) {
    const words = mainOf(l).replace(/\*/g, "").split(/\s+/).filter(Boolean).slice(0, 8);
    const per = 0.22;
    const size = Math.min(150, fit(words.reduce((a, b) => (a.length > b.length ? a : b), ""), F.black, 150, W - 2 * M));
    const top = H * 0.5 - (words.length * size * 0.95) / 2;
    words.forEach((w, i) => {
      const k = clamp((s - i * per) / 0.18);
      if (k <= 0) return;
      const sc = 1.6 - 0.6 * easeBack(k);
      const y = top + i * size * 0.95 + size * 0.8;
      c.save();
      c.translate(W / 2, y - size * 0.3);
      c.scale(sc, sc);
      c.translate(-W / 2, -(y - size * 0.3));
      text(w, W / 2, y, size, F.black, i % 3 === 1 ? accent : ink, k, "center", W - 2 * M);
      c.restore();
    });
    if (l.sub) text(l.sub, W / 2, H * 0.86, 40, F.medium, soft, rise(s, words.length * per), "center", W - 2 * M);
  }

  function glowWord(l: Line, s: number) {
    const main = mainOf(l);
    const acc = /\*([^*]+)\*/.exec(main)?.[1] ?? main.split(/\s+/).slice(-1)[0];
    const rest = main.replace(/\*[^*]+\*/, "").replace(/\*/g, "").trim();
    const size = fit(acc, F.serif, 190, W - 2 * M);
    const a = rise(s, 0.1);
    glow(W / 2, H * 0.47, 420 * (0.9 + 0.1 * Math.sin(s * 2)), LIME, 0.35 * a);
    c.save();
    c.shadowColor = rgba(LIME, 0.9);
    c.shadowBlur = 40 * a;
    text(acc, W / 2, H * 0.5, size, F.serif, accentInk, a, "center", W - 2 * M);
    c.restore();
    if (rest) {
      const L = lay(rest, 56, F.bold, W - 2 * M, 3, "center");
      drawLaid(L, M, H * 0.5 + 60, W - 2 * M, ink, rise(s, 0.35));
    }
    if (l.kicker) text(l.kicker.replace(/\*/g, ""), W / 2, H * 0.5 - size - 10, 32, F.medium, soft, rise(s, 0), "center", W - 2 * M);
  }

  function frameTitle(l: Line, s: number) {
    const L = lay(mainOf(l), 96, F.black, W - 2 * M - 80, 4, "center");
    const h = L.height + 140, top = H * 0.47 - h / 2;
    const k = ease(clamp(s / 0.6));
    c.save();
    c.strokeStyle = accent;
    c.lineWidth = 6;
    c.lineCap = "round";
    const b = 70 * k, x0 = M, x1 = W - M, y0 = top, y1 = top + h;
    c.beginPath();
    c.moveTo(x0, y0 + b); c.lineTo(x0, y0); c.lineTo(x0 + b, y0);
    c.moveTo(x1 - b, y0); c.lineTo(x1, y0); c.lineTo(x1, y0 + b);
    c.moveTo(x1, y1 - b); c.lineTo(x1, y1); c.lineTo(x1 - b, y1);
    c.moveTo(x0 + b, y1); c.lineTo(x0, y1); c.lineTo(x0, y1 - b);
    c.stroke();
    c.restore();
    drawLaid(L, M + 40, top + 70 + (1 - rise(s, 0.15)) * 30, W - 2 * M - 80, ink, rise(s, 0.15));
    if (l.kicker) text(l.kicker.replace(/\*/g, ""), W / 2, top - 30, 30, F.medium, soft, rise(s, 0), "center", W);
    if (l.sub) text(l.sub, W / 2, y1 + 80, 38, F.medium, soft, rise(s, 0.4), "center", W - 2 * M);
  }

  function poster(l: Line, s: number) {
    const main = mainOf(l).toUpperCase();
    const L = lay(main, 190, F.black, W - 2 * M, 5);
    const a = rise(s, 0.05);
    c.save();
    c.fillStyle = rgba(GREEN, 0.9 * a);
    c.fillRect(0, H * 0.47 - L.height / 2 - 40, W * ease(clamp(s / 0.4)), 18);
    c.restore();
    drawLaid(L, M, H * 0.47 - L.height / 2 + (1 - a) * 50, W - 2 * M, ink, a);
    if (l.sub) text(l.sub, M, H * 0.47 + L.height / 2 + 70, 40, F.medium, soft, rise(s, 0.4), "left", W - 2 * M);
  }

  function stackWords(l: Line, s: number) {
    const words = mainOf(l).split(/\s+/).filter(Boolean).slice(0, 6);
    const size = 120;
    const top = H * 0.47 - (words.length * size) / 2;
    words.forEach((w, i) => {
      const a = rise(s, 0.1 + i * 0.12);
      const acc = w.includes("*");
      const t = w.replace(/\*/g, "");
      const sz = fit(t, acc ? F.serif : F.black, size, W - 2 * M);
      c.save();
      c.translate((1 - a) * (i % 2 ? 80 : -80), 0);
      text(t, i % 2 ? W - M : M, top + (i + 0.85) * size, sz, acc ? F.serif : F.black, acc ? accentInk : i % 2 ? soft : ink, a, i % 2 ? "right" : "left", W - 2 * M);
      c.restore();
    });
  }

  function editorial(l: Line, s: number) {
    const st = new Stack();
    st.add(40, 0, (y) => {
      c.fillStyle = rgba(ink, 0.6 * rise(s, 0));
      c.fillRect(M, y + 18, (W - 2 * M) * ease(clamp(s / 0.5)), 2);
    });
    st.tag(l.kicker, rise(s, 0.05), "left");
    st.text(mainOf(l), 104, F.black, ink, "left", 4, rise(s, 0.15), 24);
    st.text(l.sub, 40, F.medium, soft, "left", 3, rise(s, 0.4), 30);
    st.add(40, 20, (y) => {
      c.fillStyle = rgba(ink, 0.6 * rise(s, 0.5));
      c.fillRect(M, y + 18, (W - 2 * M) * ease(clamp((s - 0.5) / 0.5)), 2);
    });
    st.draw();
  }

  function cta(l: Line, s: number) {
    const main = l.main || "Follow for *more*";
    const st = new Stack().add(320, 0, (y) => {
      const k = easeBack(clamp(s / 0.45));
      const size = 200 * k;
      glow(W / 2, y + 160, 260, GREEN, 0.35);
      if (size > 1) tile(W / 2 - size / 2, y + 160 - size / 2, size, l.icon || (/comment/i.test(main) ? "chat" : /save/i.test(main) ? "bookmark" : "bell"), clamp(k));
    });
    st.text(main, 96, F.black, ink, "center", 3, rise(s, 0.15), 30);
    st.add(130, 50, (y) => {
      const a = rise(s, 0.4);
      const press = s > 1.2 && s < 1.45 ? 0.94 : 1;
      const w = 420, h = 110, x = (W - w) / 2;
      c.save();
      c.globalAlpha = a;
      c.translate(W / 2, y + h / 2);
      c.scale(press, press);
      c.translate(-W / 2, -(y + h / 2));
      c.fillStyle = GREEN;
      c.beginPath();
      c.roundRect(x, y, w, h, h / 2);
      c.fill();
      c.restore();
      text(/comment/i.test(main) ? "Comment" : /save/i.test(main) ? "Save" : /share/i.test(main) ? "Share" : "Follow", W / 2, y + 72, 48, F.bold, tileIcon, a, "center", w);
      // a finger taps it
      const tk = clamp((s - 0.8) / 0.4);
      if (tk > 0 && s < 2) {
        c.save();
        c.globalAlpha = Math.min(tk, clamp((2 - s) / 0.3));
        c.fillStyle = "rgba(255,255,255,.9)";
        c.beginPath();
        c.arc(W / 2 + 120 - 40 * tk, y + h + 60 - 50 * tk, 26, 0, Math.PI * 2);
        c.fill();
        c.restore();
      }
    });
    st.draw();
  }

  function illustration(l: Line, s: number) {
    const img = l.image!;
    const a = rise(s, 0);
    const w = W - 2 * M, h = Math.min(H * 0.48, (w * img.height) / img.width);
    const st = new Stack().add(h, 0, (y) => {
      c.save();
      c.globalAlpha = a;
      c.shadowColor = "rgba(0,0,0,.45)";
      c.shadowBlur = 40;
      c.shadowOffsetY = 20;
      c.beginPath();
      c.roundRect(M, y + (1 - a) * 40, w, h, 40);
      c.fillStyle = surface;
      c.fill();
      c.shadowColor = "transparent";
      c.clip();
      const z = 1.04 + 0.05 * clamp(s / 4);
      const sw = img.width / z, sh = (img.width / z) * (h / w);
      c.drawImage(img, (img.width - sw) / 2, Math.max(0, (img.height - sh) / 2), sw, Math.min(img.height, sh), M, y + (1 - a) * 40, w, h);
      c.restore();
    });
    st.tag(l.kicker, rise(s, 0.2), "left");
    st.text(mainOf(l), 76, F.black, ink, "left", 3, rise(s, 0.3), 30);
    st.draw();
  }

  /* ---------- kinetic type ---------- */

  const plain = (x: string) => (x ?? "").replace(/\*/g, "");
  const keyWordOf = (x: string) => /\*([^*]+)\*/.exec(x ?? "")?.[1]?.trim() || plain(x).trim().split(/\s+/).slice(-1)[0] || "";
  const withKey = (x: string) => (x.includes("*") ? x : x.replace(/(\S+)\s*$/, "*$1*"));

  /** Typed letter by letter behind a blinking caret; the key word lands in the accent */
  function typewriter(l: Line, s: number) {
    const raw = withKey(mainOf(l));
    const cps = 20 / tempo;
    const L = lay(raw, 96, F.black, W - 2 * M, 4, "left");
    const total = L.rows.reduce((n, r) => n + r.words.reduce((m, w) => m + w.text.length + 1, 0), 0);
    let left = Math.floor(s * cps);
    const shown: Laid = {
      ...L,
      rows: L.rows.map((r) => ({ ...r, words: r.words.map((w) => { const take = Math.max(0, Math.min(w.text.length, left)); left -= w.text.length + 1; return { ...w, text: w.text.slice(0, take) }; }) })),
    };
    const top = H * 0.46 - L.height / 2;
    if (l.kicker) text(plain(l.kicker), M, top - 44, 30, F.medium, soft, rise(s, 0), "left", W - 2 * M);
    drawLaid(shown, M, top, W - 2 * M, ink, 1);
    c.font = font(L.base, L.size);
    const sp = c.measureText(" ").width;
    let row = 0, cx = M;
    shown.rows.forEach((r, i) => {
      const ws = r.words.filter((w) => w.text);
      if (!ws.length) return;
      row = i;
      cx = M + ws.reduce((x, w) => x + measureWord(w.text, w.acc, L.size, L.base), 0) + sp * (ws.length - 1);
    });
    const done = total / cps;
    if (s < done || Math.floor(s * 2.4) % 2 === 0) {
      c.fillStyle = accent;
      c.fillRect(cx + 8, top + row * L.lh + L.size * 0.06, Math.max(5, L.size * 0.08), L.size * 0.92);
    }
    if (l.sub) text(l.sub, M, top + L.height + 84, 40, F.medium, soft, rise(s - done, 0.05), "left", W - 2 * M);
  }

  /** A fixed lead line and a slot that rolls through words before landing on the last one */
  function wordSwap(l: Line, s: number) {
    const lead = plain(l.main ? l.main.replace(/\*[^*]+\*\s*$/, "") || l.main : l.say).trim();
    let words = l.items.map((x) => x.label).filter(Boolean).slice(0, 5);
    const key = keyWordOf(mainOf(l));
    if (words.length < 2) words = [...plain(mainOf(l)).split(/\s+/).filter((w) => w.length > 2 && w !== key).slice(0, 3), key];
    const per = 0.5 * tempo, last = words.length - 1;
    const idx = Math.min(last, Math.floor(s / per));
    const k = clamp((s - idx * per) / 0.24);
    const leadSize = fit(lead, F.black, 80, W - 2 * M);
    const slot = Math.min(...words.map((w) => fit(w, F.serif, 150, W - 2 * M)));
    const yLead = H * 0.42, ySlot = yLead + slot * 1.15;
    if (l.kicker) text(plain(l.kicker), W / 2, yLead - leadSize - 24, 30, F.medium, soft, rise(s, 0), "center", W - 2 * M);
    text(lead, W / 2, yLead, leadSize, F.black, ink, rise(s, 0), "center", W - 2 * M);
    c.save();
    c.beginPath();
    c.rect(0, ySlot - slot * 1.02, W, slot * 1.34);
    c.clip();
    const e = easeBack(k);
    if (idx > 0) text(words[idx - 1], W / 2, ySlot - e * slot * 1.2, slot, F.serif, soft, 1, "center", W - 2 * M);
    text(words[idx], W / 2, ySlot + (1 - e) * slot * 1.2, slot, F.serif, idx === last ? accentInk : ink, 1, "center", W - 2 * M);
    c.restore();
    if (idx === last) {
      const u = ease(clamp((s - idx * per - 0.25) / 0.4));
      c.font = font(F.serif, slot);
      const tw = Math.min(W - 2 * M, c.measureText(words[idx]).width);
      c.fillStyle = accent;
      c.beginPath();
      c.roundRect(W / 2 - tw / 2, ySlot + 26, Math.max(1, tw * u), 8, 4);
      c.fill();
      if (l.sub) text(l.sub, W / 2, ySlot + 130, 40, F.medium, soft, rise(s - idx * per, 0.35), "center", W - 2 * M);
    }
  }

  /** One huge word that splits open, top and bottom halves sliding apart to reveal the line inside */
  function bigSplit(l: Line, s: number) {
    const word = plain(keyWordOf(mainOf(l))).toUpperCase();
    const size = Math.min(330, fit(word, F.black, 330, W - 2 * M + 30));
    const cy = H * 0.48;
    const inK = easeBack(clamp(s / 0.38));
    const inside = plain(l.sub || l.kicker || mainOf(l).replace(/\*[^*]+\*/, ""));
    const open = inside.trim() ? ease(clamp((s - 0.6) / 0.42)) : 0;
    const gap = open * 86;
    for (const half of [0, 1]) {
      c.save();
      // the half moves together with its clip, so each half carries only its part of the word
      c.translate(0, half ? gap : -gap);
      c.beginPath();
      c.rect(0, half ? cy : 0, W, half ? H - cy : cy);
      c.clip();
      const sc = 0.72 + 0.28 * inK;
      c.translate(W / 2, cy);
      c.scale(sc, sc);
      c.translate(-W / 2, -cy);
      c.globalAlpha = clamp(inK);
      c.font = font(F.black, size);
      c.letterSpacing = `${-0.03 * size}px`;
      c.textAlign = "center";
      c.fillStyle = half ? accent : ink;
      c.fillText(word, W / 2, cy + size * 0.36);
      c.restore();
    }
    if (open > 0) {
      c.fillStyle = rgba(accent2, open);
      c.fillRect(W / 2 - (W / 2 - M) * open, cy - 46, (W - 2 * M) * open, 3);
      c.fillRect(W / 2 - (W / 2 - M) * open, cy + 43, (W - 2 * M) * open, 3);
      text(inside.trim(), W / 2, cy + 15, 42, F.bold, ink, open, "center", W - 2 * M);
    }
  }

  /** Words drop in one by one and pile up, slightly tilted; the key word in the accent serif */
  function wordPile(l: Line, s: number) {
    const words = withKey(mainOf(l)).split(/\s+/).filter(Boolean).slice(0, 6);
    const floor = H * 0.74;
    // Slots from the bottom up, so the pile reads top to bottom; words fall into them in spoken order
    const sizes = words.map((w, i) => fit(plain(w), w.includes("*") ? F.serif : F.black, i === words.length - 1 ? 150 : 118, W - 2 * M - 60));
    const lands: number[] = [];
    let y = floor;
    for (let i = words.length - 1; i >= 0; i--) {
      lands[i] = y;
      y -= sizes[i] * 0.9;
    }
    words.forEach((w, i) => {
      const acc = w.includes("*");
      const t = plain(w);
      const sz = sizes[i];
      const land = lands[i];
      const k = clamp((s - i * 0.16 * tempo) / 0.4);
      if (k <= 0) return;
      const fall = k < 0.72 ? (k / 0.72) ** 2 : 1 - Math.sin(((k - 0.72) / 0.28) * Math.PI) * 0.05;
      const yy = -sz + (land + sz) * fall;
      const tilt = ((((hash(t + i) % 7) + 7) % 7) - 3) * 0.014;
      c.save();
      c.translate(W / 2, yy);
      c.rotate(tilt);
      text(t, 0, 0, sz, acc ? F.serif : F.black, acc ? accentInk : i % 2 ? soft : ink, 1, "center", W - 2 * M);
      c.restore();
    });
    c.fillStyle = rgba(ink, 0.25 * rise(s, 0));
    c.fillRect(M, floor + 26, W - 2 * M, 3);
    const after = words.length * 0.16 * tempo + 0.3;
    if (l.kicker) text(plain(l.kicker), W / 2, y - 10, 30, F.medium, soft, rise(s - after, 0), "center", W - 2 * M);
    if (l.sub) text(l.sub, W / 2, floor + 100, 38, F.medium, soft, rise(s - after, 0.1), "center", W - 2 * M);
  }

  /** Rows of a word scrolling both ways, outlined; the centre row filled, the full line on a pill below */
  function marquee(l: Line, s: number) {
    const word = plain(keyWordOf(mainOf(l))).toUpperCase();
    const rows = 7, rh = 140, size = 118;
    const top = H * 0.44 - (rows * rh) / 2;
    c.save();
    c.font = font(F.black, size);
    c.letterSpacing = "0px";
    const unit = c.measureText(`${word}  ·  `).width;
    for (let i = 0; i < rows; i++) {
      const centre = i === 3;
      const dir = i % 2 ? 1 : -1;
      const off = (((s * 80 * dir) % unit) + unit) % unit;
      const y = top + i * rh + size * 0.8;
      c.globalAlpha = rise(s, Math.abs(i - 3) * 0.07);
      for (let x = off - 2 * unit; x < W + unit; x += unit) {
        if (centre) {
          c.fillStyle = accent;
          c.fillText(`${word}  ·  `, x, y);
        } else {
          c.strokeStyle = rgba(ink, 0.3 - Math.abs(i - 3) * 0.05);
          c.lineWidth = 2;
          c.strokeText(word, x, y);
        }
      }
    }
    c.restore();
    const line = plain(mainOf(l));
    const k = rise(s, 0.45);
    const tw = Math.min(W - 2 * M, (c.font = font(F.bold, 44), c.measureText(line).width + 90));
    card((W - tw) / 2, H * 0.83 - 52, tw, 104, 52, k);
    text(line, W / 2, H * 0.83 + 15, 44, F.bold, ink, k, "center", tw - 60);
  }

  /** A sentence, then a marker sweeps behind the key word */
  function highlighter(l: Line, s: number) {
    const raw = withKey(mainOf(l));
    const L = lay(raw, 92, F.black, W - 2 * M, 4, "left");
    const top = H * 0.46 - L.height / 2;
    const a = rise(s, 0.05);
    if (l.kicker) text(plain(l.kicker), M, top - 44, 30, F.medium, soft, rise(s, 0), "left", W - 2 * M);
    c.font = font(L.base, L.size);
    const sp = c.measureText(" ").width;
    const k = ease(clamp((s - 0.5) / 0.45));
    if (k > 0)
      L.rows.forEach((r, i) => {
        let x = M;
        for (const w of r.words) {
          if (w.acc >= 0) {
            c.fillStyle = rgba(accent, dark ? 0.22 : 0.26);
            c.beginPath();
            c.roundRect(x - 10, top + i * L.lh + L.size * 0.14, (w.w + 20) * k, L.size * 0.86, 10);
            c.fill();
          }
          x += w.w + sp;
        }
      });
    drawLaid(L, M, top + (1 - a) * 28, W - 2 * M, ink, a);
    if (l.sub) text(l.sub, M, top + L.height + 84, 40, F.medium, soft, rise(s, 0.75), "left", W - 2 * M);
  }

  /* ---------- code ---------- */

  const SYN = { kw: "#c792ea", str: "#c3e88d", num: "#f78c6c", fn: "#82aaff", com: "#6a7390", id: "#e6edf3", punct: "#89ddff" };
  const KEYWORDS = /^(?:const|let|var|function|return|if|else|for|while|import|from|export|def|class|async|await|new|true|false|null|None|True|False|print|in|of|and|or|not|try|except|catch|public|private|static|void|int|string|select|where|with|as|SELECT|FROM|WHERE)$/;
  function tokens(line: string): [string, string][] {
    const out: [string, string][] = [];
    const re = /(\/\/.*|#.*|--.*)|("[^"]*"?|'[^']*'?|`[^`]*`?)|(\d+(?:\.\d+)?)|([A-Za-z_$][\w$]*)|(\s+)|(.)/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(line))) {
      const t = m[0];
      const next = line[re.lastIndex] ?? "";
      out.push([t, m[1] ? SYN.com : m[2] ? SYN.str : m[3] ? SYN.num : m[4] ? (KEYWORDS.test(t) ? SYN.kw : next === "(" ? SYN.fn : SYN.id) : m[5] ? SYN.id : SYN.punct]);
    }
    return out;
  }
  /** A dark editor or terminal window; returns the inner content box */
  function codeWindow(x: number, y: number, w: number, h: number, title: string, a: number, terminal: boolean) {
    c.save();
    c.globalAlpha = a;
    c.shadowColor = "rgba(0,0,0,.45)";
    c.shadowBlur = 40;
    c.shadowOffsetY = 18;
    c.fillStyle = terminal ? "#0b0d10" : "#0f141b";
    c.beginPath();
    c.roundRect(x, y, w, h, 22);
    c.fill();
    c.shadowColor = "transparent";
    c.strokeStyle = "rgba(255,255,255,.12)";
    c.lineWidth = 1.5;
    c.stroke();
    c.fillStyle = terminal ? "#15181d" : "#161c25";
    c.beginPath();
    c.roundRect(x, y, w, 58, [22, 22, 0, 0]);
    c.fill();
    ["#ff5f57", "#febc2e", "#28c840"].forEach((col, i) => {
      c.fillStyle = col;
      c.beginPath();
      c.arc(x + 32 + i * 26, y + 29, 8, 0, Math.PI * 2);
      c.fill();
    });
    c.font = font(F.medium, 24);
    c.fillStyle = "rgba(230,237,243,.6)";
    c.textAlign = "center";
    c.fillText(title, x + w / 2, y + 37, w - 200);
    c.restore();
  }
  function monoSize(lines: string[], width: number, max: number) {
    c.font = font(F.mono, 100);
    const cw = c.measureText("M").width / 100;
    const longest = Math.max(8, ...lines.map((x) => x.length));
    return Math.max(18, Math.min(max, width / (longest * cw)));
  }

  /** Code typed into an editor, with syntax colours and line numbers */
  function codeEditor(l: Line, s: number) {
    const code = l.items.map((x) => x.label).filter(Boolean).slice(0, 8);
    if (!code.length) code.push(plain(mainOf(l)));
    const winW = W - 2 * M + 20, pad = 76;
    const size = monoSize(code, winW - pad - 30, 32), lh = size * 1.55;
    const winH = 58 + 36 + code.length * lh + 30;
    const cps = 30 / tempo;
    const st = new Stack();
    if (l.main) st.text(l.main, 76, F.black, ink, "left", 2, rise(s, 0), 0);
    st.add(winH, 40, (y) => {
      const x = M - 10, a = rise(s, 0.1);
      codeWindow(x, y + (1 - a) * 30, winW, winH, plain(l.kicker) || "main.py", a, false);
      let budget = Math.max(0, (s - 0.35) * cps), curLine = -1, curX = 0;
      c.save();
      c.globalAlpha = a;
      c.font = font(F.mono, size);
      c.letterSpacing = "0px";
      code.forEach((line, i) => {
        const by = y + 58 + 36 + i * lh + size;
        c.fillStyle = "rgba(230,237,243,.28)";
        c.textAlign = "right";
        c.fillText(String(i + 1), x + pad - 24, by);
        c.textAlign = "left";
        if (budget <= 0) return;
        let xx = x + pad;
        for (const [t, col] of tokens(line)) {
          if (budget <= 0) break;
          const part = t.slice(0, Math.ceil(budget));
          budget -= t.length;
          c.fillStyle = col;
          c.fillText(part, xx, by);
          xx += c.measureText(part).width;
        }
        budget -= 1;
        curLine = i;
        curX = xx;
      });
      const typing = budget < 0;
      if (curLine >= 0 && (typing || Math.floor(s * 2.4) % 2 === 0)) {
        c.fillStyle = "#e6edf3";
        c.fillRect(curX + 3, y + 58 + 36 + curLine * lh + size * 0.1, 3, size * 1.1);
      }
      c.restore();
    });
    const done = 0.35 + code.reduce((n, x) => n + x.length + 1, 0) / cps;
    st.text(l.sub, 40, F.medium, soft, "left", 2, rise(s - done, 0), 34).draw();
  }

  /** Commands typed into a terminal, each with its output, ending on a success line */
  function terminal(l: Line, s: number) {
    const cmds = l.items.filter((x) => x.label).slice(0, 4);
    if (!cmds.length) cmds.push({ icon: "", label: plain(mainOf(l)), sub: "", number: "" });
    const all = cmds.flatMap((x) => [`$ ${x.label.replace(/^\$\s*/, "")}`, x.sub]).filter(Boolean);
    const winW = W - 2 * M + 20;
    const size = monoSize([...all, `✓ ${plain(l.sub || "done")}`], winW - 70, 30), lh = size * 1.6;
    const rowsN = all.length + 1;
    const winH = 58 + 34 + rowsN * lh + 26;
    const cps = 26 / tempo;
    // timeline: each command types, then its output appears after a short beat
    const steps: { text: string; kind: "cmd" | "out" | "ok"; at: number; dur: number }[] = [];
    let t = 0.4;
    for (const x of cmds) {
      const cmd = `$ ${x.label.replace(/^\$\s*/, "")}`;
      steps.push({ text: cmd, kind: "cmd", at: t, dur: (cmd.length - 2) / cps });
      t += (cmd.length - 2) / cps + 0.25;
      if (x.sub) {
        steps.push({ text: x.sub, kind: "out", at: t, dur: 0.01 });
        t += 0.3;
      }
    }
    steps.push({ text: `✓ ${plain(l.sub || l.main || "Done")}`, kind: "ok", at: t + 0.1, dur: 0.01 });
    const st = new Stack();
    if (l.main && l.sub) st.text(l.main, 76, F.black, ink, "left", 2, rise(s, 0), 0);
    st.add(winH, 40, (y) => {
      const x = M - 10, a = rise(s, 0.1);
      codeWindow(x, y + (1 - a) * 30, winW, winH, plain(l.kicker) || "terminal", a, true);
      c.save();
      c.globalAlpha = a;
      c.font = font(F.mono, size);
      c.letterSpacing = "0px";
      let caret: [number, number] | null = null;
      steps.forEach((st2, i) => {
        if (s < st2.at) return;
        const by = y + 58 + 34 + i * lh + size;
        const x0 = x + 34;
        if (st2.kind === "cmd") {
          const n = Math.min(st2.text.length - 2, Math.floor((s - st2.at) * cps));
          c.fillStyle = accent;
          c.fillText("$", x0, by);
          c.fillStyle = "#e6edf3";
          const typed = st2.text.slice(2, 2 + n);
          c.fillText(typed, x0 + size * 1.25, by);
          caret = [x0 + size * 1.25 + c.measureText(typed).width, by];
        } else {
          c.fillStyle = st2.kind === "ok" ? "#3fd47a" : "rgba(230,237,243,.55)";
          c.fillText(st2.text, x0, by);
          caret = null;
        }
      });
      if (caret && Math.floor(s * 2.4) % 2 === 0) {
        c.fillStyle = "#e6edf3";
        c.fillRect(caret[0] + 4, caret[1] - size * 0.85, size * 0.55, size * 1.05);
      }
      c.restore();
    });
    st.draw();
  }

  /** Before and after: old lines struck out in red, new lines slide in green */
  function codeDiff(l: Line, s: number) {
    const pairs = l.items.filter((x) => x.label || x.sub).slice(0, 3);
    if (!pairs.length) pairs.push({ icon: "", label: plain(l.kicker || "old way"), sub: plain(mainOf(l)), number: "" });
    const winW = W - 2 * M + 20;
    const size = monoSize(pairs.flatMap((x) => [`- ${x.label}`, `+ ${x.sub}`]), winW - 60, 30), lh = size * 1.9;
    const winH = 58 + 30 + pairs.length * lh * 2 + 30;
    const st = new Stack();
    if (l.main) st.text(l.main, 76, F.black, ink, "left", 2, rise(s, 0), 0);
    st.add(winH, 40, (y) => {
      const x = M - 10, a = rise(s, 0.1);
      codeWindow(x, y + (1 - a) * 30, winW, winH, plain(l.kicker) || "changes", a, false);
      c.save();
      c.globalAlpha = a;
      c.font = font(F.mono, size);
      c.letterSpacing = "0px";
      pairs.forEach((p, i) => {
        const t0 = 0.4 + i * 0.75 * tempo;
        const yOld = y + 58 + 30 + i * lh * 2, yNew = yOld + lh;
        const kOld = clamp((s - t0) / 0.25), strike = ease(clamp((s - t0 - 0.3) / 0.3)), kNew = ease(clamp((s - t0 - 0.5) / 0.3));
        if (kOld > 0 && p.label) {
          c.globalAlpha = a * kOld;
          c.fillStyle = "rgba(248,81,73,.16)";
          c.fillRect(x + 1, yOld, winW - 2, lh - 6);
          c.fillStyle = "#ffa198";
          c.fillText(`- ${p.label}`, x + 26, yOld + lh / 2 + size * 0.35);
          const tw = c.measureText(`- ${p.label}`).width;
          c.fillRect(x + 26, yOld + lh / 2 - 2, tw * strike, 3);
        }
        if (kNew > 0 && p.sub) {
          c.globalAlpha = a * kNew;
          c.fillStyle = "rgba(63,185,80,.18)";
          c.fillRect(x + 1, yNew, (winW - 2) * kNew, lh - 6);
          c.fillStyle = "#7ee787";
          c.fillText(`+ ${p.sub}`, x + 26 + (1 - kNew) * 40, yNew + lh / 2 + size * 0.35);
        }
      });
      c.restore();
    });
    st.text(l.sub && pairs.length && l.items.length ? l.sub : "", 40, F.medium, soft, "left", 2, rise(s, 0.4 + pairs.length * 0.75 * tempo), 34).draw();
  }

  /* ---------- charts and diagrams (batch 2) ---------- */

  /** The headline at the top of a data scene; returns where the content may start */
  function header(l: Line, s: number) {
    let y = 150;
    if (l.kicker) {
      text(plain(l.kicker), M, y, 30, F.medium, soft, rise(s, 0), "left", W - 2 * M);
      y += 26;
    }
    const L = lay(mainOf(l), 80, F.black, W - 2 * M, 2);
    const a = rise(s, 0.05);
    drawLaid(L, M, y + (1 - a) * 24, W - 2 * M, ink, a);
    return y + L.height + 60;
  }

  /** Horizontal bars that grow and re-sort by value, numbers counting up */
  function barRace(l: Line, s: number) {
    const top = header(l, s);
    const items = l.items.slice(0, 6);
    const vals = items.map((x) => numberOf(x.number || x.label));
    const max = Math.max(1, ...vals);
    const grow = ease(clamp((s - 0.3) / 0.9));
    const order = vals.map((v, i) => [v * grow * (0.6 + 0.4 * grow) + (1 - grow) * (items.length - i), i]).sort((a, b) => b[0] - a[0]).map((x) => x[1]);
    const rowH = Math.min(150, (H * 0.86 - top) / Math.max(1, items.length));
    const settle = ease(clamp((s - 0.9) / 0.5));
    items.forEach((it, i) => {
      const rank = order.indexOf(i);
      const y = top + (i + (rank - i) * settle) * rowH;
      const a = rise(s, 0.1 + i * 0.06);
      const w = (W - 2 * M - 150) * (vals[i] / max) * grow;
      const lead = rank === 0;
      text(plain(it.label || it.number), M, y + 30, 32, F.bold, ink, a, "left", W - 2 * M);
      c.save();
      c.globalAlpha = a;
      const g = c.createLinearGradient(M, 0, M + Math.max(1, w), 0);
      g.addColorStop(0, lead ? accent : mix(accent, bg, 0.45));
      g.addColorStop(1, lead ? accent2 : mix(accent, bg, 0.25));
      c.fillStyle = g;
      c.beginPath();
      c.roundRect(M, y + 48, Math.max(8, w), rowH * 0.36, rowH * 0.18);
      c.fill();
      c.restore();
      text(countUp(it.number || String(vals[i]), grow), M + Math.max(8, w) + 18, y + 48 + rowH * 0.27, 34, F.black, lead ? accentInk : soft, a, "left", 160);
    });
  }

  /** A 10x10 waffle that fills to the percentage while the number counts up */
  function waffle(l: Line, s: number) {
    const pct = Math.max(0, Math.min(100, numberOf(l.number || l.items[0]?.number || "50")));
    const k = ease(clamp((s - 0.3) / 1.0));
    const lit = Math.round(pct * k);
    const cell = 46, gap = 10, size = 10 * cell + 9 * gap, x0 = (W - size) / 2, y0 = H * 0.36;
    if (l.kicker) text(plain(l.kicker), W / 2, 170, 30, F.medium, soft, rise(s, 0), "center", W - 2 * M);
    text(countUp(l.number || `${pct}%`, k), W / 2, 300, 150, F.black, accentInk, rise(s, 0.05), "center", W - 2 * M);
    for (let i = 0; i < 100; i++) {
      const r0 = Math.floor(i / 10), col = i % 10;
      const order = (9 - r0) * 10 + col;
      const on = order < lit;
      const a = rise(s, 0.1 + (r0 + col) * 0.015);
      c.fillStyle = on ? rgba(order === lit - 1 ? accent2 : accent, a) : rgba(ink, 0.08 * a);
      c.beginPath();
      c.roundRect(x0 + col * (cell + gap), y0 + r0 * (cell + gap), cell, cell, 10);
      c.fill();
    }
    const label = plain(l.label || mainOf(l));
    const L = lay(label, 52, F.bold, W - 2 * M, 2, "center");
    drawLaid(L, M, y0 + size + 50, W - 2 * M, ink, rise(s, 0.6));
  }

  /** Two or three overlapping circles, each labelled, the shared idea in the middle */
  function venn(l: Line, s: number) {
    const items = l.items.slice(0, 3);
    const n = Math.max(2, items.length);
    const cx = W / 2, cy = H * 0.5, rad = n === 2 ? 190 : 170;
    const cols = [accent, accent2, mix(accent, accent2, 0.5)];
    const centres = n === 2 ? [[cx - 120, cy], [cx + 120, cy]] : [[cx, cy - 115], [cx - 125, cy + 85], [cx + 125, cy + 85]];
    if (l.kicker) text(plain(l.kicker), W / 2, 190, 30, F.medium, soft, rise(s, 0), "center", W - 2 * M);
    centres.forEach(([x, y], i) => {
      const k = easeBack(clamp((s - 0.15 - i * 0.2) / 0.45));
      if (k <= 0) return;
      c.save();
      c.globalAlpha = clamp(k) * (dark ? 0.32 : 0.28);
      c.fillStyle = cols[i];
      c.beginPath();
      c.arc(x, y, rad * k, 0, Math.PI * 2);
      c.fill();
      c.globalAlpha = clamp(k);
      c.strokeStyle = cols[i];
      c.lineWidth = 3;
      c.stroke();
      c.restore();
      const lab = plain(items[i]?.label ?? "");
      const lx = n === 2 ? x + (i ? 70 : -70) : x + (x - cx) * 0.55;
      const ly = n === 2 ? y : y + (y - cy) * 0.6;
      if (lab) text(lab, lx, ly + 12, 34, F.bold, ink, clamp(k), "center", rad);
    });
    const mid = plain(mainOf(l));
    const ka = rise(s, 0.75);
    c.save();
    c.font = font(F.black, 40);
    const tw = Math.min(W - 2 * M, c.measureText(mid).width + 50);
    c.restore();
    c.save();
    c.globalAlpha = ka;
    c.fillStyle = surface;
    c.beginPath();
    c.roundRect(cx - tw / 2, cy - 38 + (n === 2 ? 0 : 10), tw, 76, 38);
    c.fill();
    c.restore();
    text(mid, cx, cy + 14 + (n === 2 ? 0 : 10), 40, F.black, dark ? "#111111" : ink, ka, "center", tw - 30);
    if (l.sub) text(l.sub, W / 2, H * 0.84, 40, F.medium, soft, rise(s, 0.9), "center", W - 2 * M);
  }

  /** A top-to-bottom flowchart: boxes drop in and arrows draw between them */
  function flow(l: Line, s: number) {
    const top = header(l, s);
    const items = l.items.slice(0, 5);
    const n = items.length;
    const avail = H * 0.9 - top, gap = 46;
    const boxH = Math.min(110, (avail - gap * (n - 1)) / Math.max(1, n));
    items.forEach((it, i) => {
      const y = top + i * (boxH + gap);
      const t0 = 0.25 + i * 0.32 * tempo;
      const k = easeBack(clamp((s - t0) / 0.35));
      if (i > 0) {
        const ak = ease(clamp((s - t0 + 0.12) / 0.2));
        c.strokeStyle = rgba(accent, ak);
        c.lineWidth = 4;
        c.beginPath();
        c.moveTo(W / 2, y - gap + 4);
        c.lineTo(W / 2, y - gap + 4 + (gap - 12) * ak);
        c.stroke();
        if (ak > 0.95) {
          c.fillStyle = accent;
          c.beginPath();
          c.moveTo(W / 2 - 10, y - 14);
          c.lineTo(W / 2 + 10, y - 14);
          c.lineTo(W / 2, y - 2);
          c.fill();
        }
      }
      if (k <= 0) return;
      const last = i === n - 1;
      c.save();
      c.translate(W / 2, y + boxH / 2);
      c.scale(0.9 + 0.1 * k, 0.9 + 0.1 * k);
      c.translate(-W / 2, -(y + boxH / 2));
      if (last) {
        c.globalAlpha = clamp(k);
        c.fillStyle = accent;
        c.beginPath();
        c.roundRect(M, y, W - 2 * M, boxH, 24);
        c.fill();
      } else card(M, y, W - 2 * M, boxH, 24, clamp(k));
      c.restore();
      const sz = Math.min(boxH * 0.5, 54);
      tile(M + 22, y + (boxH - sz) / 2, sz, it.icon, clamp(k));
      text(plain(it.label), M + 44 + sz, y + boxH / 2 + 12, 36, F.bold, last ? onAccent : ink, clamp(k), "left", W - 2 * M - sz - 80);
    });
  }

  /* ---------- phone and product UI ---------- */

  /** A phone frame; returns the screen box */
  function phone(cx: number, top: number, w: number, h: number, a: number) {
    c.save();
    c.globalAlpha = a;
    c.shadowColor = "rgba(0,0,0,.45)";
    c.shadowBlur = 50;
    c.shadowOffsetY = 24;
    c.fillStyle = "#0c0d10";
    c.beginPath();
    c.roundRect(cx - w / 2, top, w, h, 64);
    c.fill();
    c.shadowColor = "transparent";
    c.fillStyle = dark ? "#16181d" : "#f4f5f7";
    c.beginPath();
    c.roundRect(cx - w / 2 + 14, top + 14, w - 28, h - 28, 52);
    c.fill();
    c.fillStyle = "#0c0d10";
    c.beginPath();
    c.roundRect(cx - 60, top + 30, 120, 34, 17);
    c.fill();
    c.restore();
    return { x: cx - w / 2 + 14, y: top + 14, w: w - 28, h: h - 28 };
  }
  const screenInk = dark ? "#f2f3f5" : "#111316";
  // Text on an accent-filled shape: dark on pale accents, white on deep ones
  const onAccent = lum(accent) > 0.55 ? "#111316" : "#ffffff";
  const screenSoft = dark ? "rgba(242,243,245,.55)" : "rgba(17,19,22,.55)";

  /** Chat bubbles arriving on a phone, typing dots before each */
  function phoneChat(l: Line, s: number) {
    const msgs = l.items.map((x) => plain(x.label)).filter(Boolean).slice(0, 5);
    if (!msgs.length) msgs.push(plain(mainOf(l)));
    const a = rise(s, 0);
    const pw = 540, ph = 980, top = H * 0.5 - ph / 2 + 40;
    if (l.kicker || l.main) text(plain(l.main || l.kicker), W / 2, top - 40, 44, F.black, ink, rise(s, 0), "center", W - 2 * M);
    const sc = phone(W / 2, top + (1 - a) * 60, pw, ph, a);
    c.save();
    c.beginPath();
    c.roundRect(sc.x, sc.y, sc.w, sc.h, 52);
    c.clip();
    c.fillStyle = dark ? "rgba(255,255,255,.06)" : "rgba(0,0,0,.04)";
    c.fillRect(sc.x, sc.y, sc.w, 120);
    c.fillStyle = accent;
    c.beginPath();
    c.arc(sc.x + 60, sc.y + 86, 22, 0, Math.PI * 2);
    c.fill();
    c.font = font(F.bold, 24);
    c.fillStyle = screenInk;
    c.fillText(plain(l.kicker) || "Chat", sc.x + 96, sc.y + 94, sc.w - 120);
    let y = sc.y + 150;
    const per = 0.55 * tempo;
    msgs.forEach((m, i) => {
      const t0 = 0.3 + i * per;
      if (s < t0) return;
      const mine = i % 2 === 1;
      c.font = font(F.medium, 32);
      const maxW = sc.w * 0.76;
      // wrap
      const words = m.split(/\s+/);
      const rows: string[] = [];
      let row = "";
      for (const w of words) {
        const t = row ? `${row} ${w}` : w;
        if (c.measureText(t).width > maxW - 40 && row) {
          rows.push(row);
          row = w;
        } else row = t;
      }
      if (row) rows.push(row);
      const bw = Math.min(maxW, Math.max(...rows.map((r) => c.measureText(r).width)) + 40);
      const bh = rows.length * 40 + 30;
      const typing = s < t0 + 0.28;
      const k = ease(clamp((s - t0 - 0.28) / 0.2));
      const bx = mine ? sc.x + sc.w - 24 - (typing ? 90 : bw) : sc.x + 24;
      c.fillStyle = mine ? accent : dark ? "#2a2d34" : "#ffffff";
      c.beginPath();
      c.roundRect(bx, y, typing ? 90 : bw, typing ? 52 : bh, 24);
      c.fill();
      if (typing) {
        for (let d = 0; d < 3; d++) {
          c.fillStyle = mine ? rgba(onAccent, 0.6 + 0.4 * Math.sin(s * 10 - d)) : screenSoft;
          c.beginPath();
          c.arc(bx + 26 + d * 19, y + 26, 6, 0, Math.PI * 2);
          c.fill();
        }
        y += 52 + 18;
        return;
      }
      c.globalAlpha = k;
      c.fillStyle = mine ? onAccent : screenInk;
      rows.forEach((r, j) => c.fillText(r, bx + 20, y + 46 + j * 40));
      c.globalAlpha = 1;
      y += bh + 18;
    });
    c.restore();
  }

  /** Notifications slide onto a lock screen, stacking up */
  function notifications(l: Line, s: number) {
    const items = l.items.slice(0, 4);
    if (!items.length) items.push({ icon: l.icon || "bell", label: plain(mainOf(l)), sub: l.sub, number: "" });
    const a = rise(s, 0);
    const pw = 540, ph = 980, top = H * 0.5 - ph / 2 + 40;
    if (l.main) text(plain(l.main), W / 2, top - 40, 44, F.black, ink, a, "center", W - 2 * M);
    const sc = phone(W / 2, top + (1 - a) * 60, pw, ph, a);
    c.save();
    c.beginPath();
    c.roundRect(sc.x, sc.y, sc.w, sc.h, 52);
    c.clip();
    const g = c.createLinearGradient(0, sc.y, 0, sc.y + sc.h);
    g.addColorStop(0, mix(accent, "#000000", 0.55));
    g.addColorStop(1, mix(accent2, "#000000", 0.7));
    c.fillStyle = g;
    c.fillRect(sc.x, sc.y, sc.w, sc.h);
    c.fillStyle = "#ffffff";
    c.textAlign = "center";
    c.font = font(F.medium, 24);
    c.fillText(plain(l.kicker) || "Monday, 9 June", W / 2, sc.y + 120);
    c.font = font(F.black, 104);
    c.fillText("9:41", W / 2, sc.y + 230);
    c.textAlign = "left";
    items.forEach((it, i) => {
      const t0 = 0.35 + i * 0.45 * tempo;
      const k = ease(clamp((s - t0) / 0.3));
      if (k <= 0) return;
      const ny = sc.y + 290 + i * 140 + (1 - k) * -80;
      c.globalAlpha = k;
      c.fillStyle = "rgba(255,255,255,.88)";
      c.beginPath();
      c.roundRect(sc.x + 20, ny, sc.w - 40, 124, 26);
      c.fill();
      c.fillStyle = mix(accent, "#000000", 0.1);
      c.beginPath();
      c.roundRect(sc.x + 38, ny + 28, 66, 66, 16);
      c.fill();
      drawIcon(c, it.icon || "bell", sc.x + 52, ny + 42, 38, "#ffffff");
      c.fillStyle = "#111316";
      c.font = font(F.bold, 30);
      c.fillText(plain(it.label), sc.x + 122, ny + 56, sc.w - 170);
      c.fillStyle = "rgba(17,19,22,.6)";
      c.font = font(F.medium, 26);
      c.fillText(plain(it.sub || it.number), sc.x + 122, ny + 94, sc.w - 170);
      c.globalAlpha = 1;
    });
    c.restore();
  }

  /** A search bar types the question, then results tick in */
  function search(l: Line, s: number) {
    const q = plain(l.kicker || mainOf(l));
    const results = l.items.slice(0, 4);
    const cps = 18 / tempo;
    const n = Math.min(q.length, Math.floor(Math.max(0, s - 0.2) * cps));
    const done = 0.2 + q.length / cps;
    const top = H * 0.3;
    if (l.kicker && l.main) {
      const L = lay(mainOf(l), 76, F.black, W - 2 * M, 2);
      drawLaid(L, M, top - L.height - 50, W - 2 * M, ink, rise(s, 0));
    }
    const a = rise(s, 0.05);
    c.save();
    c.globalAlpha = a;
    c.shadowColor = "rgba(0,0,0,.3)";
    c.shadowBlur = 30;
    c.shadowOffsetY = 12;
    c.fillStyle = dark ? "#1c1f25" : "#ffffff";
    c.beginPath();
    c.roundRect(M, top, W - 2 * M, 96, 48);
    c.fill();
    c.restore();
    drawIcon(c, "search", M + 30, top + 28, 40, rgba(soft, a));
    text(q.slice(0, n), M + 92, top + 60, 34, F.medium, ink, a, "left", W - 2 * M - 120);
    if (s < done || Math.floor(s * 2.4) % 2 === 0) {
      c.font = font(F.medium, 34);
      c.fillStyle = accent;
      c.fillRect(M + 96 + c.measureText(q.slice(0, n)).width, top + 28, 3, 42);
    }
    results.forEach((it, i) => {
      const k = rise(s - done, 0.15 + i * 0.12);
      if (k <= 0) return;
      const y = top + 140 + i * 130;
      card(M, y + (1 - k) * 30, W - 2 * M, 110, 26, k);
      tile(M + 22, y + 22 + (1 - k) * 30, 66, it.icon, k);
      text(plain(it.label), M + 110, y + 50 + (1 - k) * 30, 32, F.bold, ink, k, "left", W - 2 * M - 220);
      if (it.sub || it.number) text(plain(it.sub || it.number), M + 110, y + 88 + (1 - k) * 30, 26, F.medium, soft, k, "left", W - 2 * M - 220);
      const ck = easeBack(clamp((s - done - 0.35 - i * 0.12) / 0.3));
      if (ck > 0) {
        c.fillStyle = rgba(accent, clamp(ck));
        c.beginPath();
        c.arc(W - M - 50, y + 55 + (1 - k) * 30, 22 * ck, 0, Math.PI * 2);
        c.fill();
        drawIcon(c, "check", W - M - 64, y + 41 + (1 - k) * 30, 28, rgba(onAccent, clamp(ck)));
      }
    });
  }

  /* ---------- particles and shapes ---------- */

  const rnd = (i: number, salt: number) => {
    const x = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453;
    return x - Math.floor(x);
  };

  /** A number or word lands with a burst of confetti and sparks */
  function burst(l: Line, s: number) {
    const big = l.number || keyWordOf(mainOf(l));
    const cx = W / 2, cy = H * 0.45;
    const k = easeBack(clamp((s - 0.15) / 0.4));
    const boom = clamp((s - 0.3) / 1.6);
    const cols = [accent, accent2, LIME, GREEN, ink];
    for (let i = 0; i < 90; i++) {
      if (boom <= 0) break;
      const ang = rnd(i, 1) * Math.PI * 2, sp = 300 + rnd(i, 2) * 520;
      const d = sp * (1 - (1 - boom) ** 3);
      const x = cx + Math.cos(ang) * d, y = cy + Math.sin(ang) * d + 260 * boom * boom;
      const sz = 6 + rnd(i, 3) * 12;
      c.save();
      c.globalAlpha = clamp(1.25 - boom);
      c.translate(x, y);
      c.rotate(rnd(i, 4) * 6 + s * (rnd(i, 5) * 8 - 4));
      c.fillStyle = cols[i % cols.length];
      if (i % 3 === 0) {
        c.beginPath();
        c.arc(0, 0, sz / 2, 0, Math.PI * 2);
        c.fill();
      } else c.fillRect(-sz / 2, -sz / 4, sz, sz / 2);
      c.restore();
    }
    glow(cx, cy, 300, accent, 0.35 * clamp(k));
    if (k > 0) {
      c.save();
      c.translate(cx, cy);
      c.scale(k, k);
      const size = fit(countUp(big, 1), F.black, 210, W - 2 * M);
      text(countUp(big, ease(clamp((s - 0.15) / 1.0))), 0, size * 0.36, size, F.black, accentInk, 1, "center", W - 2 * M);
      c.restore();
    }
    const label = plain(l.number ? l.label || mainOf(l) : l.sub);
    if (label) {
      const L = lay(label, 52, F.bold, W - 2 * M, 2, "center");
      drawLaid(L, M, cy + 170, W - 2 * M, ink, rise(s, 0.5));
    }
    if (l.kicker) text(plain(l.kicker), W / 2, cy - 200, 32, F.medium, soft, rise(s, 0), "center", W - 2 * M);
  }

  /** Drifting particles gather into a ring around the idea */
  function swarm(l: Line, s: number) {
    const cx = W / 2, cy = H * 0.46;
    const g = ease(clamp((s - 0.1) / 1.3));
    for (let i = 0; i < 140; i++) {
      const sx = rnd(i, 7) * W, sy = rnd(i, 8) * H;
      const ang = (i / 140) * Math.PI * 2 + s * 0.35;
      const rr = 250 + Math.sin(i * 3.1 + s * 2) * 14;
      const tx = cx + Math.cos(ang) * rr, ty = cy + Math.sin(ang) * rr;
      const x = sx + (tx - sx) * g + Math.sin(s * 1.3 + i) * 6 * (1 - g);
      const y = sy + (ty - sy) * g + Math.cos(s * 1.1 + i) * 6 * (1 - g);
      c.fillStyle = rgba(i % 5 === 0 ? accent2 : accent, 0.35 + 0.5 * rnd(i, 9));
      c.beginPath();
      c.arc(x, y, 2 + rnd(i, 10) * 4, 0, Math.PI * 2);
      c.fill();
    }
    glow(cx, cy, 240, accent, 0.25 * g);
    const L = lay(mainOf(l), 84, F.black, 400, 3, "center");
    const a = rise(s, 0.5);
    drawLaid(L, cx - 200, cy - L.height / 2 + (1 - a) * 20, 400, ink, a);
    if (l.kicker) text(plain(l.kicker), cx, cy - 300, 30, F.medium, soft, rise(s, 0.2), "center", W - 2 * M);
    if (l.sub) text(l.sub, cx, cy + 340, 40, F.medium, soft, rise(s, 0.8), "center", W - 2 * M);
  }

  /** Bold geometric shapes tumble in behind a statement, Bauhaus style */
  function shapes(l: Line, s: number) {
    const cols = [accent, accent2, mix(accent, accent2, 0.5), ink];
    const defs: [string, number, number, number][] = [["circle", 0.24, 0.24, 150], ["square", 0.78, 0.2, 130], ["tri", 0.2, 0.76, 150], ["half", 0.8, 0.74, 170], ["ring", 0.55, 0.12, 70], ["bar", 0.5, 0.88, 120]];
    defs.forEach(([kind, fx, fy, sz], i) => {
      const k = easeBack(clamp((s - i * 0.09) / 0.5));
      if (k <= 0) return;
      const x = fx * W, y = fy * H + (1 - clamp(k)) * 120;
      c.save();
      c.translate(x, y);
      c.rotate((1 - clamp(k)) * 1.2 + Math.sin(s * 0.8 + i) * 0.08);
      c.scale(k, k);
      c.globalAlpha = 0.9;
      c.fillStyle = cols[i % cols.length];
      c.strokeStyle = cols[i % cols.length];
      c.beginPath();
      if (kind === "circle") c.arc(0, 0, sz / 2, 0, Math.PI * 2);
      else if (kind === "square") c.rect(-sz / 2, -sz / 2, sz, sz);
      else if (kind === "tri") {
        c.moveTo(0, -sz / 2);
        c.lineTo(sz / 2, sz / 2);
        c.lineTo(-sz / 2, sz / 2);
        c.closePath();
      } else if (kind === "half") c.arc(0, 0, sz / 2, Math.PI, 0);
      else if (kind === "bar") c.roundRect(-sz, -14, sz * 2, 28, 14);
      if (kind === "ring") {
        c.lineWidth = 14;
        c.arc(0, 0, sz / 2, 0, Math.PI * 2);
        c.stroke();
      } else c.fill();
      c.restore();
    });
    const L = lay(mainOf(l), 100, F.black, W - 2 * M, 4, "center");
    const a = rise(s, 0.45);
    const cy = H * 0.48 - L.height / 2;
    c.save();
    c.globalAlpha = 0.9 * a;
    c.fillStyle = bg;
    c.beginPath();
    c.roundRect(M - 10, cy - 30, W - 2 * M + 20, L.height + 60, 30);
    c.fill();
    c.restore();
    drawLaid(L, M, cy + (1 - a) * 24, W - 2 * M, ink, a);
    if (l.sub) text(l.sub, W / 2, cy + L.height + 90, 40, F.medium, soft, rise(s, 0.7), "center", W - 2 * M);
  }

  /* ---------- characters (batch 3): an original round mascot in the video's colours ---------- */

  type Mood = "happy" | "think" | "wow";
  /** The mascot, feet at (x, y). talk: mouth moves; point: -1 left, 1 right, 0 none */
  function mascot(x: number, y: number, size: number, body: string, mood: Mood, t: number, talk: boolean, point: number, a: number) {
    if (a <= 0) return;
    const bob = Math.sin(t * 3) * size * 0.015;
    const w = size * 0.8, h = size * 0.86;
    const top = y - h - size * 0.1 + bob;
    c.save();
    c.globalAlpha = a;
    // shadow
    c.fillStyle = "rgba(0,0,0,.25)";
    c.beginPath();
    c.ellipse(x, y + 4, w * 0.42, size * 0.05, 0, 0, Math.PI * 2);
    c.fill();
    // legs
    c.fillStyle = mix(body, "#000000", 0.25);
    c.beginPath();
    c.roundRect(x - w * 0.24, y - size * 0.16, w * 0.14, size * 0.17, size * 0.05);
    c.roundRect(x + w * 0.1, y - size * 0.16, w * 0.14, size * 0.17, size * 0.05);
    c.fill();
    // arms
    c.strokeStyle = mix(body, "#000000", 0.18);
    c.lineWidth = size * 0.06;
    c.lineCap = "round";
    const shoulderY = top + h * 0.55;
    const arm = (side: number) => {
      const sx = x + side * w * 0.47;
      let ex: number, ey: number;
      if (point === side) {
        ex = sx + side * size * 0.32;
        ey = shoulderY - size * 0.2 + Math.sin(t * 4) * size * 0.02;
      } else if (mood === "think" && side === 1) {
        ex = x + w * 0.12;
        ey = top + h * 0.62;
      } else if (mood === "wow") {
        ex = sx + side * size * 0.2;
        ey = shoulderY - size * 0.32;
      } else {
        const wave = mood === "happy" && side === -1 && point === 0 ? Math.sin(t * 6) * 0.25 : 0;
        ex = sx + side * size * 0.16;
        ey = shoulderY + size * (0.2 - wave);
      }
      c.beginPath();
      c.moveTo(sx, shoulderY);
      c.quadraticCurveTo((sx + ex) / 2 + side * size * 0.04, (shoulderY + ey) / 2 + size * 0.04, ex, ey);
      c.stroke();
      c.fillStyle = mix(body, "#ffffff", 0.2);
      c.beginPath();
      c.arc(ex, ey, size * 0.055, 0, Math.PI * 2);
      c.fill();
    };
    arm(-1);
    // body
    const g = c.createLinearGradient(x - w / 2, top, x + w / 2, top + h);
    g.addColorStop(0, mix(body, "#ffffff", 0.22));
    g.addColorStop(1, mix(body, "#000000", 0.12));
    c.fillStyle = g;
    c.beginPath();
    c.roundRect(x - w / 2, top, w, h, [w * 0.5, w * 0.5, w * 0.32, w * 0.32]);
    c.fill();
    arm(1);
    // face
    const eyeY = top + h * 0.38, eyeDx = w * 0.17, eyeR = size * (mood === "wow" ? 0.085 : 0.07);
    const blink = (t % 3.2) > 3.05 ? 0.15 : 1;
    for (const side of [-1, 1]) {
      c.fillStyle = "#ffffff";
      c.beginPath();
      c.ellipse(x + side * eyeDx, eyeY, eyeR, eyeR * blink, 0, 0, Math.PI * 2);
      c.fill();
      if (blink > 0.5) {
        const look = mood === "think" ? [-0.35, -0.45] : point ? [point * 0.35, 0] : [0, 0.1];
        c.fillStyle = "#15161a";
        c.beginPath();
        c.arc(x + side * eyeDx + look[0] * eyeR, eyeY + look[1] * eyeR, eyeR * 0.5, 0, Math.PI * 2);
        c.fill();
      }
    }
    // cheeks
    c.fillStyle = "rgba(255,120,120,.35)";
    for (const side of [-1, 1]) {
      c.beginPath();
      c.ellipse(x + side * w * 0.3, eyeY + size * 0.12, size * 0.05, size * 0.03, 0, 0, Math.PI * 2);
      c.fill();
    }
    // mouth
    const my = top + h * 0.62;
    c.fillStyle = "#3a1d1d";
    c.strokeStyle = "#3a1d1d";
    c.lineWidth = size * 0.022;
    if (talk) {
      const o = 0.3 + 0.7 * Math.abs(Math.sin(t * 11)) * (0.6 + 0.4 * Math.sin(t * 3.7));
      c.beginPath();
      c.ellipse(x, my, size * 0.08, size * 0.06 * o + 2, 0, 0, Math.PI * 2);
      c.fill();
    } else if (mood === "wow") {
      c.beginPath();
      c.ellipse(x, my + size * 0.02, size * 0.05, size * 0.065, 0, 0, Math.PI * 2);
      c.fill();
    } else if (mood === "think") {
      c.beginPath();
      c.moveTo(x - size * 0.06, my);
      c.lineTo(x + size * 0.05, my - size * 0.01);
      c.stroke();
    } else {
      c.beginPath();
      c.arc(x, my - size * 0.04, size * 0.09, 0.15 * Math.PI, 0.85 * Math.PI);
      c.stroke();
    }
    c.restore();
    if (mood === "think") {
      for (let i = 0; i < 3; i++) {
        const k = clamp(((t * 1.2 + i * 0.33) % 1));
        text("?", x + w * 0.55 + i * size * 0.12, top - size * 0.05 - k * size * 0.3, size * (0.14 + i * 0.03), F.black, accent2, a * (1 - k), "center", 100);
      }
    }
    if (mood === "wow") {
      for (let i = 0; i < 4; i++) {
        const ang = -Math.PI / 2 + (i - 1.5) * 0.45;
        const k = 0.6 + 0.4 * Math.sin(t * 8 + i);
        c.strokeStyle = rgba(accent2, a * k);
        c.lineWidth = 6;
        c.beginPath();
        c.moveTo(x + Math.cos(ang) * size * 0.6, top + h * 0.3 + Math.sin(ang) * size * 0.6);
        c.lineTo(x + Math.cos(ang) * size * 0.72, top + h * 0.3 + Math.sin(ang) * size * 0.72);
        c.stroke();
      }
    }
  }
  const moodOf = (l: Line): Mood => (/\?/.test(l.say + l.main) ? "think" : /\d/.test(l.number) ? "wow" : "happy");

  /** A speech bubble with the line in it; tail towards (tx, ty) */
  function bubble(x: number, y: number, w: number, str: string, size: number, tx: number, ty: number, a: number, fill = surface, color = dark ? "#111316" : ink) {
    if (a <= 0) return 0;
    // plain text: an accent-coloured word could vanish on the bubble's own colour
    const L = lay(plain(str), size, F.black, w - 60, 4, "center");
    const h = L.height + 54;
    c.save();
    c.globalAlpha = a;
    c.translate(tx, ty);
    c.scale(0.7 + 0.3 * a, 0.7 + 0.3 * a);
    c.translate(-tx, -ty);
    c.shadowColor = "rgba(0,0,0,.3)";
    c.shadowBlur = 24;
    c.shadowOffsetY = 10;
    c.fillStyle = fill;
    c.beginPath();
    c.roundRect(x, y, w, h, 36);
    c.fill();
    // a short tail leaning towards the speaker
    const bx = Math.max(x + 60, Math.min(x + w - 60, tx));
    const down = ty > y + h;
    const by = down ? y + h - 2 : y + 2;
    const tipX = bx + Math.max(-50, Math.min(50, tx - bx)), tipY = by + (down ? 56 : -56);
    c.beginPath();
    c.moveTo(bx - 24, by);
    c.lineTo(tipX, tipY);
    c.lineTo(bx + 24, by);
    c.fill();
    c.restore();
    drawLaid(L, x + 30, y + 27, w - 60, color, a);
    return h;
  }

  /** The mascot says the line in a speech bubble */
  function character(l: Line, s: number) {
    const mood = moodOf(l);
    const k = easeBack(clamp(s / 0.45));
    const cx = W * 0.34, feet = H * 0.86;
    if (l.kicker) text(plain(l.kicker), M, 140, 30, F.medium, soft, rise(s, 0), "left", W - 2 * M);
    const said = l.number ? `${l.number}${l.label ? ` ${l.label}` : ""}` : mainOf(l);
    const bh = bubble(M, 190, W - 2 * M, said, l.number ? 84 : 66, cx + 120, feet - 470, rise(s, 0.25));
    mascot(cx, feet + (1 - clamp(k)) * 200, 400, accent, mood, s, s < 2.2, 0, clamp(k));
    if (l.sub) text(l.sub, W * 0.72, feet - 40, 36, F.medium, soft, rise(s, 0.7), "center", W * 0.5);
    void bh;
  }

  /** The mascot points at a board while its points tick in */
  function characterBoard(l: Line, s: number) {
    const items = l.items.slice(0, 4);
    const top = header(l, s);
    const bw = W - 2 * M, rowH = 96, bh = items.length * rowH + 50;
    const a = rise(s, 0.1);
    card(M, top + (1 - a) * 30, bw, bh, 30, a);
    items.forEach((it, i) => {
      const k = rise(s, 0.4 + i * 0.35);
      const y = top + 25 + i * rowH + (1 - a) * 30;
      const ck = easeBack(clamp((s - 0.55 - i * 0.35) / 0.3));
      c.fillStyle = rgba(accent, clamp(ck));
      c.beginPath();
      c.arc(M + 56, y + rowH / 2, 24 * ck, 0, Math.PI * 2);
      c.fill();
      if (ck > 0.5) drawIcon(c, "check", M + 41, y + rowH / 2 - 15, 30, onAccent);
      text(plain(it.label), M + 104, y + rowH / 2 + 12, 36, F.bold, ink, k, "left", bw - 140);
    });
    const feet = Math.min(H * 0.97, top + bh + 430);
    const ka = easeBack(clamp((s - 0.2) / 0.45));
    mascot(W * 0.62, feet + (1 - clamp(ka)) * 160, 330, accent, "happy", s, s < 2.4, -1, clamp(ka));
  }

  /** Two mascots: one asks, the other answers */
  function characterDuo(l: Line, s: number) {
    const q = plain(l.kicker || l.items[0]?.label || "So what's the trick?");
    const ans = mainOf(l);
    const feet = H * 0.86;
    const k1 = easeBack(clamp(s / 0.4)), k2 = easeBack(clamp((s - 0.2) / 0.4));
    const asking = s < 1.3;
    bubble(M, 150, W * 0.62, q, 50, W * 0.27, feet - 360, rise(s, 0.2), dark ? "#2a2d34" : "#ffffff", dark ? "#f2f3f5" : ink);
    bubble(W * 0.3, 500, W * 0.7 - M, ans, 58, W * 0.74, feet - 330, rise(s, 1.3), accent, onAccent);
    mascot(W * 0.27, feet + (1 - clamp(k1)) * 200, 300, accent2, asking ? "think" : "happy", s, asking, 0, clamp(k1));
    mascot(W * 0.74, feet + (1 - clamp(k2)) * 200, 320, accent, s > 1.3 ? "happy" : "wow", s + 0.7, !asking && s < 3.2, 0, clamp(k2));
    if (l.sub) text(l.sub, W / 2, H * 0.95, 32, F.medium, soft, rise(s, 1.8), "center", W - 2 * M);
  }

  /* ---------- photos: the line's AI picture in new frames ---------- */

  /** Draws an image to cover a box, with a slow zoom */
  function cover(img: ImageBitmap, x: number, y: number, w: number, h: number, z: number, fx = 0.5, fy = 0.5) {
    const ir = img.width / img.height, br = w / h;
    let sw = img.width, sh = img.height;
    if (ir > br) sw = img.height * br;
    else sh = img.width / br;
    sw /= z;
    sh /= z;
    c.drawImage(img, (img.width - sw) * fx, (img.height - sh) * fy, sw, sh, x, y, w, h);
  }

  /** The key word, huge, cut out of the photo; the rest of the line below */
  function photoMask(l: Line, s: number) {
    const img = l.image!;
    const word = plain(keyWordOf(mainOf(l))).toUpperCase();
    const size = Math.min(300, fit(word, F.black, 300, W - 2 * M + 20));
    const cy = H * 0.42;
    const a = rise(s, 0);
    c.save();
    c.font = font(F.black, size);
    c.letterSpacing = "0px";
    const tw = c.measureText(word).width;
    const x0 = (W - tw) / 2, top = cy - size * 0.75;
    // the photo, panned slowly, shows only through the letters
    const pat = c.createPattern(img, "no-repeat")!;
    const z = Math.max(tw / img.width, (size * 1.1) / img.height) * (1.15 + 0.08 * clamp(s / 4));
    const pan = (img.width * z - tw) * (0.3 + 0.4 * clamp(s / 4));
    pat.setTransform(new DOMMatrix([z, 0, 0, z, x0 - pan, top - (img.height * z - size * 1.1) / 2]));
    c.globalAlpha = a;
    c.fillStyle = pat;
    c.translate(W / 2, cy);
    c.scale(0.85 + 0.15 * a, 0.85 + 0.15 * a);
    c.translate(-W / 2, -cy);
    c.fillText(word, x0, cy + size * 0.32);
    c.lineWidth = 3;
    c.strokeStyle = rgba(accent, a);
    c.strokeText(word, x0, cy + size * 0.32);
    c.restore();
    const rest = plain(mainOf(l).replace(/\*[^*]+\*/, "")).trim();
    if (l.kicker) text(plain(l.kicker), W / 2, cy - size * 0.75 - 30, 32, F.medium, soft, rise(s, 0.1), "center", W - 2 * M);
    if (rest) {
      const L = lay(rest, 64, F.bold, W - 2 * M, 2, "center");
      drawLaid(L, M, cy + size * 0.55, W - 2 * M, ink, rise(s, 0.45));
    }
    // the full picture, small, as a print below
    const pk = rise(s, 0.8);
    const pw = 300, ph = 220;
    c.save();
    c.globalAlpha = pk;
    c.translate(W / 2, H * 0.8);
    c.rotate(-0.04);
    c.fillStyle = "#ffffff";
    c.shadowColor = "rgba(0,0,0,.35)";
    c.shadowBlur = 24;
    c.fillRect(-pw / 2 - 12, -ph / 2 - 12, pw + 24, ph + 50);
    c.shadowColor = "transparent";
    cover(img, -pw / 2, -ph / 2, pw, ph, 1.05);
    c.restore();
    if (l.sub) text(l.sub, W / 2, H * 0.93, 34, F.medium, soft, rise(s, 1), "center", W - 2 * M);
  }

  /** A diagonal wipe opens the photo across the top; the line sits below on an accent bar */
  function photoSplit(l: Line, s: number) {
    const img = l.image!;
    const k = ease(clamp(s / 0.7));
    const ph = H * 0.56;
    c.save();
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(W * k * 1.4, 0);
    c.lineTo(W * k * 1.4 - 200, ph);
    c.lineTo(0, ph);
    c.closePath();
    c.clip();
    cover(img, 0, 0, W, ph, 1.04 + 0.06 * clamp(s / 4));
    const g = c.createLinearGradient(0, ph * 0.6, 0, ph);
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(1, rgba(bg, 0.85));
    c.fillStyle = g;
    c.fillRect(0, 0, W, ph);
    c.restore();
    const bk = ease(clamp((s - 0.45) / 0.5));
    c.fillStyle = accent;
    c.fillRect(0, ph - 6, W * bk, 12);
    let y = ph + 70;
    if (l.kicker) {
      text(plain(l.kicker), M, y, 30, F.medium, accentInk, rise(s, 0.5), "left", W - 2 * M);
      y += 30;
    }
    const L = lay(mainOf(l), 92, F.black, W - 2 * M, 3);
    const a = rise(s, 0.6);
    drawLaid(L, M, y + (1 - a) * 28, W - 2 * M, ink, a);
    if (l.sub) text(l.sub, M, y + L.height + 70, 38, F.medium, soft, rise(s, 0.9), "left", W - 2 * M);
  }

  /** A film strip of three frames from the photo slides across; the middle frame lands in focus */
  function photoStrip(l: Line, s: number) {
    const img = l.image!;
    const fw = 380, fh = 500, gap = 40, y = H * 0.18;
    const slide = ease(clamp(s / 1.1));
    const offset = (1 - slide) * 700 - s * 12;
    c.save();
    c.fillStyle = "#111214";
    c.fillRect(-60, y - 60, W + 120, fh + 120);
    c.fillStyle = "rgba(255,255,255,.75)";
    for (let i = -2; i < 14; i++) {
      const hx = ((i * 60 + offset * 0.6) % (W + 120)) - 60;
      c.beginPath();
      c.roundRect(hx, y - 44, 30, 22, 5);
      c.roundRect(hx, y + fh + 22, 30, 22, 5);
      c.fill();
    }
    for (let i = -1; i <= 1; i++) {
      const x = W / 2 - fw / 2 + i * (fw + gap) + offset;
      c.save();
      c.beginPath();
      c.rect(x, y, fw, fh);
      c.clip();
      cover(img, x, y, fw, fh, 1.25, 0.5 + i * 0.4, 0.5);
      if (i !== 0) {
        c.fillStyle = "rgba(0,0,0,.45)";
        c.fillRect(x, y, fw, fh);
      }
      c.restore();
    }
    c.restore();
    let ty = y + fh + 150;
    if (l.kicker) {
      text(plain(l.kicker), M, ty, 30, F.medium, soft, rise(s, 0.6), "left", W - 2 * M);
      ty += 30;
    }
    const L = lay(mainOf(l), 84, F.black, W - 2 * M, 3);
    const a = rise(s, 0.7);
    drawLaid(L, M, ty + (1 - a) * 28, W - 2 * M, ink, a);
  }

  /* ---------- music-synced: motion on a steady beat ---------- */

  const BEAT = 0.5;
  /** 1 on each beat, fading quickly after */
  const hit = (s: number) => Math.exp(-((s / (BEAT * tempo)) % 1) * 6);

  /** One word per beat, each a full-screen cut, colours flipping; the whole line on the last beat */
  function beatWords(l: Line, s: number) {
    const words = plain(mainOf(l)).split(/\s+/).filter(Boolean).slice(0, 6);
    const beat = BEAT * tempo;
    const i = Math.floor(s / beat);
    if (i < words.length) {
      const flip = i % 2 === 1;
      c.fillStyle = flip ? accent : bg;
      c.fillRect(-100, -100, W + 200, H + 200);
      const h0 = hit(s);
      const w = words[i].toUpperCase();
      const size = fit(w, F.black, 260, W - 2 * M);
      c.save();
      c.translate(W / 2, H * 0.48);
      c.scale(1 + 0.12 * h0, 1 + 0.12 * h0);
      text(w, 0, size * 0.36, size, F.black, flip ? onAccent : ink, 1, "center", W - 2 * M);
      c.restore();
      text(`${i + 1} / ${words.length}`, W / 2, H * 0.9, 28, F.mono, flip ? onAccent : soft, 1, "center", W);
    } else {
      const L = lay(withKey(mainOf(l)), 96, F.black, W - 2 * M, 4, "center");
      const a = rise(s - words.length * beat, 0);
      drawLaid(L, M, H * 0.46 - L.height / 2, W - 2 * M, ink, a);
      if (l.sub) text(l.sub, W / 2, H * 0.46 + L.height / 2 + 80, 40, F.medium, soft, rise(s - words.length * beat, 0.3), "center", W - 2 * M);
    }
  }

  /** Bars bouncing on the beat under a headline that pulses with it */
  function equalizer(l: Line, s: number) {
    const n = 22, bw = (W - 2 * M) / n, base = H * 0.8;
    const h0 = hit(s);
    for (let i = 0; i < n; i++) {
      const centre = 1 - Math.abs(i - n / 2) / (n / 2);
      const noise = 0.5 + 0.5 * Math.sin(s * 7.3 + i * 1.9) * Math.sin(s * 3.1 + i * 0.7);
      const h = (60 + 340 * centre * (0.35 + 0.65 * h0) * noise) * rise(s, i * 0.01);
      const g = c.createLinearGradient(0, base - h, 0, base);
      g.addColorStop(0, accent2);
      g.addColorStop(1, accent);
      c.fillStyle = g;
      c.beginPath();
      c.roundRect(M + i * bw + 4, base - h, bw - 8, h, (bw - 8) / 2);
      c.fill();
      c.fillStyle = rgba(accent, 0.18);
      c.beginPath();
      c.roundRect(M + i * bw + 4, base + 14, bw - 8, h * 0.35, (bw - 8) / 2);
      c.fill();
    }
    if (l.kicker) text(plain(l.kicker), W / 2, H * 0.22, 30, F.medium, soft, rise(s, 0), "center", W - 2 * M);
    const L = lay(withKey(mainOf(l)), 100, F.black, W - 2 * M, 3, "center");
    const sc = 1 + 0.035 * h0;
    c.save();
    c.translate(W / 2, H * 0.36);
    c.scale(sc, sc);
    c.translate(-W / 2, -H * 0.36);
    drawLaid(L, M, H * 0.36 - L.height / 2, W - 2 * M, ink, rise(s, 0.1));
    c.restore();
    if (l.sub) text(l.sub, W / 2, H * 0.36 + L.height / 2 + 70, 40, F.medium, soft, rise(s, 0.4), "center", W - 2 * M);
  }

  /** Rings ripple out on every beat around a pulsing number or word */
  function pulseRings(l: Line, s: number) {
    const cx = W / 2, cy = H * 0.44;
    const beat = BEAT * tempo;
    for (let j = 0; j < 5; j++) {
      const age = ((s / beat) % 1) + j;
      const rr = 120 + age * 120;
      c.strokeStyle = rgba(j % 2 ? accent2 : accent, Math.max(0, 0.55 - age * 0.11) * rise(s, 0));
      c.lineWidth = 6 - age;
      c.beginPath();
      c.arc(cx, cy, rr, 0, Math.PI * 2);
      c.stroke();
    }
    const h0 = hit(s);
    glow(cx, cy, 260, accent, 0.3 + 0.2 * h0);
    const big = l.number || keyWordOf(mainOf(l));
    const size = fit(big, F.black, 170, 560);
    c.save();
    c.translate(cx, cy);
    c.scale(1 + 0.08 * h0, 1 + 0.08 * h0);
    text(countUp(big, ease(clamp(s / 1.0))), 0, size * 0.36, size, F.black, accentInk, rise(s, 0), "center", 600);
    c.restore();
    const label = plain(l.number ? l.label || mainOf(l) : l.sub || mainOf(l).replace(/\*[^*]+\*/, ""));
    if (label.trim()) {
      const L = lay(label, 52, F.bold, W - 2 * M, 2, "center");
      drawLaid(L, M, H * 0.72, W - 2 * M, ink, rise(s, 0.5));
    }
    if (l.kicker) text(plain(l.kicker), W / 2, H * 0.14, 30, F.medium, soft, rise(s, 0), "center", W - 2 * M);
  }

  /* ---------- ported from video-shotcraft (Apache-2.0, github.com/Vincentwei1021/video-shotcraft), reworked for 9:16 ---------- */

  const easeOut3 = (x: number) => 1 - (1 - x) ** 3;
  let buf: OffscreenCanvas | null = null;
  let maskBuf: OffscreenCanvas | null = null;
  /** Effects drawn over the finished frame at a scene change */
  function transitionOver(local: number, exit: number, t: number) {
    const tr = v.transition ?? 0;
    if (tr === 5) {
      // tear-streak-transitions/GlitchDisplace: the frame tears into uneven strips that jitter sideways, then settle
      const g = local < 0.3 ? 1 - local / 0.3 : exit < 0.18 ? 1 - exit / 0.18 : 0;
      if (g <= 0.02) return;
      const cv = c.canvas as OffscreenCanvas;
      if (!buf || buf.width !== cv.width) buf = new OffscreenCanvas(cv.width, cv.height);
      const b = buf.getContext("2d")!;
      b.clearRect(0, 0, buf.width, buf.height);
      b.drawImage(cv, 0, 0);
      const step = Math.floor(t * 15);
      c.save();
      c.setTransform(1, 0, 0, 1, 0, 0);
      let y = 0, i = 0;
      while (y < cv.height) {
        const h = cv.height * (0.025 + 0.07 * rnd(i, 41 + step));
        const energy = rnd(i, 43) < 0.2 ? 0 : rnd(i, 44) < 0.4 ? 1 : 0.35;
        const off = (rnd(i, 45 + step) * 2 - 1) ** 3 * 105 * g * energy * SCALE;
        if (off !== 0) {
          c.drawImage(buf, 0, y, cv.width, h, off, y, cv.width, h);
          c.fillStyle = rgba(accent, 0.5 * g);
          c.fillRect(0, y, cv.width, 1.5 * SCALE);
        }
        y += h;
        i++;
      }
      c.restore();
    } else if (tr === 9 && local < 0.5) {
      // the lit edges of the parting doors
      const g = (W / 2 + 20) * clamp(local / 0.45) ** 2;
      c.fillStyle = rgba(accent, 0.9 * (1 - clamp(local / 0.5)));
      c.fillRect(W / 2 - g - 3, 0, 4, H);
      c.fillRect(W / 2 + g - 1, 0, 4, H);
    } else if (tr === 11 && local < 0.75) {
      // a wet rim of ink just ahead of the blot
      const rad = H * 1.25 * ease(clamp((local - 0.05) / 0.6));
      c.strokeStyle = rgba(mix(accent, "#000000", 0.5), 0.5 * (1 - clamp(local / 0.75)));
      c.lineWidth = 26;
      c.beginPath();
      for (let a = 0; a <= 64; a++) {
        const ang = (a / 64) * Math.PI * 2;
        const wob = 1 + 0.08 * Math.sin(ang * 5 + local * 9) + 0.05 * Math.sin(ang * 11 - local * 7);
        const x = W * 0.45 + Math.cos(ang) * (rad + 14) * wob, y = H * 0.4 + Math.sin(ang) * (rad + 14) * wob;
        if (a === 0) c.moveTo(x, y);
        else c.lineTo(x, y);
      }
      c.stroke();
    } else if (tr === 12 && local < 0.55) {
      const x = -W * 0.6 + ease(clamp(local / 0.5)) * W * 2.2;
      c.save();
      c.beginPath();
      c.moveTo(x, 0);
      c.lineTo(x + 260, 0);
      c.lineTo(x + 260 - W * 0.6, H);
      c.lineTo(x - W * 0.6, H);
      c.clip();
      const g = c.createLinearGradient(x - W * 0.3, 0, x + 260 - W * 0.3, 0);
      g.addColorStop(0, accent);
      g.addColorStop(0.5, accent2);
      g.addColorStop(1, rgba(accent2, 0));
      c.fillStyle = g;
      c.fillRect(-W, 0, W * 3, H);
      c.restore();
    } else if (tr === 13 && local < 0.6) {
      const k = clamp(local / 0.6);
      c.fillStyle = `rgba(255,255,255,${(1 - k) ** 4 * 0.95})`;
      c.fillRect(-50, -50, W + 100, H + 100);
    } else if (tr === 14 && local < 0.6) {
      const y = H * (1 - easeOut3(clamp(local / 0.55)));
      const g = c.createLinearGradient(0, y - 56, 0, y);
      g.addColorStop(0, "rgba(0,0,0,0)");
      g.addColorStop(1, "rgba(0,0,0,.35)");
      c.fillStyle = g;
      c.fillRect(0, y - 56, W, 56);
      c.fillStyle = rgba(ink, 0.3);
      c.fillRect(0, y, W, 2);
    } else if (tr === 8 && local < 0.5) {
      const y = ease(clamp(local / 0.45)) * (H + 20);
      c.fillStyle = rgba(accent, 1 - clamp((local - 0.4) / 0.1));
      c.fillRect(0, y - 3, W, 6);
      c.beginPath();
      c.arc(W * 0.5 + Math.sin(local * 9) * 160, y, 12, 0, Math.PI * 2);
      c.fillStyle = rgba(accent2, 1 - clamp((local - 0.4) / 0.1));
      c.fill();
    }
  }

  /** outline-word-fill: an outlined word shrinks into a turning dashed sight, then snaps solid with a flash */
  function outlineFill(l: Line, s: number) {
    const word = plain(keyWordOf(mainOf(l))).toUpperCase();
    const cx = W / 2, cy = H * 0.45, R = 270;
    const ws = 1 + 2.2 * (1 - ease(clamp((s - 0.06) / 0.37)));
    const size = Math.min(170, fit(word, F.black, 170, W - 2 * M - 40));
    const POP = 1.75 * tempo;
    const lit = s >= POP;
    const flash = lit ? 1 - ease(clamp((s - POP) / 0.27)) : 0;
    const warm = ease(clamp((s - POP + 0.32) / 0.3));
    const shrink = ease(clamp((s - 0.27) / 1.45));
    const cin = ease(clamp((s - 0.27) / 0.33));
    const ext = ease(clamp((s - 0.93) / 0.6));
    const rot = (Math.min(s, POP) * 6.6 * Math.PI) / 180;
    const lineCol = lit ? accent : rgba(ink, 0.35 + 0.4 * warm);
    // the sight: dashed ring turning, tick ring counter-turning, four registration ticks
    c.save();
    c.translate(cx, cy);
    c.globalAlpha = cin;
    c.scale(1 + 1.8 * (1 - shrink), 1 + 1.8 * (1 - shrink));
    c.save();
    c.rotate(rot);
    c.strokeStyle = lineCol;
    c.lineWidth = 2;
    c.setLineDash([16, 13]);
    c.beginPath();
    c.arc(0, 0, R, 0, Math.PI * 2);
    c.stroke();
    c.setLineDash([]);
    c.lineWidth = 2.5;
    for (let k = 0; k < 4; k++) {
      c.rotate(Math.PI / 2);
      c.beginPath();
      c.moveTo(0, -R - 16);
      c.lineTo(0, -R + 8);
      c.stroke();
    }
    c.restore();
    c.rotate((-s * 4.2 * Math.PI) / 180);
    for (let k = 0; k < 72; k++) {
      const major = k % 6 === 0;
      c.globalAlpha = cin * (major ? 0.7 : 0.3);
      c.lineWidth = major ? 2 : 1.2;
      c.beginPath();
      c.moveTo(0, -(R - 24));
      c.lineTo(0, -(R - (major ? 42 : 32)));
      c.stroke();
      c.rotate(Math.PI / 36);
    }
    c.restore();
    // shock ring, once, at the moment it lights
    if (lit && s - POP < 0.47) {
      const k = (s - POP) / 0.47;
      c.strokeStyle = rgba(accent, 0.55 * (1 - k));
      c.lineWidth = 2 + 10 * (1 - k);
      c.beginPath();
      c.arc(cx, cy, R + k * 110, 0, Math.PI * 2);
      c.stroke();
    }
    // sighting lines from the edges with before / after readouts
    const end = cx - R - 20;
    c.strokeStyle = lineCol;
    c.lineWidth = 2;
    c.setLineDash([10, 9]);
    c.globalAlpha = ext;
    c.beginPath();
    c.moveTo(0, cy);
    c.lineTo(end * ext, cy);
    c.moveTo(W, cy);
    c.lineTo(W - end * ext, cy);
    c.stroke();
    c.setLineDash([]);
    c.globalAlpha = 1;
    const before = plain(l.kicker), after = plain(l.sub || l.number);
    if (before) text(before.toUpperCase(), M - 20, cy - R - 60, 24, F.mono, soft, ext, "left", W / 2 - M);
    if (after) text(after.toUpperCase(), W - M + 20, cy + R + 80, 24, F.mono, lit ? accentInk : soft, ext, "right", W / 2);
    // the word: outline first, then a hard cut to solid
    c.save();
    c.translate(cx, cy);
    c.scale(ws, ws);
    c.font = font(F.black, size);
    c.letterSpacing = "0px";
    c.textAlign = "center";
    c.globalAlpha = clamp(s / 0.13);
    if (!lit) {
      c.strokeStyle = warm > 0 ? mix(soft, accent, warm) : soft;
      c.lineWidth = 2 / ws;
      c.strokeText(word, 0, size * 0.36);
    } else {
      c.shadowColor = rgba(accent, 0.65 * flash + 0.18);
      c.shadowBlur = 30 + 60 * flash;
      c.fillStyle = flash > 0.3 ? mix(ink, "#ffffff", flash) : ink;
      c.fillText(word, 0, size * 0.36);
    }
    c.restore();
    const rest = plain(mainOf(l).replace(/\*[^*]+\*/, "")).trim();
    if (rest) text(rest, cx, cy + size * 0.36 + 90, 40, F.bold, soft, ease(clamp((s - POP - 0.07) / 0.45)), "center", W - 2 * M);
  }

  /** gradient-word-sweep: a big word charges up as a glowing gradient sweeps through it, sparks along the front */
  function gradientSweep(l: Line, s: number) {
    const word = plain(keyWordOf(mainOf(l)));
    const size = Math.min(190, fit(word, F.black, 190, W - 2 * M));
    const cy = H * 0.46;
    const inA = ease(clamp(s / 0.4));
    const sweep = ease(clamp((s - 0.35) / 1.2));
    c.save();
    c.font = font(F.black, size);
    c.letterSpacing = `${-0.03 * size}px`;
    const tw = c.measureText(word).width;
    const x0 = (W - tw) / 2, front = x0 - 40 + (tw + 80) * sweep;
    c.textAlign = "left";
    c.globalAlpha = inA;
    c.translate((1 - inA) * -40, 0);
    // dim base
    c.fillStyle = rgba(ink, 0.16);
    c.fillText(word, x0, cy + size * 0.36);
    // charged part: a gradient up to the sweep front, glowing
    c.save();
    c.beginPath();
    c.rect(0, 0, front, H);
    c.clip();
    const g = c.createLinearGradient(x0, 0, x0 + tw, 0);
    g.addColorStop(0, accent2);
    g.addColorStop(0.55, accent);
    g.addColorStop(1, mix(accent, "#ffffff", 0.5));
    c.shadowColor = rgba(accent, 0.55 * (0.7 + 0.3 * Math.sin(s * 3)));
    c.shadowBlur = 36;
    c.fillStyle = g;
    c.fillText(word, x0, cy + size * 0.36);
    c.restore();
    // the newest letters glow brightest
    if (sweep < 1) {
      const tg = c.createLinearGradient(front - 140, 0, front, 0);
      tg.addColorStop(0, "rgba(255,255,255,0)");
      tg.addColorStop(1, "rgba(255,255,255,.75)");
      c.save();
      c.beginPath();
      c.rect(front - 140, 0, 140, H);
      c.clip();
      c.fillStyle = tg;
      c.fillText(word, x0, cy + size * 0.36);
      c.restore();
    }
    c.restore();
    // a few scheduled sparks along the front
    const sparkAt = [0.55, 0.85, 1.1, 1.35];
    for (const t0 of sparkAt.map((x) => x * tempo)) {
      const k = (s - t0) / 0.12;
      if (k < 0 || k > 1) continue;
      const fx = x0 - 40 + (tw + 80) * ease(clamp((t0 - 0.35) / 1.2));
      c.strokeStyle = rgba(mix(accent2, "#ffffff", 0.4), 1 - k);
      c.lineWidth = 3;
      c.beginPath();
      let yy = cy - size * 0.8;
      c.moveTo(fx, yy);
      for (let j = 0; j < 5; j++) {
        yy += size * 0.32;
        c.lineTo(fx + (rnd(j, Math.round(t0 * 100)) - 0.5) * 60, yy);
      }
      c.stroke();
    }
    if (l.kicker) text(plain(l.kicker), W / 2, cy - size * 0.75 - 20, 32, F.medium, soft, rise(s, 0.1), "center", W - 2 * M);
    const rest = plain(l.sub || mainOf(l).replace(/\*[^*]+\*/, "")).trim();
    if (rest) {
      const L = lay(rest, 52, F.bold, W - 2 * M, 2, "center");
      drawLaid(L, M, cy + size * 0.6, W - 2 * M, ink, rise(s, 0.9));
    }
  }

  /** glitch-cycle: a status slot scrambles through each phrase, glitching on every change, settling clean on the last */
  function glitchCycle(l: Line, s: number) {
    let phrases = l.items.map((x) => plain(x.label).toUpperCase()).filter(Boolean).slice(0, 4);
    if (phrases.length < 2) phrases = [plain(l.kicker || "loading").toUpperCase(), plain(keyWordOf(mainOf(l))).toUpperCase()];
    const slots = Math.max(...phrases.map((x) => x.length));
    const per = 0.95 * tempo, n = phrases.length;
    const idx = Math.min(n - 1, Math.floor(s / per));
    const ph = (s - idx * per) / per;
    // noise: full at the edges of each phrase, clean in the middle; the last phrase ends clean
    const kf = idx === n - 1 ? [1, 0, 0, 0, 0, 0, 0] : [1, 0, 0, 0.1, 0, 0, 1];
    const pos = Math.min(5.999, ph * 6), lo = Math.floor(pos);
    const gN = kf[lo] + (kf[lo + 1] - kf[lo]) * (pos - lo);
    const frame = Math.floor(s * 15);
    const phrase = phrases[idx].padStart(Math.floor((slots + phrases[idx].length) / 2)).padEnd(slots);
    const GLYPH = "#%&@$*+=?/<>01ABXZ";
    const shown = [...phrase].map((ch, i) => (ch !== " " && rnd(i, frame) < gN ? GLYPH[Math.floor(rnd(i, frame + 7) * GLYPH.length)] : ch)).join("");
    const size = Math.min(84, (W - 2 * M) / (slots * 0.62));
    const cy = H * 0.46;
    const jx = (rnd(1, frame) - 0.5) * 2 * gN * 26, jy = (rnd(2, frame) - 0.5) * 2 * gN * 7;
    c.save();
    c.font = font(F.mono, size);
    c.letterSpacing = "0px";
    c.textAlign = "center";
    if (gN > 0.05) {
      c.globalAlpha = 0.7;
      c.fillStyle = accent2;
      c.fillText(shown, W / 2 + jx - gN * 9, cy + jy);
      c.fillStyle = accent;
      c.fillText(shown, W / 2 + jx + gN * 9, cy + jy);
      c.globalAlpha = 1;
    }
    c.fillStyle = ink;
    c.fillText(shown, W / 2 + jx, cy + jy);
    c.restore();
    // corner brackets around the slot
    const bw = Math.min(W - 2 * M, slots * size * 0.62 + 60), bh = size + 60;
    c.strokeStyle = rgba(ink, 0.5);
    c.lineWidth = 3;
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const x = W / 2 + (sx * bw) / 2, y = cy - size * 0.35 + (sy * bh) / 2;
      c.beginPath();
      c.moveTo(x - sx * 26, y);
      c.lineTo(x, y);
      c.lineTo(x, y - sy * 26);
      c.stroke();
    }
    // status line and progress rail
    const done = idx === n - 1 && ph > 0.4;
    c.fillStyle = done ? accent : rgba(accent, 0.5 + 0.5 * Math.sin(s * 6));
    c.beginPath();
    c.arc(M + 10, cy - bh - 40, 8, 0, Math.PI * 2);
    c.fill();
    text(done ? plain(mainOf(l)).toUpperCase() : `STEP ${idx + 1}/${n}`, M + 30, cy - bh - 31, 24, F.mono, soft, 1, "left", W - 2 * M - 40);
    const prog = clamp(s / (per * (n - 0.4)));
    c.fillStyle = rgba(ink, 0.12);
    c.fillRect(M, cy + bh, W - 2 * M, 6);
    c.fillStyle = accent;
    c.fillRect(M, cy + bh, (W - 2 * M) * prog, 6);
    text(`${Math.round(prog * 100)}%`, W - M, cy + bh + 50, 26, F.mono, soft, 1, "right", 200);
    if (l.sub) text(l.sub, W / 2, cy + bh + 140, 40, F.medium, soft, rise(s - per * (n - 0.6), 0), "center", W - 2 * M);
  }

  /** vertical-word-roll-blur-cycle: a drum of words rolls up, neighbours greyed and soft, the centre word tinting on landing */
  function wordRoll(l: Line, s: number) {
    const lead = plain(l.main ? l.main.replace(/\*[^*]+\*\s*$/, "") || l.main : l.say).trim();
    let words = l.items.map((x) => plain(x.label)).filter(Boolean).slice(0, 5);
    const key = plain(keyWordOf(mainOf(l)));
    if (words.length < 2) words = [...plain(mainOf(l)).split(/\s+/).filter((w) => w.length > 2 && w !== key).slice(0, 3), key];
    const per = 0.55 * tempo, last = words.length - 1;
    // position along the drum: each step eases out quint with a touch of overshoot
    const stepI = Math.min(last, Math.floor(s / per));
    const f = clamp((s - stepI * per) / (per * 0.8));
    const settle = stepI === 0 && s < per ? 0 : stepI;
    const pos = settle - 1 + (stepI === 0 ? 1 : 1 - (1 - f) ** 5 + Math.sin(f * Math.PI) * 0.06);
    const size = Math.min(...words.map((w) => fit(w, F.black, 116, W - 2 * M)));
    const rowH = size * 1.2, cy = H * 0.52;
    const ls = fit(lead, F.bold, 64, W - 2 * M);
    if (l.kicker) text(plain(l.kicker), W / 2, cy - rowH * 1.9 - ls - 10, 30, F.medium, soft, rise(s, 0), "center", W - 2 * M);
    text(lead, W / 2, cy - rowH * 1.6, ls, F.bold, ink, rise(s, 0), "center", W - 2 * M);
    c.save();
    c.beginPath();
    c.rect(0, cy - rowH * 1.3, W, rowH * 2.6);
    c.clip();
    words.forEach((w, i) => {
      const d = i - Math.min(pos, last);
      if (Math.abs(d) > 1.6) return;
      const y = cy + d * rowH;
      const near = clamp(1 - Math.abs(d));
      const landed = i === Math.round(pos) && f > 0.8;
      c.save();
      c.translate(W / 2, y);
      c.scale(1, 1 - 0.25 * Math.min(1, Math.abs(d)));
      c.filter = Math.abs(d) > 0.15 ? `blur(${Math.min(6, Math.abs(d) * 5)}px)` : "none";
      text(w, 0, size * 0.36, size, F.black, landed && i === last ? accentInk : landed ? ink : mix(soft, ink, near * 0.6), 0.25 + 0.75 * near, "center", W - 2 * M);
      c.restore();
    });
    c.restore();
    if (l.sub) text(l.sub, W / 2, cy + rowH * 1.9, 40, F.medium, soft, rise(s - last * per, 0.3), "center", W - 2 * M);
  }

  /** text-as-mask: a living chart shows through a huge word, then the camera dives through a letter into the panel */
  function textMask(l: Line, s: number) {
    const word = plain(keyWordOf(mainOf(l))).toUpperCase();
    const size = Math.min(300, fit(word, F.black, 300, W - 2 * M + 30));
    const cy = H * 0.46;
    const dive = s > 1.6 * tempo ? clamp((s - 1.6 * tempo) / 0.8) : 0;
    const Z = Math.exp(Math.log(40) * dive ** 1.8);
    const panel = (alpha: number) => {
      // the panel inside: a flowing area chart and breathing bars on a deep colour
      c.save();
      c.globalAlpha = alpha;
      const g = c.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, mix(accent, "#000000", 0.4));
      g.addColorStop(1, mix(accent2, "#000000", 0.55));
      c.fillStyle = g;
      c.fillRect(-60, -60, W + 120, H + 120);
      c.beginPath();
      c.moveTo(0, H);
      for (let x = 0; x <= W; x += 12) c.lineTo(x, H * 0.55 - 120 * Math.sin(x / 120 + s * 1.8) - 80 * Math.sin(x / 47 - s * 2.6) - x * 0.25);
      c.lineTo(W, H);
      c.closePath();
      const ag = c.createLinearGradient(0, H * 0.25, 0, H);
      ag.addColorStop(0, rgba(accent, 0.85));
      ag.addColorStop(1, rgba(accent2, 0.25));
      c.fillStyle = ag;
      c.fill();
      for (let i = 0; i < 9; i++) {
        const h = 90 + 160 * (0.5 + 0.5 * Math.sin(s * 2.2 + i * 0.9));
        c.fillStyle = rgba("#ffffff", 0.22);
        c.fillRect(M + i * 70, H * 0.86 - h, 40, h);
      }
      c.restore();
    };
    if (dive < 0.85) {
      c.save();
      c.font = font(F.black, size);
      c.letterSpacing = "0px";
      c.textAlign = "center";
      const inA = ease(clamp(s / 0.6));
      c.translate(W / 2, cy);
      c.scale(Z * (1.04 - 0.04 * inA), Z * (1.04 - 0.04 * inA));
      c.translate(-W / 2, -cy);
      // the word wipes up from its baseline
      c.beginPath();
      c.rect(0, cy + size * 0.36 - size * 1.1 * inA, W, size * 1.1 * inA + 10);
      c.clip();
      // the panel is drawn off-screen, then poured into the letters as a pattern fixed to the screen
      if (!maskBuf || maskBuf.width !== c.canvas.width) maskBuf = new OffscreenCanvas(c.canvas.width, c.canvas.height);
      const prev = c;
      c = maskBuf.getContext("2d")!;
      c.setTransform(SCALE, 0, 0, SCALE, 0, 0);
      panel(1);
      c = prev;
      const zs = Z * (1.04 - 0.04 * inA);
      const pat = c.createPattern(maskBuf, "no-repeat")!;
      pat.setTransform(new DOMMatrix().translate(W / 2, cy).scale(1 / zs).translate(-W / 2, -cy).scale(1 / SCALE));
      c.shadowColor = "rgba(0,0,0,.35)";
      c.shadowBlur = 30;
      c.shadowOffsetY = 12;
      c.fillStyle = pat;
      c.fillText(word, W / 2, cy + size * 0.36);
      c.restore();
    }
    if (dive > 0.7) panel(clamp((dive - 0.7) / 0.3));
    const settled = ease(clamp((s - 2.4 * tempo) / 0.5));
    if (dive < 0.2) {
      if (l.kicker) text(plain(l.kicker), W / 2, cy - size * 0.75 - 24, 32, F.medium, soft, rise(s, 0.2) * (1 - dive * 5), "center", W - 2 * M);
      const rest = plain(mainOf(l).replace(/\*[^*]+\*/, "")).trim();
      if (rest) text(rest, W / 2, cy + size * 0.6, 48, F.bold, ink, rise(s, 0.45) * (1 - dive * 5), "center", W - 2 * M);
    }
    if (settled > 0) {
      const big = l.number || plain(l.sub || mainOf(l));
      const L = lay(big, l.number ? 150 : 80, F.black, W - 2 * M, 3, "center");
      drawLaid(L, M, H * 0.24 + (1 - settled) * 30, W - 2 * M, "#ffffff", settled);
      if (l.number && l.label) text(plain(l.label), W / 2, H * 0.24 + L.height + 60, 40, F.medium, "rgba(255,255,255,.75)", settled, "center", W - 2 * M);
    }
  }

  /** speed-ramp-freeze: cards stream past, freeze with a shutter flash, a marker circles one, then the stream moves on */
  function freezeFrame(l: Line, s: number) {
    const cards = l.items.slice(0, 6);
    if (cards.length < 3) {
      for (const w of plain(mainOf(l)).split(/\s+/)) if (cards.length < 4 && w.length > 2) cards.push({ icon: "sparkle", label: w, sub: "", number: "" });
    }
    const n = cards.length;
    const key = plain(keyWordOf(mainOf(l))).toLowerCase();
    let target = cards.findIndex((x) => plain(x.label).toLowerCase().includes(key));
    if (target < 0) target = Math.min(n - 1, 1);
    const cw = 400, ch = 300, gap = 40, y = H * 0.4;
    const FREEZE = 1.1 * tempo, THAW = 2.9 * tempo;
    const scrollAt = (t: number) => (t < FREEZE ? t * 260 : t < THAW ? FREEZE * 260 : FREEZE * 260 + 520 * ease(clamp((t - THAW) / 0.6)));
    // the target card sits centred at the freeze
    const base = W / 2 - cw / 2 - target * (cw + gap) + FREEZE * 260;
    const x0 = base - scrollAt(s);
    const frozen = s >= FREEZE && s < THAW + 0.2;
    cards.forEach((it, i) => {
      const x = x0 + i * (cw + gap);
      if (x > W + 40 || x + cw < -40) return;
      const dim = frozen && i !== target ? 0.4 : 1;
      card(x, y, cw, ch, 28, dim);
      tile(x + 30, y + 30, 70, it.icon, dim);
      text(plain(it.label), x + 30, y + 170, 40, F.black, ink, dim, "left", cw - 60);
      if (it.sub || it.number) text(plain(it.sub || it.number), x + 30, y + 230, 28, F.medium, soft, dim, "left", cw - 60);
    });
    // shutter flash and viewfinder corners at the freeze
    if (s >= FREEZE && s < FREEZE + 0.1) {
      c.fillStyle = `rgba(255,255,255,${0.6 * (1 - (s - FREEZE) / 0.1)})`;
      c.fillRect(-50, -50, W + 100, H + 100);
    }
    const vf = frozen ? easeBack(clamp((s - FREEZE) / 0.27)) * (s > THAW - 0.2 ? clamp((THAW + 0.1 - s) / 0.3) : 1) : 0;
    if (vf > 0) {
      c.strokeStyle = rgba(accent, clamp(vf));
      c.lineWidth = 5;
      const inset = 40;
      for (const [sx, sy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
        const x = sx ? W - inset : inset, yy = sy ? H - 140 : 140;
        c.beginPath();
        c.moveTo(x + (sx ? -50 : 50) * vf, yy);
        c.lineTo(x, yy);
        c.lineTo(x, yy + (sy ? -50 : 50) * vf);
        c.stroke();
      }
    }
    text(frozen ? "❚❚ PAUSED" : "● LIVE", M + 10, 200, 26, F.mono, frozen ? accentInk : soft, 1, "left", 300);
    // the marker: a hand-drawn loop around the target, an arrow and the note
    if (frozen) {
      const circle = ease(clamp((s - FREEZE - 0.3) / 0.33));
      const cxm = W / 2, cym = y + ch / 2;
      c.strokeStyle = accent;
      c.lineWidth = 7;
      c.lineCap = "round";
      c.beginPath();
      const steps = Math.floor(60 * circle * 1.08);
      for (let k = 0; k <= steps; k++) {
        const a = -Math.PI * 0.6 + (k / 60) * Math.PI * 2;
        const wob = 1 + 0.03 * Math.sin(k * 0.9);
        const px = cxm + Math.cos(a) * (cw / 2 + 40) * wob, py = cym + Math.sin(a) * (ch / 2 + 40) * wob;
        if (k === 0) c.moveTo(px, py);
        else c.lineTo(px, py);
      }
      c.stroke();
      const arrow = ease(clamp((s - FREEZE - 0.65) / 0.25));
      if (arrow > 0) {
        const ax = W - M - 40, ay = y + ch + 220;
        c.beginPath();
        c.moveTo(ax, ay);
        c.quadraticCurveTo(ax - 20, ay - 120 * arrow, ax - 140 * arrow, ay - 170 * arrow);
        c.stroke();
      }
      const note = plain(mainOf(l));
      const L = lay(note, 64, F.black, W - 2 * M, 2, "center");
      drawLaid(L, M, y + ch + 260, W - 2 * M, ink, rise(s - FREEZE, 0.9));
      c.lineCap = "butt";
    }
    if (l.kicker) text(plain(l.kicker), W / 2, y - 60, 32, F.medium, soft, rise(s, 0), "center", W - 2 * M);
  }

  /* ---------- video-shotcraft ports, batch 2: openings and outros ---------- */

  /** letterspace-materialize: the word draws itself in thin strokes, wide-spaced, closing in as it fills */
  function letterspace(l: Line, s: number) {
    const word = plain(keyWordOf(mainOf(l)));
    const k = ease(clamp(s / 1.4));
    const size = Math.min(150, fit(word, F.black, 150, W - 2 * M - 60));
    const track = (1 - k) * size * 0.5;
    const cy = H * 0.46;
    c.save();
    c.font = font(F.black, size);
    c.letterSpacing = `${track}px`;
    c.textAlign = "center";
    // stroke draws on with a growing dash, then the fill rises in
    c.setLineDash([size * 6 * k, size * 6]);
    c.strokeStyle = rgba(ink, 0.9);
    c.lineWidth = 2;
    c.strokeText(word, W / 2, cy + size * 0.36);
    c.setLineDash([]);
    c.fillStyle = rgba(ink, ease(clamp((s - 1.1) / 0.5)));
    c.fillText(word, W / 2, cy + size * 0.36);
    c.restore();
    // a soft reflection under it
    const base = cy + size * 0.36;
    c.save();
    c.translate(0, 2 * (base + 10));
    c.scale(1, -1);
    const fadeRef = c.createLinearGradient(0, base - size * 0.8, 0, base);
    fadeRef.addColorStop(0, rgba(ink, 0));
    fadeRef.addColorStop(1, rgba(ink, 0.14 * k));
    c.font = font(F.black, size);
    c.letterSpacing = `${track}px`;
    c.textAlign = "center";
    c.fillStyle = fadeRef;
    c.fillText(word, W / 2, base);
    c.restore();
    if (l.kicker) text(plain(l.kicker), W / 2, cy - size * 0.7, 30, F.medium, soft, rise(s, 0.6), "center", W - 2 * M);
    const rest = plain(l.sub || mainOf(l).replace(/\*[^*]+\*/, "")).trim();
    if (rest) text(rest, W / 2, base + size * 1.0 + 40, 42, F.medium, soft, rise(s, 1.3), "center", W - 2 * M);
  }

  /** orbit-ring-title-open: cards circle an ellipse behind the title; a highlighter sweeps the key word */
  function orbitRing(l: Line, s: number) {
    const items = l.items.length ? l.items.slice(0, 8) : plain(mainOf(l)).split(/\s+/).map((w) => ({ icon: "sparkle", label: w, sub: "", number: "" }));
    const n = Math.max(6, items.length);
    const cx = W / 2, cy = H * 0.47, rx = 290, ry = 470;
    const open = ease(clamp(s / 0.8));
    const cards = Array.from({ length: n }, (_, i) => {
      const th = (i / n) * Math.PI * 2 + s * 0.35;
      return { i, th, depth: Math.sin(th) };
    }).sort((a, b) => a.depth - b.depth);
    c.strokeStyle = rgba(ink, 0.12 * open);
    c.lineWidth = 1.5;
    c.beginPath();
    c.ellipse(cx, cy, rx * open, ry * open, 0, 0, Math.PI * 2);
    c.stroke();
    for (const cd of cards) {
      const it = items[cd.i % items.length];
      const x = cx + Math.cos(cd.th) * rx * open, y = cy + Math.sin(cd.th) * ry * open * 0.92;
      const sc = 0.88 + 0.12 * cd.depth, a = open * (0.45 + 0.55 * (cd.depth + 1) / 2);
      const w = 230 * sc, h = 150 * sc;
      card(x - w / 2, y - h / 2, w, h, 22, a);
      tile(x - w / 2 + 18, y - h / 2 + 18, 46 * sc, it.icon, a);
      text(plain(it.label), x - w / 2 + 18, y + h / 2 - 22, 26 * sc, F.bold, ink, a, "left", w - 36);
    }
    // a dark pad keeps the title readable as cards pass behind it
    const pad = c.createRadialGradient(cx, cy, 40, cx, cy, 330);
    pad.addColorStop(0, rgba(bg, 0.92));
    pad.addColorStop(1, rgba(bg, 0));
    c.fillStyle = pad;
    c.fillRect(0, cy - 330, W, 660);
    const key = plain(keyWordOf(mainOf(l)));
    const lead = plain(mainOf(l).replace(/\*[^*]+\*/, "")).trim();
    if (lead) text(lead, cx, cy - 70, 44, F.bold, soft, rise(s, 0.3), "center", W - 2 * M);
    const ks = Math.min(140, fit(key, F.black, 140, W - 2 * M));
    c.font = font(F.black, ks);
    const kw = Math.min(W - 2 * M, c.measureText(key).width);
    const sweep = ease(clamp((s - 0.9) / 0.4));
    c.fillStyle = LIME;
    c.fillRect(cx - kw / 2 - 16, cy + 20, (kw + 32) * sweep, ks * 0.95);
    text(key, cx, cy + 20 + ks * 0.8, ks, F.black, ink, rise(s, 0.5), "center", W - 2 * M);
    c.save();
    c.beginPath();
    c.rect(cx - kw / 2 - 16, 0, (kw + 32) * sweep, H);
    c.clip();
    text(key, cx, cy + 20 + ks * 0.8, ks, F.black, "#111316", 1, "center", W - 2 * M);
    c.restore();
    if (l.sub) text(l.sub, cx, cy + ks + 110, 32, F.mono, soft, rise(s, 1.3), "center", W - 2 * M);
  }

  /** stroke-segment-build: the word is a neon sign whose tubes light one by one, then the whole sign surges */
  function neonBuild(l: Line, s: number) {
    const word = plain(keyWordOf(mainOf(l))).toUpperCase();
    const size = Math.min(220, fit(word, F.black, 220, W - 2 * M));
    const cy = H * 0.44;
    const segs = 14, seg = size * 0.9;
    const lit = Array.from({ length: segs }, (_, i) => 0.15 + 1.4 * (1 - (1 - i / segs) ** 1.6) * tempo);
    const all = lit[segs - 1] + 0.25;
    const surge = s > all ? 1 + 0.4 * Math.exp(-(s - all) * 5) : 1;
    const lit2 = lit.filter((t0) => s > t0).length;
    // the wall brightens with every lit tube
    const g = c.createRadialGradient(W / 2, cy, 0, W / 2, cy, 520);
    g.addColorStop(0, rgba(accent, 0.05 + 0.18 * (lit2 / segs) * surge));
    g.addColorStop(1, rgba(accent, 0));
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);
    c.save();
    c.font = font(F.black, size);
    c.letterSpacing = "0px";
    c.textAlign = "center";
    c.lineJoin = "round";
    c.lineCap = "round";
    // the dark glass of every tube
    c.strokeStyle = rgba(accent, 0.12);
    c.lineWidth = 9;
    c.strokeText(word, W / 2, cy + size * 0.36);
    for (let i = 0; i < segs; i++) {
      const t0 = lit[i];
      if (s < t0) continue;
      const fl = s - t0 < 0.23 ? [1, 0, 1, 0.4, 1, 0.2, 1][Math.floor((s - t0) * 30) % 7] : 0.58 * surge + (surge > 1 ? 0.3 : 0.42);
      c.setLineDash([seg * 0.8, seg * (segs - 0.8)]);
      c.lineDashOffset = -i * seg;
      c.shadowColor = accent;
      c.shadowBlur = 28 * fl;
      c.strokeStyle = rgba(accent, Math.min(1, fl));
      c.lineWidth = 8;
      c.strokeText(word, W / 2, cy + size * 0.36);
      c.shadowBlur = 0;
      c.strokeStyle = `rgba(255,255,255,${0.8 * Math.min(1, fl)})`;
      c.lineWidth = 2.5;
      c.strokeText(word, W / 2, cy + size * 0.36);
    }
    c.restore();
    const after = rise(s - all, 0.2);
    const rest = plain(l.sub || mainOf(l).replace(/\*[^*]+\*/, "")).trim();
    if (rest) text(rest, W / 2, cy + size * 0.36 + 120, 44, F.bold, ink, after, "center", W - 2 * M);
    if (l.kicker) text(plain(l.kicker).toUpperCase(), W / 2, cy - size * 0.7, 26, F.mono, soft, after, "center", W - 2 * M);
  }

  /** spotlight-hero-card: a dark page, a spotlight hunts for the key card, locks on and lifts it with a golden rim */
  function spotlightCard(l: Line, s: number) {
    const items = l.items.slice(0, 6);
    const n = items.length;
    const key = plain(keyWordOf(mainOf(l))).toLowerCase();
    let target = items.findIndex((x) => plain(x.label).toLowerCase().includes(key));
    if (target < 0) target = Math.min(n - 1, 2);
    const cols = 2, cw = (W - 2 * M - 30) / 2, ch = 200, top = H * 0.2;
    const pos = (i: number) => ({ x: M + (i % cols) * (cw + 30), y: top + Math.floor(i / cols) * (ch + 30) });
    const hunt = [0.3, 0.55, 0.8].map((x) => x * tempo), LOCK = 1.05 * tempo;
    const stops = [pos(0), pos(Math.min(n - 1, 3)), pos(Math.min(n - 1, 1)), pos(target)];
    let si = 0;
    while (si < hunt.length && s > hunt[si]) si++;
    const from = stops[Math.max(0, si - 1)], to = stops[si];
    const segK = si === 0 ? 1 : ease(clamp((s - (si < hunt.length ? hunt[si - 1] : hunt[hunt.length - 1])) / 0.25));
    const sx = from.x + (to.x - from.x) * segK + cw / 2, sy = from.y + (to.y - from.y) * segK + ch / 2;
    const on = s < 0.12 ? (s < 0.06 ? 1 : 0.5) : 1;
    items.forEach((it, i) => {
      const p = pos(i);
      const rise0 = i === target ? easeBack(clamp((s - LOCK - 0.1) / 0.35)) : 0;
      const bob = i === target && s > LOCK + 0.45 ? Math.sin((s - LOCK) * 3) * 4 : 0;
      const y = p.y - rise0 * 24 + bob;
      card(p.x, y, cw, ch, 26, 1);
      tile(p.x + 24, y + 24, 60, it.icon, 1);
      text(plain(it.label), p.x + 24, y + 140, 34, F.black, ink, 1, "left", cw - 48);
      if (it.sub || it.number) text(plain(it.sub || it.number), p.x + 24, y + 178, 24, F.medium, soft, 1, "left", cw - 48);
    });
    // the dark: everything outside the light pool
    const lockK = ease(clamp((s - LOCK) / 0.3));
    const rad = 260 - 60 * lockK;
    const dark = c.createRadialGradient(sx, sy, rad * 0.55, sx, sy, rad);
    dark.addColorStop(0, "rgba(0,0,0,0)");
    dark.addColorStop(1, `rgba(0,0,0,${(0.72 + 0.12 * lockK) * on})`);
    c.fillStyle = dark;
    c.fillRect(-50, -50, W + 100, H + 100);
    if (lockK > 0) {
      const p = pos(target);
      const lap = clamp((s - LOCK - 0.3) / 0.9);
      if (lap > 0 && lap < 1) {
        c.save();
        c.strokeStyle = "#e9c77b";
        c.lineWidth = 4;
        c.shadowColor = "#e9c77b";
        c.shadowBlur = 18;
        const per = 2 * (cw + ch);
        c.setLineDash([per * 0.22, per]);
        c.lineDashOffset = -per * lap * 2;
        c.beginPath();
        c.roundRect(p.x, p.y - 24, cw, ch, 26);
        c.stroke();
        c.restore();
      }
      const L = lay(mainOf(l), 76, F.black, W - 2 * M, 2, "center");
      drawLaid(L, M, H * 0.78, W - 2 * M, ink, rise(s - LOCK, 0.4));
    }
  }

  /** crash-zoom-punch: a finder hops across a wall of tiles, crash-zooms into the key one, and the screen shakes */
  function crashZoom(l: Line, s: number) {
    const items = l.items.slice(0, 6);
    const n = Math.max(1, items.length);
    const key = plain(keyWordOf(mainOf(l))).toLowerCase();
    let target = items.findIndex((x) => plain(x.label).toLowerCase().includes(key));
    if (target < 0) target = Math.min(n - 1, 3);
    const cols = 2, tw = (W - 2 * M - 24) / 2, th = 210, top = H * 0.22;
    const pos = (i: number) => ({ x: M + (i % cols) * (tw + 24), y: top + Math.floor(i / cols) * (th + 24) });
    const HIT = 1.0 * tempo;
    const zk = s < HIT - 0.25 ? 0 : ease(clamp((s - (HIT - 0.25)) / 0.25));
    const tp0 = pos(target);
    const z = 1 + zk * ((W - 60) / tw - 1);
    const shake = s > HIT ? 14 * Math.exp(-(s - HIT) / 0.06) * Math.sin((s - HIT) * 90) : 0;
    const tcx = tp0.x + tw / 2, tcy = tp0.y + th / 2;
    c.save();
    c.translate(0, shake);
    c.translate(tcx + (W / 2 - tcx) * zk, tcy + (H * 0.4 - tcy) * zk);
    c.scale(z, z);
    c.translate(-tcx, -tcy);
    // a faint grid floor
    c.fillStyle = rgba(ink, 0.05);
    for (let x = 0; x < W; x += 48) c.fillRect(x, 0, 1, H);
    items.forEach((it, i) => {
      const p = pos(i);
      card(p.x, p.y, tw, th, 22, i === target ? 1 : 1 - 0.6 * zk);
      tile(p.x + 20, p.y + 20, 56, it.icon, 1);
      text(plain(it.label), p.x + 20, p.y + 140, 32, F.black, ink, 1, "left", tw - 40);
      if (it.sub || it.number) text(plain(it.sub || it.number), p.x + 20, p.y + 178, 22, F.medium, soft, 1, "left", tw - 40);
    });
    // the scanning finder, hopping before it locks
    if (zk === 0) {
      const hops = [0, Math.min(n - 1, 4), target];
      const hi = Math.min(hops.length - 1, Math.floor((s / (HIT - 0.25)) * hops.length));
      const p = pos(hops[hi]);
      c.strokeStyle = LIME;
      c.lineWidth = 4;
      for (const [cx0, cy0, dx, dy] of [[p.x, p.y, 1, 1], [p.x + tw, p.y, -1, 1], [p.x, p.y + th, 1, -1], [p.x + tw, p.y + th, -1, -1]]) {
        c.beginPath();
        c.moveTo(cx0 + dx * 30, cy0);
        c.lineTo(cx0, cy0);
        c.lineTo(cx0, cy0 + dy * 30);
        c.stroke();
      }
    }
    c.restore();
    if (s > HIT && s < HIT + 0.1) {
      c.fillStyle = rgba(LIME, 0.55 * (1 - (s - HIT) / 0.1));
      c.fillRect(-50, -50, W + 100, H + 100);
    }
    if (s > HIT) {
      for (let j = 0; j < 2; j++) {
        const k = clamp((s - HIT - j * 0.08) / 0.5);
        if (k <= 0 || k >= 1) continue;
        c.strokeStyle = rgba(LIME, 0.6 * (1 - k));
        c.lineWidth = 4;
        c.beginPath();
        c.roundRect(30 - k * 60, H * 0.4 - (th * z) / 2 - k * 60, W - 60 + k * 120, th * z + k * 120, 26);
        c.stroke();
      }
      const L = lay(mainOf(l), 70, F.black, W - 2 * M, 2, "center");
      drawLaid(L, M, H * 0.78, W - 2 * M, ink, rise(s - HIT, 0.25));
    }
  }

  /** grain-dissolve: the line boils into grain, then condenses into a crisp glowing sign-off */
  let grainText: OffscreenCanvas | null = null;
  let grainKey = "";
  function grainDissolve(l: Line, s: number) {
    const line = plain(mainOf(l));
    const size = Math.min(110, fit(line, F.black, 110, W - 2 * M));
    const cy = H * 0.46;
    if (!grainText || grainKey !== line + size) {
      grainKey = line + size;
      grainText = new OffscreenCanvas(W, Math.ceil(size * 1.6));
      const g = grainText.getContext("2d")!;
      g.font = font(F.black, size);
      g.textAlign = "center";
      g.fillStyle = ink;
      g.fillText(line, W / 2, size * 1.1);
    }
    // displacement: rises, boils, then collapses to zero as it condenses
    const boil = s < 1.2 * tempo ? ease(clamp(s / 0.5)) : 1 - ease(clamp((s - 1.2 * tempo) / 0.6));
    const cell = 6, gh = grainText.height, top = cy - size * 1.1;
    const frame = Math.floor(s * 20);
    const condense = s > 1.2 * tempo ? 1 + 0.06 * (1 - ease(clamp((s - 1.2 * tempo) / 0.6))) : 1;
    c.save();
    c.translate(W / 2, cy);
    c.scale(condense, condense);
    c.translate(-W / 2, -cy);
    c.shadowColor = rgba(ink, 0.5);
    c.shadowBlur = 6 + 18 * boil;
    if (boil < 0.02) c.drawImage(grainText, 0, top);
    else
      for (let y = 0; y < gh; y += cell)
        for (let x = 0; x < W; x += cell) {
          const i = (y / cell) * 997 + x / cell;
          const dx = (rnd(i, frame) - 0.5) * 2 * 26 * boil, dy = (rnd(i, frame + 3) - 0.5) * 2 * 26 * boil;
          c.drawImage(grainText, x, y, cell, cell, x + dx, top + y + dy, cell, cell);
        }
    c.restore();
    // a dashed selection box while it boils, HUD corners always
    if (s < 1.2 * tempo) {
      c.setLineDash([8, 6]);
      c.strokeStyle = rgba(ink, 0.4 * boil);
      c.lineWidth = 2;
      c.strokeRect(M - 10, top - 10, W - 2 * M + 20, gh + 20);
      c.setLineDash([]);
    }
    c.strokeStyle = rgba(ink, 0.35);
    c.lineWidth = 3;
    for (const [x, y, dx, dy] of [[40, 160, 1, 1], [W - 40, 160, -1, 1], [40, H - 160, 1, -1], [W - 40, H - 160, -1, -1]]) {
      c.beginPath();
      c.moveTo(x + dx * 36, y);
      c.lineTo(x, y);
      c.lineTo(x, y + dy * 36);
      c.stroke();
    }
    if (l.sub) text(l.sub, W / 2, cy + size * 0.9, 38, F.medium, soft, rise(s - 1.6 * tempo, 0), "center", W - 2 * M);
  }

  /** neon-triple-marquee: three rows of neon words scroll on a brick wall, taking turns to light up */
  function neonMarquee(l: Line, s: number) {
    const words = (l.items.length ? l.items.map((x) => plain(x.label)) : plain(mainOf(l)).split(/\s+/)).filter(Boolean).slice(0, 3);
    while (words.length < 3) words.push(words[words.length - 1] ?? "GO");
    const cols = [mix(accent, "#00e5ff", 0.4), mix(accent2, "#ff2bd6", 0.4), "#ffb347"];
    // brick wall
    c.fillStyle = rgba(ink, 0.04);
    for (let y = 0, r0 = 0; y < H; y += 44, r0++) for (let x = r0 % 2 ? -50 : 0; x < W; x += 100) c.fillRect(x + 2, y + 2, 96, 40);
    for (let i = 0; i < 3; i++) {
      const y = H * 0.27 + i * 190;
      const ph = ((s / (1.4 * tempo) + i / 3) % 1);
      const on = s > i * 0.17 ? Math.max(0, Math.cos((ph - 0.17) * Math.PI * 2)) ** 2 : 0;
      const dir = i % 2 ? 1 : -1;
      const unit = `${words[i].toUpperCase()}  ◇  `;
      c.save();
      c.font = font(F.black, 120);
      c.letterSpacing = "0px";
      const uw = c.measureText(unit).width;
      const off = (((s * 70 * dir) % uw) + uw) % uw;
      c.lineWidth = 5;
      c.lineJoin = "round";
      for (let x = off - 2 * uw; x < W + uw; x += uw) {
        c.strokeStyle = rgba(cols[i], 0.18);
        c.shadowBlur = 0;
        c.strokeText(unit, x, y);
        if (on > 0.05) {
          c.shadowColor = cols[i];
          c.shadowBlur = 30 * on;
          c.strokeStyle = rgba(cols[i], on);
          c.strokeText(unit, x, y);
          c.shadowBlur = 0;
          c.lineWidth = 1.5;
          c.strokeStyle = `rgba(255,255,255,${0.85 * on})`;
          c.strokeText(unit, x, y);
          c.lineWidth = 5;
        }
      }
      c.restore();
    }
    // a wet floor reflection glow
    const fl = c.createLinearGradient(0, H * 0.78, 0, H);
    fl.addColorStop(0, rgba(accent, 0.12));
    fl.addColorStop(1, rgba(accent, 0));
    c.fillStyle = fl;
    c.fillRect(0, H * 0.78, W, H * 0.22);
    const cta = plain(l.sub || l.kicker || mainOf(l));
    const k = rise(s, 0.6);
    c.font = font(F.bold, 44);
    const tw = Math.min(W - 2 * M, c.measureText(cta).width + 90);
    card((W - tw) / 2, H * 0.85 - 52, tw, 104, 52, k);
    text(cta, W / 2, H * 0.85 + 15, 44, F.bold, ink, k, "center", tw - 60);
  }

  /* ---------- video-shotcraft ports, batch 3: data, typography and UI ---------- */

  const itemsOf = (l: Line, n: number) => (l.items.length ? l.items.slice(0, n) : plain(mainOf(l)).split(/\s+/).filter((w) => w.length > 2).slice(0, n).map((w) => ({ icon: "sparkle", label: w, sub: "", number: "" })));

  /** gauge-readout-moves: three dials self-test, needles flinging to full and settling on their values */
  function gaugeTrio(l: Line, s: number) {
    const top = header(l, s);
    const items = l.items.slice(0, 3);
    const n = Math.max(1, items.length);
    const vals = items.map((x) => Math.max(0, Math.min(100, numberOf(x.number || x.label))));
    const max = Math.max(100, ...vals);
    const R = n === 1 ? 200 : n === 2 ? 140 : 88;
    const gap = (W - 2 * M) / n;
    const ok = s > 1.6;
    text(ok ? "● All systems normal" : "● Running self-test…", M, top - 10, 26, F.mono, ok ? accentInk : soft, 1, "left", W - 2 * M);
    items.forEach((it, i) => {
      const cx = M + gap * (i + 0.5), cy = top + 60 + R;
      const t0 = 0.4 + i * 0.13;
      const out = ease(clamp((s - t0) / 0.4));
      const back = clamp((s - t0 - 0.4) / 0.66);
      const target = vals[i] / max;
      const over = Math.sin(back * Math.PI) * 0.06 * (1 - back);
      const v = back > 0 ? 1 + (target - 1) * ease(back) - over : out;
      const a0 = Math.PI * 0.75, span = Math.PI * 1.5;
      c.lineCap = "round";
      c.strokeStyle = rgba(ink, 0.1);
      c.lineWidth = 16;
      c.beginPath();
      c.arc(cx, cy, R, a0, a0 + span);
      c.stroke();
      c.strokeStyle = accent;
      c.beginPath();
      c.arc(cx, cy, R, a0, a0 + span * Math.max(0.001, v));
      c.stroke();
      for (let k = 0; k <= 10; k++) {
        const a = a0 + (span * k) / 10;
        c.strokeStyle = rgba(ink, 0.3);
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(cx + Math.cos(a) * (R - 26), cy + Math.sin(a) * (R - 26));
        c.lineTo(cx + Math.cos(a) * (R - 36), cy + Math.sin(a) * (R - 36));
        c.stroke();
      }
      const na = a0 + span * v;
      c.strokeStyle = ink;
      c.lineWidth = 5;
      c.beginPath();
      c.moveTo(cx, cy);
      c.lineTo(cx + Math.cos(na) * (R - 30), cy + Math.sin(na) * (R - 30));
      c.stroke();
      c.fillStyle = ink;
      c.beginPath();
      c.arc(cx, cy, 10, 0, Math.PI * 2);
      c.fill();
      c.lineCap = "butt";
      const shown = back >= 1;
      text(shown ? plain(it.number || String(vals[i])) : "", cx, cy + R * 0.75, Math.min(56, R * 0.42), F.black, accentInk, shown ? easeBack(clamp((s - t0 - 1.06) / 0.25)) : 0, "center", gap);
      text(plain(it.label), cx, cy + R + 30, 26, F.bold, soft, rise(s, 0.2 + i * 0.1), "center", gap - 10);
    });
  }

  /** before-after-slider-scrub: a divider flings across and back, wiping the dull "before" into a crisp "after" */
  function beforeAfter(l: Line, s: number) {
    const top = header(l, s);
    const a = l.items[0], b = l.items[1];
    const bw = W - 2 * M, bh = Math.min(H * 0.86 - top, 620);
    const f1 = clamp((s - 0.3) / 0.35), f2 = clamp((s - 0.65) / 0.7);
    let x = 0.08 + 0.68 * ease(f1);
    if (f1 >= 1) x = 0.76 - 0.36 * ease(f2);
    const sx = M + bw * x;
    const panel = (after: boolean) => {
      const it = after ? b : a;
      c.fillStyle = after ? mix(accent, bg, 0.82) : mix(ink, bg, 0.9);
      c.beginPath();
      c.roundRect(M, top, bw, bh, 28);
      c.fill();
      tile(M + 40, top + 40, 90, it?.icon || (after ? "check" : "cross"), after ? 1 : 0.5);
      text(plain(it?.label || (after ? mainOf(l) : l.kicker || "Before")), M + 40, top + 220, 56, F.black, after ? ink : soft, after ? 1 : 0.6, "left", bw - 80);
      if (it?.sub || it?.number) text(plain(it.sub || it.number), M + 40, top + 290, 36, F.medium, soft, after ? 1 : 0.5, "left", bw - 80);
      text(after ? "AFTER" : "BEFORE", after ? M + bw - 40 : M + 40, top + bh - 40, 26, F.mono, after ? accentInk : soft, 1, after ? "right" : "left", 200);
    };
    panel(false);
    c.save();
    c.beginPath();
    c.rect(sx, 0, W, H);
    c.clip();
    panel(true);
    c.restore();
    c.fillStyle = "#ffffff";
    c.fillRect(sx - 1.5, top - 20, 3, bh + 40);
    c.beginPath();
    c.arc(sx, top + bh / 2, 30, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = "#111316";
    c.font = font(F.black, 26);
    c.textAlign = "center";
    c.fillText("‹ ›", sx, top + bh / 2 + 9);
    c.textAlign = "left";
  }

  /** timeline-travel: the camera glides along a time axis, milestone cards springing up as it passes */
  function timelineTravel(l: Line, s: number) {
    const items = l.items.slice(0, 5);
    const n = Math.max(1, items.length);
    const step = 460, axisY = H * 0.62;
    const travel = s < 0.3 ? 0 : Math.min(1, (s - 0.3) / (1.7 * tempo));
    const cam = (n - 1) * step * (travel < 0.85 ? travel / 0.85 * 0.97 : 0.97 + 0.03 * ease((travel - 0.85) / 0.15));
    const push = 1 + 0.18 * ease(clamp((s - 0.3 - 1.7 * tempo) / 0.4));
    if (l.kicker || l.main) {
      const L = lay(mainOf(l), 70, F.black, W - 2 * M, 2);
      drawLaid(L, M, 150, W - 2 * M, ink, rise(s, 0));
    }
    c.save();
    c.translate(W / 2, axisY);
    c.scale(push, push);
    c.translate(-W / 2 - cam, -axisY);
    c.fillStyle = rgba(ink, 0.25);
    c.fillRect(-200, axisY, n * step + 400, 3);
    for (let k = -2; k < n * 4 + 4; k++) c.fillRect(W / 2 + k * (step / 4), axisY - (k % 4 === 0 ? 18 : 8), 2, k % 4 === 0 ? 36 : 16);
    items.forEach((it, i) => {
      const x = W / 2 + i * step;
      const passed = cam + 120 >= i * step;
      const pk = passed ? easeBack(clamp((s - 0.3 - (i * step / ((n - 1) * step || 1)) * 1.7 * tempo * 0.85 + 0.1) / 0.35)) : 0;
      const last = i === n - 1;
      c.fillStyle = last ? accent : ink;
      c.beginPath();
      c.arc(x, axisY, 12, 0, Math.PI * 2);
      c.fill();
      text(plain(it.number || it.sub || ""), x, axisY + 60, 30, F.mono, soft, 1, "center", 300);
      if (pk <= 0) return;
      const cw = 360, chh = 230, cy = axisY - 60 - chh * pk;
      if (last) {
        c.save();
        c.globalAlpha = clamp(pk);
        c.fillStyle = accent;
        c.beginPath();
        c.roundRect(x - cw / 2, cy, cw, chh * pk, 26);
        c.fill();
        c.restore();
      } else card(x - cw / 2, cy, cw, chh * pk, 26, clamp(pk));
      c.save();
      c.beginPath();
      c.rect(x - cw / 2, cy, cw, chh * pk);
      c.clip();
      tile(x - cw / 2 + 24, cy + 24, 56, it.icon, 1);
      text(plain(it.label), x - cw / 2 + 24, cy + 150, 36, F.black, last ? onAccent : ink, 1, "left", cw - 48);
      c.restore();
    });
    c.restore();
    if (l.sub) text(l.sub, W / 2, H * 0.88, 38, F.medium, soft, rise(s - 2.1 * tempo, 0), "center", W - 2 * M);
  }

  /** chart-live-moves: a line climbs, the last value smashes through the ceiling, and the axis rescales */
  function chartBurst(l: Line, s: number) {
    const top = header(l, s);
    const items = l.items.slice(0, 8);
    const vals = items.map((x) => numberOf(x.number || x.label));
    if (vals.length < 2) return statement(l, s);
    const n = vals.length;
    const oldMax = Math.max(...vals.slice(0, -1)) * 1.15 || 1, newMax = Math.max(...vals) * 1.1 || 1;
    const x0 = M, x1 = W - M, y0 = H * 0.8, y1 = top + 80;
    const grow = ease(clamp((s - 0.2) / 1.0));
    const shock = ease(clamp((s - 1.45 * tempo) / 0.4));
    const scaleMax = oldMax + (newMax - oldMax) * shock;
    const px = (i: number) => x0 + ((x1 - x0) * i) / (n - 1);
    // values above the ceiling poke through it, but never into the headline
    const py = (v: number) => Math.max(top - 30, y0 - ((y0 - y1) * v) / scaleMax);
    c.fillStyle = rgba(ink, 0.08);
    for (let g = 0; g <= 4 + 4 * shock; g++) c.fillRect(x0, y0 - ((y0 - y1) * g) / (4 + 4 * shock), x1 - x0, 1.5);
    c.fillStyle = ink;
    c.fillRect(x0, y0, x1 - x0, 3);
    c.fillStyle = rgba(ink, 1 - shock);
    c.fillRect(x0, y1, x1 - x0, 3);
    const shown = Math.min(n - 1, grow * (n - 1));
    c.strokeStyle = ink;
    c.lineWidth = 5;
    c.lineJoin = "round";
    c.beginPath();
    for (let i = 0; i <= Math.floor(shown); i++) {
      const y = i === n - 1 ? py(vals[i]) : py(vals[i]);
      if (i === 0) c.moveTo(px(i), y);
      else c.lineTo(px(i), y);
    }
    const fi = Math.floor(shown), fr = shown - fi;
    if (fi < n - 1) c.lineTo(px(fi) + (px(fi + 1) - px(fi)) * fr, py(vals[fi]) + (py(vals[fi + 1]) - py(vals[fi])) * fr);
    c.stroke();
    if (grow >= 1) {
      const ly = py(vals[n - 1]) - (1 - shock) * 40;
      c.fillStyle = accent;
      c.beginPath();
      c.arc(px(n - 1), ly, 14, 0, Math.PI * 2);
      c.fill();
      const tag = plain(items[n - 1].number || String(vals[n - 1]));
      text(tag, px(n - 1) - 20, ly - 36, 56, F.black, accentInk, easeBack(clamp((s - 1.85 * tempo) / 0.3)), "right", W);
    }
    items.forEach((it, i) => {
      if (i % Math.ceil(n / 6) === 0 || i === n - 1) text(plain(it.label), px(i), y0 + 46, 24, F.mono, soft, 1, "center", 160);
    });
    if (l.sub) text(l.sub, M, H * 0.92, 36, F.medium, soft, rise(s - 2 * tempo, 0), "left", W - 2 * M);
  }

  /** marker-underline-title: the title settles, then a marker stroke draws under the key word */
  function markerUnderline(l: Line, s: number) {
    const raw = withKey(mainOf(l));
    const L = lay(raw, 110, F.black, W - 2 * M, 4, "left");
    const top = H * 0.44 - L.height / 2;
    const a = rise(s, 0);
    if (l.kicker) text(plain(l.kicker), M, top - 44, 30, F.medium, soft, a, "left", W - 2 * M);
    c.save();
    c.filter = a < 0.98 ? `blur(${(1 - a) * 10}px)` : "none";
    drawLaid(L, M, top + (1 - a) * 30, W - 2 * M, ink, a);
    c.restore();
    c.font = font(L.base, L.size);
    const sp = c.measureText(" ").width;
    const k = ease(clamp((s - 0.55) / 0.5));
    L.rows.forEach((r0, i) => {
      let x = M;
      for (const w of r0.words) {
        if (w.acc >= 0 && k > 0) {
          const y = top + i * L.lh + L.size * 1.02;
          c.strokeStyle = accent;
          c.lineCap = "round";
          c.beginPath();
          const steps = 24;
          for (let j = 0; j <= steps * k; j++) {
            const t = j / steps;
            const xx = x - 6 + (w.w + 12) * t, yy = y + Math.sin(t * 3.2) * 4 - t * 6;
            c.lineWidth = 10 + 6 * Math.sin(t * Math.PI);
            if (j === 0) c.moveTo(xx, yy);
            else c.lineTo(xx, yy);
          }
          c.stroke();
          c.lineCap = "butt";
        }
        x += w.w + sp;
      }
    });
    if (l.sub) text(l.sub, M, top + L.height + 90, 40, F.medium, soft, rise(s, 0.8), "left", W - 2 * M);
  }

  /** blur-slide: each word rises out of blur in step, the subtitle overlapping the end */
  function blurSlide(l: Line, s: number) {
    const raw = mainOf(l);
    const L = lay(raw, 104, F.serif, W - 2 * M, 4, "left");
    const top = H * 0.42 - L.height / 2;
    if (l.kicker) text(plain(l.kicker).toUpperCase(), M, top - 50, 26, F.mono, accentInk, rise(s, 0), "left", W - 2 * M);
    c.font = font(L.base, L.size);
    const sp = c.measureText(" ").width;
    let wi = 0;
    L.rows.forEach((r0, i) => {
      let x = M;
      for (const w of r0.words) {
        const p = ease(clamp((s - 0.1 - wi * 0.09) / 0.45));
        wi++;
        if (p > 0) {
          c.save();
          c.filter = p < 0.98 ? `blur(${(1 - p) * 14}px)` : "none";
          const one: Laid = { ...L, rows: [{ words: [{ ...w }], w: w.w }], height: L.lh };
          drawLaid(one, x, top + i * L.lh + (1 - p) * 40, W, ink, p);
          c.restore();
        }
        x += w.w + sp;
      }
    });
    if (l.sub) text(l.sub, M, top + L.height + 80, 40, F.medium, soft, rise(s, 0.1 + wi * 0.09), "left", W - 2 * M);
  }

  /** flying-words: words rush out of a tunnel of rings and speed lines towards the camera */
  function flyingWords(l: Line, s: number) {
    const words = itemsOf(l, 6).map((x) => plain(x.label));
    const cx = W / 2, cy = H * 0.46, P = 900;
    for (let k = 0; k < 8; k++) {
      const z = ((k / 8 + s * 0.35) % 1) * 3000 - 2600;
      const sc = P / (P - z);
      c.strokeStyle = rgba(accent, Math.min(0.35, 0.05 + sc * 0.12));
      c.lineWidth = 1 + sc;
      c.beginPath();
      c.ellipse(cx, cy, 300 * sc, 520 * sc, 0, 0, Math.PI * 2);
      c.stroke();
    }
    for (let i = 0; i < 50; i++) {
      const ang = rnd(i, 61) * Math.PI * 2;
      const z = ((rnd(i, 62) + s * 0.6) % 1) * 3000 - 2600;
      const sc = P / (P - z), sc2 = P / (P - z + 140);
      const r0 = 160 + rnd(i, 63) * 400;
      c.strokeStyle = rgba(ink, Math.min(0.7, sc * 0.25));
      c.lineWidth = 1.5;
      c.beginPath();
      c.moveTo(cx + Math.cos(ang) * r0 * sc2, cy + Math.sin(ang) * r0 * sc2 * 1.6);
      c.lineTo(cx + Math.cos(ang) * r0 * sc, cy + Math.sin(ang) * r0 * sc * 1.6);
      c.stroke();
    }
    const per = 0.42 * tempo;
    words.forEach((w, i) => {
      const t = (s - i * per) / (per * 2.4);
      if (t < 0 || t > 1) return;
      const z = -2600 + t * 3300;
      const sc = P / (P - z);
      const life = t < 0.2 ? t / 0.2 : t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3;
      const ang = rnd(i, 64) * Math.PI * 2, off = 120 * (1 - t);
      c.save();
      c.translate(cx + Math.cos(ang) * off * sc, cy + Math.sin(ang) * off * sc);
      c.scale(sc, sc);
      text(w, 0, 30, 80, F.black, i === words.length - 1 ? accentInk : ink, clamp(life), "center", 900);
      c.restore();
    });
    const end = words.length * per + per;
    if (s > end) {
      const L = lay(mainOf(l), 96, F.black, W - 2 * M, 3, "center");
      drawLaid(L, M, cy - L.height / 2, W - 2 * M, ink, rise(s - end, 0));
    }
  }

  /** brace-expand: a pair of braces springs apart and the word is revealed between them like a curtain */
  function braceExpand(l: Line, s: number) {
    const word = plain(keyWordOf(mainOf(l)));
    const size = Math.min(120, fit(word, F.black, 120, W - 2 * M - 160));
    c.font = font(F.black, size);
    c.letterSpacing = "0px";
    const tw = c.measureText(word).width;
    const cy = H * 0.46;
    const k = easeBack(clamp((s - 0.2) / 0.5));
    const half = (tw / 2 + 30) * Math.max(0, k);
    const bs = 60 + 120 * clamp(k);
    // dotted editor grid
    c.fillStyle = rgba(ink, 0.08);
    for (let y = 40; y < H; y += 40) for (let x = 20; x < W; x += 40) c.fillRect(x, y, 2, 2);
    c.save();
    c.beginPath();
    c.rect(W / 2 - half, 0, half * 2, H);
    c.clip();
    text(word, W / 2, cy + size * 0.36, size, F.black, ink, 1, "center", W);
    c.restore();
    c.save();
    c.shadowColor = accent;
    c.shadowBlur = 24;
    text("{", W / 2 - half - bs * 0.2, cy + bs * 0.34, bs, F.mono, accent, rise(s, 0), "right", 300);
    text("}", W / 2 + half + bs * 0.2, cy + bs * 0.34, bs, F.mono, accent, rise(s, 0), "left", 300);
    c.restore();
    if (l.kicker) text(`// ${plain(l.kicker)}`, W / 2, cy - 160, 28, F.mono, soft, rise(s, 0.6), "center", W - 2 * M);
    const rest = plain(l.sub || mainOf(l).replace(/\*[^*]+\*/, "")).trim();
    if (rest) text(rest, W / 2, cy + 170, 40, F.medium, soft, rise(s, 0.8), "center", W - 2 * M);
  }

  /** countdown-arc-scatter: numbers ride a big dial arc, the dial stops and the key number lands as the title */
  function countdownArc(l: Line, s: number) {
    const big = plain(l.number || keyWordOf(mainOf(l)));
    const cx = W / 2, cy = H * 1.05, R = 760;
    const spin = ease(clamp(s / 1.1));
    const stopped = s > 1.1;
    const scatter = ease(clamp((s - 1.2) / 0.4));
    const digits = ["9", "8", "7", "6", big, "4", "3", "2", "1"];
    c.strokeStyle = rgba(ink, 0.12);
    c.lineWidth = 1.5;
    c.beginPath();
    c.arc(cx, cy, R + 90, Math.PI * 1.1, Math.PI * 1.9);
    c.stroke();
    digits.forEach((d, i) => {
      const ang = -Math.PI / 2 + (i - 4) * 0.2 + (1 - spin) * 1.68;
      const x = cx + Math.cos(ang) * R, y = cy + Math.sin(ang) * R;
      if (i === 4) return;
      c.save();
      c.translate(x, y - scatter * 60 * (i % 2 ? 1 : -1));
      c.rotate(ang + Math.PI / 2);
      c.filter = scatter > 0.05 ? `blur(${scatter * 10}px)` : "none";
      text(d, 0, 30, 90, F.black, soft, 1 - scatter, "center", 200);
      c.restore();
    });
    const angK = -Math.PI / 2 + (1 - spin) * 1.68;
    const kx = cx + Math.cos(angK) * R, ky = cy + Math.sin(angK) * R;
    const land = ease(clamp((s - 1.15) / 0.45));
    const tx = kx + (W / 2 - kx) * land, ty = ky + (H * 0.4 - ky) * land;
    const size = 90 + (Math.min(200, fit(big, F.black, 200, W - 2 * M)) - 90) * land;
    c.save();
    c.translate(tx, ty);
    c.rotate((angK + Math.PI / 2) * (1 - land));
    text(big, 0, size * 0.36, size, F.black, accentInk, 1, "center", W);
    c.restore();
    if (stopped) {
      const label = plain(l.label || l.sub || mainOf(l).replace(/\*[^*]+\*/, ""));
      const L = lay(label, 56, F.bold, W - 2 * M, 3, "center");
      drawLaid(L, M, H * 0.4 + 140, W - 2 * M, ink, rise(s - 1.4, 0));
    }
    if (l.kicker) text(plain(l.kicker), W / 2, H * 0.18, 30, F.medium, soft, rise(s, 0), "center", W - 2 * M);
  }

  /** pill-slot-cycle: a sentence with a pill at the end that flips through options like a slot, then resolves */
  function pillSlot(l: Line, s: number) {
    const lead = plain(l.main ? l.main.replace(/\*[^*]+\*\s*$/, "") || l.main : l.say).trim();
    const opts = itemsOf(l, 6);
    const per = 0.45 * tempo, n = opts.length;
    const idx = Math.min(n - 1, Math.floor(s / per));
    const k = clamp((s - idx * per) / 0.22);
    const resolve = ease(clamp((s - n * per - 0.2) / 0.4));
    const ls = fit(lead, F.black, 84, W - 2 * M);
    const cy = H * 0.42;
    const resolve0 = ease(clamp((s - opts.length * per - 0.2) / 0.4));
    text(lead, W / 2, cy, ls, F.black, ink, rise(s, 0) * (1 - resolve0), "center", W - 2 * M);
    if (l.kicker) text(plain(l.kicker), W / 2, cy - ls - 30, 30, F.medium, soft, rise(s, 0), "center", W - 2 * M);
    const py = cy + 90;
    const pill = (it: (typeof opts)[number], y: number, a: number, rot: number) => {
      const label = plain(it.label);
      c.font = font(F.bold, 52);
      const pw = c.measureText(label).width + 140;
      c.save();
      c.translate(W / 2, y + 46);
      c.scale(1, Math.max(0.05, Math.cos(rot)));
      c.translate(-W / 2, -(y + 46));
      card(W / 2 - pw / 2, y, pw, 92, 46, a);
      c.fillStyle = surface;
      c.globalAlpha = a;
      c.beginPath();
      c.roundRect(W / 2 - pw / 2, y, pw, 92, 46);
      c.fill();
      c.globalAlpha = 1;
      tile(W / 2 - pw / 2 + 18, y + 16, 60, it.icon, a);
      text(label, W / 2 - pw / 2 + 96, y + 64, 52, F.bold, dark ? "#111316" : ink, a, "left", pw);
      c.restore();
    };
    if (resolve < 1) {
      c.save();
      c.beginPath();
      c.rect(0, py - 40, W, 172);
      c.clip();
      if (idx > 0 && k < 1) pill(opts[idx - 1], py - ease(k) * 110, (1 - k) * (1 - resolve), ease(k) * 0.6);
      pill(opts[idx], py + (1 - easeBack(k)) * 110, (idx === 0 ? clamp(s / 0.2) : 1) * (1 - resolve), (1 - k) * 0.66);
      c.restore();
    }
    if (resolve > 0) {
      const L = lay(withKey(mainOf(l)), 76, F.black, W - 2 * M, 3, "center");
      drawLaid(L, M, cy - ls + 10, W - 2 * M, ink, resolve);
    }
  }

  /** paper-title-card: each word is pressed onto the page, the key word in accent italic with an underline */
  function paperTitle(l: Line, s: number) {
    const raw = withKey(mainOf(l));
    const L = lay(raw, 96, F.serif, W - 2 * M, 4, "center");
    const top = H * 0.44 - L.height / 2;
    c.font = font(L.base, L.size);
    const sp = c.measureText(" ").width;
    let wi = 0;
    const keyBox: number[] = [];
    L.rows.forEach((r0, i) => {
      let x = M + (W - 2 * M - r0.w) / 2;
      for (const w of r0.words) {
        const p = ease(clamp((s - 0.1 - wi * 0.13) / 0.3));
        wi++;
        if (p > 0) {
          const sc = 1 + 0.6 * (1 - p);
          const one: Laid = { ...L, align: "left", rows: [{ words: [{ ...w }], w: w.w }], height: L.lh };
          c.save();
          c.translate(x + w.w / 2, top + i * L.lh + L.size / 2);
          c.scale(sc, sc);
          c.translate(-(x + w.w / 2), -(top + i * L.lh + L.size / 2));
          c.filter = p < 0.98 ? `blur(${(1 - p) * 8}px)` : "none";
          drawLaid(one, x, top + i * L.lh, W, ink, p);
          c.restore();
        }
        if (w.acc >= 0 && !keyBox.length) keyBox.push(x, top + i * L.lh + L.size * 1.05, w.w);
        x += w.w + sp;
      }
    });
    if (keyBox.length) {
      const [kx, ky, kw] = keyBox;
      const u = ease(clamp((s - 0.15 - wi * 0.13) / 0.35));
      c.fillStyle = accent;
      c.fillRect(kx + kw / 2 - (kw / 2) * u, ky, kw * u, 6);
    }
    if (l.sub) text(l.sub, W / 2, top + L.height + 90, 40, F.medium, soft, rise(s, 0.3 + wi * 0.13), "center", W - 2 * M);
  }

  /** deck-deal-flyin: a deck sits ready, then its cards are dealt into a grid, faster and faster */
  function deckDeal(l: Line, s: number) {
    const top = header(l, s);
    const items = itemsOf(l, 6);
    const n = items.length;
    const cols = 2, cw = (W - 2 * M - 24) / 2, ch = 190;
    const deckX = W / 2 - cw / 2, deckY = H * 0.82;
    items.forEach((it, i) => {
      const t0 = 0.5 + 0.22 * (1 - (1 - i / n) ** 1.5) * n * 0.6;
      const k = ease(clamp((s - t0) / 0.3));
      const gx = M + (i % cols) * (cw + 24), gy = top + Math.floor(i / cols) * (ch + 24);
      const x = deckX + (gx - deckX) * k, y = deckY - i * 4 + (gy - deckY + i * 4) * k;
      const rot = (1 - k) * (0.18 * (i % 2 ? 1 : -1));
      c.save();
      c.translate(x + cw / 2, y + ch / 2);
      c.rotate(rot);
      c.translate(-(x + cw / 2), -(y + ch / 2));
      card(x, y, cw, ch, 22, 1);
      if (k > 0.5) {
        tile(x + 20, y + 20, 56, it.icon, k);
        text(plain(it.label), x + 20, y + 130, 34, F.black, ink, k, "left", cw - 40);
        if (it.sub || it.number) text(plain(it.sub || it.number), x + 20, y + 166, 24, F.medium, soft, k, "left", cw - 40);
      }
      c.restore();
    });
  }

  /** list-stack-press: cards fly up and stack; each landing presses the stack down, and a counter ticks */
  function listPress(l: Line, s: number) {
    const items = itemsOf(l, 5);
    const n = items.length;
    const beat = 0.4 * tempo, cw = W - 2 * M, ch = 130;
    const base = H * 0.78;
    let landed = 0;
    items.forEach((_, i) => {
      if (s > 0.3 + i * beat + 0.3) landed = i + 1;
    });
    const lastLand = 0.3 + (landed - 1) * beat + 0.3;
    const press = landed > 0 ? Math.sin(clamp((s - lastLand) / 0.27) * Math.PI) * 6 * (1 - clamp((s - lastLand) / 0.27)) : 0;
    items.forEach((it, i) => {
      const t0 = 0.3 + i * beat;
      const k = ease(clamp((s - t0) / 0.3));
      if (k <= 0) return;
      const y = base - (i + 1) * (ch + 16) + (1 - k) * 600 + (i < landed - 1 ? press : 0);
      const rot = (1 - k) * (i % 2 ? 0.035 : -0.035);
      c.save();
      c.translate(W / 2, y + ch / 2);
      c.rotate(rot);
      c.scale(1 + 0.06 * (1 - k), 1 + 0.06 * (1 - k));
      c.translate(-W / 2, -(y + ch / 2));
      card(M, y, cw, ch, 24, 1);
      tile(M + 24, y + 30, 70, it.icon, 1);
      text(plain(it.label), M + 120, y + 78, 40, F.black, ink, 1, "left", cw - 260);
      const hl = ease(clamp((s - t0 - 0.35) / 0.3));
      c.fillStyle = accent;
      c.fillRect(M, y + ch - 8, cw * hl, 6);
      c.restore();
    });
    // the counter rolls up one per card
    text(String(landed), W - M, 210, 140, F.black, accentInk, rise(s, 0), "right", 300);
    text(plain(l.kicker || "done"), W - M, 250, 28, F.mono, soft, rise(s, 0), "right", 400);
    const L = lay(mainOf(l), 70, F.black, W - 2 * M - 220, 3);
    drawLaid(L, M, 140, W - 2 * M - 220, ink, rise(s, 0));
    if (n && s > 0.3 + n * beat + 0.4) {
      const gx = ((s - 0.3 - n * beat - 0.4) / 0.6) * (W + 400) - 200;
      const g = c.createLinearGradient(gx - 120, 0, gx + 120, 0);
      g.addColorStop(0, "rgba(255,255,255,0)");
      g.addColorStop(0.5, "rgba(255,255,255,.12)");
      g.addColorStop(1, "rgba(255,255,255,0)");
      c.fillStyle = g;
      c.fillRect(0, base - n * (ch + 16), W, n * (ch + 16));
    }
  }

  /** radial-wave: a grid of dots ripples out from the centre, leaving the number or idea in the middle */
  function radialWave(l: Line, s: number) {
    const cols = 11, rows = 19, gx = W / (cols + 1), gy = H / (rows + 1);
    const cx = W / 2, cy = H * 0.46;
    for (let r0 = 1; r0 <= rows; r0++)
      for (let c0 = 1; c0 <= cols; c0++) {
        const x = c0 * gx, y = r0 * gy;
        const d = Math.hypot(x - cx, y - cy) / 900;
        const t1 = s - 0.1 - d * 1.1;
        const t2 = s - 1.6 - (1.3 - d) * 0.9;
        const p1 = clamp(t1 / 0.35), p2 = clamp(t2 / 0.35);
        const pulse = Math.sin(p1 * Math.PI) * 0.5 + Math.sin(p2 * Math.PI) * 0.4;
        const sc = p1 > 0 ? 1 + pulse : 0;
        if (sc <= 0) continue;
        c.fillStyle = rgba(pulse > 0.15 ? accent : ink, 0.25 + 0.6 * pulse);
        c.beginPath();
        c.arc(x, y, 5 * sc, 0, Math.PI * 2);
        c.fill();
      }
    const pad = c.createRadialGradient(cx, cy, 30, cx, cy, 300);
    pad.addColorStop(0, rgba(bg, 0.95));
    pad.addColorStop(1, rgba(bg, 0));
    c.fillStyle = pad;
    c.fillRect(0, cy - 300, W, 600);
    const big = l.number ? plain(l.number) : "";
    if (big) {
      const size = Math.min(190, fit(big, F.black, 190, W - 2 * M));
      text(countUp(big, ease(clamp((s - 0.4) / 1.0))), cx, cy + size * 0.36, size, F.black, accentInk, rise(s, 0.3), "center", W);
      const label = plain(l.label || mainOf(l));
      const L = lay(label, 48, F.bold, W - 2 * M, 2, "center");
      drawLaid(L, M, cy + size * 0.6, W - 2 * M, ink, rise(s, 0.7));
    } else {
      const L = lay(mainOf(l), 88, F.black, W - 2 * M, 3, "center");
      drawLaid(L, M, cy - L.height / 2, W - 2 * M, ink, rise(s, 0.4));
    }
    if (l.kicker) text(plain(l.kicker), W / 2, cy - 250, 30, F.medium, soft, rise(s, 0), "center", W - 2 * M);
  }

  /** document-typewriter-reveal: a document window writes itself behind a single accent pen tip */
  function docTypewriter(l: Line, s: number) {
    const lines = itemsOf(l, 6);
    const wx = M - 10, wy = H * 0.2, ww = W - 2 * M + 20, wh = H * 0.62;
    const a = rise(s, 0);
    c.save();
    c.globalAlpha = a;
    c.shadowColor = rgba(accent, 0.4);
    c.shadowBlur = 60;
    c.fillStyle = "#f7f5ef";
    c.beginPath();
    c.roundRect(wx, wy, ww, wh, 26);
    c.fill();
    c.shadowColor = "transparent";
    c.fillStyle = "#ebe7dd";
    c.beginPath();
    c.roundRect(wx, wy, ww, 56, [26, 26, 0, 0]);
    c.fill();
    ["#ff5f57", "#febc2e", "#28c840"].forEach((col, i) => {
      c.fillStyle = col;
      c.beginPath();
      c.arc(wx + 30 + i * 24, wy + 28, 7, 0, Math.PI * 2);
      c.fill();
    });
    c.restore();
    // title then lines, each revealed left to right behind a pen tip
    const blocks = [{ t: plain(mainOf(l)), size: 52, font: F.black }, ...lines.map((x) => ({ t: plain(x.label + (x.sub ? ` — ${x.sub}` : "")), size: 32, font: F.medium }))];
    let y = wy + 130;
    const per = 0.32 * tempo;
    blocks.forEach((b, i) => {
      const k = clamp((s - 0.3 - i * per) / per);
      if (k <= 0) return;
      c.save();
      c.font = font(b.font, b.size);
      const tw = Math.min(ww - 80, c.measureText(b.t).width);
      c.beginPath();
      c.rect(wx + 40, y - b.size, tw * k + 4, b.size * 1.4);
      c.clip();
      text(b.t, wx + 40, y, b.size, b.font, i === 0 ? "#15161a" : "#3b3d44", 1, "left", ww - 80);
      c.restore();
      if (k < 1) {
        c.fillStyle = accent;
        c.fillRect(wx + 40 + tw * k + 2, y - b.size * 0.85, 4, b.size);
      }
      if (i === 0 && k >= 1) {
        c.fillStyle = rgba(accent, 0.25 * ease(clamp((s - 0.3 - per) / 0.3)));
        c.fillRect(wx + 36, y - b.size * 0.85, tw + 8, b.size * 1.1);
      }
      y += b.size * 1.9;
    });
    if (l.kicker) text(plain(l.kicker), wx + ww / 2, wy + 37, 22, F.medium, "rgba(20,20,20,.55)", a, "center", ww - 200);
  }

  /* ---------- video-shotcraft ports, batch 4: effects, interaction and openings ---------- */

  const ICONS = ["video", "chat", "star", "chart", "rocket", "users", "check", "sparkle"];
  const darkInk = "#111316";
  const panelFill = dark ? mix(bg, "#ffffff", 0.08) : "#ffffff";

  /** score-slam: a score card hangs in front of the lens, slams onto the screen, and the impact shakes the frame */
  function scoreSlam(l: Line, s: number) {
    const big = plain(l.number || keyWordOf(mainOf(l)));
    const hit = 0.5;
    const k = s < 0.28 ? 0 : clamp((s - 0.28) / (hit - 0.28));
    const fall = k * k * k;
    const after = s - hit;
    const spring = after > 0 ? 1 + 0.035 * Math.exp(-after / 0.12) * Math.cos(after * 30) - 0.035 * Math.exp(-after / 0.05) : 0.965;
    const sc = s < hit ? 2.6 - 1.635 * fall : spring;
    const shake = after > 0 ? 18 * Math.exp(-after / 0.07) * Math.sin(after * 90) : 0;
    const cw = W - 2 * M, ch = 330, cx = W / 2, cy = H * 0.36;
    c.save();
    c.translate(0, shake);
    if (after > 0 && after < 0.6) {
      const r = easeOut3(clamp(after / 0.45)) * 520;
      c.strokeStyle = rgba(accent, 0.8 * (1 - clamp(after / 0.6)));
      c.lineWidth = 10 * (1 - clamp(after / 0.6)) + 1;
      c.beginPath();
      c.arc(cx, cy, r, 0, Math.PI * 2);
      c.stroke();
      for (let i = 0; i < 16; i++) {
        const a = rnd(i, 71) * Math.PI * 2, sp = 300 + rnd(i, 72) * 500, tt = clamp(after / 0.55);
        const x = cx + Math.cos(a) * sp * easeOut3(tt), y = cy + Math.sin(a) * sp * easeOut3(tt) + 400 * tt * tt;
        c.fillStyle = rgba(i % 3 ? accent : "#ffffff", 1 - tt);
        c.save();
        c.translate(x, y);
        c.rotate(a + tt * 6);
        c.fillRect(-7, -3, 14 + rnd(i, 73) * 16, 6);
        c.restore();
      }
    }
    c.save();
    c.translate(cx, cy);
    c.scale(sc, sc);
    c.rotate(s < hit ? 0.09 * (1 - fall) : 0);
    c.translate(-cx, -cy);
    c.filter = s < hit && fall < 0.9 ? `blur(${10 * (1 - fall)}px)` : "none";
    c.globalAlpha = clamp(s / 0.2);
    c.fillStyle = panelFill;
    c.shadowColor = "rgba(0,0,0,.45)";
    c.shadowBlur = 50;
    c.shadowOffsetY = 20;
    c.beginPath();
    c.roundRect(cx - cw / 2, cy - ch / 2, cw, ch, 30);
    c.fill();
    c.shadowColor = "transparent";
    c.strokeStyle = rgba(accent, 0.6);
    c.lineWidth = 2;
    c.stroke();
    c.globalAlpha = 1;
    c.filter = "none";
    const second = after > 0.1 ? 1 + 0.16 * Math.exp(-(after - 0.1) / 0.08) : 1;
    const size = Math.min(170, fit(big, F.black, 170, cw - 80));
    c.save();
    c.translate(cx, cy + 20);
    c.scale(second, second);
    text(big, 0, size * 0.36, size, F.black, accentInk, 1, "center", cw);
    c.restore();
    if (l.label) text(plain(l.label), cx, cy + ch / 2 - 30, 30, F.bold, soft, 1, "center", cw - 60);
    c.restore();
    if (l.kicker && after > 0.15) {
      const ka = ease(clamp((after - 0.15) / 0.25));
      c.font = font(F.mono, 24);
      const kw = c.measureText(plain(l.kicker).toUpperCase()).width + 40;
      c.fillStyle = rgba(accent, ka);
      c.beginPath();
      c.roundRect(cx - kw / 2, cy - ch / 2 - 22 - (1 - ka) * 20, kw, 44, 22);
      c.fill();
      text(plain(l.kicker).toUpperCase(), cx, cy - ch / 2 + 8 - (1 - ka) * 20, 24, F.mono, onAccent, ka, "center", kw);
    }
    c.restore();
    if (after > 0 && after < 0.07) {
      c.fillStyle = `rgba(255,255,255,${0.45 * (1 - after / 0.07)})`;
      c.fillRect(0, 0, W, H);
    }
    const title = l.number ? mainOf(l) : l.sub;
    if (title && after > 0.35) {
      const L = lay(title, 64, F.black, W - 2 * M, 3, "center");
      drawLaid(L, M, cy + ch / 2 + 90 + (1 - rise(after - 0.35, 0)) * 30, W - 2 * M, ink, rise(after - 0.35, 0));
    }
    if (l.number && l.sub && after > 0.8) text(l.sub, W / 2, H * 0.86, 36, F.medium, soft, rise(after - 0.8, 0), "center", W - 2 * M);
  }

  /** scan-bracket-sweep: a document lands, corner brackets close in, and a band of light reads it top to bottom */
  function scanBracket(l: Line, s: number) {
    const rows = itemsOf(l, 7);
    const dw = W - 2 * M, dh = 200 + rows.length * 78, dx = M, dy = H * 0.5 - dh / 2;
    const land = easeBack(clamp((s - 0.1) / 0.4));
    if (l.kicker) text(plain(l.kicker), W / 2, dy - 110, 30, F.medium, soft, rise(s, 0), "center", W - 2 * M);
    c.save();
    c.globalAlpha = clamp(land);
    c.translate(W / 2, H / 2);
    c.scale(0.9 + 0.1 * land, 0.9 + 0.1 * land);
    c.translate(-W / 2, -H / 2);
    c.fillStyle = panelFill;
    c.shadowColor = "rgba(0,0,0,.35)";
    c.shadowBlur = 40 * land;
    c.shadowOffsetY = 18 * land;
    c.beginPath();
    c.roundRect(dx, dy, dw, dh, 18);
    c.fill();
    c.restore();
    const ta = clamp(land);
    const L = lay(mainOf(l), 52, F.black, dw - 80, 2);
    drawLaid(L, dx + 40, dy + 44, dw - 80, ink, ta);
    const y0 = dy + 64 + L.height;
    c.fillStyle = rgba(ink, 0.15 * ta);
    c.fillRect(dx + 40, y0 - 14, dw - 80, 2);
    // the scan band: five passes, slow at the ends and fast in the middle
    const sp = s - 0.75;
    const passes = 4, per = 0.55 * tempo;
    const u = clamp(sp / (per * passes));
    const ph = sp > 0 ? Math.min(passes, sp / per) : 0;
    const leg = Math.floor(Math.min(ph, passes - 0.0001)), frac = ph - leg;
    const dir = leg % 2 === 0 ? 1 : -1;
    const pos = sp <= 0 ? -1 : u >= 1 ? -1 : dir > 0 ? (1 - Math.cos(frac * Math.PI)) / 2 : (1 + Math.cos(frac * Math.PI)) / 2;
    const vel = Math.sin(frac * Math.PI);
    const by = dy + pos * dh;
    rows.forEach((it, i) => {
      const ry = y0 + 40 + i * 78;
      const lit = pos >= 0 ? clamp(1 - Math.abs(by - ry + 14) / 70) : 0;
      if (lit > 0) {
        c.fillStyle = rgba(accent, 0.18 * lit);
        c.fillRect(dx + 20, ry - 46, dw - 40, 64);
      }
      text(plain(it.label), dx + 40, ry, 32, F.bold, ink, ta, "left", dw * 0.6);
      const right = plain(it.number || it.sub || "");
      if (right) text(right, dx + dw - 40, ry, 28, F.mono, lit > 0.3 ? accentInk : soft, ta, "right", dw * 0.35);
      c.fillStyle = rgba(ink, 0.07 * ta);
      c.fillRect(dx + 40, ry + 22, dw - 80, 1.5);
    });
    if (pos >= 0) {
      c.save();
      c.beginPath();
      c.rect(dx, dy, dw, dh);
      c.clip();
      const trail = 30 + 160 * vel;
      const g = c.createLinearGradient(0, by, 0, by - dir * trail);
      g.addColorStop(0, rgba(accent, 0.35));
      g.addColorStop(1, rgba(accent, 0));
      c.fillStyle = g;
      c.fillRect(dx, Math.min(by, by - dir * trail), dw, trail);
      c.shadowColor = accent;
      c.shadowBlur = 24;
      c.fillStyle = mix(accent, "#ffffff", 0.5);
      c.fillRect(dx, by - 1.5, dw, 3);
      c.restore();
    }
    // corner brackets drop in from outside and settle with a small overshoot
    const bk = easeBack(clamp((s - 0.35) / 0.35));
    if (bk > 0) {
      const off = 40 * (1 - bk) - 14, arm = 60;
      c.strokeStyle = ink;
      c.lineWidth = 5;
      c.lineCap = "round";
      c.globalAlpha = clamp(bk * 2);
      for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const x = sx < 0 ? dx - off : dx + dw + off, y = sy < 0 ? dy - off : dy + dh + off;
        c.beginPath();
        c.moveTo(x, y - sy * arm);
        c.lineTo(x, y);
        c.lineTo(x - sx * arm, y);
        c.stroke();
      }
      c.globalAlpha = 1;
      c.lineCap = "butt";
    }
  }

  /** corner-spotlight-reveal: from the dark, a spotlight in the top corner grows until the whole slide is lit */
  function spotlightReveal(l: Line, s: number) {
    const L = lay(mainOf(l), 96, F.black, W - 2 * M, 4);
    const top = H * 0.3;
    if (l.kicker) text(plain(l.kicker), M, top - 40, 30, F.medium, accentInk, 1, "left", W - 2 * M);
    drawLaid(L, M, top, W - 2 * M, ink, 1);
    const items = l.items.slice(0, 4);
    items.forEach((it, i) => {
      const y = top + L.height + 60 + i * 120;
      card(M, y, W - 2 * M, 100, 22, 1);
      tile(M + 18, y + 18, 64, it.icon, 1);
      text(plain(it.label), M + 104, y + 62, 34, F.bold, ink, 1, "left", W - 2 * M - 140);
    });
    if (!items.length && l.sub) text(l.sub, M, top + L.height + 70, 40, F.medium, soft, 1, "left", W - 2 * M);
    const r = 60 + ease(clamp((s - 0.15) / (1.5 * tempo))) * 1700;
    const g = c.createRadialGradient(0, 0, Math.max(1, r * 0.55), 0, 0, r);
    const night = dark ? "#050506" : "#0c0d10";
    g.addColorStop(0, rgba(night, 0));
    g.addColorStop(1, rgba(night, 0.97));
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);
    if (r < 1700) {
      const g2 = c.createRadialGradient(0, 0, 0, 0, 0, r * 0.6);
      g2.addColorStop(0, "rgba(255,255,255,.12)");
      g2.addColorStop(1, "rgba(255,255,255,0)");
      c.fillStyle = g2;
      c.fillRect(0, 0, W, H);
    }
  }

  /** riso-misregistration-hit: the title slams in and splits into two ink plates that wobble, then snap into register */
  function risoHit(l: Line, s: number) {
    // halftone sun, rolled on from the top
    const sx = W * 0.72, sy = H * 0.36, R = 240;
    const roll = ease(clamp(s / 0.5));
    for (let y = -R; y <= R; y += 18)
      for (let x = -R; x <= R; x += 18) {
        const d = Math.hypot(x, y) / R;
        if (d > 1 || sy + y > sy - R + roll * 2 * R) continue;
        c.fillStyle = rgba(accent2, 0.85);
        c.beginPath();
        c.arc(sx + x, sy + y, 7.5 * (1 - d * 0.75), 0, Math.PI * 2);
        c.fill();
      }
    const raw = plain(mainOf(l)).toUpperCase();
    const L = lay(raw, 150, F.black, W - 2 * M, 4);
    const top = H * 0.32;
    const hit = 0.55, a = s - hit;
    const inK = clamp((s - 0.3) / (hit - 0.3));
    if (inK <= 0) return;
    const sc = a < 0 ? 1.4 - 0.4 * inK * inK : 1 + (a < 0.13 ? 0.012 * Math.sin((a / 0.13) * Math.PI) : 0);
    const snapAt = 1.45 * tempo;
    const wob = a > 0 && s < snapAt ? 22 * Math.cos(a * 24) * Math.exp(-a / 0.45) + 9 : 0;
    c.save();
    c.translate(W / 2, top + L.height / 2);
    c.scale(sc, sc);
    c.translate(-W / 2, -(top + L.height / 2));
    if (wob) {
      c.globalCompositeOperation = dark ? "screen" : "multiply";
      drawLaid(L, M - wob, top - wob * 0.25, W - 2 * M, accent, 1);
      drawLaid(L, M + wob, top + wob * 0.25, W - 2 * M, accent2, 1);
      c.globalCompositeOperation = "source-over";
    } else drawLaid(L, M, top, W - 2 * M, a < 0 ? ink : ink, inK);
    c.restore();
    if (s >= snapAt) {
      const st = easeBack(clamp((s - snapAt) / 0.25));
      const cx = W - M - 90, cy = top + L.height + 120;
      c.save();
      c.translate(cx, cy);
      c.rotate(-0.2);
      c.scale(1.6 - 0.6 * st, 1.6 - 0.6 * st);
      c.globalAlpha = clamp(st * 1.5);
      c.strokeStyle = accent2;
      c.lineWidth = 5;
      c.beginPath();
      c.arc(0, 0, 80, 0, Math.PI * 2);
      c.stroke();
      c.lineWidth = 2;
      c.beginPath();
      c.arc(0, 0, 66, 0, Math.PI * 2);
      c.stroke();
      c.globalAlpha = 1;
      text(plain(l.kicker || "on point").toUpperCase(), 0, 10, 22, F.mono, accent2, clamp(st * 1.5), "center", 130);
      c.restore();
    }
    if (l.sub) text(l.sub, M, H * 0.86, 38, F.medium, soft, rise(s - snapAt, 0), "left", W - 2 * M - 200);
  }

  /** reticle-lock-on: corner brackets fly in from off screen, overshoot, and bite onto one card */
  function reticleLock(l: Line, s: number) {
    const top = header(l, s);
    const items = itemsOf(l, 6);
    const cols = 2, gap = 22, cw = (W - 2 * M - gap) / 2, ch = 200;
    const target = Math.min(items.length - 1, 1);
    const lock = 1.45;
    const locked = s >= lock;
    items.forEach((it, i) => {
      const x = M + (i % cols) * (cw + gap), y = top + Math.floor(i / cols) * (ch + gap);
      const a = rise(s, 0.1 + i * 0.05) * (locked && i !== target ? 0.45 : 1);
      card(x, y, cw, ch, 22, a);
      tile(x + 20, y + 20, 60, it.icon, a);
      text(plain(it.label), x + 20, y + 130, 32, F.black, ink, a, "left", cw - 40);
      if (it.sub || it.number) text(plain(it.sub || it.number), x + 20, y + 168, 24, F.medium, soft, a, "left", cw - 40);
    });
    const tx = M + (target % cols) * (cw + gap), ty = top + Math.floor(target / cols) * (ch + gap);
    const fly = easeOut3(clamp((s - 0.45) / 0.35));
    const shr = clamp((s - 0.65) / 0.8);
    const zoom = shr < 0.6 ? 2.2 - 1.26 * ease(shr / 0.6) : 0.94 + 0.06 * ease((shr - 0.6) / 0.4);
    const pulse = locked ? 1 - 0.04 * Math.sin(clamp((s - lock) / 0.15) * Math.PI) : 1;
    const ox = (1 - fly) * 500, oy = (1 - fly) * 700;
    if (fly > 0) {
      const w = cw * zoom * pulse + 24, h = ch * zoom * pulse + 24;
      const cx = tx + cw / 2 + ox, cy = ty + ch / 2 + oy;
      if (locked) {
        c.strokeStyle = rgba(accent, 0.9);
        c.lineWidth = 3;
        c.beginPath();
        c.roundRect(tx, ty, cw, ch, 22);
        c.stroke();
      }
      c.lineCap = "round";
      const arm = 34;
      for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const x = cx + (sx * w) / 2, y = cy + (sy * h) / 2;
        for (const [col, lw] of [["#ffffff", 9], [accent, 5]] as const) {
          c.strokeStyle = col;
          c.lineWidth = lw;
          c.beginPath();
          c.moveTo(x, y - sy * arm);
          c.lineTo(x, y);
          c.lineTo(x - sx * arm, y);
          c.stroke();
        }
      }
      c.lineCap = "butt";
      c.strokeStyle = rgba(accent, 0.6);
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(cx - 12, cy);
      c.lineTo(cx + 12, cy);
      c.moveTo(cx, cy - 12);
      c.lineTo(cx, cy + 12);
      c.stroke();
    }
    if (locked) {
      const pa = easeBack(clamp((s - lock - 0.05) / 0.3));
      const label = `● ${plain(items[target].label)}`;
      c.font = font(F.bold, 26);
      const pw = c.measureText(label).width + 44;
      const px = Math.min(W - M - pw, Math.max(M, tx + cw / 2 - pw / 2)), py = ty - 70 + (1 - pa) * 14;
      c.globalAlpha = clamp(pa);
      c.fillStyle = darkInk;
      c.beginPath();
      c.roundRect(px, py, pw, 50, 25);
      c.fill();
      c.globalAlpha = 1;
      text(label, px + 22, py + 34, 26, F.bold, "#ffffff", clamp(pa), "left", pw);
    }
  }

  /** hit-counter: cards slam into slots one by one; every hit freezes the frame, pops a number and bumps a combo */
  function hitCombo(l: Line, s: number) {
    const items = itemsOf(l, 3);
    const beat = 0.62 * tempo, first = 0.45;
    // global hit-stop: the whole frame freezes for two frames at each impact
    let t = s;
    for (let i = 0; i < items.length; i++) {
      const h = first + i * beat + 0.3;
      if (s > h) t -= Math.min(s - h, 0.066);
    }
    const L = lay(mainOf(l), 70, F.black, W - 2 * M - 200, 3);
    drawLaid(L, M, 150, W - 2 * M - 200, ink, rise(s, 0));
    let hits = 0;
    const slotH = 170, gap = 34, y0 = H * 0.36;
    items.forEach((it, i) => {
      const y = y0 + i * (slotH + gap);
      c.setLineDash([10, 10]);
      c.strokeStyle = rgba(ink, 0.25);
      c.lineWidth = 2;
      c.beginPath();
      c.roundRect(M, y, W - 2 * M, slotH, 24);
      c.stroke();
      c.setLineDash([]);
      text(String(i + 1).padStart(2, "0"), M + 24, y + 40, 22, F.mono, soft, 1, "left", 80);
      const t0 = first + i * beat, k = clamp((t - t0) / 0.3);
      if (k <= 0) return;
      const land = t - t0 - 0.3;
      if (land >= 0) hits = i + 1;
      const fall = k * k;
      const sq = land >= 0 ? 0.12 * Math.exp(-land / 0.06) : 0;
      const cy = y - (1 - fall) * 600;
      c.save();
      c.translate(W / 2, cy + slotH);
      c.scale(1 + sq, land >= 0 ? 1 - sq : 1 + 0.15 * (1 - fall));
      c.translate(-W / 2, -(cy + slotH));
      c.fillStyle = land >= 0 && land < 0.05 ? "#ffffff" : dark ? mix(surface, bg, 0.1) : "#ffffff";
      c.shadowColor = "rgba(0,0,0,.35)";
      c.shadowBlur = 30;
      c.shadowOffsetY = 12;
      c.beginPath();
      c.roundRect(M, cy, W - 2 * M, slotH, 24);
      c.fill();
      c.restore();
      tile(M + 28, cy + 45, 80, it.icon, 1);
      text(plain(it.label), M + 136, cy + 100, 40, F.black, dark ? darkInk : ink, 1, "left", W - 2 * M - 170);
      if (land >= 0 && land < 0.6) {
        const r = easeOut3(clamp(land / 0.4)) * 360;
        c.strokeStyle = rgba("#ffffff", 1 - clamp(land / 0.4));
        c.lineWidth = 6;
        c.beginPath();
        c.ellipse(W / 2, y + slotH, r, r * 0.3, 0, 0, Math.PI * 2);
        c.stroke();
        for (let k2 = 0; k2 < 8; k2++) {
          const ang = (k2 / 8) * Math.PI * 2, d = easeOut3(clamp(land / 0.3)) * 110;
          c.fillStyle = rgba(accent, 1 - clamp(land / 0.35));
          c.fillRect(W / 2 + Math.cos(ang) * (W / 2 - M) * 0.9 * (k2 % 2 ? 1 : -1) * 0.5 + Math.cos(ang) * d, y + slotH + Math.sin(ang) * d * 0.4, 10, 10);
        }
      }
      if (land >= 0) {
        const dmg = plain(it.number || "+1");
        const da = land < 0.9 ? 1 : 1 - clamp((land - 0.9) / 0.3);
        c.save();
        c.translate(W - M - 30, y - 10 - easeOut3(clamp(land / 0.5)) * 50);
        c.transform(1, 0, -0.2, 1, 0, 0);
        text(dmg, 4, 4, 58, F.black, "rgba(0,0,0,.6)", da, "right", 300);
        text(dmg, 0, 0, 58, F.black, accentInk, da, "right", 300);
        c.restore();
      }
    });
    if (hits > 0) {
      const lastHit = first + (hits - 1) * beat + 0.3;
      const pop = 1 + 0.3 * Math.exp(-(t - lastHit) / 0.1);
      const size = 90 + hits * 25;
      c.save();
      c.translate(W - M, 230);
      c.scale(pop, pop);
      c.transform(1, 0, -0.2, 1, 0, 0);
      text(`×${hits}`, 0, 0, size, F.black, accentInk, 1, "right", 400);
      c.restore();
      for (let k2 = 0; k2 < items.length; k2++) {
        c.fillStyle = k2 < hits ? accent : rgba(ink, 0.15);
        c.fillRect(W - M - (items.length - k2) * 46 + 6, 260, 40, 10);
      }
    }
    if (l.sub && hits === items.length) text(l.sub, M, H * 0.92, 38, F.bold, ink, rise(t - (first + (items.length - 1) * beat + 0.6), 0), "left", W - 2 * M);
  }

  /** aurora-bloom-bg-flip: a soft aurora rises on a pale stage, the stage drops to dark, and the line changes */
  function auroraFlip(l: Line, s: number) {
    const flipAt = 1.05 * tempo;
    const f = ease(clamp((s - flipAt) / 0.35));
    const light = dark ? "#ecebe6" : mix(bg, "#ffffff", 0.4), night = dark ? bg : "#101114";
    c.fillStyle = mix(light, night, f);
    c.fillRect(0, 0, W, H);
    const rise0 = ease(clamp(s / 1.0));
    const blobs: [string, number, number, number][] = [
      [accent, 0.35, 0.0, 420],
      [accent2, 0.6, 0.12, 300],
      [mix(accent, accent2, 0.5), 0.5, 0.25, 360],
    ];
    blobs.forEach(([col, x, d, r], i) => {
      const bx = W * x + Math.sin(s * 0.8 + i) * 40, by = H * (1.15 - 0.55 * rise0) + d * 200 + Math.cos(s * 0.6 + i) * 30;
      const rr = r * (1 - 0.06 * f);
      const g = c.createRadialGradient(bx, by, 0, bx, by, rr);
      g.addColorStop(0, rgba(col, 0.7 - 0.25 * f));
      g.addColorStop(1, rgba(col, 0));
      c.fillStyle = g;
      c.fillRect(0, 0, W, H);
    });
    const A = plain(l.kicker || l.sub || "Before");
    const out = clamp((s - flipAt + 0.25) / 0.3);
    if (out < 1) {
      c.save();
      c.filter = out > 0 ? `blur(${out * 16}px)` : "none";
      const LA = lay(A, 92, F.black, W - 2 * M, 3, "center");
      drawLaid(LA, M, H * 0.42 - LA.height / 2 - out * 30 - s * 6, W - 2 * M, "#15161a", rise(s, 0) * (1 - out));
      c.restore();
    }
    const inK = ease(clamp((s - flipAt - 0.3) / 0.45));
    if (inK > 0) {
      const col = mix(accent, "#f6f5f0", ease(clamp((s - flipAt - 0.6) / 0.5)));
      const LB = lay(plain(mainOf(l)), 104, F.black, W - 2 * M, 3, "center");
      c.save();
      c.filter = inK < 0.98 ? `blur(${(1 - inK) * 16}px)` : "none";
      drawLaid(LB, M, H * 0.42 - LB.height / 2 + (1 - inK) * 12, W - 2 * M, col, inK);
      c.restore();
    }
  }

  /** chip-grid-single-select: options land, a cursor taps one, it turns solid, the rest fade, and the answer rises */
  function chipSelect(l: Line, s: number) {
    const items = itemsOf(l, 5);
    let pick = items.findIndex((x) => /check|star/.test(x.icon));
    if (pick < 0) pick = Math.min(1, items.length - 1);
    if (l.kicker) text(plain(l.kicker), M, 150, 30, F.medium, soft, rise(s, 0), "left", W - 2 * M);
    const Q = lay(mainOf(l), 76, F.black, W - 2 * M, 3);
    drawLaid(Q, M, 180, W - 2 * M, ink, rise(s, 0.05));
    const chipH = 96, gap = 20, y0 = 180 + Q.height + 90;
    c.font = font(F.bold, 36);
    const widths = items.map((x) => c.measureText(plain(x.label)).width + 120);
    const rows: number[][] = [[]];
    let rw = 0;
    widths.forEach((w, i) => {
      if (rw + w > W - 2 * M && rows[rows.length - 1].length) {
        rows.push([]);
        rw = 0;
      }
      rows[rows.length - 1].push(i);
      rw += w + gap;
    });
    const pos: [number, number][] = [];
    rows.forEach((r0, ri) => {
      const tw = r0.reduce((a, i) => a + widths[i], 0) + gap * (r0.length - 1);
      let x = (W - tw) / 2;
      r0.forEach((i) => {
        pos[i] = [x, y0 + ri * (chipH + gap)];
        x += widths[i] + gap;
      });
    });
    const click = 1.35 * tempo;
    const settle = click + 1.0;
    const mv = ease(clamp((s - settle) / 0.5));
    items.forEach((it, i) => {
      const [x0, y] = pos[i];
      const inA = easeBack(clamp((s - 0.3 - i * 0.07) / 0.35));
      const chosen = i === pick;
      let a = clamp(inA);
      if (!chosen && s > click) a *= 1 - 0.82 * clamp((s - click) / 0.3) - 0.18 * clamp((s - settle) / 0.3);
      if (a <= 0.01) return;
      let x = x0, yy = y + (1 - inA) * 30, sc = 1;
      const w = widths[i];
      if (chosen) {
        x = x0 + ((W - w) / 2 - x0) * mv;
        yy = y + (y0 - 40 - y) * mv;
        sc = 1 - 0.12 * mv + (s > click ? 0.04 * Math.sin(clamp((s - click - 0.04) / 0.2) * Math.PI) : 0);
      }
      const fill = chosen ? clamp((s - click - 0.035) / 0.17) : 0;
      const pressed = chosen && s > click && s < click + 0.035;
      c.save();
      c.translate(x + w / 2, yy + chipH / 2);
      c.scale(sc, sc);
      c.translate(-(x + w / 2), -(yy + chipH / 2));
      c.globalAlpha = a;
      c.fillStyle = pressed ? rgba(ink, 0.3) : mix(panelFill, ink, fill);
      c.shadowColor = "rgba(0,0,0,.25)";
      c.shadowBlur = 16 + mv * 20;
      c.shadowOffsetY = 6 + mv * 10;
      c.beginPath();
      c.roundRect(x, yy, w, chipH, chipH / 2);
      c.fill();
      c.restore();
      icon(it.icon, x + 34, yy + 30, 36, fill > 0.5 ? bg : soft);
      text(plain(it.label), x + 86, yy + 61, 36, F.bold, fill > 0.5 ? bg : ink, a, "left", w);
    });
    // the cursor arcs in from the bottom right and taps
    const [px, py] = pos[pick];
    const ca = clamp((s - 0.7) / 0.6);
    if (ca > 0 && s < settle) {
      const k = ease(ca);
      const tx = px + widths[pick] * 0.6, ty = py + chipH * 0.6;
      const cx = W + 40 + (tx - W - 40) * k, cy = H + 40 + (ty - H - 40) * k - Math.sin(k * Math.PI) * 120;
      c.save();
      c.translate(cx, cy);
      const press = s > click && s < click + 0.12 ? 0.85 : 1;
      c.scale(press, press);
      c.fillStyle = "#ffffff";
      c.strokeStyle = darkInk;
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(0, 46);
      c.lineTo(12, 34);
      c.lineTo(22, 54);
      c.lineTo(30, 50);
      c.lineTo(20, 31);
      c.lineTo(36, 31);
      c.closePath();
      c.fill();
      c.stroke();
      c.restore();
    }
    if (mv > 0) {
      const big = plain(l.number || l.sub || "");
      if (big) {
        const size = Math.min(150, fit(big, F.black, 150, W - 2 * M));
        text(big, W / 2, y0 + 120 + size * 0.8, size, F.black, accentInk, rise(s - settle - 0.2, 0), "center", W - 2 * M);
        if (l.number && l.label) text(plain(l.label), W / 2, y0 + 190 + size * 0.8, 36, F.medium, soft, rise(s - settle - 0.4, 0), "center", W - 2 * M);
      }
    }
  }

  /** type-and-filter: a query is typed, the grid filters down to one card, which slides up and is tapped */
  function filterGrid(l: Line, s: number) {
    const items = itemsOf(l, 6);
    const target = items[0];
    const query = plain(l.label || target.label);
    const sy = 170, sh = 92;
    c.fillStyle = dark ? mix(surface, bg, 0.1) : "#ffffff";
    c.beginPath();
    c.roundRect(M, sy, W - 2 * M, sh, 46);
    c.fill();
    const typing = 0.25, per = 0.07 * tempo;
    const typed = Math.max(0, Math.min(query.length, Math.floor((s - typing) / per)));
    const done = typing + query.length * per;
    c.strokeStyle = rgba(accent, typed > 0 && s < done + 0.4 ? 0.9 : 0.25);
    c.lineWidth = 3;
    c.stroke();
    icon("search", M + 32, sy + 28, 36, soft);
    text(typed ? query.slice(0, typed) : "Search…", M + 86, sy + 60, 36, F.medium, typed ? (dark ? darkInk : ink) : soft, 1, "left", W - 2 * M - 120);
    if (s < done + 0.6 && Math.floor(s * 3) % 2 === 0) {
      c.font = font(F.medium, 36);
      c.fillStyle = accent;
      c.fillRect(M + 88 + c.measureText(query.slice(0, typed)).width, sy + 26, 3, 42);
    }
    const cols = 3, gap = 18, cw = (W - 2 * M - gap * 2) / 3, ch = 200, gy = sy + sh + 50;
    const tIndex = 4;
    const cells = Array.from({ length: 9 }, (_, i) => (i === tIndex ? target : items[(i + 1) % items.length]));
    const filt = done + 0.35;
    const slide = ease(clamp((s - filt - 0.4) / 0.45));
    cells.forEach((it, i) => {
      if (i === tIndex) return;
      const k = clamp((s - filt - i * 0.03) / 0.3);
      const a = rise(s, 0.1 + i * 0.03) * (1 - k);
      if (a <= 0) return;
      const x = M + (i % cols) * (cw + gap), y = gy + Math.floor(i / cols) * (ch + gap) + k * 30;
      card(x, y, cw, ch, 20, a);
      tile(x + 18, y + 18, 52, it.icon || "sparkle", a * 0.7);
      c.fillStyle = rgba(ink, 0.12 * a);
      c.fillRect(x + 18, y + 110, cw - 50, 14);
      c.fillRect(x + 18, y + 136, cw - 80, 12);
    });
    const fx = M + (tIndex % cols) * (cw + gap), fy = gy + Math.floor(tIndex / cols) * (ch + gap);
    const zoom = 1 + 1.2 * slide;
    const x = fx + (M - fx) * slide, y = fy + (gy - fy) * slide;
    const w = cw + (W - 2 * M - cw) * slide, h = ch * (1 + 0.6 * slide);
    const a = rise(s, 0.1 + tIndex * 0.03);
    card(x, y, w, h, 22, a);
    tile(x + 18, y + 18, 52 * (1 + 0.4 * slide), target.icon, a);
    text(plain(target.label), x + 18, y + h - (target.sub ? 70 : 34), 30 * Math.min(1.5, zoom), F.black, ink, a, "left", w - 36);
    if (target.sub) text(plain(target.sub), x + 18, y + h - 28, 26, F.medium, soft, a * slide, "left", w - 36);
    const tap = filt + 0.95;
    if (s > tap) {
      const k = clamp((s - tap) / 0.45);
      for (const d of [0, 0.15]) {
        const kk = clamp(k - d);
        c.strokeStyle = rgba(accent, 1 - kk);
        c.lineWidth = 4;
        c.beginPath();
        c.arc(x + w * 0.7, y + h * 0.5, 20 + kk * 90, 0, Math.PI * 2);
        c.stroke();
      }
      c.save();
      c.shadowColor = accent;
      c.shadowBlur = 20;
      c.strokeStyle = accent;
      c.lineWidth = 4;
      c.beginPath();
      c.roundRect(x, y, w, h, 22);
      c.stroke();
      c.restore();
    }
  }

  /** voice-waveform-live: speech arrives word by word over a live waveform, then is sent as a message */
  function voiceWave(l: Line, s: number) {
    const words = plain(mainOf(l)).split(/\s+/).filter(Boolean);
    const per = 0.2 * tempo, start = 0.35;
    const talkEnd = start + words.length * per;
    const send = talkEnd + 0.35;
    const sent = ease(clamp((s - send) / 0.4));
    // the transcript: each word rises from blur, fresh words in accent
    const size = Math.min(76, fit(words.slice(0, 4).join(" "), F.black, 76, W - 2 * M));
    c.font = font(F.black, size);
    const sp = c.measureText(" ").width;
    const lines: { w: string; x: number; row: number; t: number }[] = [];
    let x = 0, row = 0;
    words.forEach((w, i) => {
      const ww = c.measureText(w).width;
      if (x + ww > W - 2 * M - 40 && x > 0) {
        row++;
        x = 0;
      }
      lines.push({ w, x, row, t: start + i * per });
      x += ww + sp;
    });
    const rows = row + 1, lh = size * 1.12;
    const by = H * 0.24, bubbleY = H * 0.3;
    const blockY = by + (bubbleY - by) * sent;
    if (sent > 0) {
      c.fillStyle = rgba(accent, sent);
      c.beginPath();
      c.roundRect(M - 10, blockY - 20, W - 2 * M + 20, rows * lh + 60, [36, 36, 8, 36]);
      c.fill();
    }
    lines.forEach((o) => {
      const k = clamp((s - o.t) / 0.15);
      if (k <= 0) return;
      const fresh = clamp(1 - (s - o.t - 0.1) / 0.25);
      const col = sent > 0.5 ? onAccent : mix(ink, accentInk, fresh);
      c.save();
      c.filter = k < 0.98 ? `blur(${(1 - k) * 6}px)` : "none";
      text(o.w, M + 20 + o.x, blockY + 20 + o.row * lh + size * 0.85 + (1 - k) * 12, size, F.black, col, k, "left", W);
      c.restore();
    });
    if (sent > 0) text(plain(l.sub || l.kicker || "Sent"), W - M, blockY + rows * lh + 90, 26, F.mono, soft, sent, "right", W - 2 * M);
    // capsule with a scrolling waveform
    const py = H * 0.68, ph = 150;
    c.fillStyle = dark ? mix(surface, bg, 0.15) : "#ffffff";
    c.shadowColor = "rgba(0,0,0,.3)";
    c.shadowBlur = 40;
    c.beginPath();
    c.roundRect(M - 10, py, W - 2 * M + 20, ph, ph / 2);
    c.fill();
    c.shadowColor = "transparent";
    const env = (t: number) => (t < start - 0.1 || t > talkEnd + 0.05 ? 0 : clamp((t - start + 0.1) / 0.12) * clamp((talkEnd + 0.05 - t) / 0.12));
    const n = 30, bx0 = M + 140, bw = W - 2 * M - 170;
    const collapse = 1 - clamp((s - send) / 0.4);
    for (let i = 0; i < n; i++) {
      const t = s - (n - 1 - i) * 0.05;
      const syl = 0.45 + 0.55 * Math.abs(Math.sin(t * 13 + rnd(i, 81) * 3)) * (0.6 + 0.4 * rnd(Math.floor(t * 20), 82));
      const mid = Math.sin(((i + 0.5) / n) * Math.PI) ** 0.8;
      const h = Math.max(8, 110 * env(t) * syl * mid * collapse);
      c.fillStyle = rgba(accent, 0.35 + 0.65 * (i / n));
      c.beginPath();
      c.roundRect(bx0 + (i * bw) / n, py + ph / 2 - h / 2, bw / n - 5, h, 4);
      c.fill();
    }
    const lvl = env(s) * collapse;
    c.fillStyle = rgba(accent, 0.25 * lvl);
    c.beginPath();
    c.arc(M + 70, py + ph / 2, 46 + 16 * lvl, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = sent > 0.5 ? rgba(soft, 0.6) : accent;
    c.beginPath();
    c.arc(M + 70, py + ph / 2, 44, 0, Math.PI * 2);
    c.fill();
    icon("mic", M + 52, py + ph / 2 - 18, 36, onAccent);
  }

  /** theme-sweep-toggle: a switch is flipped and night sweeps across the schedule on a slanted line */
  function themeSweep(l: Line, s: number) {
    const top = header(l, s);
    const items = itemsOf(l, 5);
    const px = M - 10, pw = W - 2 * M + 20, rowH = 120, ph = 100 + items.length * rowH, py = top + 30;
    const flip = 0.9 * tempo;
    const knob = ease(clamp((s - flip) / 0.25));
    const sweep = ease(clamp((s - flip - 0.1) / 0.75));
    const world = (night: boolean) => {
      const base = night ? "#151821" : "#f8f5ee", txt = night ? "#eef0f6" : "#1a1b1f", sub = night ? "rgba(238,240,246,.55)" : "rgba(26,27,31,.55)";
      c.fillStyle = base;
      c.beginPath();
      c.roundRect(px, py, pw, ph, 30);
      c.fill();
      text(night ? "Tonight" : "Today", px + 30, py + 62, 34, F.black, txt, 1, "left", pw);
      items.forEach((it, i) => {
        const y = py + 100 + i * rowH;
        const hues = [accent, accent2, mix(accent, accent2, 0.5), mix(accent, "#5b8cff", 0.5)];
        const hue = hues[i % hues.length];
        c.fillStyle = rgba(hue, night ? 0.22 : 0.16);
        c.beginPath();
        c.roundRect(px + 24, y, pw - 48, rowH - 18, 18);
        c.fill();
        c.fillStyle = hue;
        c.fillRect(px + 24, y + 12, 6, rowH - 42);
        text(plain(it.label), px + 50, y + 46, 30, F.bold, txt, 1, "left", pw - 260);
        text(plain(it.number || it.sub || ""), px + pw - 44, y + 46, 24, F.mono, sub, 1, "right", 200);
        if (night && i === 0 && sweep >= 1) {
          c.save();
          c.shadowColor = accent;
          c.shadowBlur = 20 * ease(clamp((s - flip - 0.9) / 0.3));
          c.strokeStyle = rgba(accent, ease(clamp((s - flip - 0.9) / 0.3)));
          c.lineWidth = 3;
          c.beginPath();
          c.roundRect(px + 24, y, pw - 48, rowH - 18, 18);
          c.stroke();
          c.restore();
        }
      });
      // the switch
      const tx = px + pw - 150, ty = py + 26;
      c.fillStyle = night ? "#2b3142" : "#e6e1d6";
      c.beginPath();
      c.roundRect(tx, ty, 120, 56, 28);
      c.fill();
      const kx = tx + 28 + 64 * knob;
      c.fillStyle = night ? "#dfe4ff" : "#ffb84d";
      c.beginPath();
      c.arc(kx, ty + 28, 22, 0, Math.PI * 2);
      c.fill();
      if (knob > 0.5) {
        c.fillStyle = "#2b3142";
        c.beginPath();
        c.arc(kx + 9, ty + 20, 18, 0, Math.PI * 2);
        c.fill();
      }
    };
    c.save();
    c.globalAlpha = rise(s, 0.1);
    world(false);
    if (sweep > 0) {
      const slant = Math.tan((15 * Math.PI) / 180) * ph;
      const ex = px + pw + slant - sweep * (pw + slant * 2);
      c.save();
      c.beginPath();
      c.moveTo(ex, py);
      c.lineTo(px + pw + 10, py);
      c.lineTo(px + pw + 10, py + ph);
      c.lineTo(ex + slant, py + ph);
      c.closePath();
      c.clip();
      world(true);
      c.restore();
      if (sweep < 1) {
        c.save();
        c.beginPath();
        c.roundRect(px, py, pw, ph, 30);
        c.clip();
        c.strokeStyle = "rgba(255,170,90,.55)";
        c.lineWidth = 26;
        c.beginPath();
        c.moveTo(ex - 14, py);
        c.lineTo(ex + slant - 14, py + ph);
        c.stroke();
        c.strokeStyle = "#ffffff";
        c.lineWidth = 3;
        c.beginPath();
        c.moveTo(ex, py);
        c.lineTo(ex + slant, py + ph);
        c.stroke();
        c.restore();
      }
    }
    c.restore();
  }

  /** picker-carousel-feature-cycle: options scroll through a fixed focus pill, each snapping into place */
  function pickerWheel(l: Line, s: number) {
    const items = itemsOf(l, 7);
    const n = items.length;
    const cy = H * 0.58, rowH = 120;
    if (l.kicker) text(plain(l.kicker), M, 150, 30, F.medium, soft, rise(s, 0), "left", W - 2 * M);
    const L = lay(mainOf(l), 76, F.black, W - 2 * M, 3);
    drawLaid(L, M, 180, W - 2 * M, ink, rise(s, 0.05));
    const per = 0.5 * tempo, start = 0.4;
    const step = Math.max(0, Math.min(n - 1, (s - start) / per));
    const si = Math.floor(step), fr = step - si;
    const snap = 1 - (1 - clamp(fr / 0.7)) ** 5;
    const pos = Math.min(n - 1, si + snap);
    const dock = fr > 0.7 || si >= n - 1;
    const breathe = dock ? 1 + 0.06 * Math.sin(clamp((fr - 0.7) / 0.3) * Math.PI) : 1;
    const pillX = M + 110, pillW = W - 2 * M - 110;
    c.save();
    c.translate(0, cy);
    c.scale(1, breathe);
    c.translate(0, -cy);
    c.fillStyle = dark ? mix(surface, bg, 0.1) : "#ffffff";
    c.shadowColor = "rgba(0,0,0,.3)";
    c.shadowBlur = 30;
    c.shadowOffsetY = 10;
    c.beginPath();
    c.roundRect(pillX, cy - 54, pillW, 108, 54);
    c.fill();
    c.restore();
    c.save();
    c.beginPath();
    c.rect(0, cy - rowH * 2.6, W, rowH * 5.2);
    c.clip();
    items.forEach((it, i) => {
      const d = i - pos, y = cy + d * rowH;
      const ad = Math.abs(d);
      if (ad > 2.6) return;
      const a = clamp(1 - ad * 0.38) * rise(s, 0.1);
      const sz = 44 - Math.min(ad, 2) * 7;
      const onPill = ad < 0.5;
      icon(it.icon, pillX + 34, y - sz * 0.45, sz * 0.9, onPill ? accent : rgba(soft, a));
      text(plain(it.label), pillX + 34 + sz + 18, y + sz * 0.36, sz, onPill ? F.black : F.bold, onPill ? (dark ? darkInk : ink) : soft, a, "left", pillW - 120);
    });
    c.restore();
    const bs = 84;
    c.save();
    c.shadowColor = rgba(accent, 0.5);
    c.shadowBlur = 24;
    const g = c.createLinearGradient(M, cy - bs / 2, M + bs, cy + bs / 2);
    g.addColorStop(0, mix(accent, "#000000", 0.2));
    g.addColorStop(1, accent);
    c.fillStyle = g;
    c.beginPath();
    c.roundRect(M - 10, cy - bs / 2, bs, bs, 24);
    c.fill();
    c.restore();
    icon("sparkle", M + 10, cy - 22, 44, onAccent);
  }

  /** hashtag-to-pill-materialize: a typed #tag hard-cuts into a solid pill, which shrinks onto the finished page */
  function hashtagPill(l: Line, s: number) {
    const word = plain(keyWordOf(mainOf(l))).toLowerCase().replace(/\s+/g, "");
    const tag = `#${word}`;
    const per = 0.11 * tempo, start = 0.2;
    const typed = Math.max(0, Math.min(tag.length, Math.floor((s - start) / per) + 1));
    const cut = start + tag.length * per + 0.15;
    const move = cut + 0.55, reveal = move + 0.55;
    const ic = l.items[0]?.icon || "sparkle";
    const size = Math.min(110, fit(tag, F.bold, 110, W - 2 * M - 200));
    if (s < cut) {
      if (s < start) return;
      c.font = font(F.bold, size);
      const tw = c.measureText(tag).width;
      text(tag.slice(0, typed), W / 2 - tw / 2, H * 0.47, size, F.bold, soft, 1, "left", W);
      c.fillStyle = accent2;
      c.fillRect(W / 2 - tw / 2 + c.measureText(tag.slice(0, typed)).width + 6, H * 0.47 - size * 0.8, 6, size);
      return;
    }
    c.font = font(F.bold, size);
    const pw = c.measureText(word).width + size * 1.9, ph = size * 1.6;
    const k = ease(clamp((s - move) / 0.55));
    const sc = 1 - 0.55 * k;
    const tx = M + (pw * 0.45) / 2, ty = 260;
    const cx = W / 2 + (tx - W / 2) * k, cy = H * 0.47 - size * 0.32 + (ty - H * 0.47 + size * 0.32) * k;
    const page = s >= reveal;
    if (page) {
      const PL = lay(mainOf(l), 80, F.serif, W - 2 * M, 3);
      if (l.kicker) text(plain(l.kicker), M, 170, 24, F.mono, soft, 1, "left", W - 2 * M);
      drawLaid(PL, M, 340, W - 2 * M, ink, 1);
      const body = l.items.length ? l.items.map((x) => plain(x.label + (x.sub ? ` — ${x.sub}` : ""))) : [plain(l.sub)];
      body.slice(0, 5).forEach((b, i) => text(b, M, 340 + PL.height + 70 + i * 56, 32, F.medium, soft, rise(s - reveal, 0.1 + i * 0.1), "left", W - 2 * M));
    }
    c.save();
    c.translate(cx, cy);
    c.scale(sc, sc);
    c.fillStyle = page ? mix(accent, bg, 0.65) : dark ? mix(ink, bg, 0.82) : "#ececee";
    c.shadowColor = "rgba(0,0,0,.25)";
    c.shadowBlur = 30 * (1 - k);
    c.shadowOffsetY = 10 * (1 - k);
    c.beginPath();
    c.roundRect(-pw / 2, -ph / 2, pw, ph, ph / 2);
    c.fill();
    c.shadowColor = "transparent";
    icon(ic, -pw / 2 + size * 0.45, -size * 0.42, size * 0.84, page ? ink : soft);
    text(word, -pw / 2 + size * 1.45, size * 0.36, size, F.bold, page ? ink : soft, 1, "left", W);
    c.restore();
  }

  /** icon-field-colorize: a field of unlit keycaps appears from the centre, waves of colour light it, the title lands */
  function iconField(l: Line, s: number) {
    const cols = 6, rows = 11, gap = 14;
    const cw = (W - 2 * 40 - gap * (cols - 1)) / cols, y0 = (H - rows * (cw + gap)) / 2;
    const bands = [mix(accent, "#ffd166", 0.5), accent, mix(accent, accent2, 0.5), accent2];
    const dim = s > 0.85 && s < 1.0 ? 0.12 * Math.sin(((s - 0.85) / 0.15) * Math.PI) : 0;
    for (let r = 0; r < rows; r++)
      for (let q = 0; q < cols; q++) {
        const x = 40 + q * (cw + gap), y = y0 + r * (cw + gap);
        const d = Math.hypot(q - (cols - 1) / 2, r - (rows - 1) / 2) / 6;
        const ap = clamp((s - d * 0.55 - rnd(r * 9 + q, 91) * 0.08) / 0.22);
        if (ap <= 0) continue;
        const pop = ap < 1 ? 0.6 + 0.46 * ease(ap) - 0.06 * clamp((ap - 0.7) / 0.3) : 1;
        const band = Math.min(3, Math.floor((r / rows) * 4));
        const ft = 1.0 + band * 0.12 + r * 0.035 + q * 0.008;
        const fk = clamp((s - ft) / 0.13);
        const flash = fk > 0 && fk < 1 ? Math.sin(fk * Math.PI) : 0;
        const sc = pop * (1 + 0.22 * flash);
        c.save();
        c.translate(x + cw / 2, y + cw / 2 - (1 - ap) * 10);
        c.scale(sc, sc);
        const col = bands[band];
        c.fillStyle = fk > 0.5 ? col : mix("#1c1a18", bg, 0.3);
        if (fk > 0.5) {
          c.shadowColor = col;
          c.shadowBlur = 22;
        }
        c.globalAlpha = clamp(ap) * (1 - dim);
        c.beginPath();
        c.roundRect(-cw / 2, -cw / 2, cw, cw, cw * 0.24);
        c.fill();
        c.shadowColor = "transparent";
        if (flash > 0) {
          c.fillStyle = `rgba(255,255,255,${0.6 * flash})`;
          c.fill();
        }
        icon(ICONS[(r * 7 + q * 3) % ICONS.length], -cw * 0.25, -cw * 0.25, cw * 0.5, fk > 0.5 ? "rgba(20,18,16,.85)" : "rgba(255,255,255,.28)");
        c.restore();
      }
    const ta = ease(clamp((s - 1.85 * tempo) / 0.4));
    if (ta > 0) {
      const g = c.createRadialGradient(W / 2, H / 2, 40, W / 2, H / 2, 560);
      g.addColorStop(0, `rgba(10,10,12,${0.92 * ta})`);
      g.addColorStop(1, `rgba(10,10,12,${0.8 * ta})`);
      c.fillStyle = g;
      c.fillRect(0, 0, W, H);
      const L = lay(mainOf(l), 100, F.black, W - 2 * M, 3, "center");
      drawLaid(L, M, H / 2 - L.height / 2 + (1 - ta) * 30, W - 2 * M, "#f6f5f0", ta);
      if (l.kicker) text(plain(l.kicker), W / 2, H / 2 - L.height / 2 - 40, 28, F.mono, accentInk, ta, "center", W);
    }
  }

  /** fracture-reassemble: tiles of one poster fly in from scattered 3D positions and click together */
  function fracture(l: Line, s: number) {
    const cols = 5, rows = 8, tw = W / cols, th = H / rows;
    const poster = () => {
      const g = c.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, mix(bg, accent, 0.25));
      g.addColorStop(1, mix(bg, "#000000", 0.3));
      c.fillStyle = g;
      c.fillRect(0, 0, W, H);
      const hg = c.createRadialGradient(W / 2, H * 0.95, 20, W / 2, H * 0.95, W);
      hg.addColorStop(0, rgba(accent, 0.6));
      hg.addColorStop(1, rgba(accent, 0));
      c.fillStyle = hg;
      c.fillRect(0, 0, W, H);
      c.strokeStyle = rgba(accent, 0.8);
      c.lineWidth = 3;
      c.beginPath();
      c.ellipse(W / 2, H * 1.3, W * 0.9, H * 0.42, 0, Math.PI, Math.PI * 2);
      c.stroke();
      const L = lay(mainOf(l), 104, F.black, W - 2 * M, 4);
      if (l.kicker) text(plain(l.kicker), M, H * 0.3 - 40, 30, F.mono, accentInk, 1, "left", W);
      drawLaid(L, M, H * 0.3, W - 2 * M, ink, 1);
      if (l.sub) text(l.sub, M, H * 0.3 + L.height + 70, 38, F.medium, soft, 1, "left", W - 2 * M);
    };
    for (let r = 0; r < rows; r++)
      for (let q = 0; q < cols; q++) {
        const i = r * cols + q;
        const d = Math.abs(q - 2) + Math.abs(r - 3.5);
        const t0 = 0.05 + d * 0.07;
        const raw = clamp((s - t0) / 0.75);
        const k = raw < 0.5 ? 2 * raw * raw * (1 - 0.2 * raw) : 1 - (1 - raw) ** 4;
        const settle = raw >= 1 ? 0 : 1 - k;
        const ox = (rnd(i, 101) * 2 - 1) * 700 * settle, oy = (rnd(i, 102) * 2 - 1) * 900 * settle;
        const rot = (rnd(i, 103) * 2 - 1) * 2.2 * settle;
        const flipX = Math.cos((rnd(i, 104) * 2 - 1) * 2.6 * settle), flipY = Math.cos((rnd(i, 105) * 2 - 1) * 2.6 * settle);
        const z = 1 + (rnd(i, 106) - 0.3) * 1.4 * settle;
        const wob = raw > 0.85 && raw < 1 ? Math.sin(((raw - 0.85) / 0.15) * Math.PI * 2) * 0.02 : 0;
        if (raw <= 0) continue;
        const x = q * tw, y = r * th;
        c.save();
        c.globalAlpha = clamp(raw * 3);
        c.translate(x + tw / 2 + ox, y + th / 2 + oy);
        c.rotate(rot + wob);
        c.scale(z * flipX, z * flipY);
        c.translate(-(x + tw / 2), -(y + th / 2));
        c.beginPath();
        c.rect(x - 0.5, y - 0.5, tw + 1, th + 1);
        c.clip();
        poster();
        const shade = 1 - Math.abs(flipX * flipY);
        if (shade > 0.01) {
          c.fillStyle = `rgba(0,0,0,${shade * 0.7})`;
          c.fillRect(x, y, tw, th);
        }
        if (settle > 0.02) {
          c.fillStyle = `rgba(255,255,255,${0.25 * settle})`;
          c.fillRect(x, y, tw, 2);
        }
        c.restore();
      }
  }

  /* ---------- video-shotcraft ports, batch 5: type, cards, rhythm and outros ---------- */

  /** lead-word-zoom-assemble: the first word fills the screen, then shrinks into place as the rest slide in */
  function leadZoom(l: Line, s: number) {
    const L = lay(mainOf(l), 96, F.black, W - 2 * M, 4);
    const first = L.rows[0]?.words[0];
    if (!first) return;
    const top = H * 0.42 - L.height / 2;
    const hold = 0.55, k = ease(clamp((s - hold) / 0.55));
    const big = Math.min(2.3, (W - 2 * M) / first.w);
    const push = 1 + 0.06 * clamp(s / hold);
    const sc = (big * push) + (1 - big * push) * k;
    const fx = M + first.w / 2, fy = top + L.size * 0.8;
    const cx = W / 2 + (fx - W / 2) * k, cy = H * 0.45 + (fy - H * 0.45) * k;
    const one: Laid = { ...L, align: "left", rows: [{ words: [{ ...first }], w: first.w }], height: L.lh };
    c.save();
    c.translate(cx, cy);
    c.scale(sc, sc);
    c.translate(-fx, -fy);
    drawLaid(one, M, top, W, ink, clamp(s / 0.15));
    c.restore();
    c.font = font(L.base, L.size);
    const sp = c.measureText(" ").width;
    let wi = 0;
    L.rows.forEach((r0, ri) => {
      let x = M;
      r0.words.forEach((w, j) => {
        if (ri === 0 && j === 0) {
          x += w.w + sp;
          return;
        }
        const p = ease(clamp((s - hold - 0.15 - wi * 0.05) / 0.4));
        wi++;
        if (p > 0) {
          const o: Laid = { ...L, align: "left", rows: [{ words: [{ ...w }], w: w.w }], height: L.lh };
          drawLaid(o, x + (1 - p) * L.size * 0.5, top + ri * L.lh, W, ink, p);
        }
        x += w.w + sp;
      });
    });
    if (l.sub) text(l.sub, M, top + L.height + 70, 40, F.medium, soft, rise(s - hold - 0.4, 0), "left", W - 2 * M);
    if (l.kicker) text(plain(l.kicker), M, top - 40, 30, F.mono, accentInk, rise(s - hold - 0.3, 0), "left", W - 2 * M);
  }

  /** text-column-converge: a fixed word on the left, rotating words on the right, then the pair closes to the centre */
  function columnConverge(l: Line, s: number) {
    const lead = plain(l.kicker || "New").toUpperCase();
    const opts = itemsOf(l, 5).map((x) => plain(x.label).toUpperCase());
    const final = plain(keyWordOf(mainOf(l))).toUpperCase();
    const all = [...opts, final];
    const per = 0.38 * tempo;
    const idx = Math.min(all.length - 1, Math.floor(Math.max(0, s - 0.2) / per));
    const settled = s > 0.2 + all.length * per;
    const k = ease(clamp((s - 0.2 - all.length * per) / 0.8));
    const size = Math.min(84, fit(`${lead} ${final}`, F.black, 84, W - 2 * M));
    c.font = font(F.black, size);
    const lw = c.measureText(lead).width, fw = c.measureText(final).width, sp = size * 0.3;
    const y = H * 0.46;
    const lx0 = M, rx0 = W - M;
    const total = lw + sp + fw, lx1 = (W - total) / 2, rx1 = lx1 + total;
    const lx = lx0 + (lx1 - lx0) * k, rx = rx0 + (rx1 - rx0) * k;
    text(lead, lx, y, size, F.black, ink, rise(s, 0), "left", W);
    if (s > 0.2) {
      const word = all[idx];
      const wsz = Math.min(size, fit(word, F.black, size, W - 2 * M - lw - sp));
      const fresh = clamp((s - 0.2 - idx * per) / 0.08);
      text(word, rx, y, wsz, F.black, idx === all.length - 1 ? accentInk : ink, settled ? 1 : fresh, "right", W);
    }
    if (k >= 1) {
      c.save();
      c.transform(1, 0, -0.2, 1, 0, 0);
      text(plain(l.sub || mainOf(l)).toUpperCase(), W / 2 + (H * 0.56) * 0.2, H * 0.56, 34, F.bold, soft, clamp((s - 0.2 - all.length * per - 1.4) / 0.12), "center", W - 2 * M);
      c.restore();
    }
  }

  /** title-demote-to-label: a one-word poster title shrinks into a section label, and the section content arrives */
  function titleDemote(l: Line, s: number) {
    const word = `${plain(keyWordOf(mainOf(l)))}.`;
    const big = Math.min(220, fit(word, F.black, 220, W - 2 * M));
    const dem = 0.75 * tempo;
    const k = clamp((s - dem) / 0.55);
    const e = k < 0.4 ? 0.5 * (k / 0.4) ** 2 : 0.5 + 0.5 * (1 - (1 - (k - 0.4) / 0.6) ** 3);
    const small = 34, sc = 1 + (small / big - 1) * e;
    c.font = font(F.black, big);
    const ww = c.measureText(word).width;
    const x0 = W / 2 - ww / 2, y0 = H * 0.48;
    const x1 = M + 76, y1 = 150;
    c.fillStyle = rgba(ink, 0.12);
    c.fillRect(M, 110, W - 2 * M, 1.5);
    text(String(l.kicker || "01").slice(0, 12), M, 90, 22, F.mono, soft, 1 - clamp((s - dem) / 0.2), "left", W);
    if (e > 0.9) text(`${plain(l.kicker || "01").slice(0, 4)} /`, M, y1, small, F.mono, soft, clamp((e - 0.9) / 0.1), "left", 200);
    c.save();
    c.translate(x0 + (x1 - x0) * e, y0 + (y1 - y0) * e);
    c.scale(sc, sc);
    c.filter = k > 0.05 && k < 0.8 ? `blur(${Math.sin(k * Math.PI) * 3}px)` : "none";
    text(word.slice(0, -1), 0, 0, big, F.black, ink, rise(s, 0), "left", W * 4);
    c.font = font(F.black, big);
    text(".", c.measureText(word.slice(0, -1)).width, 0, big, F.black, accentInk, rise(s, 0), "left", W);
    c.restore();
    if (k >= 1) {
      const rest = plain(mainOf(l).replace(/\*[^*]+\*/, "")).trim() || plain(l.sub);
      const L = lay(rest, 70, F.black, W - 2 * M, 3);
      drawLaid(L, M, 230, W - 2 * M, ink, rise(s - dem - 0.55, 0));
      l.items.slice(0, 4).forEach((it, i) => {
        const y = 260 + L.height + 40 + i * 130;
        const a = rise(s - dem - 0.55, 0.2 + i * 0.1);
        c.fillStyle = rgba(ink, 0.12 * a);
        c.fillRect(M, y, W - 2 * M, 1.5);
        text(String(i + 1).padStart(2, "0"), M, y + 66, 24, F.mono, accentInk, a, "left", 80);
        text(plain(it.label), M + 80, y + 66, 38, F.bold, ink, a, "left", W - 2 * M - 80);
        if (it.sub) text(plain(it.sub), M + 80, y + 104, 26, F.medium, soft, a, "left", W - 2 * M - 80);
      });
    }
  }

  /** word-relay-filmstrip: a strip of evidence cards steps along while one big verb swaps in place */
  function wordRelay(l: Line, s: number) {
    const items = itemsOf(l, 4);
    const n = items.length;
    const per = 0.75 * tempo, start = 0.2;
    const step = Math.max(0, Math.min(n - 1, (s - start) / per));
    const si = Math.floor(step), fr = step - si;
    const move = fr > 0.7 ? ease((fr - 0.7) / 0.3) : 0;
    const pos = si + move;
    const cw = 400, ch = 470, gap = 40, cy = H * 0.36;
    items.forEach((it, i) => {
      const d = i - pos;
      const x = W / 2 + d * (cw + gap) - cw / 2;
      const ad = Math.min(1, Math.abs(d));
      const sc = 1 - 0.06 * ad;
      c.save();
      c.translate(x + cw / 2, cy);
      c.scale(sc, sc);
      c.translate(-(x + cw / 2), -cy);
      const black = i % 2 === 0;
      c.fillStyle = black ? "#16171b" : "#f4f2ec";
      c.globalAlpha = rise(s, 0) * (1 - 0.5 * ad);
      c.beginPath();
      c.roundRect(x, cy - ch / 2, cw, ch, 26);
      c.fill();
      const fg = black ? "#f4f2ec" : "#16171b";
      tile(x + 30, cy - ch / 2 + 30, 80, it.icon, c.globalAlpha);
      for (let r = 0; r < 4; r++) {
        c.fillStyle = rgba(fg, 0.12);
        c.fillRect(x + 30, cy - ch / 2 + 150 + r * 34, cw - 60 - r * 40, 14);
      }
      text(plain(it.sub || it.number || ""), x + 30, cy + ch / 2 - 90, 26, F.mono, rgba(fg, 0.6), c.globalAlpha, "left", cw - 60);
      text(plain(it.label), x + 30, cy + ch / 2 - 40, 40, F.black, fg, c.globalAlpha, "left", cw - 60);
      c.restore();
    });
    const noun = plain(l.kicker || keyWordOf(mainOf(l)));
    const verb = plain(items[Math.min(n - 1, Math.round(pos))].label);
    const vy = H * 0.78;
    text(noun, M, vy, 64, F.black, ink, rise(s, 0), "left", W - 2 * M);
    const swap = fr > 0.7 ? Math.abs(Math.sin(((fr - 0.7) / 0.3) * Math.PI)) : 0;
    const vs = Math.min(110, fit(verb, F.black, 110, W - 2 * M));
    c.save();
    c.filter = swap > 0.05 ? `blur(${swap * 8}px)` : "none";
    text(verb, M, vy + vs + 10 - swap * 20, vs, F.black, accentInk, rise(s, 0.1) * (1 - swap * 0.8), "left", W - 2 * M);
    c.restore();
  }

  /** word-relay-geometry: each word arrives with its own shape — a spinning ring, three closing circles, a sheen */
  function relayGeometry(l: Line, s: number) {
    const words = itemsOf(l, 3).map((x) => plain(x.label));
    const per = 1.0 * tempo;
    const idx = Math.min(words.length - 1, Math.floor(s / per));
    const t = s - idx * per;
    const cx = W / 2, cy = H * 0.46;
    const w = words[idx];
    const inK = ease(clamp(t / 0.3));
    const out = idx < words.length - 1 ? clamp((t - per + 0.18) / 0.18) : 0;
    const a = inK * (1 - out);
    c.lineCap = "round";
    if (idx % 3 === 0) {
      const rot = t * 1.4 * (1 - 0.4 * clamp(t));
      c.save();
      c.translate(cx, cy);
      c.rotate(rot);
      c.setLineDash([6, 14]);
      c.strokeStyle = rgba(ink, 0.4 * a);
      c.lineWidth = 2;
      c.beginPath();
      c.arc(0, 0, 250, 0, Math.PI * 2);
      c.stroke();
      c.setLineDash([]);
      for (let k = 0; k < 60; k++) {
        const ang = (k / 60) * Math.PI * 2;
        c.strokeStyle = rgba(ink, 0.25 * a);
        c.beginPath();
        c.moveTo(Math.cos(ang) * 280, Math.sin(ang) * 280);
        c.lineTo(Math.cos(ang) * (k % 5 ? 290 : 300), Math.sin(ang) * (k % 5 ? 290 : 300));
        c.stroke();
      }
      c.restore();
      const ca = t * 3.2;
      c.strokeStyle = rgba(accent, a);
      c.lineWidth = 5;
      c.beginPath();
      c.arc(cx, cy, 250, ca - 0.9, ca);
      c.stroke();
      c.fillStyle = rgba("#ffffff", a);
      c.beginPath();
      c.arc(cx + Math.cos(ca) * 250, cy + Math.sin(ca) * 250, 7, 0, Math.PI * 2);
      c.fill();
    } else if (idx % 3 === 1) {
      for (let k = 0; k < 3; k++) {
        const g = ease(clamp((t - k * 0.2) / 0.5));
        const close = ease(clamp((t - 0.7) / 0.3)) * 40;
        const ang = (k / 3) * Math.PI * 2 - Math.PI / 2;
        const ox = Math.cos(ang) * (90 - close), oy = Math.sin(ang) * (90 - close);
        c.strokeStyle = rgba(ink, 0.6 * a);
        c.lineWidth = 2.5;
        c.beginPath();
        c.arc(cx + ox, cy + oy, 200, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * g);
        c.stroke();
      }
    }
    c.lineCap = "butt";
    const size = Math.min(120, fit(w, F.black, 120, W - 2 * M));
    const sc = 1.06 - 0.06 * inK - 0.14 * out;
    c.save();
    c.translate(cx, cy);
    c.scale(sc, sc);
    c.filter = inK < 0.95 || out > 0.05 ? `blur(${(1 - inK) * 8 + out * 8}px)` : "none";
    const last = idx === words.length - 1 && idx % 3 === 2;
    text(w, 0, size * 0.36, size, F.black, ink, a, "center", W);
    if (last) {
      const sw = (clamp((t - 0.25) / 0.5) * 2 - 0.5) * W;
      c.font = font(F.black, size);
      const tw = c.measureText(w).width;
      const g = c.createLinearGradient(-tw / 2 + sw - 120, 0, -tw / 2 + sw + 120, 0);
      g.addColorStop(0, rgba(accent, 0));
      g.addColorStop(0.5, rgba(mix(accent, "#ffffff", 0.4), 1));
      g.addColorStop(1, rgba(accent, 0));
      c.globalCompositeOperation = "source-atop";
      c.fillStyle = g;
      c.fillRect(-tw / 2 - 10, -size, tw + 20, size * 1.6);
      c.globalCompositeOperation = "source-over";
      if (t > 0.8) {
        c.shadowColor = "#ffffff";
        c.shadowBlur = 30 * clamp((t - 0.8) / 0.3);
        text(w, 0, size * 0.36, size, F.black, "#ffffff", clamp((t - 0.8) / 0.3), "center", W);
      }
    }
    c.restore();
    if (l.main && s > words.length * per - 0.2) {
      const L = lay(mainOf(l), 44, F.bold, W - 2 * M, 2, "center");
      drawLaid(L, M, H * 0.78, W - 2 * M, soft, rise(s - words.length * per + 0.2, 0));
    }
  }

  /** carousel-3d: cards on a ring turn a step at a time; the one at the front lights up */
  function carousel3d(l: Line, s: number) {
    const top = header(l, s);
    const items = itemsOf(l, 8);
    const n = Math.max(items.length, 5);
    const step = (Math.PI * 2) / n;
    const per = 0.7 * tempo;
    const k = s / per;
    const ki = Math.floor(k), kf = k - ki;
    const ang = (ki + 0.5 * kf + 0.5 * ease(clamp((kf - 0.38) / 0.62))) * step;
    const cx = W / 2, cy = top + (H - top) * 0.42, R = 300, cw = 280, ch = 380;
    const cards = Array.from({ length: n }, (_, i) => {
      const a = i * step - ang;
      return { i, z: Math.cos(a), x: Math.sin(a) };
    }).sort((p, q) => p.z - q.z);
    cards.forEach(({ i, z, x }) => {
      const it = items[i % items.length];
      const sc = 0.62 + 0.38 * (z + 1) / 2;
      const front = z > 0.96;
      const px = cx + x * R, py = cy - (1 - z) * 40;
      c.save();
      c.translate(px, py);
      c.scale(sc * Math.max(0.25, Math.abs(Math.cos(Math.asin(clamp(Math.abs(x))) * 0.6))), sc);
      c.globalAlpha = rise(s, 0) * (0.35 + 0.65 * (z + 1) / 2);
      c.fillStyle = front ? mix(bg, accent, 0.22) : panelFill;
      c.beginPath();
      c.roundRect(-cw / 2, -ch / 2, cw, ch, 24);
      c.fill();
      c.strokeStyle = front ? accent : rgba(ink, 0.12);
      c.lineWidth = front ? 4 : 1.5;
      c.stroke();
      text(String(i + 1).padStart(2, "0"), -cw / 2 + 24, -ch / 2 + 46, 22, F.mono, soft, c.globalAlpha, "left", 80);
      icon(it.icon, -50, -110, 100, front ? accent : rgba(ink, 0.35));
      text(plain(it.number || ""), -cw / 2 + 24, ch / 2 - 90, 54, F.black, front ? accentInk : ink, c.globalAlpha, "left", cw - 48);
      text(plain(it.label), -cw / 2 + 24, ch / 2 - 36, 30, F.bold, ink, c.globalAlpha, "left", cw - 48);
      c.restore();
    });
    const glow = c.createRadialGradient(cx, cy + ch / 2 + 30, 10, cx, cy + ch / 2 + 30, 260);
    glow.addColorStop(0, rgba(accent, 0.25));
    glow.addColorStop(1, rgba(accent, 0));
    c.fillStyle = glow;
    c.fillRect(0, cy, W, ch);
  }

  /** card-stack: cards spring up into a pile, then the whole pile fans open like a hand of cards */
  function cardFan(l: Line, s: number) {
    const top = header(l, s);
    const items = itemsOf(l, 7);
    const n = items.length, mid = (n - 1) / 2;
    const cw = 250, ch = 340, cx = W / 2, cy = top + (H - top) * 0.45;
    const fanAt = 0.35 + n * 0.12 + 0.25;
    const fan = easeBack(clamp((s - fanAt) / 0.55));
    items.forEach((it, i) => {
      const k = easeBack(clamp((s - 0.35 - i * 0.12) / 0.4));
      if (k <= 0) return;
      const d = i - mid;
      const rot = d * 0.11 * fan;
      const dx = d * (n > 5 ? 62 : 80) * fan;
      c.save();
      c.translate(cx + dx, cy + ch * 0.8 + (1 - k) * 700);
      c.rotate(rot);
      c.translate(0, -ch * 0.8);
      const hero = Math.round(mid) === i;
      c.fillStyle = hero ? accent : panelFill;
      c.shadowColor = "rgba(0,0,0,.35)";
      c.shadowBlur = 24;
      c.shadowOffsetY = 10;
      c.beginPath();
      c.roundRect(-cw / 2, -ch / 2, cw, ch, 22);
      c.fill();
      c.shadowColor = "transparent";
      c.fillStyle = hero ? rgba("#000000", 0.12) : rgba(ink, 0.06);
      c.beginPath();
      c.roundRect(-cw / 2 + 14, -ch / 2 + 14, cw - 28, ch * 0.5, 14);
      c.fill();
      icon(it.icon, -36, -ch / 2 + 14 + ch * 0.25 - 36, 72, hero ? onAccent : rgba(ink, 0.45));
      text(plain(it.label), -cw / 2 + 22, ch / 2 - 66, 30, F.black, hero ? onAccent : ink, 1, "left", cw - 44);
      if (it.sub || it.number) text(plain(it.sub || it.number), -cw / 2 + 22, ch / 2 - 28, 22, F.mono, hero ? onAccent : soft, 1, "left", cw - 44);
      c.restore();
    });
    if (l.sub) text(l.sub, W / 2, H * 0.92, 36, F.medium, soft, rise(s - fanAt - 0.4, 0), "center", W - 2 * M);
  }

  /** draw-svg-trace: an ink pen runs round a card's outline, the card inks in, and the key number gets underlined */
  function traceDraw(l: Line, s: number) {
    const x = M - 10, w = W - 2 * M + 20, h = 640, y = H * 0.5 - h / 2, r = 30;
    const per = 2 * (w + h - 4 * r) + 2 * Math.PI * r;
    const k = clamp((s - 0.2) / (1.0 * tempo));
    c.fillStyle = rgba(ink, 0.07);
    for (let yy = 30; yy < H; yy += 30) for (let xx = 15; xx < W; xx += 30) c.fillRect(xx, yy, 2, 2);
    const done = k >= 1;
    const ink2 = clamp((s - 0.2 - 1.0 * tempo) / 0.3);
    if (ink2 > 0) {
      c.fillStyle = rgba(dark ? mix(bg, "#ffffff", 0.06) : "#ffffff", ink2);
      c.beginPath();
      c.roundRect(x, y, w, h, r);
      c.fill();
    }
    c.save();
    c.lineCap = "round";
    c.strokeStyle = ink;
    c.lineWidth = done ? 2 + 2 * (1 - ink2) : 3;
    c.setLineDash([per * k, per]);
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    c.stroke();
    c.restore();
    if (!done && k > 0) {
      c.save();
      c.setLineDash([]);
      // pen tip: approximate the current point along the outline
      const d = per * k;
      const seg = [w - 2 * r, h - 2 * r];
      let px = x + r, py = y, rem = d;
      if (rem < seg[0]) px += rem;
      else if ((rem -= seg[0] + (Math.PI * r) / 2) < seg[1]) [px, py] = [x + w, y + r + Math.max(0, rem)];
      else if ((rem -= seg[1] + (Math.PI * r) / 2) < seg[0]) [px, py] = [x + w - r - Math.max(0, rem), y + h];
      else [px, py] = [x, y + h - r - Math.max(0, rem - seg[0] - (Math.PI * r) / 2)];
      c.fillStyle = accent;
      c.beginPath();
      c.arc(px, py, 7, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }
    for (const [sx, sy] of [[x, y], [x + w, y], [x, y + h], [x + w, y + h]]) {
      c.strokeStyle = rgba(ink, 0.35 * rise(s, 0));
      c.lineWidth = 1.5;
      c.beginPath();
      c.moveTo(sx - 20, sy);
      c.lineTo(sx + 20, sy);
      c.moveTo(sx, sy - 20);
      c.lineTo(sx, sy + 20);
      c.stroke();
    }
    if (ink2 > 0) {
      if (l.kicker) text(plain(l.kicker).toUpperCase(), x + 40, y + 70, 22, F.mono, soft, ink2, "left", w - 80);
      const L = lay(mainOf(l), 60, F.black, w - 80, 3);
      drawLaid(L, x + 40, y + 100, w - 80, ink, ink2);
      const big = plain(l.number || "");
      if (big) {
        const size = Math.min(170, fit(big, F.black, 170, w - 80));
        const by = y + 100 + L.height + size;
        text(big, x + 40, by, size, F.black, ink, ink2, "left", w - 80);
        c.font = font(F.black, size);
        const uw = c.measureText(big).width;
        const u = ease(clamp((s - 0.2 - 1.0 * tempo - 0.4) / 0.4));
        c.strokeStyle = accent2;
        c.lineWidth = 7;
        c.lineCap = "round";
        c.beginPath();
        c.moveTo(x + 40, by + 24);
        c.quadraticCurveTo(x + 40 + uw * u * 0.5, by + 34, x + 40 + uw * u, by + 18);
        c.stroke();
        c.lineCap = "butt";
      }
      if (l.label || l.sub) text(plain(l.label || l.sub), x + 40, y + h - 50, 30, F.medium, soft, ink2, "left", w - 80);
    }
  }

  /** bento-light-up: a dark bento wall wakes one cell at a time, a comet tracing each border before it lights */
  function bentoLight(l: Line, s: number) {
    const top = header(l, s);
    const items = itemsOf(l, 6);
    const gap = 16, full = W - 2 * M;
    const rowH = Math.min(220, (H * 0.9 - top - gap * 2) / 3);
    const spans = [[0.58, 0.42], [0.42, 0.58], [0.5, 0.5]];
    const cells: [number, number, number, number][] = [];
    spans.forEach((sp, r) => {
      let x = M;
      sp.forEach((f) => {
        const w = full * f - gap / 2;
        cells.push([x, top + r * (rowH + gap), w, rowH]);
        x += w + gap;
      });
    });
    const per = 0.32 * tempo, start = 0.4;
    const push = 1 + 0.04 * ease(clamp((s - start - items.length * per - 0.2) / 0.8));
    c.save();
    c.translate(W / 2, top + rowH * 1.5);
    c.scale(push, push);
    c.translate(-W / 2, -(top + rowH * 1.5));
    cells.slice(0, items.length).forEach(([x, y, w, h], i) => {
      const it = items[i];
      const t0 = start + i * per;
      const trace = clamp((s - t0) / 0.27);
      const lit = ease(clamp((s - t0 - 0.2) / 0.3));
      c.fillStyle = mix(dark ? mix(bg, "#ffffff", 0.04) : mix(bg, "#000000", 0.04), dark ? mix(bg, "#ffffff", 0.1) : "#ffffff", lit);
      c.beginPath();
      c.roundRect(x, y, w, h, 22);
      c.fill();
      const per2 = 2 * (w + h);
      if (trace > 0) {
        c.save();
        c.strokeStyle = rgba(accent, trace >= 1 ? 0.5 : 1);
        c.lineWidth = trace >= 1 ? 1.5 : 3;
        c.shadowColor = accent;
        c.shadowBlur = trace >= 1 ? 0 : 14;
        c.setLineDash(trace >= 1 ? [] : [per2 * 0.18, per2]);
        c.lineDashOffset = -per2 * trace + per2 * 0.18;
        c.beginPath();
        c.roundRect(x, y, w, h, 22);
        c.stroke();
        c.restore();
      }
      const a = 0.2 + 0.8 * lit;
      tile(x + 20, y + 20 + (1 - lit) * 10, 58, it.icon, a);
      if (it.number) text(plain(it.number), x + w - 20, y + 64, 44, F.black, lit > 0.5 ? accentInk : soft, a, "right", w - 100);
      text(plain(it.label), x + 20, y + h - (it.sub ? 52 : 26), 32, F.black, ink, a, "left", w - 40);
      if (it.sub) text(plain(it.sub), x + 20, y + h - 20, 22, F.medium, soft, a, "left", w - 40);
    });
    c.restore();
  }

  /** quad-split-parallel-scenes: four panels play their own tiny scenes at once, beats offset from each other */
  function quadSplit(l: Line, s: number) {
    const gap = 8, pw = (W - gap * 3) / 2, ph = (H - gap * 3) / 2;
    const items = itemsOf(l, 3);
    const panels: [number, number, string][] = [
      [gap, gap, "#f2ede4"],
      [gap * 2 + pw, gap, "#17140f"],
      [gap, gap * 2 + ph, accent],
      [gap * 2 + pw, gap * 2 + ph, mix("#c9a27c", bg, 0.2)],
    ];
    panels.forEach(([x, y, col], i) => {
      const t = s - i * 0.12;
      const a = clamp(t / 0.12);
      c.save();
      c.beginPath();
      c.roundRect(x, y, pw, ph, 20);
      c.clip();
      c.fillStyle = col;
      c.globalAlpha = a;
      c.fillRect(x, y, pw, ph);
      c.globalAlpha = 1;
      if (i === 0) {
        c.fillStyle = "#e1dbd0";
        c.fillRect(x, y, pw, 44);
        ["#ff5f57", "#febc2e", "#28c840"].forEach((d, j) => {
          c.fillStyle = d;
          c.beginPath();
          c.arc(x + 22 + j * 18, y + 22, 6, 0, Math.PI * 2);
          c.fill();
        });
        const L = lay(plain(mainOf(l)), 46, F.black, pw - 50, 4);
        drawLaid(L, x + 25, y + 90 + (1 - rise(t, 0.2)) * 20, pw - 50, "#16171a", rise(t, 0.2));
      } else if (i === 1) {
        const pr = clamp((t - 0.3) / 1.2);
        text("$ rupantar render", x + 24, y + 70, 22, F.mono, "#c8c2b6", a, "left", pw);
        c.fillStyle = "rgba(255,255,255,.1)";
        c.fillRect(x + 24, y + 110, pw - 48, 14);
        c.fillStyle = accent;
        c.fillRect(x + 24, y + 110, (pw - 48) * pr, 14);
        text(`${Math.round(pr * 100)}%`, x + 24, y + 170, 64, F.black, "#f2ede4", a, "left", pw);
        if (pr >= 1) {
          const z = easeBack(clamp((t - 1.5) / 0.3));
          text("✓ ready", x + 24, y + ph - 60, 40 * z, F.black, accent, clamp(z), "left", pw);
        }
      } else if (i === 2) {
        items.forEach((it, j) => {
          const k = clamp((t - 0.25 - j * 0.35) / 0.12);
          if (k <= 0) return;
          const sc = 1 + 1.4 * (1 - k);
          c.save();
          c.translate(x + 25, y + 110 + j * 150);
          c.scale(sc, sc);
          text(plain(it.label), 0, 0, Math.min(84, fit(plain(it.label), F.black, 84, pw - 50)), F.black, onAccent, k, "left", pw - 50);
          c.restore();
        });
      } else {
        const btnY = y + ph * 0.42, clickAt = 1.0;
        const pressed = t > clickAt;
        c.fillStyle = pressed ? accent : "#16171a";
        c.beginPath();
        c.roundRect(x + 30, btnY, pw - 60, 80, 40);
        c.fill();
        text(pressed ? "Published" : "Publish", x + pw / 2, btnY + 52, 32, F.black, pressed ? onAccent : "#ffffff", a, "center", pw);
        const ck = ease(clamp((t - 0.4) / 0.6));
        const cx = x + pw + 30 + (x + pw * 0.62 - x - pw - 30) * ck, cy = y + ph + 40 + (btnY + 50 - y - ph - 40) * ck;
        c.fillStyle = "#ffffff";
        c.strokeStyle = darkInk;
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(cx, cy);
        c.lineTo(cx, cy + 34);
        c.lineTo(cx + 9, cy + 25);
        c.lineTo(cx + 24, cy + 24);
        c.closePath();
        c.fill();
        c.stroke();
        if (t > clickAt + 0.3) {
          const nk = easeBack(clamp((t - clickAt - 0.3) / 0.35));
          c.fillStyle = "#ffffff";
          c.beginPath();
          c.roundRect(x + 20, y + 30 - (1 - nk) * 120, pw - 40, 90, 18);
          c.fill();
          text(plain(l.sub || "Live now"), x + 40, y + 86 - (1 - nk) * 120, 26, F.bold, "#16171a", 1, "left", pw - 80);
        }
      }
      c.restore();
    });
  }

  /** paparazzi-flash: three flashes, each one cutting to a tighter crop of the same card, landing on the number */
  function flashCrops(l: Line, s: number) {
    const per = 0.55 * tempo, start = 0.35;
    const shot = Math.max(0, Math.min(3, Math.floor((s - start) / per) + 1));
    const big = plain(l.number || keyWordOf(mainOf(l)));
    const bigSize = Math.min(170, fit(big, F.black, 170, W - 2 * M - 80));
    c.font = font(F.black, bigSize);
    const crops = [1, 1, 1.4, Math.max(1.5, Math.min(2.6, (W - 100) / c.measureText(big).width))];
    const zoom = crops[shot];
    const cx = W / 2, cy = H * 0.48, cw = W - 2 * M, ch = 620;
    const focusY = shot >= 3 ? cy + 40 : cy;
    c.save();
    c.translate(W / 2, H * 0.48);
    c.scale(zoom * (1 + 0.015 * (s - start - (shot - 1) * per)), zoom * (1 + 0.015 * (s - start - (shot - 1) * per)));
    c.translate(-cx, -focusY);
    // a step-and-repeat backdrop
    for (let yy = -200; yy < H + 200; yy += 90)
      for (let xx = -200; xx < W + 200; xx += 180) text(plain(l.kicker || "rupantar"), xx + ((yy / 90) % 2) * 90, yy, 20, F.mono, rgba(ink, 0.08), 1, "left", 200);
    c.fillStyle = panelFill;
    c.shadowColor = "rgba(0,0,0,.5)";
    c.shadowBlur = 50;
    c.beginPath();
    c.roundRect(cx - cw / 2, cy - ch / 2, cw, ch, 30);
    c.fill();
    c.shadowColor = "transparent";
    c.strokeStyle = rgba(accent, 0.7);
    c.lineWidth = 3;
    c.stroke();
    if (l.label) text(plain(l.label).toUpperCase(), cx, cy - ch / 2 + 80, 26, F.mono, accentInk, 1, "center", cw - 80);
    text(big, cx, cy + 40 + bigSize * 0.36, bigSize, F.black, ink, 1, "center", cw - 80);
    const L = lay(plain(mainOf(l)), 40, F.bold, cw - 100, 2, "center");
    drawLaid(L, cx - cw / 2 + 50, cy + ch / 2 - 60 - L.height, cw - 100, soft, 1);
    c.restore();
    // viewfinder HUD stays on screen
    c.strokeStyle = "rgba(255,255,255,.75)";
    c.lineWidth = 3;
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const x = W / 2 + sx * (W / 2 - 40), y = H / 2 + sy * (H / 2 - 90);
      c.beginPath();
      c.moveTo(x, y - sy * 40);
      c.lineTo(x, y);
      c.lineTo(x - sx * 40, y);
      c.stroke();
    }
    text(`${shot}/3`, W - 60, 140, 24, F.mono, "rgba(255,255,255,.75)", 1, "right", 200);
    text("● REC", 60, 140, 24, F.mono, accent2, Math.floor(s * 2) % 2 ? 1 : 0.4, "left", 200);
    const sinceFlash = s - start - (shot - 1) * per;
    if (shot >= 1 && sinceFlash < 0.2) {
      c.fillStyle = `rgba(255,255,255,${0.95 * (1 - sinceFlash / 0.2) ** 2})`;
      c.fillRect(0, 0, W, H);
    }
  }

  /** comic-panel-split: three slanted panels snap in one after another, the last one taking the screen */
  function comicPanels(l: Line, s: number) {
    const items = itemsOf(l, 3);
    const n = items.length;
    const per = 0.5 * tempo, start = 0.25;
    const slant = 70;
    const last = n - 1;
    const eat = ease(clamp((s - start - last * per - 0.6) / 0.5));
    c.fillStyle = "#16100f";
    c.fillRect(0, 0, W, H);
    const bandH = H / n;
    items.forEach((it, i) => {
      const k = clamp((s - start - i * per) / 0.12);
      if (k <= 0) return;
      const y1 = (i + 1) * bandH;
      let y0 = i * bandH;
      if (i === last) y0 = y0 + (0 - y0) * eat;
      else if (eat > 0) return;
      const pad = 10;
      c.save();
      c.beginPath();
      c.moveTo(0, y0 + pad + (i ? slant : 0) * (i === last ? 1 - eat : 1));
      c.lineTo(W, y0 + pad);
      c.lineTo(W, y1 - pad - (i < last ? slant : 0));
      c.lineTo(0, y1 - pad);
      c.closePath();
      c.fillStyle = i % 2 ? mix(accent, "#16100f", 0.25) : "#f3ead8";
      c.fill();
      c.strokeStyle = "#f3ead8";
      c.lineWidth = 6;
      c.stroke();
      c.clip();
      const fg = i % 2 ? "#ffffff" : "#16100f";
      const mid = (y0 + y1) / 2;
      const zoom = 1 + 0.25 * (1 - ease(clamp((s - start - i * per) / 0.5)));
      c.translate(W / 2, mid);
      c.scale(zoom, zoom);
      c.translate(-W / 2, -mid);
      if (i === last && k > 0) {
        for (let r = 0; r < 28; r++) {
          const a = (r / 28) * Math.PI * 2;
          c.strokeStyle = rgba(fg, 0.15 * (1 - eat));
          c.lineWidth = 3;
          c.beginPath();
          c.moveTo(W / 2 + Math.cos(a) * 200, mid + Math.sin(a) * 200);
          c.lineTo(W / 2 + Math.cos(a) * 900, mid + Math.sin(a) * 900);
          c.stroke();
        }
      }
      icon(it.icon, W - M - 150, mid - 75, 150, rgba(fg, 0.2));
      const size = i === last ? 70 + 30 * eat : 64;
      const L = lay(plain(it.label), size, F.black, W - 2 * M - 60, 2);
      drawLaid(L, M, mid - L.height / 2, W - 2 * M - 60, fg, k);
      if (it.sub) text(plain(it.sub), M, mid + L.height / 2 + 40, 28, F.bold, rgba(fg, 0.7), k, "left", W - 2 * M);
      // narration box in the corner
      c.fillStyle = "#f3ead8";
      c.strokeStyle = "#16100f";
      c.lineWidth = 3;
      c.beginPath();
      c.rect(M - 20, y0 + pad + (i ? slant : 0) + 20, 90, 44);
      c.fill();
      c.stroke();
      text(String(i + 1).padStart(2, "0"), M + 25, y0 + pad + (i ? slant : 0) + 52, 24, F.mono, "#16100f", 1, "center", 90);
      c.restore();
    });
    if (eat > 0.6 && l.main) {
      const L = lay(mainOf(l), 46, F.bold, W - 2 * M, 2);
      drawLaid(L, M, H * 0.82, W - 2 * M, last % 2 ? "#ffffff" : "#16100f", ease((eat - 0.6) / 0.4));
    }
  }

  /** circle-match-iris: a ranking list, your avatar pulses, and its circle opens into a ring chart of your number */
  function rankIris(l: Line, s: number) {
    const items = itemsOf(l, 5);
    const me = Math.min(items.length - 1, 2);
    const rowH = 130, top = H * 0.24;
    const iris = 1.3 * tempo;
    const k = ease(clamp((s - iris) / 0.7));
    const ax = M + 90, ay = top + me * rowH + rowH / 2;
    if (k < 1) {
      if (l.kicker) text(plain(l.kicker), M, top - 50, 30, F.mono, soft, rise(s, 0), "left", W);
      items.forEach((it, i) => {
        const y = top + i * rowH;
        const focus = i === me;
        const a = rise(s, 0.05 + i * 0.05) * (s > 0.5 && !focus ? 0.32 : 1);
        text(String(i + 1), M, y + 78, 40, F.black, soft, a, "left", 40);
        c.fillStyle = focus ? accent : rgba(ink, 0.18 * a);
        c.beginPath();
        c.arc(ax, y + rowH / 2, 36, 0, Math.PI * 2);
        c.fill();
        text(plain(it.label), M + 150, y + 78, 42, F.black, ink, a, "left", W - 2 * M - 300);
        text(plain(it.number || ""), W - M, y + 78, 36, F.mono, focus ? accentInk : soft, a, "right", 200);
      });
      for (const d of [0.6, 0.9]) {
        const p = clamp((s - d) / 0.5);
        if (p > 0 && p < 1) {
          c.strokeStyle = rgba(accent, 1 - p);
          c.lineWidth = 3;
          c.beginPath();
          c.arc(ax, ay, 36 + p * 60, 0, Math.PI * 2);
          c.stroke();
        }
      }
    }
    if (k > 0) {
      const cx = ax + (W / 2 - ax) * k, cy = ay + (H * 0.42 - ay) * k;
      const R = 36 + (250 - 36) * k;
      const lw = 72 - (72 - 44) * k;
      c.save();
      c.beginPath();
      c.arc(cx, cy, R + 600 * k * k, 0, Math.PI * 2);
      c.clip();
      c.fillStyle = bg;
      c.fillRect(0, 0, W, H);
      const v = clamp(numberOf(l.number || items[me].number) / (/%/.test(l.number) ? 100 : Math.max(1, numberOf(l.number))));
      c.strokeStyle = rgba(ink, 0.12);
      c.lineWidth = lw;
      c.beginPath();
      c.arc(cx, cy, R, 0, Math.PI * 2);
      c.stroke();
      const fill = ease(clamp((s - iris - 0.4) / 0.8));
      c.strokeStyle = accent;
      c.lineCap = "round";
      c.beginPath();
      c.arc(cx, cy, R, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0.001, (/%/.test(l.number) ? v : 1) * fill));
      c.stroke();
      c.lineCap = "butt";
      const big = plain(l.number || items[me].number || items[me].label);
      if (k >= 1) {
        const size = Math.min(110, fit(big, F.black, 110, 360));
        text(countUp(big, fill), cx, cy + size * 0.36, size, F.black, ink, 1, "center", 400);
        const L = lay(plain(l.label || mainOf(l)), 48, F.bold, W - 2 * M, 2, "center");
        drawLaid(L, M, cy + R + 80, W - 2 * M, ink, rise(s - iris - 0.6, 0));
      }
      c.restore();
    }
  }

  /** logo-shrink-wordmark-lockup: a big ring spins down into a solid mark, which steps aside for the name */
  function wordmarkLockup(l: Line, s: number) {
    const name = plain(l.kicker || keyWordOf(mainOf(l)));
    const k = clamp(s / (0.75 * tempo));
    const e = k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2;
    const size = Math.min(110, fit(name, F.black, 110, W - 2 * M - 150));
    c.font = font(F.black, size);
    c.letterSpacing = `${-0.03 * size}px`;
    const nw = c.measureText(name).width;
    c.letterSpacing = "0px";
    const mark = size * 1.1, gapM = 30;
    const total = mark + gapM + nw;
    const slide = ease(clamp((s - 0.75 * tempo - 0.15) / 0.45));
    const cy = H * 0.46;
    const mx = W / 2 + (W / 2 - total / 2 + mark / 2 - W / 2) * slide;
    const R = 420 - (420 - mark / 2) * e;
    const rot = e * 2.6;
    const glow = c.createRadialGradient(mx, cy, 10, mx, cy, R * 1.6);
    glow.addColorStop(0, rgba(accent, 0.35 * (1 - e * 0.6)));
    glow.addColorStop(1, rgba(accent, 0));
    c.fillStyle = glow;
    c.fillRect(0, 0, W, H);
    if (e < 1) {
      for (const [lag, al] of [[0.06, 0.15], [0.03, 0.3], [0, 1]]) {
        const ee = Math.max(0, e - lag);
        const rr = 420 - (420 - mark / 2) * ee;
        c.strokeStyle = rgba(accent, al);
        c.lineWidth = 14 + 10 * ee;
        c.beginPath();
        c.arc(mx, cy, rr, rot - lag * 10, rot - lag * 10 + Math.PI * 0.85);
        c.stroke();
        c.beginPath();
        c.arc(mx, cy, rr, rot - lag * 10 + Math.PI, rot - lag * 10 + Math.PI * 1.85);
        c.stroke();
      }
    } else {
      const snap = clamp((s - 0.75 * tempo) / 0.4);
      if (snap < 1) {
        c.strokeStyle = rgba(accent, 1 - snap);
        c.lineWidth = 3;
        c.beginPath();
        c.arc(mx, cy, mark / 2 + snap * 160, 0, Math.PI * 2);
        c.stroke();
      }
      c.fillStyle = accent;
      c.beginPath();
      c.roundRect(mx - mark / 2, cy - mark / 2, mark, mark, mark * 0.28);
      c.fill();
      icon(l.icon || "sparkle", mx - mark * 0.3, cy - mark * 0.3, mark * 0.6, onAccent);
    }
    if (slide > 0) {
      const x0 = W / 2 - total / 2 + mark + gapM;
      let x = x0;
      [...name].forEach((ch, i) => {
        c.font = font(F.black, size);
        const cw = c.measureText(ch).width - 0.03 * size;
        const p = ease(clamp((s - 0.75 * tempo - 0.35 - i * 0.04) / 0.3));
        if (p > 0) {
          c.save();
          c.filter = p < 0.95 ? `blur(${(1 - p) * 2.5}px)` : "none";
          text(ch, x + (1 - p) * 8, cy + size * 0.36, size, F.black, ink, p, "left", 200);
          c.restore();
        }
        x += cw;
      });
      const tag = plain(l.sub || (l.kicker ? mainOf(l) : ""));
      if (tag) text(tag, W / 2, cy + mark / 2 + 90, 36, F.medium, accentInk, rise(s - 0.75 * tempo - 0.35 - name.length * 0.04, 0.1), "center", W - 2 * M);
    }
  }

  /** ui-strip-away-outro: an editor's panels evaporate from the edges in, leaving only the button, then the name */
  function stripAway(l: Line, s: number) {
    const click = 0.6, layers = [
      [0, 0, W, 90, 0, -1],
      [0, 90, 150, H - 90, -1, 0],
      [W - 170, 90, 170, H - 90, 1, 0],
      [170, 120, W - 360, H * 0.55, 0, -1],
      [170, 140 + H * 0.55, W - 360, H * 0.3, 0, 1],
    ];
    const btn = plain(l.label || "Publish");
    c.font = font(F.black, 34);
    const bw = c.measureText(btn).width + 80, bh = 76;
    const bx0 = W - 20 - bw, by0 = 8;
    const fly = ease(clamp((s - click - 0.9) / 0.5));
    const bx = bx0 + (W / 2 - bw / 2 - bx0) * fly, by = by0 + (H * 0.46 - bh / 2 - by0) * fly;
    layers.forEach(([x, y, w, h, dx, dy], i) => {
      const k = ease(clamp((s - click - 0.15 - (layers.length - 1 - i) * 0.08) / 0.35));
      if (k >= 1) return;
      c.save();
      c.globalAlpha = (1 - k) * rise(s, 0);
      c.filter = k > 0.05 ? `blur(${k * 10}px)` : "none";
      c.translate(dx * k * 80, dy * k * 80);
      c.fillStyle = i < 3 ? (dark ? mix(bg, "#ffffff", 0.06) : "#f3f2ee") : panelFill;
      c.strokeStyle = rgba(ink, 0.1);
      c.lineWidth = 1.5;
      c.beginPath();
      c.roundRect(x + 6, y + 6, w - 12, h - 12, 14);
      c.fill();
      c.stroke();
      if (i === 1) for (let r = 0; r < 8; r++) {
        c.fillStyle = rgba(ink, r === 2 ? 0.3 : 0.12);
        c.fillRect(x + 24, y + 40 + r * 56, w - 60, 16);
      }
      if (i === 2) for (let r = 0; r < 6; r++) {
        c.fillStyle = rgba(ink, 0.12);
        c.fillRect(x + 24, y + 40 + r * 70, w - 50, 14);
        c.fillRect(x + 24, y + 62 + r * 70, (w - 50) * 0.6, 10);
      }
      if (i === 3) {
        const L = lay(mainOf(l), 48, F.black, w - 60, 3);
        drawLaid(L, x + 30, y + 60, w - 60, ink, 1);
      }
      if (i === 4) for (let r = 0; r < 3; r++) {
        c.fillStyle = rgba(accent, 0.25);
        c.fillRect(x + 30, y + 40 + r * 60, (w - 60) * (0.9 - r * 0.2), 30);
      }
      c.restore();
    });
    const after = s - click - 1.6;
    const ba = after > 0 ? 1 - clamp(after / 0.3) : 1;
    if (ba > 0) {
      c.save();
      c.globalAlpha = ba;
      if (fly > 0) {
        c.shadowColor = accent;
        c.shadowBlur = 40 * fly;
      }
      c.fillStyle = s > click ? accent : mix(accent, bg, 0.3);
      c.beginPath();
      c.roundRect(bx, by, bw, bh, bh / 2);
      c.fill();
      c.restore();
      text(btn, bx + bw / 2, by + 50, 34, F.black, onAccent, ba, "center", bw);
      if (s < click + 0.4) {
        const pk = ease(clamp((s - 0.1) / 0.45));
        const cx = W / 2 + (bx0 + bw * 0.6 - W / 2) * pk, cy = H * 0.7 + (by0 + 50 - H * 0.7) * pk;
        c.fillStyle = "#ffffff";
        c.strokeStyle = darkInk;
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(cx, cy);
        c.lineTo(cx, cy + 40);
        c.lineTo(cx + 11, cy + 30);
        c.lineTo(cx + 28, cy + 29);
        c.closePath();
        c.fill();
        c.stroke();
      }
    }
    if (after > 0.1) {
      const p = ease(clamp((after - 0.1) / 0.4));
      const name = plain(l.kicker || keyWordOf(mainOf(l)));
      c.save();
      c.filter = p < 0.95 ? `blur(${(1 - p) * 8}px)` : "none";
      const size = Math.min(120, fit(name, F.black, 120, W - 2 * M));
      text(name, W / 2, H * 0.46 + size * 0.36, size, F.black, ink, p, "center", W);
      c.restore();
      if (l.sub) text(l.sub, W / 2, H * 0.46 + 140, 36, F.medium, soft, rise(after - 0.4, 0), "center", W - 2 * M);
    }
  }

  /* ---------- video-shotcraft ports, batch 6: letters, light and effects ---------- */

  type Glyph = { ch: string; x: number; w: number };
  /** Lays a single line out glyph by glyph, matching text()'s tracking; x is relative to the line's left edge */
  function glyphs(str: string, size: number, f: Face) {
    c.save();
    c.font = font(f, size);
    c.letterSpacing = "0px";
    const sp = (size > 70 ? -0.045 : -0.02) * size;
    let x = 0;
    const out: Glyph[] = [];
    for (const ch of str) {
      const w = c.measureText(ch).width;
      out.push({ ch, x, w });
      x += w + sp;
    }
    c.restore();
    return { list: out, width: Math.max(0, x - sp) };
  }
  function glyph(ch: string, x: number, y: number, size: number, f: Face, color: string, a: number) {
    if (a <= 0 || ch === " ") return;
    c.save();
    c.font = font(f, size);
    c.letterSpacing = "0px";
    c.globalAlpha = Math.min(1, a);
    c.fillStyle = color;
    c.fillText(ch, x, y);
    c.restore();
  }
  /** Splits a title into at most `rows` lines that fit, for the per-letter shots */
  function letterLines(str: string, size: number, f: Face, maxW: number, rows: number) {
    let sz = size;
    for (;;) {
      const words = str.split(/\s+/).filter(Boolean);
      const lines: string[] = [];
      let cur = "";
      for (const w of words) {
        const t = cur ? `${cur} ${w}` : w;
        if (glyphs(t, sz, f).width > maxW && cur) {
          lines.push(cur);
          cur = w;
        } else cur = t;
      }
      if (cur) lines.push(cur);
      if ((lines.length <= rows && lines.every((x) => glyphs(x, sz, f).width <= maxW)) || sz <= 40) return { lines, size: sz };
      sz -= 6;
    }
  }

  /** split-text-stagger: each letter rises out of its own masked line box, one after another */
  function splitRise(l: Line, s: number) {
    const { lines, size } = letterLines(plain(mainOf(l)).toUpperCase(), 120, F.black, W - 2 * M, 4);
    const lh = size * 1.08, top = H * 0.44 - (lines.length * lh) / 2;
    if (l.kicker) text(plain(l.kicker), M, top - 30, 28, F.mono, accentInk, rise(s, 0), "left", W - 2 * M);
    let n = 0;
    lines.forEach((ln, ri) => {
      const g = glyphs(ln, size, F.black);
      const y = top + ri * lh + size * 0.86;
      c.save();
      c.beginPath();
      c.rect(0, top + ri * lh - size * 0.05, W, lh);
      c.clip();
      g.list.forEach((gg) => {
        const k = clamp((s - 0.15 - n * 0.035) / 0.4);
        n++;
        const e = 1 - (1 - k) ** 4;
        glyph(gg.ch, M + gg.x, y + (1 - e) * lh * 1.05, size, F.black, ri === lines.length - 1 ? accentInk : ink, 1);
      });
      c.restore();
    });
    if (l.sub) text(l.sub, M, top + lines.length * lh + 60, 38, F.medium, soft, rise(s - 0.3 - n * 0.035, 0), "left", W - 2 * M);
  }

  /** letterform-drift-assembly: letters drift in from scattered directions and slowly lock into the name */
  function letterDrift(l: Line, s: number) {
    const word = plain(l.kicker || keyWordOf(mainOf(l)));
    const size = Math.min(150, fit(word, F.black, 150, W - 2 * M));
    const g = glyphs(word, size, F.black);
    const x0 = (W - g.width) / 2, y = H * 0.46;
    const k = clamp((s - 0.1) / (1.6 * tempo));
    const e = 1 - (1 - k) ** 3;
    g.list.forEach((gg, i) => {
      const ang = rnd(i, 111) * Math.PI * 2, dist = 300 + rnd(i, 112) * 500;
      const dx = Math.cos(ang) * dist * (1 - e), dy = Math.sin(ang) * dist * (1 - e);
      const sc = 1 + (rnd(i, 113) * 1.5 - 0.3) * (1 - e);
      c.save();
      c.translate(x0 + gg.x + gg.w / 2 + dx, y + dy);
      c.scale(sc, sc);
      c.filter = e < 0.95 ? `blur(${(1 - e) * 6}px)` : "none";
      glyph(gg.ch, -gg.w / 2, 0, size, F.black, e > 0.97 ? accentInk : ink, clamp(k * 4) * (0.5 + 0.5 * e));
      c.restore();
    });
    if (k >= 1) {
      const lock = clamp((s - 0.1 - 1.6 * tempo) / 0.3);
      c.fillStyle = rgba(accent, lock);
      c.fillRect(x0, y + 30, g.width * ease(lock), 5);
      const rest = plain(l.sub || (l.kicker ? mainOf(l) : ""));
      if (rest) text(rest, W / 2, y + 110, 38, F.medium, soft, rise(s - 1.9 * tempo, 0), "center", W - 2 * M);
    }
  }

  /** text-on-path: letters stream along a rising growth curve, then lift off it into a level title */
  function textOnPath(l: Line, s: number) {
    const str = plain(mainOf(l));
    const { lines, size } = letterLines(str, 84, F.black, W - 2 * M, 3);
    const P0 = [M - 40, H * 0.82], P1 = [W * 0.45, H * 0.8], P2 = [W * 0.6, H * 0.35], P3 = [W + 60, H * 0.22];
    const bez = (t: number) => {
      const u = 1 - t;
      const x = u ** 3 * P0[0] + 3 * u * u * t * P1[0] + 3 * u * t * t * P2[0] + t ** 3 * P3[0];
      const y = u ** 3 * P0[1] + 3 * u * u * t * P1[1] + 3 * u * t * t * P2[1] + t ** 3 * P3[1];
      const dx = 3 * u * u * (P1[0] - P0[0]) + 6 * u * t * (P2[0] - P1[0]) + 3 * t * t * (P3[0] - P2[0]);
      const dy = 3 * u * u * (P1[1] - P0[1]) + 6 * u * t * (P2[1] - P1[1]) + 3 * t * t * (P3[1] - P2[1]);
      return [x, y, Math.atan2(dy, dx)];
    };
    const flow = clamp(s / (1.1 * tempo));
    c.strokeStyle = rgba(accent, 0.35 * (1 - clamp((s - 1.3 * tempo) / 0.4)));
    c.lineWidth = 3;
    c.beginPath();
    for (let t = 0; t <= flow; t += 0.02) {
      const [x, y] = bez(t);
      if (t === 0) c.moveTo(x, y);
      else c.lineTo(x, y);
    }
    c.stroke();
    const lh = size * 1.08, top = H * 0.36 - (lines.length * lh) / 2;
    const all: { ch: string; tx: number; ty: number; w: number }[] = [];
    lines.forEach((ln, ri) => glyphs(ln, size, F.black).list.forEach((g) => all.push({ ch: g.ch, tx: M + g.x, ty: top + ri * lh + size * 0.86, w: g.w })));
    const n = all.length;
    all.forEach((g, i) => {
      const along = flow * 1.15 - (i / n) * 0.9;
      const lift = clamp((s - 1.1 * tempo - i * 0.012) / 0.4);
      if (along <= 0 && lift <= 0) return;
      const t = clamp(along);
      const [px, py, ang] = bez(Math.min(0.98, t * 0.9 + 0.02));
      const e = ease(lift);
      const x = px + (g.tx - px) * e, y = py + (g.ty - py) * e;
      c.save();
      c.translate(x, y);
      c.rotate(ang * (1 - e));
      glyph(g.ch, 0, 0, size * (0.7 + 0.3 * e), F.black, i < n / 2 ? ink : accentInk, clamp(along * 6));
      c.restore();
    });
    if (l.sub) text(l.sub, M, top + lines.length * lh + 70, 38, F.medium, soft, rise(s - 1.6 * tempo, 0), "left", W - 2 * M);
  }

  /** letter-drop-physics: letters fall one by one, bounce, and pile into the word */
  function letterDrop(l: Line, s: number) {
    const word = plain(keyWordOf(mainOf(l))).toUpperCase();
    const size = Math.min(160, fit(word, F.black, 160, W - 2 * M));
    const g = glyphs(word, size, F.black);
    const x0 = (W - g.width) / 2, floor = H * 0.5;
    c.fillStyle = rgba(ink, 0.15);
    c.fillRect(M, floor + 14, W - 2 * M, 3);
    g.list.forEach((gg, i) => {
      const t0 = 0.15 + (rnd(i, 121) * 0.5 + i * 0.07) * tempo;
      const t = s - t0;
      if (t <= 0) return;
      const fallT = 0.38;
      let y: number, sq = 0;
      if (t < fallT) y = floor - 900 * (1 - (t / fallT) ** 2);
      else {
        const b = t - fallT;
        const h1 = 110 * Math.exp(-b * 3.5);
        y = floor - Math.abs(Math.sin(b * 9)) * h1;
        sq = b < 0.08 ? 0.18 * (1 - b / 0.08) : 0;
      }
      const tilt = (rnd(i, 122) - 0.5) * 0.5 * Math.exp(-Math.max(0, t - fallT) * 4);
      c.save();
      c.translate(x0 + gg.x + gg.w / 2, y);
      c.rotate(tilt);
      c.scale(1 + sq, 1 - sq);
      glyph(gg.ch, -gg.w / 2, 0, size, F.black, i % 3 === 1 ? accentInk : ink, 1);
      c.restore();
    });
    const rest = plain(mainOf(l).replace(/\*[^*]+\*/, "")).trim() || plain(l.sub);
    const done = 0.15 + (0.5 + g.list.length * 0.07) * tempo + 0.5;
    if (rest) {
      const L = lay(rest, 52, F.bold, W - 2 * M, 3, "center");
      drawLaid(L, M, floor + 80, W - 2 * M, soft, rise(s - done, 0));
    }
    if (l.kicker) text(plain(l.kicker), W / 2, H * 0.22, 30, F.mono, accentInk, rise(s, 0), "center", W);
  }

  /** font-weight-pump: the title's strokes swell on each beat and spring back, like type dancing to a kick drum */
  function weightPump(l: Line, s: number) {
    const { lines, size } = letterLines(plain(mainOf(l)).toUpperCase(), 120, F.black, W - 2 * M - 30, 4);
    const lh = size * 1.1, top = H * 0.45 - (lines.length * lh) / 2;
    const beat = 0.5 * tempo, start = 0.35;
    const bt = s - start;
    const bi = Math.floor(bt / beat), bf = bt - bi * beat;
    const pump = bt > 0 ? Math.exp(-bf / 0.09) * (bi % 4 === 3 ? 1.6 : 1) : 0;
    const a = rise(s, 0);
    lines.forEach((ln, ri) => {
      const y = top + ri * lh + size * 0.86;
      c.save();
      c.font = font(F.black, size);
      c.letterSpacing = `${-0.045 * size}px`;
      c.globalAlpha = a;
      c.fillStyle = ink;
      c.fillText(ln, M + 15, y);
      if (pump > 0.01) {
        c.lineJoin = "round";
        c.strokeStyle = ri === bi % lines.length ? accent : ink;
        c.lineWidth = size * 0.07 * pump;
        c.strokeText(ln, M + 15, y);
      }
      c.restore();
    });
    // a little bass meter along the bottom
    for (let i = 0; i < 16; i++) {
      const h = 10 + 60 * pump * (0.4 + 0.6 * rnd(i + bi * 16, 131));
      c.fillStyle = rgba(accent, 0.25 + 0.6 * pump);
      c.fillRect(M + i * ((W - 2 * M) / 16), H * 0.86 - h, (W - 2 * M) / 16 - 8, h);
    }
    if (l.sub) text(l.sub, M + 15, top + lines.length * lh + 50, 36, F.medium, soft, rise(s, 0.4), "left", W - 2 * M);
  }

  /** karaoke-fill-sync: each word fills from left to right as it is read */
  function karaokeFill(l: Line, s: number) {
    const { lines, size } = letterLines(plain(mainOf(l)), 104, F.black, W - 2 * M, 5);
    const lh = size * 1.12, top = H * 0.45 - (lines.length * lh) / 2;
    const words = lines.flatMap((ln, ri) => {
      const out: { w: string; x: number; row: number }[] = [];
      let x = 0;
      const sp = glyphs("a a", size, F.black).width - glyphs("aa", size, F.black).width;
      for (const w of ln.split(" ")) {
        out.push({ w, x, row: ri });
        x += glyphs(w, size, F.black).width + sp;
      }
      return out;
    });
    const per = (l.say ? Math.max(0.22, 2.4 / words.length) : 0.3) * tempo;
    words.forEach((o, i) => {
      const ww = glyphs(o.w, size, F.black).width;
      const x = (W - glyphs(lines[o.row], size, F.black).width) / 2 + o.x;
      const y = top + o.row * lh + size * 0.86;
      text(o.w, x, y, size, F.black, rgba(ink, 0.22), 1, "left", W);
      const k = clamp((s - 0.25 - i * per) / per);
      if (k <= 0) return;
      c.save();
      c.beginPath();
      c.rect(x - 4, y - size, (ww + 8) * k, size * 1.3);
      c.clip();
      text(o.w, x, y, size, F.black, i === words.length - 1 ? accentInk : ink, 1, "left", W);
      c.restore();
      if (k < 1) {
        c.fillStyle = accent;
        c.fillRect(x + ww * k, y + 14, 6, 6);
      }
    });
    if (l.kicker) text(plain(l.kicker), W / 2, top - 50, 28, F.mono, soft, rise(s, 0), "center", W);
  }

  /** typewriter-error-retype: the wrong phrase is typed, held, backspaced, and the right one typed in its place */
  function typoRetype(l: Line, s: number) {
    const wrong = plain(l.label || (l.items[0]?.label ?? "just a slideshow"));
    const right = plain(keyWordOf(mainOf(l)));
    const lead = plain(l.kicker || mainOf(l).replace(/\*[^*]+\*/, "")).trim();
    const per = 0.055 * tempo, start = 0.25;
    const tw = start + wrong.length * per, hold = tw + 0.5, del = hold + wrong.length * 0.025, tr = del + 0.15;
    let shown: string, isRight = false;
    if (s < tw) shown = wrong.slice(0, Math.max(0, Math.floor((s - start) / per)));
    else if (s < hold) shown = wrong;
    else if (s < del) shown = wrong.slice(0, Math.max(0, wrong.length - Math.floor((s - hold) / 0.025)));
    else if (s < tr) shown = "";
    else {
      shown = right.slice(0, Math.max(0, Math.floor((s - tr) / per)));
      isRight = true;
    }
    if (lead) text(lead, W / 2, H * 0.38, 40, F.medium, soft, rise(s, 0), "center", W - 2 * M);
    const size = Math.min(110, fit(isRight ? right : wrong, F.black, 110, W - 2 * M - 30));
    const g = glyphs(shown, size, F.black);
    const x = W / 2 - glyphs(isRight ? right : wrong, size, F.black).width / 2;
    const sel = s >= hold - 0.18 && s < hold && !isRight;
    if (sel) {
      c.fillStyle = rgba(accent2, 0.3);
      c.fillRect(x - 6, H * 0.5 - size * 0.85, g.width + 12, size * 1.1);
    }
    text(shown, x, H * 0.5, size, F.black, isRight ? accentInk : rgba(ink, 0.55), 1, "left", W);
    if (!isRight && s >= tw && s < del) {
      c.strokeStyle = rgba(accent2, 0.8);
      c.lineWidth = 4;
      c.beginPath();
      c.moveTo(x, H * 0.5 - size * 0.3);
      c.lineTo(x + g.width, H * 0.5 - size * 0.3);
      c.stroke();
    }
    const blink = Math.floor(s * 2.5) % 2 === 0 || (s > start && s < tr + right.length * per);
    if (blink) {
      c.fillStyle = accent;
      c.fillRect(x + g.width + 6, H * 0.5 - size * 0.78, 6, size * 0.95);
    }
    if (isRight && l.sub) text(l.sub, W / 2, H * 0.62, 36, F.medium, soft, rise(s - tr - right.length * per, 0.1), "center", W - 2 * M);
  }

  /** brand-ink-open: a crosshair is drawn in ink, the name is pressed in letter by letter, a tagline types out */
  function brandInk(l: Line, s: number) {
    const name = plain(l.kicker || keyWordOf(mainOf(l)));
    const size = Math.min(130, fit(name, F.black, 130, W - 2 * M));
    const g = glyphs(name, size, F.black);
    const cx = W / 2, cy = H * 0.45;
    const d = ease(clamp(s / 0.5));
    c.strokeStyle = rgba(ink, 0.35);
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(cx - (W / 2) * d, cy - size * 0.32);
    c.lineTo(cx + (W / 2) * d, cy - size * 0.32);
    c.moveTo(cx, cy - size * 0.32 - 300 * d);
    c.lineTo(cx, cy - size * 0.32 + 300 * d);
    c.stroke();
    c.beginPath();
    c.arc(cx, cy - size * 0.32, 160 * d, 0, Math.PI * 2);
    c.stroke();
    const fadeCross = clamp((s - 1.1) / 0.4);
    if (fadeCross > 0) {
      c.fillStyle = rgba(bg, fadeCross * 0.85);
      c.fillRect(0, 0, W, H);
    }
    const x0 = cx - g.width / 2;
    g.list.forEach((gg, i) => {
      const k = clamp((s - 0.45 - i * 0.06) / 0.18);
      if (k <= 0) return;
      const sc = 1 + 0.4 * (1 - easeOut3(k));
      c.save();
      c.translate(x0 + gg.x + gg.w / 2, cy);
      c.scale(sc, sc);
      glyph(gg.ch, -gg.w / 2, 0, size, F.black, ink, k);
      c.restore();
    });
    const tag = plain(l.sub || (l.kicker ? mainOf(l) : ""));
    const ts = 0.55 + g.list.length * 0.06 + 0.2;
    if (tag && s > ts) {
      const n = Math.floor((s - ts) / (0.04 * tempo));
      const shown = tag.slice(0, n);
      text(shown, cx, cy + 90, 32, F.mono, accentInk, 1, "center", W - 2 * M);
    }
  }

  /** spotlight-sweep-reveal: a title barely visible in the dark is lit by a swinging follow-spot */
  function sweepLight(l: Line, s: number) {
    const L = lay(mainOf(l), 110, F.black, W - 2 * M, 4, "center");
    const top = H * 0.45 - L.height / 2;
    drawLaid(L, M, top, W - 2 * M, rgba(ink, 0.12), 1);
    const sw = Math.sin(clamp(s / (1.8 * tempo)) * Math.PI * 1.5 - Math.PI / 2);
    const settle = ease(clamp((s - 1.8 * tempo) / 0.5));
    const lx = W / 2 + sw * (W * 0.42) * (1 - settle), ly = top + L.height / 2;
    const R = 240 + settle * 500;
    // the cone from above
    const cone = c.createLinearGradient(0, 0, 0, ly);
    cone.addColorStop(0, "rgba(255,240,210,0)");
    cone.addColorStop(1, "rgba(255,240,210,.07)");
    c.fillStyle = cone;
    c.beginPath();
    c.moveTo(W / 2 - 20, -10);
    c.lineTo(W / 2 + 20, -10);
    c.lineTo(lx + R * 0.8, ly);
    c.lineTo(lx - R * 0.8, ly);
    c.closePath();
    c.fill();
    // soft-edged light: the lit title drawn through six shrinking circles
    for (let k = 0; k < 6; k++) {
      c.save();
      c.beginPath();
      c.arc(lx, ly, R * (1 - k * 0.14), 0, Math.PI * 2);
      c.clip();
      drawLaid(L, M, top, W - 2 * M, ink, 0.3);
      c.restore();
    }
    const pool = c.createRadialGradient(lx, ly, 0, lx, ly, R);
    pool.addColorStop(0, "rgba(255,240,210,.12)");
    pool.addColorStop(1, "rgba(255,240,210,0)");
    c.fillStyle = pool;
    c.fillRect(0, 0, W, H);
    if (settle > 0.5 && l.sub) text(l.sub, W / 2, top + L.height + 70, 38, F.medium, soft, rise(s - 2.1 * tempo, 0), "center", W - 2 * M);
  }

  /** sheen-sweep: a dark hero card, crowned once by a slow diagonal band of light */
  function sheenCard(l: Line, s: number) {
    const cw = W - 2 * M, ch = 560, x = M, y = H * 0.46 - ch / 2;
    const a = rise(s, 0);
    c.save();
    c.globalAlpha = a;
    c.shadowColor = "rgba(0,0,0,.5)";
    c.shadowBlur = 60;
    c.shadowOffsetY = 24;
    const g = c.createLinearGradient(x, y, x + cw, y + ch);
    g.addColorStop(0, "#1d1e24");
    g.addColorStop(1, "#0d0e12");
    c.fillStyle = g;
    c.beginPath();
    c.roundRect(x, y + (1 - a) * 30, cw, ch, 34);
    c.fill();
    c.restore();
    c.strokeStyle = "rgba(255,255,255,.08)";
    c.lineWidth = 1.5;
    c.beginPath();
    c.roundRect(x, y, cw, ch, 34);
    c.stroke();
    tile(x + 40, y + 40, 90, l.items[0]?.icon || "star", a);
    if (l.kicker) text(plain(l.kicker).toUpperCase(), x + cw - 40, y + 76, 22, F.mono, "rgba(255,255,255,.5)", a, "right", 300);
    const L = lay(mainOf(l), 70, F.black, cw - 80, 3);
    drawLaid(L, x + 40, y + ch - 60 - L.height - (l.sub ? 50 : 0), cw - 80, "#f5f4f0", a);
    if (l.sub) text(l.sub, x + 40, y + ch - 50, 32, F.medium, "rgba(255,255,255,.6)", a, "left", cw - 80);
    const k = clamp((s - 0.6) / (1.1 * tempo));
    if (k > 0 && k < 1) {
      c.save();
      c.beginPath();
      c.roundRect(x, y, cw, ch, 34);
      c.clip();
      const bx = x - 300 + (cw + 600) * ease(k);
      const sg = c.createLinearGradient(bx - 140, y, bx + 140, y + 160);
      sg.addColorStop(0, "rgba(255,255,255,0)");
      sg.addColorStop(0.5, "rgba(255,255,255,.22)");
      sg.addColorStop(1, "rgba(255,255,255,0)");
      c.fillStyle = sg;
      c.translate(bx, y + ch / 2);
      c.rotate(0.35);
      c.translate(-bx, -(y + ch / 2));
      c.fillRect(bx - 140, y - 200, 280, ch + 400);
      c.restore();
    }
  }

  /** attention-bounce: a row of app icons; one keeps hopping, each hop higher, until the camera moves to it */
  function attentionBounce(l: Line, s: number) {
    const items = itemsOf(l, 5);
    const n = items.length;
    const hero = Math.min(n - 1, Math.floor(n / 2));
    const size = Math.min(110, (W - 2 * M - (n - 1) * 24) / n);
    const dockW = n * size + (n - 1) * 24 + 48, dockY = H * 0.62;
    const zoom = ease(clamp((s - 1.9 * tempo) / 0.6));
    const hx = (W - dockW) / 2 + 24 + hero * (size + 24) + size / 2;
    c.save();
    c.translate(W / 2, dockY);
    c.scale(1 + 0.35 * zoom, 1 + 0.35 * zoom);
    c.translate(-(W / 2 + (hx - W / 2) * zoom), -dockY);
    c.fillStyle = dark ? "rgba(255,255,255,.08)" : "rgba(0,0,0,.06)";
    c.beginPath();
    c.roundRect((W - dockW) / 2, dockY - size / 2 - 24, dockW, size + 48, 36);
    c.fill();
    items.forEach((it, i) => {
      const x = (W - dockW) / 2 + 24 + i * (size + 24);
      let y = dockY - size / 2;
      let sq = 0;
      if (i === hero) {
        const hops = [0.4, 0.95, 1.5].map((h) => h * tempo);
        hops.forEach((h, j) => {
          const t = s - h;
          const dur = 0.42 + j * 0.06;
          if (t > 0 && t < dur) y -= Math.sin((t / dur) * Math.PI) * (60 + j * 45);
          if (t > dur && t < dur + 0.08) sq = 0.12 * (1 - (t - dur) / 0.08);
        });
      }
      c.save();
      c.translate(x + size / 2, y + size);
      c.scale(1 + sq, 1 - sq);
      c.translate(-(x + size / 2), -(y + size));
      tile(x, y, size, it.icon, rise(s, 0.05 * i));
      c.restore();
      if (i === hero) {
        c.fillStyle = accent;
        c.beginPath();
        c.arc(x + size / 2, dockY + size / 2 + 14, 5, 0, Math.PI * 2);
        c.fill();
        if (s > 0.9 * tempo) {
          c.fillStyle = accent2;
          c.beginPath();
          c.arc(x + size - 4, y + 4, 16, 0, Math.PI * 2);
          c.fill();
          text(String(Math.min(9, 1 + Math.floor((s - 0.9) / 0.55))), x + size - 4, y + 13, 22, F.bold, "#ffffff", 1, "center", 40);
        }
      }
    });
    c.restore();
    const L = lay(mainOf(l), 76, F.black, W - 2 * M, 3, "center");
    drawLaid(L, M, H * 0.24, W - 2 * M, ink, rise(s, 0));
    if (zoom > 0.5) text(plain(items[hero].label), W / 2, dockY + size * 1.4 + 70, 44, F.black, accentInk, rise(s - 2.2 * tempo, 0), "center", W - 2 * M);
  }

  /** flyline-arc: an arc of light shoots from one card to another, and the target lights up as it lands */
  function flyline(l: Line, s: number) {
    const top = header(l, s);
    const items = itemsOf(l, 4);
    const cw = (W - 2 * M - 24) / 2, ch = 190;
    const pos = items.map((_, i) => [M + (i % 2) * (cw + 24), top + Math.floor(i / 2) * (ch + 150) + (i % 2) * 100] as const);
    const hops = items.length - 1;
    const per = 0.55 * tempo, start = 0.5;
    const centre = (i: number) => [pos[i][0] + cw / 2, pos[i][1] + ch / 2] as const;
    for (let h = 0; h < hops; h++) {
      const k = clamp((s - start - h * per) / (per * 0.7));
      if (k <= 0) continue;
      const [ax, ay] = centre(h), [bx, by] = centre(h + 1);
      const mx = (ax + bx) / 2 + (h % 2 ? -160 : 160), my = Math.min(ay, by) - 120;
      const e = easeOut3(k);
      c.save();
      c.strokeStyle = accent;
      c.shadowColor = accent;
      c.shadowBlur = 16;
      c.lineWidth = 4;
      c.lineCap = "round";
      c.beginPath();
      for (let t = 0; t <= e; t += 0.02) {
        const u = 1 - t;
        const x = u * u * ax + 2 * u * t * mx + t * t * bx, y = u * u * ay + 2 * u * t * my + t * t * by;
        if (t === 0) c.moveTo(x, y);
        else c.lineTo(x, y);
      }
      c.stroke();
      if (k < 1) {
        const u = 1 - e;
        c.fillStyle = "#ffffff";
        c.beginPath();
        c.arc(u * u * ax + 2 * u * e * mx + e * e * bx, u * u * ay + 2 * u * e * my + e * e * by, 8, 0, Math.PI * 2);
        c.fill();
      }
      c.restore();
    }
    items.forEach((it, i) => {
      const [x, y] = pos[i];
      const hitAt = start + (i - 1) * per + per * 0.7;
      const lit = i === 0 ? clamp((s - start) / 0.2) : clamp((s - hitAt) / 0.2);
      const pulse = i > 0 && s > hitAt ? Math.exp(-(s - hitAt) / 0.18) : 0;
      if (pulse > 0.02) {
        const g = c.createRadialGradient(x + cw / 2, y + ch / 2, 10, x + cw / 2, y + ch / 2, 220);
        g.addColorStop(0, rgba(accent, 0.45 * pulse));
        g.addColorStop(1, rgba(accent, 0));
        c.fillStyle = g;
        c.fillRect(x - 200, y - 200, cw + 400, ch + 400);
      }
      card(x, y, cw, ch, 24, rise(s, 0.1 + i * 0.05));
      if (lit > 0) {
        c.strokeStyle = rgba(accent, lit);
        c.lineWidth = 3;
        c.beginPath();
        c.roundRect(x, y, cw, ch, 24);
        c.stroke();
      }
      tile(x + 20, y + 20, 60, it.icon, rise(s, 0.1 + i * 0.05));
      text(plain(it.label), x + 20, y + 132, 32, F.black, ink, rise(s, 0.1 + i * 0.05), "left", cw - 40);
      if (it.sub || it.number) text(plain(it.sub || it.number), x + 20, y + 170, 24, F.medium, soft, rise(s, 0.1 + i * 0.05), "left", cw - 40);
    });
  }

  /** glow-orb-ambient: three big soft orbs drift, and the centre card's rim glows wherever one comes close */
  function glowOrbs(l: Line, s: number) {
    const cols = [accent, accent2, mix(accent, "#7aa2ff", 0.5)];
    const orbs = cols.map((col, i) => {
      const t = s * 0.35 + i * 2.1;
      return [W / 2 + Math.cos(t) * 260 + Math.sin(t * 1.7) * 80, H * 0.46 + Math.sin(t * 0.8) * 420, col] as const;
    });
    orbs.forEach(([x, y, col]) => {
      const g = c.createRadialGradient(x, y, 0, x, y, 340);
      g.addColorStop(0, rgba(col, 0.55));
      g.addColorStop(1, rgba(col, 0));
      c.fillStyle = g;
      c.fillRect(0, 0, W, H);
    });
    const cw = W - 2 * M - 40, ch = 420, x = (W - cw) / 2, y = H * 0.46 - ch / 2;
    const a = rise(s, 0.1);
    c.save();
    c.globalAlpha = a;
    c.fillStyle = dark ? "rgba(16,16,20,.72)" : "rgba(255,255,255,.75)";
    c.beginPath();
    c.roundRect(x, y, cw, ch, 32);
    c.fill();
    orbs.forEach(([ox, oy, col]) => {
      const d = Math.hypot(ox - W / 2, oy - H * 0.46);
      const near = clamp(1 - d / 520);
      if (near <= 0) return;
      const g = c.createRadialGradient(ox, oy, 40, ox, oy, 420);
      g.addColorStop(0, rgba(col, near));
      g.addColorStop(1, rgba(col, 0));
      c.strokeStyle = g;
      c.lineWidth = 3;
      c.stroke();
    });
    c.restore();
    if (l.kicker) text(plain(l.kicker), x + 40, y + 70, 26, F.mono, accentInk, a, "left", cw - 80);
    const L = lay(mainOf(l), 74, F.black, cw - 80, 3);
    drawLaid(L, x + 40, y + 100, cw - 80, ink, a);
    if (l.sub) text(l.sub, x + 40, y + ch - 50, 32, F.medium, soft, a, "left", cw - 80);
  }

  /** radial-ripple-phone-chips: rings breathe out from a phone whose feed scrolls, chips pop up on either side */
  function phoneRipple(l: Line, s: number) {
    const cx = W / 2, cy = H * 0.52;
    for (let i = 0; i < 4; i++) {
      const ph = (s * 0.5 + i / 4) % 1;
      c.strokeStyle = rgba(accent, 0.35 * (1 - ph));
      c.lineWidth = 2;
      c.beginPath();
      c.arc(cx, cy, 220 + ph * 340, 0, Math.PI * 2);
      c.stroke();
    }
    const pw = 300, ph = 600, px = cx - pw / 2, py = cy - ph / 2;
    c.save();
    c.shadowColor = "rgba(0,0,0,.5)";
    c.shadowBlur = 50;
    c.fillStyle = "#0e0f12";
    c.beginPath();
    c.roundRect(px - 12, py - 12, pw + 24, ph + 24, 52);
    c.fill();
    c.restore();
    c.save();
    c.beginPath();
    c.roundRect(px, py, pw, ph, 42);
    c.clip();
    c.fillStyle = dark ? "#1a1b20" : "#f6f4ef";
    c.fillRect(px, py, pw, ph);
    const scroll = (s * 40) % 170;
    for (let r = -1; r < 5; r++) {
      const y = py + 70 + r * 170 - scroll;
      c.fillStyle = dark ? "rgba(255,255,255,.07)" : "rgba(0,0,0,.05)";
      c.beginPath();
      c.roundRect(px + 18, y, pw - 36, 150, 18);
      c.fill();
      c.fillStyle = rgba(r % 2 ? accent2 : accent, 0.6);
      c.beginPath();
      c.arc(px + 50, y + 34, 16, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = dark ? "rgba(255,255,255,.18)" : "rgba(0,0,0,.14)";
      c.fillRect(px + 78, y + 26, 120, 12);
      c.fillRect(px + 34, y + 70, pw - 90, 10);
      c.fillRect(px + 34, y + 92, pw - 130, 10);
    }
    c.fillStyle = "#0e0f12";
    c.beginPath();
    c.roundRect(cx - 50, py + 10, 100, 26, 13);
    c.fill();
    c.restore();
    const items = itemsOf(l, 4);
    items.forEach((it, i) => {
      const left = i % 2 === 0;
      const k = easeBack(clamp((s - 0.4 - i * 0.25) / 0.4));
      if (k <= 0) return;
      const label = plain(it.label);
      c.font = font(F.bold, 28);
      const w = c.measureText(label).width + 90;
      const bob = Math.sin(s * 1.6 + i) * 8;
      const x = Math.max(16, Math.min(W - 16 - w, left ? px - 40 - w * 0.55 : px + pw + 40 - w * 0.45)), y = py + 90 + i * 130 + bob;
      c.save();
      c.translate(x + w / 2, y + 30);
      c.scale(k, k);
      c.translate(-(x + w / 2), -(y + 30));
      c.fillStyle = panelFill;
      c.shadowColor = "rgba(0,0,0,.35)";
      c.shadowBlur = 20;
      c.beginPath();
      c.roundRect(x, y, w, 60, 30);
      c.fill();
      c.restore();
      if (k > 0.3) {
        icon(it.icon, x + 18, y + 15, 30, accent);
        text(label, x + 60, y + 41, 28, F.bold, ink, clamp(k), "left", w);
      }
    });
    const L = lay(mainOf(l), 64, F.black, W - 2 * M, 2, "center");
    drawLaid(L, M, 110, W - 2 * M, ink, rise(s, 0));
  }

  /** scanline-assemble-flyin: a blueprint with dashed slots; as a scanline passes each slot, its piece flies in */
  function scanAssemble(l: Line, s: number) {
    const items = itemsOf(l, 4);
    c.strokeStyle = rgba(accent, 0.08);
    c.lineWidth = 1;
    for (let x = 0; x < W; x += 40) {
      c.beginPath();
      c.moveTo(x, 0);
      c.lineTo(x, H);
      c.stroke();
    }
    for (let y = 0; y < H; y += 40) {
      c.beginPath();
      c.moveTo(0, y);
      c.lineTo(W, y);
      c.stroke();
    }
    const slots: [number, number, number, number][] = [[M, 160, W - 2 * M, 200]];
    items.forEach((_, i) => slots.push([M + (i % 2) * ((W - 2 * M) / 2 + 10), 400 + Math.floor(i / 2) * 230, (W - 2 * M) / 2 - 10, 200]));
    slots.push([M, 400 + Math.ceil(items.length / 2) * 230, W - 2 * M, 100]);
    const scanY = 100 + clamp((s - 0.2) / (1.5 * tempo)) * (H - 140);
    slots.forEach(([x, y, w, h], i) => {
      c.setLineDash([8, 8]);
      c.strokeStyle = rgba(accent, 0.4);
      c.lineWidth = 2;
      c.beginPath();
      c.roundRect(x, y, w, h, 20);
      c.stroke();
      c.setLineDash([]);
      const hitT = 0.2 + ((y + h - 100) / (H - 140)) * 1.5 * tempo;
      const k = clamp((s - hitT) / 0.35);
      if (k <= 0) return;
      const e = easeBack(k);
      const from = i % 2 ? 1 : -1;
      c.save();
      c.translate(from * (1 - e) * W, (1 - e) * -80);
      if (i === 0) {
        card(x, y, w, h, 20, clamp(k * 2));
        if (l.kicker) text(plain(l.kicker), x + 30, y + 54, 24, F.mono, accentInk, 1, "left", w - 60);
        const L = lay(mainOf(l), 56, F.black, w - 60, 2);
        drawLaid(L, x + 30, y + 74, w - 60, ink, 1);
      } else if (i === slots.length - 1) {
        c.fillStyle = accent;
        c.beginPath();
        c.roundRect(x, y, w, h, 20);
        c.fill();
        text(plain(l.sub || l.label || "Get started"), x + w / 2, y + h / 2 + 12, 34, F.black, onAccent, 1, "center", w - 40);
      } else {
        const it = items[i - 1];
        card(x, y, w, h, 20, 1);
        tile(x + 20, y + 20, 56, it.icon, 1);
        text(plain(it.label), x + 20, y + 130, 30, F.black, ink, 1, "left", w - 40);
        if (it.sub || it.number) text(plain(it.sub || it.number), x + 20, y + 168, 22, F.medium, soft, 1, "left", w - 40);
      }
      c.restore();
    });
    if (s > 0.2 && s < 0.25 + 1.5 * tempo) {
      const g = c.createLinearGradient(0, scanY - 60, 0, scanY);
      g.addColorStop(0, rgba(accent, 0));
      g.addColorStop(1, rgba(accent, 0.25));
      c.fillStyle = g;
      c.fillRect(0, scanY - 60, W, 60);
      c.fillStyle = mix(accent, "#ffffff", 0.4);
      c.fillRect(0, scanY - 1.5, W, 3);
    }
  }

  /* ---------- video-shotcraft ports, batch 7: UI, rhythm, transitions and the finale ---------- */

  /** changelog-scroll-brake: a long list rushes up the screen, slams on the brakes, and lands on the one that matters */
  function scrollBrake(l: Line, s: number) {
    const items = itemsOf(l, 6);
    const target = items[items.length - 1];
    const rowH = 110, total = 26;
    const rows = Array.from({ length: total }, (_, i) => (i === total - 4 ? target : items[i % items.length]));
    const k = clamp((s - 0.15) / (1.3 * tempo));
    const e = k < 0.75 ? (k / 0.75) * 0.97 : 0.97 + 0.03 * (1 - (1 - (k - 0.75) / 0.25) ** 3);
    const over = k >= 0.75 && k < 1 ? Math.sin(((k - 0.75) / 0.25) * Math.PI) * 30 : 0;
    const landY = H * 0.5;
    const offset = (total - 4) * rowH * e - over;
    const blur = k < 0.75 ? Math.min(10, (1 / 0.75) * 12 * (1 - k * 0.6)) : 0;
    c.save();
    c.beginPath();
    c.rect(0, 220, W, H - 300);
    c.clip();
    rows.forEach((it, i) => {
      const y = landY + (i - (total - 4)) * rowH + ((total - 4) * rowH - offset);
      if (y < 100 || y > H + 100) return;
      const isT = i === total - 4 && k >= 1;
      c.save();
      if (k >= 1 && !isT) c.globalAlpha = 1 - 0.75 * clamp((s - 0.15 - 1.3 * tempo) / 0.3);
      c.filter = blur > 0.5 ? `blur(${blur}px)` : "none";
      c.fillStyle = isT ? rgba(accent, 0.18) : "transparent";
      if (isT) {
        c.beginPath();
        c.roundRect(M - 16, y - 70, W - 2 * M + 32, rowH - 14, 18);
        c.fill();
      }
      text(`v${(3 + (total - i) * 0.1).toFixed(1)}`, M, y, 24, F.mono, soft, 1, "left", 100);
      text(plain(it.label), M + 110, y, 34, isT ? F.black : F.bold, isT ? accentInk : ink, 1, "left", W - 2 * M - 120);
      c.fillStyle = rgba(ink, 0.08);
      c.fillRect(M, y + 28, W - 2 * M, 1.5);
      c.restore();
    });
    c.restore();
    const L = lay(mainOf(l), 64, F.black, W - 2 * M, 2);
    drawLaid(L, M, 100, W - 2 * M, ink, rise(s, 0));
    if (k >= 1) {
      const lk = easeBack(clamp((s - 0.15 - 1.3 * tempo) / 0.3));
      corners(W / 2, landY - 20, (W - 2 * M + 50) * (1.3 - 0.3 * lk), (rowH + 10) * (1.3 - 0.3 * lk), 28, accent, 5, clamp(lk));
      if (target.sub) text(plain(target.sub), W / 2, H * 0.9, 34, F.medium, ink, rise(s - 0.15 - 1.3 * tempo - 0.2, 0), "center", W - 2 * M);
    }
  }
  function corners(cx: number, cy: number, w: number, h: number, arm: number, col: string, lw: number, a: number) {
    if (a <= 0) return;
    c.save();
    c.globalAlpha = a;
    c.strokeStyle = col;
    c.lineWidth = lw;
    c.lineCap = "round";
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const x = cx + (sx * w) / 2, y = cy + (sy * h) / 2;
      c.beginPath();
      c.moveTo(x, y - sy * arm);
      c.lineTo(x, y);
      c.lineTo(x - sx * arm, y);
      c.stroke();
    }
    c.restore();
  }

  /** diagram-cascade-build: a prompt is typed, then a tree grows level by level, lines first and nodes after */
  function diagramBuild(l: Line, s: number) {
    const items = itemsOf(l, 6);
    const prompt = plain(l.label || mainOf(l));
    const per = Math.min(0.035, 0.9 / Math.max(1, prompt.length)) * tempo;
    const typed = Math.max(0, Math.min(prompt.length, Math.floor((s - 0.15) / per)));
    const done = 0.15 + prompt.length * per + 0.2;
    c.fillStyle = panelFill;
    c.beginPath();
    c.roundRect(M, 130, W - 2 * M, 90, 45);
    c.fill();
    icon("sparkle", M + 28, 158, 34, accent);
    text(prompt.slice(0, typed), M + 80, 188, 30, F.medium, dark ? ink : darkInk, 1, "left", W - 2 * M - 110);
    const root = plain(keyWordOf(mainOf(l)));
    const kids = items.slice(0, 2), grand = items.slice(2, 6);
    const nodes: { x: number; y: number; label: string; lvl: number; parent: number }[] = [{ x: W / 2, y: 380, label: root, lvl: 0, parent: -1 }];
    kids.forEach((it, i) => nodes.push({ x: W * (0.28 + 0.44 * i), y: 640, label: plain(it.label), lvl: 1, parent: 0 }));
    grand.forEach((it, i) => nodes.push({ x: M + 70 + i * ((W - 2 * M - 140) / Math.max(1, grand.length - 1)), y: 920, label: plain(it.label), lvl: 2, parent: 1 + (i < grand.length / 2 ? 0 : Math.min(1, kids.length - 1)) }));
    const lvlT = (lv: number) => done + lv * 0.45 * tempo;
    const breathe = s > lvlT(3) ? 1 + 0.02 * Math.sin(clamp((s - lvlT(3)) / 0.5) * Math.PI) : 1;
    c.save();
    c.translate(W / 2, 650);
    c.scale(breathe, breathe);
    c.translate(-W / 2, -650);
    nodes.forEach((nd) => {
      if (nd.parent < 0) return;
      const p = nodes[nd.parent];
      const k = ease(clamp((s - lvlT(nd.lvl) + 0.2) / 0.3));
      if (k <= 0) return;
      c.strokeStyle = rgba(ink, 0.35);
      c.lineWidth = 2.5;
      c.beginPath();
      c.moveTo(p.x, p.y + 40);
      const my = (p.y + nd.y) / 2;
      const ex = p.x + (nd.x - p.x) * k, ey = p.y + 40 + (nd.y - 40 - p.y - 40) * k;
      c.bezierCurveTo(p.x, my, ex, my, ex, ey);
      c.stroke();
    });
    nodes.forEach((nd) => {
      const k = easeBack(clamp((s - lvlT(nd.lvl) - 0.1) / 0.35));
      if (k <= 0) return;
      c.font = font(F.bold, nd.lvl ? 26 : 34);
      const w = Math.min(nd.lvl === 2 ? 150 : 300, c.measureText(nd.label).width + 48), h = nd.lvl ? 64 : 80;
      c.save();
      c.translate(nd.x, nd.y);
      c.scale(k, k);
      c.fillStyle = nd.lvl === 0 ? accent : panelFill;
      c.beginPath();
      c.roundRect(-w / 2, -h / 2, w, h, 18);
      c.fill();
      c.restore();
      text(nd.label, nd.x, nd.y + (nd.lvl ? 9 : 12), nd.lvl ? 26 : 34, F.bold, nd.lvl === 0 ? onAccent : ink, clamp(k), "center", w - 16);
    });
    c.restore();
    if (l.sub) text(l.sub, W / 2, H * 0.9, 34, F.medium, soft, rise(s - lvlT(3), 0), "center", W - 2 * M);
  }

  /** cursor-cast-ensemble: named team cursors fly onto the board, drift, and one of them drops a sticky note */
  function collabCursors(l: Line, s: number) {
    const people = itemsOf(l, 5);
    const cols = [accent, accent2, "#7aa2ff", "#b28dff", "#4fd1a5"];
    c.fillStyle = rgba(ink, 0.06);
    for (let y = 30; y < H; y += 36) for (let x = 18; x < W; x += 36) c.fillRect(x, y, 2.5, 2.5);
    const L = lay(mainOf(l), 74, F.black, W - 2 * M, 3);
    drawLaid(L, M, 150, W - 2 * M, ink, rise(s, 0));
    const stickyAt = 1.6 * tempo;
    const author = 0;
    const sk = easeBack(clamp((s - stickyAt) / 0.35));
    const sx = W * 0.3, sy = H * 0.55;
    if (sk > 0) {
      c.save();
      c.translate(sx + 150, sy + 110);
      c.rotate(-0.04);
      c.scale(sk, sk);
      c.fillStyle = mix("#ffd166", bg, 0.1);
      c.shadowColor = "rgba(0,0,0,.3)";
      c.shadowBlur = 20;
      c.shadowOffsetY = 8;
      c.fillRect(-150, -110, 300, 220);
      c.restore();
      const words = plain(l.sub || people[author].sub || "Ship it").split(" ");
      const n = Math.floor(clamp((s - stickyAt - 0.3) / 0.8) * words.length);
      const L2 = lay(words.slice(0, Math.max(1, n)).join(" "), 36, F.bold, 240, 4);
      if (sk > 0.8 && n > 0) drawLaid(L2, sx + 30, sy + 30, 240, "#1a1814", 1);
    }
    people.forEach((pp, i) => {
      const col = cols[i % cols.length];
      const k = easeOut3(clamp((s - 0.2 - i * 0.12) / 0.6));
      if (k <= 0) return;
      const homeX = M + 60 + ((i * 173) % (W - 2 * M - 220)), homeY = H * 0.5 + ((i * 211) % 420);
      let x = homeX + Math.sin(s * 0.9 + i * 1.7) * 30, y = homeY + Math.cos(s * 0.7 + i) * 24;
      if (i === author) {
        const m = ease(clamp((s - stickyAt + 0.45) / 0.45));
        x = x + (sx + 260 - x) * m;
        y = y + (sy + 190 - y) * m;
      }
      const fx = (i % 2 ? W + 100 : -100) + (x - (i % 2 ? W + 100 : -100)) * k, fy = y + (1 - k) * 300;
      c.save();
      c.translate(fx, fy);
      c.fillStyle = col;
      c.strokeStyle = "#ffffff";
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(0, 34);
      c.lineTo(9, 26);
      c.lineTo(24, 25);
      c.closePath();
      c.fill();
      c.stroke();
      const name = plain(pp.label);
      c.font = font(F.bold, 22);
      const w = c.measureText(name).width + 24;
      c.beginPath();
      c.roundRect(14, 30, w, 36, 18);
      c.fill();
      c.restore();
      text(name, fx + 26, fy + 55, 22, F.bold, "#ffffff", 1, "left", w);
    });
  }

  /** segmented-thumb: a pill switch floats in, and its thumb slides from option to option as the hero of the shot */
  function segmentedThumb(l: Line, s: number) {
    const opts = itemsOf(l, 3);
    const n = opts.length;
    c.font = font(F.bold, 40);
    const widths = opts.map((o) => c.measureText(plain(o.label)).width + 110);
    const tw = widths.reduce((a, b) => a + b, 0) + 16;
    const zoom = Math.min(1.25, (W - 60) / tw);
    const cx = W / 2, cy = H * 0.5;
    const inK = easeBack(clamp((s - 0.1) / 0.45));
    const per = 0.75 * tempo;
    const step = Math.max(0, Math.min(n - 1, (s - 0.8) / per));
    const si = Math.floor(step), fr = step - si;
    const mv = fr < 0.4 ? 0 : ease(clamp((fr - 0.4) / 0.35));
    const idx = Math.min(n - 1, si + mv);
    const xs: number[] = [];
    let acc = 8;
    widths.forEach((w) => {
      xs.push(acc);
      acc += w;
    });
    const ii = Math.floor(idx), ff = idx - ii;
    const thumbX = xs[ii] + ((xs[Math.min(n - 1, ii + 1)] ?? xs[ii]) - xs[ii]) * ff;
    const thumbW = widths[ii] + ((widths[Math.min(n - 1, ii + 1)] ?? widths[ii]) - widths[ii]) * ff;
    const stretch = 1 + 0.1 * Math.sin(ff * Math.PI);
    c.save();
    c.translate(cx, cy + (1 - inK) * 60);
    c.scale(zoom * (0.9 + 0.1 * inK), zoom * (0.9 + 0.1 * inK));
    c.translate(-tw / 2, -50);
    c.globalAlpha = clamp(inK);
    c.fillStyle = dark ? "rgba(255,255,255,.08)" : "rgba(0,0,0,.06)";
    c.shadowColor = "rgba(0,0,0,.3)";
    c.shadowBlur = 30;
    c.beginPath();
    c.roundRect(0, 0, tw, 100, 50);
    c.fill();
    c.shadowColor = "rgba(0,0,0,.35)";
    c.shadowBlur = 18;
    c.shadowOffsetY = 6;
    c.fillStyle = panelFill;
    c.beginPath();
    c.roundRect(thumbX - ((stretch - 1) * thumbW) / 2, 8, thumbW * stretch, 84, 42);
    c.fill();
    c.shadowColor = "transparent";
    opts.forEach((o, i) => {
      const on = 1 - Math.min(1, Math.abs(idx - i));
      icon(o.icon, xs[i] + 28, 32, 36, on > 0.5 ? accent : soft);
      text(plain(o.label), xs[i] + 76, 64, 40, F.bold, mix(soft, ink, on), 1, "left", widths[i]);
    });
    c.restore();
    const L = lay(mainOf(l), 76, F.black, W - 2 * M, 3, "center");
    drawLaid(L, M, H * 0.24, W - 2 * M, ink, rise(s, 0));
    const cur = opts[Math.round(idx)];
    if (cur?.sub) text(plain(cur.sub), W / 2, cy + 130, 36, F.medium, soft, 1, "center", W - 2 * M);
  }

  /** autolayout-gap-dial: one gap value drives a row's spacing, the measure lines and the readout together */
  function gapDial(l: Line, s: number) {
    const items = itemsOf(l, 4);
    const n = items.length;
    const k = clamp((s - 0.4) / (1.4 * tempo));
    const gap = 8 + 52 * (k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2);
    const bw = (W - 2 * M - 3 * 60) / Math.max(1, n);
    const rowW = n * bw + (n - 1) * gap, x0 = (W - rowW) / 2, y = H * 0.5;
    const L = lay(mainOf(l), 76, F.black, W - 2 * M, 3);
    drawLaid(L, M, 150, W - 2 * M, ink, rise(s, 0));
    items.forEach((it, i) => {
      const x = x0 + i * (bw + gap);
      card(x, y, bw, 150, 20, rise(s, 0.05 + i * 0.05));
      icon(it.icon, x + bw / 2 - 22, y + 30, 44, accent);
      text(plain(it.label), x + bw / 2, y + 120, 24, F.bold, ink, rise(s, 0.05 + i * 0.05), "center", bw - 12);
      if (i < n - 1 && s > 0.3) {
        const gx = x + bw;
        c.strokeStyle = accent2;
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(gx + 2, y + 75);
        c.lineTo(gx + gap - 2, y + 75);
        c.moveTo(gx + 2, y + 65);
        c.lineTo(gx + 2, y + 85);
        c.moveTo(gx + gap - 2, y + 65);
        c.lineTo(gx + gap - 2, y + 85);
        c.stroke();
      }
    });
    const readout = `${Math.round(gap)}`;
    c.fillStyle = accent2;
    c.beginPath();
    c.roundRect(W / 2 - 60, y - 70, 120, 46, 23);
    c.fill();
    text(readout, W / 2, y - 37, 28, F.mono, darkInk, 1, "center", 120);
    // the dial
    const dy = H * 0.76, R = 80, ang = -Math.PI * 0.75 + Math.PI * 1.5 * ((gap - 8) / 52);
    c.strokeStyle = rgba(ink, 0.15);
    c.lineWidth = 12;
    c.lineCap = "round";
    c.beginPath();
    c.arc(W / 2, dy, R, Math.PI * 0.75, Math.PI * 2.25);
    c.stroke();
    c.strokeStyle = accent;
    c.beginPath();
    c.arc(W / 2, dy, R, Math.PI * 0.75, ang + Math.PI * 1.5);
    c.stroke();
    c.lineCap = "butt";
    c.fillStyle = panelFill;
    c.beginPath();
    c.arc(W / 2, dy, R - 22, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = accent;
    c.beginPath();
    c.arc(W / 2 + Math.cos(ang + Math.PI * 1.5) * (R - 36), dy + Math.sin(ang + Math.PI * 1.5) * (R - 36), 8, 0, Math.PI * 2);
    c.fill();
    if (l.sub) text(l.sub, W / 2, dy + 150, 34, F.medium, soft, rise(s - 1.6 * tempo, 0), "center", W - 2 * M);
  }

  /** magician-card-flourish: a star flash, a card spun out of the light toward the lens, a hard freeze and a sheen */
  function magicianCard(l: Line, s: number) {
    const flash = clamp(1 - Math.abs(s - 0.25) / 0.18);
    const cx = W / 2, cy = H * 0.48;
    if (flash > 0) {
      c.save();
      c.translate(cx, cy);
      c.rotate(s * 2);
      c.fillStyle = rgba(accent, flash);
      c.shadowColor = accent;
      c.shadowBlur = 40;
      c.beginPath();
      for (let i = 0; i < 8; i++) {
        const r0 = i % 2 ? 30 : 160 * flash;
        const a = (i / 8) * Math.PI * 2;
        c.lineTo(Math.cos(a) * r0, Math.sin(a) * r0);
      }
      c.closePath();
      c.fill();
      c.restore();
    }
    const k = clamp((s - 0.3) / 0.5);
    if (k <= 0) return;
    const e = 1 - (1 - k) ** 4;
    const spin = (1 - e) * Math.PI * 4;
    const ax = cx + Math.sin(e * Math.PI) * 120 * (1 - e), ay = cy + (1 - e) * 140;
    const sc = 0.2 + 0.8 * e;
    const cw = W - 2 * M - 40, ch = 560;
    c.save();
    c.translate(ax, ay);
    c.scale(sc * Math.cos(spin), sc);
    c.rotate((1 - e) * 0.6);
    c.fillStyle = Math.cos(spin) < 0 ? accent : panelFill;
    c.shadowColor = "rgba(0,0,0,.45)";
    c.shadowBlur = 50;
    c.shadowOffsetY = 20;
    c.beginPath();
    c.roundRect(-cw / 2, -ch / 2, cw, ch, 30);
    c.fill();
    c.shadowColor = "transparent";
    if (Math.cos(spin) > 0) {
      c.strokeStyle = rgba(accent, 0.6);
      c.lineWidth = 3;
      c.stroke();
      tile(-cw / 2 + 36, -ch / 2 + 36, 96, l.items[0]?.icon || "star", 1);
      if (l.kicker) text(plain(l.kicker).toUpperCase(), cw / 2 - 36, -ch / 2 + 74, 22, F.mono, soft, 1, "right", 260);
      const L = lay(mainOf(l), 68, F.black, cw - 72, 3);
      drawLaid(L, -cw / 2 + 36, ch / 2 - 60 - L.height - (l.sub ? 46 : 0), cw - 72, ink, 1);
      if (l.sub) text(l.sub, -cw / 2 + 36, ch / 2 - 50, 30, F.medium, soft, 1, "left", cw - 72);
      const sh = clamp((s - 0.95) / 0.6);
      if (sh > 0 && sh < 1) {
        c.beginPath();
        c.roundRect(-cw / 2, -ch / 2, cw, ch, 30);
        c.clip();
        const bx = -cw / 2 - 200 + (cw + 400) * ease(sh);
        const g = c.createLinearGradient(bx - 100, 0, bx + 100, 0);
        g.addColorStop(0, "rgba(255,255,255,0)");
        g.addColorStop(0.5, "rgba(255,255,255,.3)");
        g.addColorStop(1, "rgba(255,255,255,0)");
        c.fillStyle = g;
        c.fillRect(-cw / 2, -ch / 2, cw, ch);
      }
    }
    c.restore();
  }

  /** beat-step-list-theme-cycle: a word list steps up one row per beat; the fixed pill catches each word in a new colour */
  function beatListCycle(l: Line, s: number) {
    const words = itemsOf(l, 6).map((x) => plain(x.label));
    const n = words.length;
    const beat = 0.42 * tempo, start = 0.35;
    const step = Math.max(0, Math.min(n - 1, (s - start) / beat));
    const si = Math.floor(step), fr = step - si;
    const mv = fr < 0.25 ? ease(fr / 0.25) : 1;
    const pos = Math.min(n - 1, si + mv);
    const themes = [accent, accent2, mix(accent, "#7aa2ff", 0.6), mix(accent2, "#ffd166", 0.5), mix(accent, "#4fd1a5", 0.6), accent];
    const ci = Math.min(n - 1, Math.round(pos));
    c.fillStyle = rgba(themes[ci % themes.length], 0.14);
    c.fillRect(0, 0, W, H);
    const lead = plain(l.kicker || mainOf(l).replace(/\*[^*]+\*/, "")).trim();
    const cy = H * 0.52, rowH = 110;
    const L = lay(lead, 70, F.black, W - 2 * M, 2);
    drawLaid(L, M, cy - 140 - L.height, W - 2 * M, ink, rise(s, 0));
    c.font = font(F.black, 74);
    const pw = Math.min(W - 2 * M, c.measureText(words[ci]).width + 80);
    c.fillStyle = themes[ci % themes.length];
    c.beginPath();
    c.roundRect(M - 10, cy - 56, pw, 112, 56);
    c.fill();
    c.save();
    c.beginPath();
    c.rect(0, cy - rowH * 1.6, W, rowH * 4);
    c.clip();
    words.forEach((w, i) => {
      const d = i - pos, y = cy + d * rowH + 26;
      const on = Math.abs(d) < 0.5;
      text(w, M + 30, y, 74, F.black, on ? onAccent : rgba(ink, Math.max(0, 0.35 - Math.abs(d) * 0.12)), 1, "left", W - 2 * M - 40);
    });
    c.restore();
  }

  /** jump-cut-punch-in: three hard cuts, each punching in tighter on the same card */
  function jumpPunch(l: Line, s: number) {
    const items = itemsOf(l, 4);
    const per = 0.45 * tempo, start = 0.45;
    const cut = Math.max(0, Math.min(3, Math.floor((s - start) / per) + 1));
    const zooms = [1, 1.3, 1.7, 2.2];
    const target = Math.min(items.length - 1, 1);
    const cw = (W - 2 * M - 20) / 2, ch = 260, top = 380;
    const tx = M + (target % 2) * (cw + 20) + cw / 2, ty = top + Math.floor(target / 2) * (ch + 20) + ch / 2;
    const z = zooms[cut] * (1 + 0.01 * (s - start - (cut - 1) * per));
    c.save();
    c.translate(W / 2, H * 0.5);
    c.scale(z, z);
    c.translate(-(cut ? tx : W / 2), -(cut ? ty : H * 0.5));
    const L = lay(mainOf(l), 66, F.black, W - 2 * M, 2);
    drawLaid(L, M, 170, W - 2 * M, ink, 1);
    items.forEach((it, i) => {
      const x = M + (i % 2) * (cw + 20), y = top + Math.floor(i / 2) * (ch + 20);
      card(x, y, cw, ch, 22, 1);
      if (i === target && cut > 0) {
        c.strokeStyle = accent;
        c.lineWidth = 3;
        c.beginPath();
        c.roundRect(x, y, cw, ch, 22);
        c.stroke();
      }
      tile(x + 20, y + 20, 56, it.icon, 1);
      text(plain(it.number || ""), x + cw - 20, y + 64, 40, F.black, i === target ? accentInk : soft, 1, "right", cw - 100);
      text(plain(it.label), x + 20, y + ch - 30, 30, F.black, ink, 1, "left", cw - 40);
    });
    c.restore();
    const since = s - start - (cut - 1) * per;
    if (cut > 0 && since < 0.05) {
      c.fillStyle = "rgba(0,0,0,.6)";
      c.fillRect(0, 0, W, H);
    }
  }

  /** versus-slam: two halves rush in from either side and smash together along a slanted seam, a VS stamp lands */
  function versusSlam(l: Line, s: number) {
    const a = l.items[0], b = l.items[1];
    const hit = 0.5;
    const k = clamp(s / hit);
    const e = k * k * k;
    const after = s - hit;
    const shake = after > 0 ? 14 * Math.exp(-after / 0.08) * Math.sin(after * 80) : 0;
    const slant = 120;
    c.save();
    c.translate(shake, shake * 0.4);
    const half = (left: boolean) => {
      const off = (1 - e) * (left ? -W : W);
      c.save();
      c.translate(off, 0);
      c.beginPath();
      if (left) {
        c.moveTo(0, 0);
        c.lineTo(W / 2 + slant / 2, 0);
        c.lineTo(W / 2 - slant / 2, H);
        c.lineTo(0, H);
      } else {
        c.moveTo(W / 2 + slant / 2, 0);
        c.lineTo(W, 0);
        c.lineTo(W, H);
        c.lineTo(W / 2 - slant / 2, H);
      }
      c.closePath();
      c.fillStyle = left ? mix(bg, accent, 0.28) : mix(bg, accent2, 0.28);
      c.fill();
      c.clip();
      const it = left ? a : b;
      const x = left ? M : W / 2 + 40, y = left ? H * 0.32 : H * 0.6, w = W / 2 - 80;
      tile(x, y - 150, 90, it?.icon || (left ? "cross" : "check"), 1);
      const L2 = lay(plain(it?.label || (left ? "Before" : "After")), 54, F.black, w, 3);
      drawLaid(L2, x, y, w, ink, 1);
      if (it?.sub || it?.number) text(plain(it.sub || it.number), x, y + L2.height + 40, 28, F.medium, soft, 1, "left", w);
      c.restore();
    };
    half(true);
    half(false);
    if (after > 0) {
      c.strokeStyle = "#ffffff";
      c.lineWidth = 4;
      c.beginPath();
      c.moveTo(W / 2 + slant / 2, 0);
      c.lineTo(W / 2 - slant / 2, H);
      c.stroke();
      const st = easeBack(clamp((after - 0.05) / 0.3));
      c.save();
      c.translate(W / 2, H * 0.47);
      c.scale(2 - st, 2 - st);
      c.globalAlpha = clamp(st * 2);
      c.fillStyle = darkInk;
      c.beginPath();
      c.arc(0, 0, 80, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = accent;
      c.lineWidth = 5;
      c.stroke();
      c.restore();
      text("VS", W / 2, H * 0.47 + 22, 64, F.black, accent, clamp(st * 2), "center", 200);
    }
    c.restore();
    if (after > 0 && after < 0.07) {
      c.fillStyle = `rgba(255,255,255,${0.6 * (1 - after / 0.07)})`;
      c.fillRect(0, 0, W, H);
    }
    if (l.main && after > 0.5) {
      const L = lay(mainOf(l), 46, F.black, W - 2 * M, 2, "center");
      c.fillStyle = rgba(darkInk, 0.7 * rise(after - 0.5, 0));
      c.fillRect(0, H * 0.9 - 20, W, L.height + 40);
      drawLaid(L, M, H * 0.9, W - 2 * M, "#ffffff", rise(after - 0.5, 0));
    }
  }

  /** letterform-zoom: a giant chapter word is a window; the camera dives into one letter and the next page takes over */
  function letterformZoom(l: Line, s: number) {
    const word = plain(l.kicker || keyWordOf(mainOf(l))).toUpperCase();
    const size = Math.min(300, fit(word, F.black, 300, W - 40));
    const g = glyphs(word, size, F.black);
    const x0 = (W - g.width) / 2, by = H * 0.5 + size * 0.35;
    const k = clamp((s - 0.6) / (0.9 * tempo));
    const z = Math.pow(60, k * k);
    const target = g.list[Math.floor(g.list.length / 2)];
    const fx = x0 + target.x + target.w * 0.3, fy = by - size * 0.35;
    const page = () => {
      c.fillStyle = mix(bg, accent, 0.18);
      c.fillRect(0, 0, W, H);
      const L = lay(mainOf(l), 80, F.black, W - 2 * M, 4);
      drawLaid(L, M, H * 0.32, W - 2 * M, ink, 1);
      if (l.sub) text(l.sub, M, H * 0.32 + L.height + 70, 38, F.medium, soft, 1, "left", W - 2 * M);
    };
    if (z > 40) {
      page();
      return;
    }
    c.save();
    c.translate(fx, fy);
    c.scale(z, z);
    c.translate(-fx, -fy);
    c.fillStyle = darkInk;
    c.fillRect(-W, -H, W * 3, H * 3);
    // the letters are windows: clip the next page to the glyph shapes
    const cv = c.canvas as OffscreenCanvas;
    if (!maskBuf || maskBuf.width !== cv.width) maskBuf = new OffscreenCanvas(cv.width, cv.height);
    const m = maskBuf.getContext("2d")!;
    m.setTransform(1, 0, 0, 1, 0, 0);
    m.clearRect(0, 0, maskBuf.width, maskBuf.height);
    m.setTransform(c.getTransform());
    m.font = font(F.black, size);
    m.letterSpacing = `${-0.045 * size}px`;
    m.fillStyle = "#000";
    m.fillText(word, x0, by);
    m.globalCompositeOperation = "source-in";
    m.setTransform(1, 0, 0, 1, 0, 0);
    m.fillStyle = accent;
    m.fillRect(0, 0, maskBuf.width, maskBuf.height);
    m.globalCompositeOperation = "source-over";
    c.restore();
    c.save();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.drawImage(maskBuf, 0, 0);
    c.restore();
    if (k <= 0) text(plain(l.label || "Chapter"), W / 2, H * 0.3, 30, F.mono, "rgba(255,255,255,.6)", rise(s, 0), "center", W);
  }

  /** avatar-bracket-carousel: "Your ___" with focus brackets cycling through who or what fills the blank */
  function avatarBracket(l: Line, s: number) {
    const items = itemsOf(l, 5);
    const n = items.length;
    const parts = /^(.*?)\*[^*]+\*(.*)$/.exec(mainOf(l));
    const lead = plain(l.kicker || parts?.[1] || "Your").trim();
    const tail = plain(parts?.[2] ?? "").replace(/^[\s,.:;-]+/, "").trim();
    const per = 0.6 * tempo;
    const idx = Math.min(n - 1, Math.floor(Math.max(0, s - 0.3) / per));
    const fr = clamp((s - 0.3 - idx * per) / 0.25);
    const cy = H * 0.45;
    text(lead, W / 2, cy - 150, 80, F.black, ink, rise(s, 0), "center", W - 2 * M);
    const box = 220;
    const pulse = 1 + 0.08 * (1 - ease(fr));
    corners(W / 2, cy, box * pulse, box * pulse, 40, accent, 6, rise(s, 0.1));
    const it = items[idx];
    c.save();
    c.translate(W / 2, cy);
    c.scale(0.6 + 0.4 * easeBack(fr), 0.6 + 0.4 * easeBack(fr));
    c.fillStyle = mix(bg, accent, 0.3);
    c.beginPath();
    c.arc(0, 0, 80, 0, Math.PI * 2);
    c.fill();
    icon(it.icon, -45, -45, 90, ink);
    c.restore();
    text(plain(it.label), W / 2, cy + box / 2 + 80, 64, F.black, accentInk, clamp(fr), "center", W - 2 * M);
    if (tail) text(tail, W / 2, cy + box / 2 + 170, 56, F.black, ink, rise(s, 0.15), "center", W - 2 * M);
    for (let i = 0; i < n; i++) {
      c.fillStyle = i === idx ? accent : rgba(ink, 0.2);
      c.beginPath();
      c.arc(W / 2 + (i - (n - 1) / 2) * 26, H * 0.86, i === idx ? 7 : 5, 0, Math.PI * 2);
      c.fill();
    }
  }

  /** bezier-source-converge-merge: several sources draw curves into one hub, pulses flow along them, the hub swells */
  function bezierMerge(l: Line, s: number) {
    const items = itemsOf(l, 5);
    const n = items.length;
    const hx = W / 2, hy = H * 0.74;
    const draw = clamp((s - 0.3) / (0.8 * tempo));
    const L = lay(mainOf(l), 70, F.black, W - 2 * M, 2, "center");
    drawLaid(L, M, 120, W - 2 * M, ink, rise(s, 0));
    const absorbed = clamp((s - 0.3 - 0.8 * tempo - 0.6) / 0.4);
    items.forEach((it, i) => {
      const sx = M + 50 + i * ((W - 2 * M - 100) / Math.max(1, n - 1)), sy = 370 + (i % 2) * 90;
      const pt = (t: number) => {
        const u = 1 - t;
        return [u ** 3 * sx + 3 * u * u * t * sx + 3 * u * t * t * hx + t ** 3 * hx, u ** 3 * sy + 3 * u * u * t * (sy + 220) + 3 * u * t * t * (hy - 220) + t ** 3 * hy];
      };
      c.strokeStyle = rgba(accent, 0.5 * (1 - absorbed));
      c.lineWidth = 2;
      c.beginPath();
      for (let t = 0; t <= draw; t += 0.02) {
        const [x, y] = pt(t);
        if (t === 0) c.moveTo(x, y);
        else c.lineTo(x, y);
      }
      c.stroke();
      if (draw >= 1 && absorbed < 1) {
        for (let d = 0; d < 2; d++) {
          const t = (s * 0.8 + i * 0.17 + d * 0.5) % 1;
          const [x, y] = pt(t);
          c.fillStyle = rgba(accent, 1 - absorbed);
          c.beginPath();
          c.arc(x, y, 6, 0, Math.PI * 2);
          c.fill();
        }
      }
      const pull = ease(absorbed);
      const nx = sx + (hx - sx) * pull, ny = sy + (hy - sy) * pull;
      const a = rise(s, 0.1 + i * 0.05) * (1 - pull);
      tile(nx - 36, ny - 36, 72, it.icon, a);
      text(plain(it.label), nx, ny - 54, 24, F.bold, soft, a, "center", 140);
    });
    const swell = 1 + 0.25 * Math.sin(absorbed * Math.PI) + 0.1 * absorbed;
    c.save();
    c.translate(hx, hy);
    c.scale(swell, swell);
    c.shadowColor = accent;
    c.shadowBlur = 40 * absorbed;
    c.fillStyle = accent;
    c.beginPath();
    c.arc(0, 0, 70, 0, Math.PI * 2);
    c.fill();
    c.restore();
    icon(l.icon || "sparkle", hx - 34, hy - 34, 68, onAccent);
    if (absorbed >= 1 && l.sub) text(l.sub, W / 2, hy + 160, 36, F.medium, soft, rise(s - 0.3 - 0.8 * tempo - 1.0, 0), "center", W - 2 * M);
  }

  /** cloner-depth-echo: one card copies itself into a column of clones receding in depth, then they all move together */
  function clonerEcho(l: Line, s: number) {
    const copies = 7;
    const k = ease(clamp((s - 0.4) / 0.6));
    const march = s > 1.4 ? ease(clamp((s - 1.4) / 0.6)) : 0;
    const cw = W - 2 * M - 60, ch = 300;
    const cx = W / 2, cy = H * 0.56;
    for (let i = copies; i >= 0; i--) {
      const d = i * k;
      const sc = 1 / (1 + d * 0.22);
      const y = cy - d * 70 * sc - march * 40;
      const x = cx + d * 18 * sc;
      const a = i === 0 ? rise(s, 0) : clamp(k * 1.5) * (1 - i / (copies + 2));
      if (a <= 0) continue;
      c.save();
      c.translate(x, y);
      c.scale(sc * (1 + march * 0.05), sc * (1 + march * 0.05));
      c.globalAlpha = a;
      c.fillStyle = i === 0 ? panelFill : mix(bg, accent, 0.12 + 0.05 * (copies - i) / copies);
      c.strokeStyle = rgba(accent, i === 0 ? 0.8 : 0.35);
      c.lineWidth = 2;
      c.beginPath();
      c.roundRect(-cw / 2, -ch / 2, cw, ch, 26);
      c.fill();
      c.stroke();
      c.restore();
    }
    tile(cx - cw / 2 + 30, cy - ch / 2 + 30 - march * 40, 80, l.items[0]?.icon || "rocket", rise(s, 0));
    const big = plain(l.number || `×${copies + 1}`);
    text(big, cx + cw / 2 - 30, cy - ch / 2 + 100 - march * 40, 70, F.black, accentInk, rise(s, 0.1), "right", 300);
    const L0 = lay(plain(l.label || mainOf(l)), 44, F.black, cw - 60, 2);
    drawLaid(L0, cx - cw / 2 + 30, cy + ch / 2 - 40 - L0.height - march * 40, cw - 60, ink, rise(s, 0));
    const L = lay(mainOf(l), 70, F.black, W - 2 * M, 2);
    if (l.label) drawLaid(L, M, 150, W - 2 * M, ink, rise(s, 0));
    if (l.sub) text(l.sub, W / 2, H * 0.9, 36, F.medium, soft, rise(s - 1.6, 0), "center", W - 2 * M);
  }

  /** product-card-progressive-assemble: a card builds itself field by field — art, title, tag, price, notes, button */
  function productAssemble(l: Line, s: number) {
    const x = M - 10, w = W - 2 * M + 20, y = 140, h = H - 300;
    const st = (i: number) => clamp((s - 0.2 - i * 0.28 * tempo) / 0.3);
    card(x, y, w, h, 30, rise(s, 0));
    const a0 = ease(st(0));
    c.save();
    c.beginPath();
    c.roundRect(x + 24, y + 24, w - 48, 300 * a0, 22);
    c.clip();
    const g = c.createLinearGradient(x, y, x + w, y + 300);
    g.addColorStop(0, mix(bg, accent, 0.5));
    g.addColorStop(1, mix(bg, accent2, 0.4));
    c.fillStyle = g;
    c.fillRect(x + 24, y + 24, w - 48, 300);
    icon(l.items[0]?.icon || "star", x + w / 2 - 70, y + 104, 140, rgba("#ffffff", 0.85));
    c.restore();
    const L = lay(mainOf(l), 56, F.black, w - 60, 2);
    drawLaid(L, x + 30, y + 350 + (1 - ease(st(1))) * 20, w - 60, ink, ease(st(1)));
    let yy = y + 360 + L.height + 20;
    if (l.kicker) {
      const pa = easeBack(st(2));
      c.font = font(F.bold, 24);
      const pw = c.measureText(plain(l.kicker)).width + 36;
      c.save();
      c.translate(x + 30 + pw / 2, yy + 20);
      c.scale(pa, pa);
      c.fillStyle = rgba(accent, 0.2);
      c.beginPath();
      c.roundRect(-pw / 2, -20, pw, 40, 20);
      c.fill();
      c.restore();
      text(plain(l.kicker), x + 48, yy + 29, 24, F.bold, accentInk, clamp(pa), "left", pw);
      yy += 70;
    }
    if (l.number) {
      const pk = st(3);
      const old = plain(l.label || "");
      if (old) {
        text(old, x + 30, yy + 50, 40, F.bold, soft, clamp(pk * 3), "left", 300);
        c.font = font(F.bold, 40);
        const ow = c.measureText(old).width;
        const strike = clamp((pk - 0.3) / 0.4);
        c.strokeStyle = accent2;
        c.lineWidth = 4;
        c.beginPath();
        c.moveTo(x + 28, yy + 38);
        c.lineTo(x + 28 + (ow + 4) * strike, yy + 38);
        c.stroke();
      }
      const nk = easeBack(clamp((pk - 0.6) / 0.4));
      const ox = old ? x + 60 + glyphs(old, 40, F.bold).width : x + 30;
      c.save();
      c.translate(ox, yy + 54);
      c.scale(nk, nk);
      text(plain(l.number), 0, 0, 64, F.black, accentInk, 1, "left", 400);
      c.restore();
      yy += 90;
    }
    l.items.slice(0, 3).forEach((it, i) => {
      const k = st(4 + i * 0.6);
      const line = plain(it.label + (it.sub ? ` — ${it.sub}` : ""));
      if (i === 0 && k > 0) {
        c.font = font(F.medium, 30);
        const lw = Math.min(w - 60, c.measureText(line).width);
        c.fillStyle = rgba(accent, 0.3);
        c.fillRect(x + 28, yy + 14 + i * 50, lw * clamp((k - 0.5) / 0.5), 22);
      }
      text(line, x + 30, yy + 32 + i * 50, 30, F.medium, ink, k, "left", w - 60);
    });
    const bk = easeBack(st(6.2));
    if (bk > 0) {
      c.save();
      c.translate(x + w / 2, y + h - 70);
      c.scale(bk, bk);
      c.fillStyle = accent;
      c.beginPath();
      c.roundRect(-(w - 60) / 2, -40, w - 60, 80, 40);
      c.fill();
      c.restore();
      text(plain(l.sub || "Get it now"), x + w / 2, y + h - 58, 34, F.black, onAccent, clamp(bk), "center", w - 80);
    }
  }

  /** outro-group-photo-launch: every element of the video flies in from all sides to frame the name, gold dust falls */
  function groupPhoto(l: Line, s: number) {
    const name = plain(l.kicker || keyWordOf(mainOf(l)));
    const cy = H * 0.46;
    const lamp = c.createRadialGradient(W / 2, -100, 50, W / 2, cy, 900);
    lamp.addColorStop(0, rgba("#fff4dc", 0.18 * rise(s, 0)));
    lamp.addColorStop(1, "rgba(255,244,220,0)");
    c.fillStyle = lamp;
    c.fillRect(0, 0, W, H);
    const items = itemsOf(l, 8);
    const ring = Math.max(6, items.length);
    for (let i = 0; i < ring; i++) {
      const it = items[i % items.length];
      const ang = (i / ring) * Math.PI * 2 - Math.PI / 2;
      const rx = 260, ry = 400;
      const tx = W / 2 + Math.cos(ang) * rx, ty = cy + Math.sin(ang) * ry;
      const k = easeOut3(clamp((s - 0.1 - i * 0.06) / 0.6));
      const fx = W / 2 + Math.cos(ang) * 1200, fy = cy + Math.sin(ang) * 1600;
      const x = fx + (tx - fx) * k, y = fy + (ty - fy) * k;
      const bob = Math.sin(s * 1.5 + i) * 6 * k;
      const rot = (1 - k) * (i % 2 ? 1 : -1) * 1.2 + Math.sin(i) * 0.08;
      c.save();
      c.translate(x, y + bob);
      c.rotate(rot);
      if (i % 3 === 0) tile(-50, -50, 100, it.icon, 1);
      else {
        const label = plain(it.label);
        c.font = font(F.bold, 26);
        const w = Math.min(220, c.measureText(label).width + 70);
        c.fillStyle = panelFill;
        c.shadowColor = "rgba(0,0,0,.4)";
        c.shadowBlur = 20;
        c.beginPath();
        c.roundRect(-w / 2, -28, w, 56, 28);
        c.fill();
        c.shadowColor = "transparent";
        icon(it.icon, -w / 2 + 14, -14, 28, accent);
        text(label, -w / 2 + 50, 9, 26, F.bold, ink, 1, "left", w - 60);
      }
      c.restore();
    }
    const nk = easeBack(clamp((s - 0.7) / 0.45));
    const size = Math.min(110, fit(name, F.black, 110, 360));
    c.save();
    c.translate(W / 2, cy);
    c.scale(nk, nk);
    c.shadowColor = accent;
    c.shadowBlur = 30;
    text(name, 0, size * 0.36, size, F.black, ink, 1, "center", 400);
    c.restore();
    if (l.sub) text(l.sub, W / 2, cy + 90, 32, F.medium, accentInk, rise(s - 1.1, 0), "center", 380);
    for (let i = 0; i < 60; i++) {
      const t = (s * 0.25 + rnd(i, 141)) % 1;
      const x = rnd(i, 142) * W + Math.sin(s * 2 + i) * 10, y = t * H;
      c.fillStyle = rgba("#ffd27a", 0.7 * Math.sin(t * Math.PI) * clamp((s - 0.8) / 0.4));
      c.fillRect(x, y, 3, 3);
    }
  }

  /* ---------- video-shotcraft ports, batch 8: camera moves and building pages ---------- */

  /** A plain mock page: header bar, a hero block and rows, used by the camera shots */
  function mockPage(x: number, y: number, w: number, h: number, l: Line, a: number, hi = -1) {
    c.save();
    c.globalAlpha = a;
    c.fillStyle = panelFill;
    c.beginPath();
    c.roundRect(x, y, w, h, 24);
    c.fill();
    c.fillStyle = rgba(ink, 0.06);
    c.fillRect(x, y + 56, w, 1.5);
    ["#ff5f57", "#febc2e", "#28c840"].forEach((d, i) => {
      c.fillStyle = d;
      c.beginPath();
      c.arc(x + 26 + i * 18, y + 28, 6, 0, Math.PI * 2);
      c.fill();
    });
    c.restore();
    const items = itemsOf(l, 4);
    const L = lay(mainOf(l), Math.min(54, w / 10), F.black, w - 60, 2);
    drawLaid(L, x + 30, y + 90, w - 60, ink, a);
    const bw = (w - 60 - 16) / 2, bh = Math.min(150, (h - 140 - L.height) / 2 - 16);
    items.forEach((it, i) => {
      const bx = x + 30 + (i % 2) * (bw + 16), by = y + 120 + L.height + Math.floor(i / 2) * (bh + 16);
      c.save();
      c.globalAlpha = a;
      c.fillStyle = i === hi ? rgba(accent, 0.22) : rgba(ink, 0.05);
      c.beginPath();
      c.roundRect(bx, by, bw, bh, 16);
      c.fill();
      c.restore();
      icon(it.icon, bx + 18, by + 18, 36, i === hi ? accent : rgba(ink, 0.5 * a));
      text(plain(it.label), bx + 18, by + bh - 22, 26, F.bold, ink, a, "left", bw - 36);
    });
    return { rows: items, bw, bh, top: y + 120 + L.height };
  }

  /** basic-3d-scene: cards float at different depths and angles; the camera flies to face each one in turn */
  function spaceSteps(l: Line, s: number) {
    const items = itemsOf(l, 4);
    const n = items.length;
    const poses = items.map((_, i) => ({ x: (i % 2 ? 1 : -1) * 260 + i * 40, y: i * 520 - 200, z: 1 - (i % 3) * 0.18, r: (i % 2 ? -1 : 1) * 0.25 }));
    const per = 0.75 * tempo, start = 0.3;
    const st = Math.max(0, Math.min(n - 1, (s - start) / per));
    const si = Math.floor(st), fr = st - si;
    const k = fr < 0.35 ? 0 : ease(clamp((fr - 0.35) / 0.55));
    const a0 = poses[si], a1 = poses[Math.min(n - 1, si + 1)];
    const cam = { x: a0.x + (a1.x - a0.x) * k, y: a0.y + (a1.y - a0.y) * k, z: a0.z + (a1.z - a0.z) * k, r: a0.r + (a1.r - a0.r) * k };
    const pull = 1 - 0.25 * Math.sin(k * Math.PI);
    c.save();
    c.translate(W / 2, H * 0.5);
    c.scale((pull / cam.z) * 1, (pull / cam.z) * 1);
    c.rotate(-cam.r);
    c.translate(-cam.x, -cam.y);
    items.forEach((it, i) => {
      const p = poses[i];
      const cw = 520, ch = 420;
      c.save();
      c.translate(p.x, p.y);
      c.rotate(p.r);
      c.scale(p.z, p.z);
      const near = 1 - Math.min(1, Math.abs(i - (si + k)));
      c.globalAlpha = rise(s, 0.05 * i) * (0.35 + 0.65 * near);
      c.fillStyle = near > 0.5 ? mix(panelFill, accent, 0.1) : panelFill;
      c.beginPath();
      c.roundRect(-cw / 2, -ch / 2, cw, ch, 28);
      c.fill();
      c.strokeStyle = rgba(accent, near);
      c.lineWidth = 3;
      c.stroke();
      c.globalAlpha = 1;
      text(String(i + 1).padStart(2, "0"), -cw / 2 + 36, -ch / 2 + 60, 26, F.mono, accentInk, 0.35 + 0.65 * near, "left", 100);
      tile(-cw / 2 + 36, -ch / 2 + 90, 90, it.icon, 0.35 + 0.65 * near);
      const L = lay(plain(it.label), 52, F.black, cw - 72, 2);
      drawLaid(L, -cw / 2 + 36, ch / 2 - 60 - L.height - (it.sub ? 40 : 0), cw - 72, ink, 0.35 + 0.65 * near);
      if (it.sub) text(plain(it.sub), -cw / 2 + 36, ch / 2 - 50, 28, F.medium, soft, 0.35 + 0.65 * near, "left", cw - 72);
      c.restore();
    });
    c.restore();
    if (l.main) {
      const L = lay(mainOf(l), 56, F.black, W - 2 * M, 2);
      drawLaid(L, M, 110, W - 2 * M, ink, rise(s, 0));
    }
  }

  /** cursor-flyover: the whole page from above, then the camera flies to each area as a cursor points and clicks */
  function cursorTour(l: Line, s: number) {
    const pw = W - 80, ph = H - 300, px = 40, py = 200;
    const per = 0.7 * tempo, start = 0.6;
    const items = itemsOf(l, 4);
    const n = items.length;
    const L0 = lay(mainOf(l), Math.min(54, pw / 10), F.black, pw - 60, 2);
    const bw = (pw - 76) / 2, bh = Math.min(150, (ph - 140 - L0.height) / 2 - 16);
    const centre = (i: number) => [px + 30 + (i % 2) * (bw + 16) + bw / 2, py + 120 + L0.height + Math.floor(i / 2) * (bh + 16) + bh / 2] as const;
    const st = Math.max(-1, Math.min(n - 1, (s - start) / per));
    const si = Math.floor(st), fr = st - si;
    const k = st < 0 ? 0 : fr < 0.45 ? ease(fr / 0.45) : 1;
    const from = si <= 0 ? [W / 2, H / 2] : centre(si - 1), to = si < 0 ? [W / 2, H / 2] : centre(si);
    const fz = si <= 0 ? 1 : 1.9, tz = si < 0 ? 1 : 1.9;
    const fx = from[0] + (to[0] - from[0]) * k, fy = from[1] + (to[1] - from[1]) * k;
    const z = fz + (tz - fz) * k - 0.25 * Math.sin(k * Math.PI) * (si > 0 ? 1 : 0);
    c.save();
    c.translate(W / 2, H / 2);
    c.scale(z, z);
    c.translate(-fx, -fy);
    mockPage(px, py, pw, ph, l, rise(s, 0), si >= 0 && fr > 0.55 ? si : -1);
    c.restore();
    if (si >= 0) {
      const cx = W / 2 + 40, cy = H / 2 + 30;
      const click = fr > 0.55 && fr < 0.75;
      if (fr > 0.55) {
        const rp = clamp((fr - 0.55) / 0.35);
        c.strokeStyle = rgba(accent, 1 - rp);
        c.lineWidth = 4;
        c.beginPath();
        c.arc(cx, cy, 10 + rp * 60, 0, Math.PI * 2);
        c.stroke();
      }
      c.save();
      c.translate(cx, cy);
      c.scale(click ? 0.85 : 1, click ? 0.85 : 1);
      c.fillStyle = "#ffffff";
      c.strokeStyle = darkInk;
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(0, 46);
      c.lineTo(12, 34);
      c.lineTo(22, 54);
      c.lineTo(30, 50);
      c.lineTo(20, 31);
      c.lineTo(36, 31);
      c.closePath();
      c.fill();
      c.stroke();
      c.restore();
      if (items[si].sub && fr > 0.6) text(plain(items[si].sub), W / 2, H * 0.86, 36, F.bold, ink, clamp((fr - 0.6) / 0.15), "center", W - 2 * M);
    }
  }

  /** multiplane parallax: the page split into three depth layers that slide past at different speeds */
  function parallaxLayers(l: Line, s: number) {
    const drive = (ease(clamp(s / (2.2 * tempo))) - 0.5) * 600;
    const items = itemsOf(l, 6);
    // far layer: big soft shapes
    for (let i = 0; i < 5; i++) {
      const x = ((i * 260 - drive * 0.35) % (W + 400) + W + 400) % (W + 400) - 200;
      const g = c.createRadialGradient(x, 300 + i * 220, 10, x, 300 + i * 220, 220);
      g.addColorStop(0, rgba(i % 2 ? accent : accent2, 0.25));
      g.addColorStop(1, rgba(accent, 0));
      c.fillStyle = g;
      c.fillRect(0, 0, W, H);
    }
    // middle layer: the headline
    const L = lay(mainOf(l), 96, F.black, W - 2 * M, 3, "center");
    drawLaid(L, M - drive * 0.7 * 0.3, H * 0.42 - L.height / 2, W - 2 * M, ink, rise(s, 0));
    if (l.sub) text(l.sub, W / 2 - drive * 0.2, H * 0.42 + L.height / 2 + 60, 36, F.medium, soft, rise(s, 0.2), "center", W - 2 * M);
    // near layer: chips sliding fast
    items.forEach((it, i) => {
      const x = W / 2 + (i - (items.length - 1) / 2) * 260 - drive * 1.4;
      const y = i % 2 ? H * 0.16 : H * 0.8;
      const label = plain(it.label);
      c.font = font(F.bold, 30);
      const w = c.measureText(label).width + 90;
      c.save();
      c.shadowColor = "rgba(0,0,0,.4)";
      c.shadowBlur = 24;
      c.fillStyle = panelFill;
      c.beginPath();
      c.roundRect(x - w / 2, y, w, 70, 35);
      c.fill();
      c.restore();
      icon(it.icon, x - w / 2 + 20, y + 17, 36, accent);
      text(label, x - w / 2 + 66, y + 46, 30, F.bold, ink, 1, "left", w);
    });
  }

  /** tilt-reveal: the page starts lying flat, a thin strip in perspective; the camera tilts up and rows pour into view */
  function tiltReveal(l: Line, s: number) {
    const k = ease(clamp((s - 0.15) / (1.0 * tempo)));
    const items = itemsOf(l, 5);
    const top = 140, rowH = 170;
    const L = lay(mainOf(l), 80, F.black, W - 2 * M, 2);
    const total = L.height + 60 + items.length * rowH;
    // each row is squeezed by how far it is from the hinge at the top, which reads as the page lying back
    const flat = 1 - k;
    let y = top;
    const sq = (yy: number) => 1 - flat * 0.85 * clamp((yy - top) / total + 0.15);
    const hy = (yy: number) => top + (yy - top) * (0.15 + 0.85 * k);
    c.save();
    c.translate(W / 2, hy(top));
    c.scale(sq(top), (0.15 + 0.85 * k));
    c.translate(-W / 2, -top);
    drawLaid(L, M, top, W - 2 * M, ink, rise(s, 0));
    c.restore();
    y += L.height + 60;
    items.forEach((it, i) => {
      const yy = hy(y), sc = sq(y);
      const a = clamp(k * 1.4 - i * 0.12);
      c.save();
      c.translate(W / 2, yy);
      c.scale(sc, 0.15 + 0.85 * k);
      c.translate(-W / 2, -y);
      card(M, y, W - 2 * M, rowH - 20, 24, a);
      tile(M + 24, y + 24, 70, it.icon, a);
      text(plain(it.label), M + 120, y + 70, 38, F.black, ink, a, "left", W - 2 * M - 300);
      text(plain(it.number || it.sub || ""), W - M - 24, y + 70, 30, F.mono, accentInk, a, "right", 200);
      c.restore();
      y += rowH;
    });
  }

  /** exploded-view: a card's layers fly apart in depth, hang for a beat so the depth reads, then slam back together */
  function explodedView(l: Line, s: number) {
    const items = itemsOf(l, 4);
    const out = ease(clamp((s - 0.3) / 0.5)), back = easeBack(clamp((s - 1.7 * tempo) / 0.4));
    const sep = out * (1 - back);
    const cw = W - 2 * M - 40, ch = 560, cx = W / 2, cy = H * 0.52;
    const layers = [
      () => {
        c.fillStyle = panelFill;
        c.beginPath();
        c.roundRect(-cw / 2, -ch / 2, cw, ch, 30);
        c.fill();
      },
      () => {
        c.fillStyle = rgba(accent, 0.18);
        c.beginPath();
        c.roundRect(-cw / 2 + 30, -ch / 2 + 30, cw - 60, 200, 20);
        c.fill();
        icon(items[0].icon, -50, -ch / 2 + 80, 100, accent);
      },
      () => {
        const L = lay(mainOf(l), 54, F.black, cw - 60, 2);
        drawLaid(L, -cw / 2 + 30, -ch / 2 + 260, cw - 60, ink, 1);
      },
      () => {
        items.slice(1).forEach((it, i) => {
          c.fillStyle = rgba(ink, 0.06);
          c.beginPath();
          c.roundRect(-cw / 2 + 30 + i * ((cw - 60) / 3), ch / 2 - 130, (cw - 60) / 3 - 12, 100, 16);
          c.fill();
          text(plain(it.label), -cw / 2 + 46 + i * ((cw - 60) / 3), ch / 2 - 60, 24, F.bold, ink, 1, "left", (cw - 60) / 3 - 40);
        });
      },
    ];
    layers.forEach((draw, i) => {
      const d = i - 1.5;
      c.save();
      c.translate(cx + d * 80 * sep, cy - d * 240 * sep);
      c.scale(1 - 0.06 * Math.abs(d) * sep + 0.04 * d * sep, 1 - 0.06 * Math.abs(d) * sep + 0.04 * d * sep);
      c.transform(1, -0.12 * sep, 0, 1, 0, 0);
      c.globalAlpha = rise(s, 0);
      if (sep > 0.05 && i > 0) {
        c.strokeStyle = rgba(accent, 0.4 * sep);
        c.setLineDash([6, 8]);
        c.lineWidth = 2;
        c.strokeRect(-cw / 2, -ch / 2, cw, ch);
        c.setLineDash([]);
      }
      draw();
      c.restore();
    });
    if (back > 0.5 && l.sub) text(l.sub, W / 2, H * 0.92, 36, F.medium, soft, clamp((back - 0.5) * 2), "center", W - 2 * M);
    if (l.kicker) text(plain(l.kicker), W / 2, 140, 30, F.mono, accentInk, rise(s, 0), "center", W);
  }

  /** pull-back-isolation: start pressed up against one card, then pull back until it stands alone among faded others */
  function pullBack(l: Line, s: number) {
    const k = easeOut3(clamp(s / (1.5 * tempo)));
    const z = 2.2 - 1.3 * k;
    const cols = 3, rows = 5, cw = 300, ch = 230, gap = 30;
    const tw = cols * cw + (cols - 1) * gap, th = rows * ch + (rows - 1) * gap;
    const hero = { c: 1, r: 2 };
    c.save();
    c.translate(W / 2, H * 0.48);
    c.scale(z, z);
    c.translate(-(tw / 2), -(th / 2));
    for (let r = 0; r < rows; r++)
      for (let q = 0; q < cols; q++) {
        const isH = q === hero.c && r === hero.r;
        const x = q * (cw + gap), y = r * (ch + gap);
        const a = isH ? 1 : 0.15 + 0.4 * (1 - k);
        c.save();
        c.globalAlpha = a;
        c.fillStyle = isH ? panelFill : rgba(ink, 0.12);
        c.beginPath();
        c.roundRect(x, y, cw, ch, 22);
        c.fill();
        if (isH) {
          c.strokeStyle = accent;
          c.lineWidth = 3;
          c.stroke();
        }
        c.restore();
        if (isH) {
          tile(x + 20, y + 20, 56, l.items[0]?.icon || "star", 1);
          text(plain(l.number || ""), x + cw - 20, y + 64, 44, F.black, accentInk, 1, "right", cw - 100);
          const L = lay(plain(l.label || keyWordOf(mainOf(l))), 34, F.black, cw - 40, 2);
          drawLaid(L, x + 20, y + ch - 24 - L.height, cw - 40, ink, 1);
        } else {
          c.fillStyle = rgba(ink, 0.12 * a);
          c.fillRect(x + 20, y + 30, cw * 0.4, 14);
          c.fillRect(x + 20, y + ch - 50, cw * 0.6, 14);
        }
      }
    c.restore();
    if (k > 0.7) {
      const L = lay(mainOf(l), 64, F.black, W - 2 * M, 2, "center");
      drawLaid(L, M, 120, W - 2 * M, ink, clamp((k - 0.7) / 0.3));
      if (l.sub) text(l.sub, W / 2, H * 0.9, 36, F.medium, soft, clamp((k - 0.8) / 0.2), "center", W - 2 * M);
    }
  }

  /** terminal-3d: three terminal windows hang in space; the camera hops between them as each types and answers */
  function terminalHop(l: Line, s: number) {
    const items = itemsOf(l, 3);
    const n = items.length;
    const per = 1.0 * tempo;
    const poses = items.map((_, i) => ({ x: (i % 2 ? 1 : -1) * 180, y: i * 640, r: (i % 2 ? 1 : -1) * 0.08 }));
    const st = Math.max(0, Math.min(n - 1, s / per));
    const si = Math.floor(st), fr = st - si;
    const k = fr < 0.7 ? 0 : ease((fr - 0.7) / 0.3);
    const a0 = poses[si], a1 = poses[Math.min(n - 1, si + 1)];
    const cx = a0.x + (a1.x - a0.x) * k, cy = a0.y + (a1.y - a0.y) * k, cr = a0.r + (a1.r - a0.r) * k;
    const z = 1 - 0.35 * Math.sin(k * Math.PI);
    c.save();
    c.translate(W / 2, H * 0.5);
    c.scale(z, z);
    c.rotate(-cr);
    c.translate(-cx, -cy);
    items.forEach((it, i) => {
      const p = poses[i];
      const ww = W - 2 * M + 20, wh = 520;
      c.save();
      c.translate(p.x, p.y);
      c.rotate(p.r);
      c.translate(-ww / 2, -wh / 2);
      c.fillStyle = "#0f1013";
      c.shadowColor = rgba(accent, 0.25);
      c.shadowBlur = 40;
      c.beginPath();
      c.roundRect(0, 0, ww, wh, 22);
      c.fill();
      c.shadowColor = "transparent";
      ["#ff5f57", "#febc2e", "#28c840"].forEach((d, j) => {
        c.fillStyle = d;
        c.beginPath();
        c.arc(26 + j * 20, 28, 7, 0, Math.PI * 2);
        c.fill();
      });
      const local = s - i * per;
      const cmd = `$ ${plain(it.label)}`;
      const typed = Math.max(0, Math.min(cmd.length, Math.floor(local / 0.03)));
      text(cmd.slice(0, typed), 30, 110, 30, F.mono, "#e8e6e1", 1, "left", ww - 60);
      const outLines = [plain(it.sub || "done"), plain(it.number ? `→ ${it.number}` : "✓ ok")];
      outLines.forEach((o, j) => {
        const show = local - cmd.length * 0.03 - 0.1 - j * 0.12;
        if (show > 0) text(o, 30, 170 + j * 50, 28, F.mono, j === outLines.length - 1 ? accent : "rgba(232,230,225,.65)", 1, "left", ww - 60);
      });
      if (typed < cmd.length && Math.floor(s * 3) % 2 === 0) {
        c.font = font(F.mono, 30);
        c.fillStyle = accent;
        c.fillRect(30 + c.measureText(cmd.slice(0, typed)).width + 4, 84, 14, 32);
      }
      c.restore();
    });
    c.restore();
    const L = lay(mainOf(l), 56, F.black, W - 2 * M, 2);
    c.fillStyle = rgba(bg, 0.7);
    c.fillRect(0, 70, W, L.height + 80);
    drawLaid(L, M, 100, W - 2 * M, ink, rise(s, 0));
  }

  /** assemble-then-type-flyin: grey skeleton bars build the page first, then the real words type in over them */
  function skeletonType(l: Line, s: number) {
    const items = itemsOf(l, 4);
    const x = M - 10, w = W - 2 * M + 20;
    const blocks: [number, number, number, number, string, number][] = [
      [x, 160, w * 0.8, 70, plain(mainOf(l)), 58],
      [x, 250, w * 0.55, 40, plain(l.sub || l.kicker || ""), 32],
    ];
    items.forEach((it, i) => blocks.push([x, 360 + i * 150, w, 120, plain(it.label + (it.sub ? ` — ${it.sub}` : "")), 32]));
    blocks.forEach(([bx, by, bw, bh, str, size], i) => {
      const sk = easeBack(clamp((s - 0.1 - i * 0.08) / 0.35));
      if (sk <= 0) return;
      const tStart = 0.8 + i * 0.25 * tempo;
      const typed = s > tStart ? Math.min(str.length, Math.floor((s - tStart) / 0.025)) : 0;
      const fadeBar = typed > 0 ? clamp(typed / Math.max(1, str.length)) : 0;
      c.save();
      c.translate(bx, by + bh / 2);
      c.scale(sk, sk);
      c.translate(-bx, -(by + bh / 2));
      if (i >= 2) card(bx, by, bw, bh, 22, 1);
      c.fillStyle = rgba(ink, 0.12 * (1 - fadeBar));
      const barH = Math.min(bh - 20, size * 0.9);
      const barY = i >= 2 ? by + bh / 2 - barH / 2 : by + (bh - barH) / 2;
      c.beginPath();
      c.roundRect(i >= 2 ? bx + 100 : bx, barY, (i >= 2 ? bw - 140 : bw) * (1 - 0.3 * fadeBar), barH, 10);
      c.fill();
      c.restore();
      if (i >= 2) tile(bx + 22, by + 25, 66, items[i - 2].icon, sk);
      if (typed > 0) text(str.slice(0, typed), i >= 2 ? bx + 110 : bx, by + bh / 2 + size * 0.36, size, i === 0 ? F.black : i === 1 ? F.medium : F.bold, i === 1 ? soft : ink, 1, "left", i >= 2 ? bw - 140 : w);
    });
  }

  /** brand-frame-snap: a thick frame in the brand colour grows around the screen, a window drops in, a switch flips its colour */
  function brandFrame(l: Line, s: number) {
    const grow = ease(clamp(s / 0.45));
    const flip = ease(clamp((s - 1.4 * tempo) / 0.3));
    const col = mix(accent, accent2, flip);
    const t = 26;
    c.fillStyle = col;
    const gw = W * grow, gh = H * grow;
    c.fillRect((W - gw) / 2, 0, gw, t);
    c.fillRect((W - gw) / 2, H - t, gw, t);
    c.fillRect(0, (H - gh) / 2, t, gh);
    c.fillRect(W - t, (H - gh) / 2, t, gh);
    const drop = easeBack(clamp((s - 0.45) / 0.45));
    const ww = W - 2 * M - 20, wh = H * 0.62, wx = (W - ww) / 2, wy = H * 0.24 - (1 - drop) * 300;
    if (drop > 0) {
      c.save();
      c.globalAlpha = clamp(drop * 2);
      c.shadowColor = "rgba(0,0,0,.45)";
      c.shadowBlur = 50;
      c.shadowOffsetY = 20;
      c.fillStyle = panelFill;
      c.beginPath();
      c.roundRect(wx, wy, ww, wh, 26);
      c.fill();
      c.restore();
      const L = lay(mainOf(l), 60, F.black, ww - 60, 3);
      drawLaid(L, wx + 30, wy + 120, ww - 60, ink, clamp(drop * 2));
      itemsOf(l, 3).forEach((it, i) => {
        const yy = wy + 140 + L.height + 40 + i * 90;
        icon(it.icon, wx + 30, yy, 40, col);
        text(plain(it.label), wx + 86, yy + 32, 32, F.bold, ink, clamp(drop * 2), "left", ww - 120);
      });
      // the mode switch
      const sx = wx + ww - 140, sy = wy + 30;
      c.fillStyle = mix(rgba(ink, 0.15), col, flip);
      c.beginPath();
      c.roundRect(sx, sy, 110, 52, 26);
      c.fill();
      c.fillStyle = "#ffffff";
      c.beginPath();
      c.arc(sx + 26 + 58 * flip, sy + 26, 20, 0, Math.PI * 2);
      c.fill();
      if (s > 1.0 * tempo && s < 1.4 * tempo + 0.2) {
        const pk = ease(clamp((s - 1.0 * tempo) / 0.35));
        const cx = W - 40 + (sx + 70 - W + 40) * pk, cy = H * 0.7 + (sy + 34 - H * 0.7) * pk;
        c.fillStyle = "#ffffff";
        c.strokeStyle = darkInk;
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(cx, cy);
        c.lineTo(cx, cy + 38);
        c.lineTo(cx + 10, cy + 28);
        c.lineTo(cx + 26, cy + 27);
        c.closePath();
        c.fill();
        c.stroke();
      }
      if (l.kicker) text(plain(l.kicker), wx + 30, wy + 64, 26, F.mono, col, clamp(drop * 2), "left", ww - 200);
    }
  }

  /** scanline-annotate-focus: a scanline runs down the page; each block it passes gets brackets and a tag */
  function scanAnnotate(l: Line, s: number) {
    const pw = W - 2 * M + 20, ph = H - 260, px = M - 10, py = 150;
    const m = mockPage(px, py, pw, ph, l, rise(s, 0));
    const items = m.rows;
    const scan = clamp((s - 0.3) / (1.6 * tempo));
    const sy = py + scan * ph;
    items.forEach((it, i) => {
      const bx = px + 30 + (i % 2) * (m.bw + 16), by = m.top + Math.floor(i / 2) * (m.bh + 16);
      if (sy < by + m.bh) return;
      const k = easeBack(clamp((s - 0.3 - ((by + m.bh - py) / ph) * 1.6 * tempo) / 0.3));
      corners(bx + m.bw / 2, by + m.bh / 2, (m.bw + 12) * (1.25 - 0.25 * k), (m.bh + 12) * (1.25 - 0.25 * k), 22, accent, 4, clamp(k));
      const tag = plain(it.number || it.sub || `#${i + 1}`);
      c.font = font(F.mono, 20);
      const tw = c.measureText(tag).width + 24;
      c.globalAlpha = clamp(k);
      c.fillStyle = accent;
      c.beginPath();
      c.roundRect(bx + m.bw - tw, by - 18, tw, 32, 8);
      c.fill();
      c.globalAlpha = 1;
      text(tag, bx + m.bw - tw / 2, by + 4, 20, F.mono, onAccent, clamp(k), "center", tw);
    });
    if (scan > 0 && scan < 1) {
      const g = c.createLinearGradient(0, sy - 80, 0, sy);
      g.addColorStop(0, rgba(accent, 0));
      g.addColorStop(1, rgba(accent, 0.2));
      c.fillStyle = g;
      c.fillRect(px, sy - 80, pw, 80);
      c.fillStyle = accent;
      c.fillRect(px - 10, sy - 1.5, pw + 20, 3);
    }
  }

  /** panel-to-canvas-materialize: rows in a side panel get ticked, a button is pressed, and the rows arc up into cards */
  function panelToCanvas(l: Line, s: number) {
    const items = itemsOf(l, 3);
    const n = items.length;
    const py = H * 0.6, ph = H * 0.36, px = M - 10, pw = W - 2 * M + 20;
    const L = lay(mainOf(l), 64, F.black, W - 2 * M, 2);
    drawLaid(L, M, 110, W - 2 * M, ink, rise(s, 0));
    c.fillStyle = rgba(ink, 0.05);
    c.beginPath();
    c.roundRect(M - 10, 140 + L.height, W - 2 * M + 20, py - 170 - L.height, 24);
    c.fill();
    card(px, py, pw, ph, 26, rise(s, 0.05));
    const press = 0.4 + n * 0.3 * tempo;
    const fly = (i: number) => clamp((s - press - 0.15 - i * 0.12) / 0.55);
    items.forEach((it, i) => {
      const ry = py + 30 + i * 90;
      const tick = clamp((s - 0.4 - i * 0.3 * tempo) / 0.15);
      const f = fly(i);
      if (f < 0.02) {
        c.strokeStyle = rgba(ink, 0.3);
        c.lineWidth = 2;
        c.beginPath();
        c.roundRect(px + 24, ry + 14, 36, 36, 8);
        c.stroke();
        if (tick > 0) {
          c.fillStyle = accent;
          c.beginPath();
          c.roundRect(px + 24, ry + 14, 36, 36, 8);
          c.fill();
          icon("check", px + 30, ry + 20, 24, onAccent);
        }
        text(plain(it.label), px + 80, ry + 44, 32, F.bold, ink, 1, "left", pw - 120);
      } else {
        const e = ease(f);
        const cw = (W - 2 * M - 40) / 3, ch = 210;
        const tx = M + i * (cw + 20), ty = 170 + L.height + 40;
        const x = px + 24 + (tx - px - 24) * e, y = ry + (ty - ry) * e - Math.sin(e * Math.PI) * 180;
        const w = pw - 48 + (cw - pw + 48) * e, h = 60 + (ch - 60) * e;
        card(x, y, w, h, 16 + 8 * e, 1);
        if (e > 0.6) {
          tile(x + 16, y + 16, 50, it.icon, clamp((e - 0.6) / 0.4));
          text(plain(it.label), x + 16, y + h - 24, 26, F.black, ink, clamp((e - 0.6) / 0.4), "left", w - 32);
        } else text(plain(it.label), x + 20, y + h / 2 + 10, 28, F.bold, ink, 1, "left", w - 40);
      }
    });
    const by = py + ph - 100, pressed = s > press && s < press + 0.15;
    c.save();
    c.translate(W / 2, by + 36);
    c.scale(pressed ? 0.94 : 1, pressed ? 0.94 : 1);
    c.fillStyle = accent;
    c.beginPath();
    c.roundRect(-(pw - 48) / 2, -36, pw - 48, 72, 36);
    c.fill();
    c.restore();
    text(plain(l.sub || l.label || "Create cards"), W / 2, by + 48, 30, F.black, onAccent, 1, "center", pw - 80);
  }

  /** crane-rise-reveal: start close on one detail, then the crane rises and pulls out to show the whole board */
  function craneRise(l: Line, s: number) {
    const k = ease(clamp((s - 0.35) / (1.4 * tempo)));
    const z = 2.6 - 1.6 * k;
    const items = itemsOf(l, 6);
    const cols = 2, cw = (W - 2 * M - 24) / 2, ch = 230, top = 330;
    const hero = 0;
    const hx = M + cw / 2, hy = top + ch / 2;
    const fx = hx + (W / 2 - hx) * k, fy = hy + (H * 0.55 - hy) * k;
    c.save();
    c.translate(W / 2, H * 0.5);
    c.scale(z, z);
    c.translate(-fx, -fy - (1 - k) * 0);
    const L = lay(mainOf(l), 70, F.black, W - 2 * M, 2);
    drawLaid(L, M, 130, W - 2 * M, ink, k);
    items.forEach((it, i) => {
      const x = M + (i % cols) * (cw + 24), y = top + Math.floor(i / cols) * (ch + 24);
      const a = i === hero ? 1 : clamp(k * 1.5);
      card(x, y, cw, ch, 22, a);
      if (i === hero) {
        c.strokeStyle = accent;
        c.lineWidth = 2;
        c.beginPath();
        c.roundRect(x, y, cw, ch, 22);
        c.stroke();
      }
      tile(x + 20, y + 20, 60, it.icon, a);
      text(plain(it.label), x + 20, y + ch - 50, 34, F.black, ink, a, "left", cw - 40);
      if (it.sub || it.number) text(plain(it.sub || it.number), x + 20, y + ch - 16, 22, F.medium, soft, a, "left", cw - 40);
    });
    c.restore();
  }

  /** dataviz-landscape-open: bars rise from a ground plane that recedes to the horizon as the camera flies in low */
  function datavizLandscape(l: Line, s: number) {
    const items = itemsOf(l, 8);
    const vals = items.map((x) => numberOf(x.number || x.label) || 1);
    const max = Math.max(...vals);
    const hor = H * 0.42, cx = W / 2;
    const fly = ease(clamp(s / (1.6 * tempo)));
    const camZ = 1400 - fly * 900;
    c.strokeStyle = rgba(accent, 0.18);
    c.lineWidth = 1.5;
    for (let gz = 0; gz < 20; gz++) {
      const z = gz * 160 + ((s * 120) % 160);
      const d = camZ - 400 + z;
      if (d <= 50) continue;
      const y = hor + 60000 / d;
      if (y > H) continue;
      c.beginPath();
      c.moveTo(0, y);
      c.lineTo(W, y);
      c.stroke();
    }
    for (let gx = -6; gx <= 6; gx++) {
      c.beginPath();
      c.moveTo(cx + gx * 20, hor);
      c.lineTo(cx + gx * 600, H + 400);
      c.stroke();
    }
    const n = items.length;
    const order = items.map((_, i) => i).sort((a, b) => b - a);
    order.forEach((i) => {
      const z = 400 + i * 260;
      const d = camZ - 400 + z;
      if (d <= 60) return;
      const sc = 600 / d;
      const x = cx + (i % 2 ? 1 : -1) * (120 + (i % 3) * 60) * sc * 2.2 - (n - i) * 2;
      const by = hor + 60000 / d;
      const grow = ease(clamp((s - 0.3 - i * 0.08) / 0.6));
      const h = (vals[i] / max) * 900 * sc * grow;
      const w = 160 * sc;
      const g = c.createLinearGradient(0, by - h, 0, by);
      g.addColorStop(0, i === n - 1 ? accent : mix(accent, "#ffffff", 0.2));
      g.addColorStop(1, rgba(accent, 0.15));
      c.fillStyle = g;
      c.fillRect(x - w / 2, by - h, w, h);
      c.fillStyle = rgba("#ffffff", 0.15);
      c.fillRect(x - w / 2, by - h, w, 3);
      if (sc > 0.35) text(plain(itemLabel(items[i])), x, by + 34 * sc + 10, Math.max(16, 30 * sc), F.bold, soft, grow, "center", 300);
    });
    const L = lay(mainOf(l), 70, F.black, W - 2 * M, 2);
    drawLaid(L, M, 120, W - 2 * M, ink, rise(s, 0));
    if (l.sub) text(l.sub, M, 120 + L.height + 50, 34, F.medium, soft, rise(s, 0.2), "left", W - 2 * M);
  }
  const itemLabel = (x: { label: string; number?: string }) => `${x.label}${x.number ? ` · ${x.number}` : ""}`;

  /** icon-flip-bloom-logo: an icon wobbles, flips edge-on into a line, and blooms into a petal mark as the name sweeps in */
  function iconBloom(l: Line, s: number) {
    const name = plain(l.kicker || keyWordOf(mainOf(l)));
    const cx = W / 2, cy = H * 0.42;
    const wob = s < 0.5 ? Math.sin(s * 30) * 0.15 * Math.sin((s / 0.5) * Math.PI) : 0;
    const flip = clamp((s - 0.5) / 0.25);
    const bloom = easeBack(clamp((s - 0.75) / 0.5));
    if (bloom <= 0) {
      c.save();
      c.translate(cx, cy);
      c.rotate(wob);
      c.scale(Math.max(0.03, Math.cos((flip * Math.PI) / 2)), 1);
      tile(-80, -80, 160, l.icon || l.items[0]?.icon || "sparkle", 1);
      c.restore();
    } else {
      const petals = 6;
      for (let i = 0; i < petals; i++) {
        const a = (i / petals) * Math.PI * 2 + (1 - bloom) * 1.2;
        c.save();
        c.translate(cx, cy);
        c.rotate(a);
        c.fillStyle = rgba(i % 2 ? accent : mix(accent, accent2, 0.5), 0.9);
        c.beginPath();
        c.ellipse(0, -60 * bloom, 26 * bloom, 62 * bloom, 0, 0, Math.PI * 2);
        c.fill();
        c.restore();
      }
      c.fillStyle = bg;
      c.beginPath();
      c.arc(cx, cy, 22 * bloom, 0, Math.PI * 2);
      c.fill();
    }
    const sweep = clamp((s - 1.0) / 0.5);
    if (sweep > 0) {
      const size = Math.min(110, fit(name, F.black, 110, W - 2 * M));
      c.font = font(F.black, size);
      const nw = c.measureText(name).width;
      c.save();
      c.beginPath();
      c.rect(cx - nw / 2 - 10, cy + 120, (nw + 20) * ease(sweep), size * 1.4);
      c.clip();
      text(name, cx, cy + 150 + size * 0.75, size, F.black, ink, 1, "center", W);
      c.restore();
      const tag = plain(l.sub || (l.kicker ? mainOf(l) : ""));
      if (tag) text(tag, cx, cy + 260 + size * 0.75, 34, F.medium, accentInk, rise(s - 1.4, 0), "center", W - 2 * M);
    }
  }

  /** input-morphs-into-logo: a message field with the line typed in shrinks and folds into the logo mark */
  function inputMorph(l: Line, s: number) {
    const msg = plain(l.label || mainOf(l));
    const typed = Math.min(msg.length, Math.max(0, Math.floor((s - 0.15) / (0.9 / Math.max(10, msg.length)))));
    const morph = ease(clamp((s - 1.25) / 0.45));
    const name = plain(l.kicker || keyWordOf(mainOf(l)));
    const fw = W - 2 * M, fh = 110, cx = W / 2, cy = H * 0.48;
    const w = fw + (130 - fw) * morph, h = fh + (130 - fh) * morph, rad = 24 + 20 * morph;
    c.save();
    c.translate(cx, cy);
    c.rotate(morph * Math.PI * 0.25 * (1 - morph) * 2);
    c.fillStyle = mix(panelFill, accent, morph);
    c.shadowColor = "rgba(0,0,0,.35)";
    c.shadowBlur = 30;
    c.beginPath();
    c.roundRect(-w / 2, -h / 2, w, h, rad);
    c.fill();
    c.restore();
    if (morph < 0.4) {
      text(msg.slice(0, typed), cx - fw / 2 + 30, cy + 12, 32, F.medium, dark ? ink : darkInk, 1 - morph / 0.4, "left", fw - 120);
      c.fillStyle = rgba(accent, 1 - morph / 0.4);
      c.beginPath();
      c.arc(cx + fw / 2 - 50, cy, 30, 0, Math.PI * 2);
      c.fill();
      icon("share", cx + fw / 2 - 66, cy - 16, 32, onAccent);
    } else icon(l.icon || "sparkle", cx - 40, cy - 40, 80, onAccent);
    if (morph > 0.6) {
      const size = Math.min(100, fit(name, F.black, 100, W - 2 * M));
      text(name, cx, cy + 160, size, F.black, ink, clamp((morph - 0.6) / 0.4), "center", W - 2 * M);
      if (l.sub) text(l.sub, cx, cy + 230, 34, F.medium, soft, rise(s - 1.9, 0), "center", W - 2 * M);
    }
  }

  /** trailer-bumper: three lightning-fast cuts, a breath of black, then the title slams in */
  function trailerBumper(l: Line, s: number) {
    const items = itemsOf(l, 3);
    const cut = 0.3 * tempo;
    const idx = Math.floor(s / cut);
    if (idx < items.length) {
      const it = items[idx];
      const t = s - idx * cut;
      const z = 1.15 - 0.15 * (t / cut);
      c.fillStyle = idx % 2 ? mix(bg, accent, 0.3) : mix(bg, accent2, 0.25);
      c.fillRect(0, 0, W, H);
      c.save();
      c.translate(W / 2, H / 2);
      c.scale(z, z);
      tile(-110, -260, 220, it.icon, 1);
      const L = lay(plain(it.label), 90, F.black, W - 2 * M, 2, "center");
      drawLaid(L, -W / 2 + M, 20, W - 2 * M, ink, 1);
      c.restore();
      return;
    }
    const after = s - items.length * cut;
    if (after < 0.2) {
      c.fillStyle = "#000";
      c.fillRect(0, 0, W, H);
      return;
    }
    const k = clamp((after - 0.2) / 0.12);
    const sc = 1.6 - 0.6 * (1 - (1 - k) ** 3);
    c.fillStyle = "#000";
    c.fillRect(0, 0, W, H);
    c.save();
    c.translate(W / 2, H / 2);
    c.scale(sc, sc);
    const L = lay(plain(mainOf(l)).toUpperCase(), 110, F.black, W - 2 * M, 3, "center");
    drawLaid(L, -W / 2 + M, -L.height / 2, W - 2 * M, "#ffffff", k);
    c.restore();
    if (l.sub) text(l.sub.toUpperCase(), W / 2, H * 0.7, 28, F.mono, accent, rise(after - 0.6, 0), "center", W - 2 * M);
  }

  /* ---------- video-shotcraft ports, batch 9: transitions, stacks and walls ---------- */

  /** card-flock-tumble: cards tumble in edge-first along a curve into a staircase, spin, then get sucked into a puff of smoke */
  function cardTumble(l: Line, s: number) {
    const items = itemsOf(l, 3);
    const n = items.length;
    const cw = 380, ch = 260;
    const suck = clamp((s - 2.0 * tempo) / 0.3);
    const ring = clamp((s - 2.0 * tempo - 0.3) / 0.7);
    items.forEach((it, i) => {
      const k = clamp((s - 0.2 - i * 0.18) / 0.75);
      if (k <= 0) return;
      const e = 1 - (1 - k) ** 3;
      const tx = W / 2 + (i - (n - 1) / 2) * 120, ty = H * 0.62 - i * 170;
      const sx = -300, sy = H + 200;
      const mx = W * 0.2, my = H * 0.3;
      const u = 1 - e;
      let x = u * u * sx + 2 * u * e * mx + e * e * tx, y = u * u * sy + 2 * u * e * my + e * e * ty;
      const spin = (1 - e) * Math.PI * 3 + Math.sin(s * 1.2 + i) * 0.15 * e;
      let sc = 1;
      if (suck > 0) {
        x += (W / 2 - x) * ease(suck);
        y += (H * 0.45 - y) * ease(suck);
        sc = 1 - suck;
      }
      if (sc <= 0.01) return;
      c.save();
      c.translate(x, y);
      c.scale(Math.cos(spin) * sc, sc);
      c.rotate((1 - e) * 0.8 - 0.05 * i);
      c.fillStyle = i === n - 1 ? mix(panelFill, accent, 0.15) : panelFill;
      c.shadowColor = "rgba(0,0,0,.4)";
      c.shadowBlur = 30;
      c.beginPath();
      c.roundRect(-cw / 2, -ch / 2, cw, ch, 22);
      c.fill();
      c.shadowColor = "transparent";
      if (Math.cos(spin) > 0) {
        tile(-cw / 2 + 24, -ch / 2 + 24, 64, it.icon, 1);
        text(plain(it.label), -cw / 2 + 24, ch / 2 - 30, 36, F.black, ink, 1, "left", cw - 48);
      }
      c.restore();
    });
    if (ring > 0 && ring < 1) {
      for (let i = 0; i < 26; i++) {
        const a = (i / 26) * Math.PI * 2;
        const r = 40 + easeOut3(ring) * 300 + rnd(i, 151) * 30;
        const g = c.createRadialGradient(W / 2 + Math.cos(a) * r, H * 0.45 + Math.sin(a) * r * 0.6, 0, W / 2 + Math.cos(a) * r, H * 0.45 + Math.sin(a) * r * 0.6, 70);
        g.addColorStop(0, rgba(ink, 0.25 * (1 - ring)));
        g.addColorStop(1, rgba(ink, 0));
        c.fillStyle = g;
        c.fillRect(0, 0, W, H);
      }
    }
    if (ring > 0.3) {
      const L = lay(mainOf(l), 84, F.black, W - 2 * M, 3, "center");
      drawLaid(L, M, H * 0.45 - L.height / 2, W - 2 * M, ink, clamp((ring - 0.3) / 0.4));
    } else if (s < 2.0 * tempo) {
      const L = lay(mainOf(l), 60, F.black, W - 2 * M, 2);
      drawLaid(L, M, 120, W - 2 * M, ink, rise(s, 0));
    }
  }

  /** barn-door-split: the old page splits down the middle into two doors that swing out, the new page rises from the gap */
  function barnDoor(l: Line, s: number) {
    const open = clamp((s - 0.5) / 0.55);
    const e = open * open * (3 - 2 * open);
    const rise2 = easeOut3(clamp((s - 0.65) / 0.6));
    // new page behind
    c.save();
    c.translate(W / 2, H / 2);
    c.scale(0.9 + 0.1 * rise2, 0.9 + 0.1 * rise2);
    c.translate(-W / 2, -H / 2 + (1 - rise2) * 80);
    c.fillStyle = mix(bg, accent, 0.15);
    c.fillRect(0, 0, W, H);
    const L = lay(mainOf(l), 96, F.black, W - 2 * M, 4);
    drawLaid(L, M, H * 0.36, W - 2 * M, ink, rise2);
    if (l.sub) text(l.sub, M, H * 0.36 + L.height + 70, 38, F.medium, soft, rise2, "left", W - 2 * M);
    c.restore();
    if (open >= 1) return;
    const old = plain(l.kicker || "Before");
    for (const side of [-1, 1]) {
      c.save();
      c.translate(side * e * (W / 2 + 40), 0);
      c.beginPath();
      if (side < 0) c.rect(0, 0, W / 2, H);
      else c.rect(W / 2, 0, W / 2, H);
      c.clip();
      c.fillStyle = mix(bg, "#000000", 0.2);
      c.fillRect(0, 0, W, H);
      const size = Math.min(160, fit(old, F.black, 160, W - 2 * M));
      text(old, W / 2, H / 2 + size * 0.36, size, F.black, rgba(ink, 0.9), 1, "center", W);
      c.fillStyle = `rgba(0,0,0,${0.35 * e})`;
      c.fillRect(0, 0, W, H);
      c.restore();
    }
    c.fillStyle = rgba("#ffffff", 0.5 * Math.sin(e * Math.PI));
    c.fillRect(W / 2 - 2, 0, 4, H);
  }

  /** ink-bleed-reveal: blots of ink spread across the page and the new scene shows through them */
  function inkBleed(l: Line, s: number) {
    const k = clamp((s - 0.2) / (1.1 * tempo));
    const before = plain(l.kicker || "");
    if (before) {
      const size = Math.min(120, fit(before, F.serif, 120, W - 2 * M));
      text(before, W / 2, H * 0.45, size, F.serif, rgba(ink, 0.6), 1 - k, "center", W);
    }
    c.save();
    c.beginPath();
    for (let i = 0; i < 9; i++) {
      const bx = rnd(i, 161) * W, by = rnd(i, 162) * H;
      const r = Math.max(0, (k * 1.6 - rnd(i, 163) * 0.6)) * 520;
      if (r <= 0) continue;
      for (let j = 0; j < 14; j++) {
        const a = (j / 14) * Math.PI * 2;
        const rr = r * (0.8 + 0.3 * rnd(i * 20 + j, 164));
        const x = bx + Math.cos(a) * rr, y = by + Math.sin(a) * rr;
        if (j === 0) c.moveTo(x, y);
        else c.lineTo(x, y);
      }
      c.closePath();
    }
    c.clip();
    c.fillStyle = mix(bg, accent, 0.2);
    c.fillRect(0, 0, W, H);
    const L = lay(mainOf(l), 96, F.serif, W - 2 * M, 4, "center");
    drawLaid(L, M, H * 0.42 - L.height / 2, W - 2 * M, ink, 1);
    if (l.sub) text(l.sub, W / 2, H * 0.42 + L.height / 2 + 70, 38, F.medium, soft, 1, "center", W - 2 * M);
    c.restore();
  }

  /** portal-wipe: one card in a grid swells into a full-screen window, and its world takes over */
  function portalWipe(l: Line, s: number) {
    const items = itemsOf(l, 6);
    const cols = 2, cw = (W - 2 * M - 24) / 2, ch = 220, top = 300;
    const target = Math.min(items.length - 1, 1);
    const k = ease(clamp((s - 0.9 * tempo) / 0.7));
    const L0 = lay(mainOf(l), 60, F.black, W - 2 * M, 2);
    items.forEach((it, i) => {
      if (i === target) return;
      const x = M + (i % cols) * (cw + 24), y = top + Math.floor(i / cols) * (ch + 24);
      const a = rise(s, 0.05 * i) * (1 - k);
      card(x, y, cw, ch, 22, a);
      tile(x + 20, y + 20, 56, it.icon, a);
      text(plain(it.label), x + 20, y + ch - 30, 30, F.black, ink, a, "left", cw - 40);
    });
    drawLaid(L0, M, 130, W - 2 * M, ink, rise(s, 0) * (1 - k));
    const tx = M + (target % cols) * (cw + 24), ty = top + Math.floor(target / cols) * (ch + 24);
    const x = tx * (1 - k), y = ty * (1 - k), w = cw + (W - cw) * k, h = ch + (H - ch) * k;
    const it = items[target];
    c.save();
    c.beginPath();
    c.roundRect(x, y, w, h, 22 * (1 - k));
    c.clip();
    c.fillStyle = mix(bg, accent, 0.22);
    c.fillRect(x, y, w, h);
    c.translate(x, y);
    c.scale(w / W, h / H);
    tile(M, 260, 120 , it.icon, 1);
    const L = lay(plain(it.label), 100, F.black, W - 2 * M, 3);
    drawLaid(L, M, 430, W - 2 * M, ink, 1);
    if (it.sub || l.sub) text(plain(it.sub || l.sub), M, 470 + L.height + 40, 40, F.medium, soft, 1, "left", W - 2 * M);
    c.restore();
    if (k < 1) {
      c.strokeStyle = rgba(accent, 0.8);
      c.lineWidth = 3;
      c.beginPath();
      c.roundRect(x, y, w, h, 22 * (1 - k));
      c.stroke();
    }
  }

  /** whip-brake: a corridor of cards whips past, blurred, then brakes hard on the one that matters */
  function whipBrake(l: Line, s: number) {
    const items = itemsOf(l, 6);
    const n = 9;
    const target = 7;
    const cw = 480, gap = 40, ch = 640;
    const k = clamp((s - 0.15) / (1.0 * tempo));
    const e = k < 0.7 ? (k / 0.7) * 0.94 : 0.94 + 0.06 * (1 - (1 - (k - 0.7) / 0.3) ** 4);
    const over = k > 0.7 && k < 1 ? Math.sin(((k - 0.7) / 0.3) * Math.PI) * 24 : 0;
    const off = target * (cw + gap) * e + over;
    const blur = k < 0.7 ? 14 * Math.sin((k / 0.7) * Math.PI) : 0;
    const cy = H * 0.52;
    for (let i = 0; i < n; i++) {
      const x = W / 2 - cw / 2 + i * (cw + gap) - off;
      if (x > W + 50 || x + cw < -50) continue;
      const it = i === target ? items[0] : items[(i + 1) % items.length];
      const isT = i === target && k >= 1;
      c.save();
      c.filter = blur > 1 ? `blur(${blur}px)` : "none";
      c.fillStyle = isT ? mix(panelFill, accent, 0.12) : panelFill;
      c.beginPath();
      c.roundRect(x, cy - ch / 2, cw, ch, 30);
      c.fill();
      if (isT) {
        c.strokeStyle = accent;
        c.lineWidth = 4;
        c.stroke();
      }
      c.restore();
      tile(x + 36, cy - ch / 2 + 36, 100, it.icon, 1);
      const L = lay(plain(it.label), 60, F.black, cw - 72, 3);
      drawLaid(L, x + 36, cy + ch / 2 - 60 - L.height - (it.sub ? 40 : 0), cw - 72, ink, 1);
      if (it.sub) text(plain(it.sub), x + 36, cy + ch / 2 - 50, 30, F.medium, soft, 1, "left", cw - 72);
    }
    const L = lay(mainOf(l), 60, F.black, W - 2 * M, 2);
    drawLaid(L, M, 110, W - 2 * M, ink, rise(s, 0));
  }

  /** light-leak-burn: a warm film light leak sweeps in, burns out the old frame, and the new one is there as it fades */
  function lightLeak(l: Line, s: number) {
    const k = clamp((s - 0.3) / (0.9 * tempo));
    const peak = Math.sin(k * Math.PI);
    const after = k > 0.5;
    if (!after) {
      const old = plain(l.kicker || l.label || "");
      if (old) {
        const L = lay(old, 90, F.black, W - 2 * M, 3, "center");
        drawLaid(L, M, H * 0.45 - L.height / 2, W - 2 * M, rgba(ink, 0.8), 1);
      }
    } else {
      const L = lay(mainOf(l), 96, F.black, W - 2 * M, 4);
      drawLaid(L, M, H * 0.36, W - 2 * M, ink, 1);
      if (l.sub) text(l.sub, M, H * 0.36 + L.height + 70, 38, F.medium, soft, 1, "left", W - 2 * M);
    }
    if (k > 0 && k < 1) {
      const lx = W * (1.2 - 1.4 * k), ly = H * (-0.2 + 1.4 * k);
      const g = c.createRadialGradient(lx, ly, 20, lx, ly, 900);
      g.addColorStop(0, `rgba(255,236,200,${0.95 * peak})`);
      g.addColorStop(0.3, `rgba(255,150,70,${0.7 * peak})`);
      g.addColorStop(1, "rgba(255,90,40,0)");
      c.save();
      c.globalCompositeOperation = "screen";
      c.fillStyle = g;
      c.fillRect(0, 0, W, H);
      c.restore();
    }
  }

  /** doc-park-left-pill-deal: a document slides left to park, mostly off screen, and the takeaways are dealt as pills */
  function docPark(l: Line, s: number) {
    const park = ease(clamp((s - 0.6) / 0.5));
    const dw = W - 2 * M, dh = H * 0.6;
    const dx = M + (-dw * 0.62 - M + 20) * park, dy = H * 0.2;
    const sc = 1 - 0.08 * park;
    c.save();
    c.translate(dx + dw / 2, dy + dh / 2);
    c.scale(sc, sc);
    c.translate(-(dx + dw / 2), -(dy + dh / 2));
    c.fillStyle = "#f7f5ef";
    c.shadowColor = "rgba(0,0,0,.4)";
    c.shadowBlur = 40;
    c.beginPath();
    c.roundRect(dx, dy, dw, dh, 20);
    c.fill();
    c.shadowColor = "transparent";
    const L = lay(plain(mainOf(l)), 44, F.black, dw - 60, 3);
    drawLaid(L, dx + 30, dy + 40, dw - 60, "#16171a", 1);
    for (let r = 0; r < 12; r++) {
      c.fillStyle = r % 4 === 2 ? rgba(accent, 0.35) : "rgba(22,23,26,.12)";
      c.fillRect(dx + 30, dy + 80 + L.height + r * 38, (dw - 60) * (0.6 + 0.4 * rnd(r, 171)), 14);
    }
    c.restore();
    const items = itemsOf(l, 4);
    const px = W * 0.4, pw = W - px - 30;
    items.forEach((it, i) => {
      const k = easeBack(clamp((s - 1.1 - i * 0.35 * tempo) / 0.4));
      if (k <= 0) return;
      const y = H * 0.26 + i * 130;
      c.save();
      c.translate(px + pw / 2, y + 50);
      c.scale(k, k);
      c.rotate((1 - k) * 0.2);
      c.fillStyle = panelFill;
      c.shadowColor = "rgba(0,0,0,.35)";
      c.shadowBlur = 20;
      c.beginPath();
      c.roundRect(-pw / 2, -50, pw, 100, 50);
      c.fill();
      c.restore();
      if (k > 0.5) {
        icon(it.icon, px + 24, y + 32, 36, accent);
        text(plain(it.label), px + 76, y + 62, 30, F.bold, ink, clamp(k), "left", pw - 100);
      }
    });
    if (l.kicker) text(plain(l.kicker), W - 30, 140, 28, F.mono, accentInk, rise(s - 1, 0), "right", W);
  }

  /** research-card-stack-scroll: dark cards fly in along a slight diagonal and pile up in the centre */
  function researchStack(l: Line, s: number) {
    const items = itemsOf(l, 6);
    const per = 0.32 * tempo;
    const cw = W - 2 * M - 40, ch = 300;
    items.forEach((it, i) => {
      const k = easeOut3(clamp((s - 0.2 - i * per) / 0.45));
      if (k <= 0) return;
      const depth = Math.max(0, (s - 0.2 - i * per) / per) - 1;
      const d = Math.max(0, Math.min(4, depth));
      const x = W / 2 - cw / 2 + d * 14, y = H * 0.48 - ch / 2 - 40 * (1 - k) + d * 18;
      const sc = (0.94 + 0.06 * k) * (1 - d * 0.03);
      c.save();
      c.translate(x + cw / 2, y + ch / 2);
      c.scale(sc, sc);
      c.translate(-(x + cw / 2), -(y + ch / 2));
      c.globalAlpha = clamp(k * 2);
      c.fillStyle = mix("#17181c", "#000000", d * 0.12);
      c.shadowColor = "rgba(0,0,0,.5)";
      c.shadowBlur = 30;
      c.beginPath();
      c.roundRect(x, y, cw, ch, 22);
      c.fill();
      c.shadowColor = "transparent";
      text(`0${i + 1} · ${plain(it.number || "paper")}`, x + 30, y + 52, 22, F.mono, accent, 1, "left", cw - 60);
      const L = lay(plain(it.label), 44, F.serif, cw - 60, 2);
      drawLaid(L, x + 30, y + 80, cw - 60, "#f2f0ea", 1);
      if (it.sub) text(plain(it.sub), x + 30, y + ch - 40, 26, F.medium, "rgba(242,240,234,.6)", 1, "left", cw - 60);
      c.restore();
    });
    const L = lay(mainOf(l), 60, F.black, W - 2 * M, 2);
    drawLaid(L, M, 120, W - 2 * M, ink, rise(s, 0));
  }

  /** row-embed: rows drop out of the air, tilt flat, and snap into the page with a lit seam */
  function rowEmbed(l: Line, s: number) {
    const items = itemsOf(l, 5);
    const L = lay(mainOf(l), 70, F.black, W - 2 * M, 2);
    drawLaid(L, M, 130, W - 2 * M, ink, rise(s, 0));
    const top = 160 + L.height + 40, rowH = 140;
    items.forEach((it, i) => {
      const y = top + i * (rowH + 14);
      c.strokeStyle = rgba(ink, 0.15);
      c.setLineDash([8, 8]);
      c.lineWidth = 1.5;
      c.beginPath();
      c.roundRect(M, y, W - 2 * M, rowH, 20);
      c.stroke();
      c.setLineDash([]);
      const k = clamp((s - 0.3 - i * 0.22 * tempo) / 0.4);
      if (k <= 0) return;
      const e = easeOut3(k);
      const lift = (1 - e) * 120, tilt = 0.25 + 0.75 * e;
      c.save();
      c.translate(W / 2, y + rowH / 2 - lift);
      c.scale(1 + 0.08 * (1 - e), tilt);
      c.translate(-W / 2, -(y + rowH / 2));
      c.globalAlpha = clamp(k * 2);
      c.fillStyle = panelFill;
      c.shadowColor = "rgba(0,0,0,.35)";
      c.shadowBlur = 30 * (1 - e) + 6;
      c.shadowOffsetY = 20 * (1 - e);
      c.beginPath();
      c.roundRect(M, y, W - 2 * M, rowH, 20);
      c.fill();
      c.restore();
      if (e > 0.6) {
        tile(M + 24, y + 30, 80, it.icon, 1);
        text(plain(it.label), M + 130, y + 70, 36, F.black, ink, 1, "left", W - 2 * M - 300);
        if (it.sub) text(plain(it.sub), M + 130, y + 108, 24, F.medium, soft, 1, "left", W - 2 * M - 300);
        if (it.number) text(plain(it.number), W - M - 24, y + 84, 40, F.black, accentInk, 1, "right", 200);
      }
      if (k >= 1) {
        const seam = clamp((s - 0.7 - i * 0.22 * tempo) / 0.2);
        c.fillStyle = rgba(accent, 1 - Math.max(0, seam - 0.5) * 1.2);
        c.fillRect(M + 20, y + rowH - 4, (W - 2 * M - 40) * Math.min(1, seam * 2), 4);
      }
    });
  }

  /** value-stagger-gradient: bars grow in a stagger whose height and colour also step; then a pulse spreads from the centre */
  function valueBars(l: Line, s: number) {
    const n = 16;
    const bw = (W - 2 * M) / n - 8, base = H * 0.64;
    for (let i = 0; i < n; i++) {
      const k = easeBack(clamp((s - 0.2 - i * 0.05) / 0.4));
      const frac = i / (n - 1);
      const h0 = 80 + 380 * frac;
      const pulseT = s - 1.4 * tempo - (Math.abs(i - (n - 1) / 2) / n) * 0.8;
      const pulse = pulseT > 0 && pulseT < 0.4 ? Math.sin((pulseT / 0.4) * Math.PI) * 0.25 : 0;
      const h = h0 * k * (1 + pulse);
      const x = M + i * (bw + 8);
      const col = mix(accent2, accent, frac);
      const g = c.createLinearGradient(0, base - h, 0, base);
      g.addColorStop(0, col);
      g.addColorStop(1, rgba(col, 0.35));
      c.fillStyle = g;
      c.beginPath();
      c.roundRect(x, base - h, bw, h, [8, 8, 0, 0]);
      c.fill();
      c.fillStyle = rgba(col, 0.15 * k);
      c.fillRect(x, base + 6, bw, h * 0.25);
    }
    c.fillStyle = rgba(ink, 0.2);
    c.fillRect(M, base, W - 2 * M, 2);
    const L = lay(mainOf(l), 76, F.black, W - 2 * M, 3);
    drawLaid(L, M, 130, W - 2 * M, ink, rise(s, 0));
    const code = plain(l.sub || l.label || "");
    if (code) {
      c.fillStyle = "#121317";
      c.beginPath();
      c.roundRect(M, H * 0.8, W - 2 * M, 90, 18);
      c.fill();
      text(code, M + 30, H * 0.8 + 56, 30, F.mono, accent, rise(s, 0.4), "left", W - 2 * M - 60);
    }
  }

  /** integration-hub-map: logos around a hub flip in fast, then slow to a stop as the last ones land */
  function hubMap(l: Line, s: number) {
    const items = itemsOf(l, 8);
    const n = items.length;
    const cx = W / 2, cy = H * 0.52, R = 250;
    const L = lay(mainOf(l), 70, F.black, W - 2 * M, 2, "center");
    drawLaid(L, M, 110, W - 2 * M, ink, rise(s, 0));
    items.forEach((it, i) => {
      const ang = (i / n) * Math.PI * 2 - Math.PI / 2;
      const x = cx + Math.cos(ang) * R, y = cy + Math.sin(ang) * R * 1.15;
      // fast at the start, slower toward the end
      const t0 = 0.3 + 1.4 * tempo * (1 - Math.sqrt(1 - i / n));
      const k = clamp((s - t0) / 0.35);
      if (k <= 0) return;
      c.strokeStyle = rgba(accent, 0.3 * k);
      c.lineWidth = 2;
      c.setLineDash([6, 8]);
      c.lineDashOffset = -s * 30;
      c.beginPath();
      c.moveTo(cx, cy);
      c.lineTo(x, y);
      c.stroke();
      c.setLineDash([]);
      const flip = Math.cos((1 - ease(k)) * Math.PI);
      c.save();
      c.translate(x, y);
      c.scale(Math.max(0.02, Math.abs(flip)), 1);
      tile(-45, -45, 90, it.icon, 1);
      c.restore();
      text(plain(it.label), x, y + 74, 24, F.bold, soft, k, "center", 160);
    });
    c.save();
    c.shadowColor = accent;
    c.shadowBlur = 40;
    c.fillStyle = accent;
    c.beginPath();
    c.arc(cx, cy, 80, 0, Math.PI * 2);
    c.fill();
    c.restore();
    icon(l.icon || "sparkle", cx - 40, cy - 40, 80, onAccent);
    if (l.sub) text(l.sub, W / 2, H * 0.92, 34, F.medium, soft, rise(s - 1.8 * tempo, 0), "center", W - 2 * M);
  }

  /** neon-frame-forerun: a neon frame races round from one point to mark the space, the page brightens, parts drop in */
  function neonForerun(l: Line, s: number) {
    const x = M - 10, y = 160, w = W - 2 * M + 20, h = H - 320;
    const per = 2 * (w + h);
    const k = ease(clamp((s - 0.1) / 0.6));
    c.save();
    c.strokeStyle = accent;
    c.shadowColor = accent;
    c.shadowBlur = 22 * (1 - 0.6 * clamp((s - 1.6 * tempo) / 0.5));
    c.lineWidth = 4;
    // two strokes leave the left middle, one up and one down, meeting on the right
    const half = (per / 2) * k;
    c.setLineDash([half, per]);
    c.lineDashOffset = -(h / 2);
    c.beginPath();
    c.moveTo(x, y + h / 2);
    c.lineTo(x, y);
    c.lineTo(x + w, y);
    c.lineTo(x + w, y + h);
    c.lineTo(x, y + h);
    c.closePath();
    c.stroke();
    c.lineDashOffset = 0;
    c.beginPath();
    c.moveTo(x, y + h / 2);
    c.lineTo(x, y + h);
    c.lineTo(x + w, y + h);
    c.lineTo(x + w, y);
    c.lineTo(x, y);
    c.closePath();
    c.stroke();
    c.restore();
    const lit = ease(clamp((s - 0.7) / 0.4));
    c.fillStyle = rgba(dark ? "#ffffff" : "#000000", 0.05 * lit);
    c.fillRect(x, y, w, h);
    const parts: (() => void)[] = [];
    const L = lay(mainOf(l), 64, F.black, w - 60, 3);
    parts.push(() => drawLaid(L, x + 30, y + 50, w - 60, ink, 1));
    itemsOf(l, 4).forEach((it, i) =>
      parts.push(() => {
        const bw = (w - 76) / 2, bh = 180;
        const bx = x + 30 + (i % 2) * (bw + 16), by = y + 90 + L.height + Math.floor(i / 2) * (bh + 16);
        card(bx, by, bw, bh, 18, 1);
        tile(bx + 18, by + 18, 54, it.icon, 1);
        text(plain(it.label), bx + 18, by + bh - 26, 28, F.black, ink, 1, "left", bw - 36);
      }),
    );
    parts.forEach((draw, i) => {
      const d = easeOut3(clamp((s - 0.9 - i * 0.12) / 0.4));
      if (d <= 0) return;
      c.save();
      c.globalAlpha = clamp(d * 1.5);
      c.translate(W / 2, H / 2);
      c.scale(1.25 - 0.25 * d, 1.25 - 0.25 * d);
      c.translate(-W / 2, -H / 2 - (1 - d) * 40);
      draw();
      c.restore();
    });
  }

  /** page-waterfall-wall: three columns of pages scroll in opposite directions on a wall leaning back */
  function waterfallWall(l: Line, s: number) {
    const items = itemsOf(l, 6);
    const colW = 210, gap = 20;
    const push = 1 + 0.06 * clamp(s / 3);
    c.save();
    c.translate(W / 2, H * 0.55);
    c.scale(push, push);
    c.transform(1, 0, 0, 0.9, 0, 0);
    for (let q = 0; q < 3; q++) {
      const x = -1.5 * colW - gap + q * (colW + gap);
      const dir = q % 2 ? -1 : 1;
      const speed = q === 1 ? 90 : 60;
      const cardH = 280;
      const offset = ((s * speed * dir) % (cardH + gap) + (cardH + gap)) % (cardH + gap);
      for (let r = -4; r < 4; r++) {
        const y = r * (cardH + gap) + offset - cardH / 2;
        const it = items[(q * 3 + r + 12) % items.length];
        c.fillStyle = (q + r) % 2 ? panelFill : mix(panelFill, accent, 0.12);
        c.beginPath();
        c.roundRect(x, y, colW, cardH, 18);
        c.fill();
        icon(it.icon, x + 20, y + 20, 40, accent);
        for (let b = 0; b < 4; b++) {
          c.fillStyle = rgba(ink, 0.1);
          c.fillRect(x + 20, y + 90 + b * 28, colW - 40 - b * 20, 12);
        }
        text(plain(it.label), x + 20, y + cardH - 26, 24, F.bold, ink, 1, "left", colW - 40);
      }
    }
    c.restore();
    const fade = c.createLinearGradient(0, 0, 0, H);
    fade.addColorStop(0, rgba(bg, 1));
    fade.addColorStop(0.17, rgba(bg, 0.97));
    fade.addColorStop(0.32, rgba(bg, 0));
    fade.addColorStop(0.75, rgba(bg, 0));
    fade.addColorStop(1, rgba(bg, 0.95));
    c.fillStyle = fade;
    c.fillRect(0, 0, W, H);
    const L = lay(mainOf(l), 76, F.black, W - 2 * M, 2, "center");
    drawLaid(L, M, 110, W - 2 * M, ink, rise(s, 0));
    if (l.sub) text(l.sub, W / 2, H * 0.93, 36, F.medium, soft, rise(s, 0.3), "center", W - 2 * M);
  }

  /** list-reveal: menu items slide to find their places while the whole list drifts slowly on its own */
  function listDrift(l: Line, s: number) {
    const items = itemsOf(l, 6);
    const driftX = Math.sin(s * 0.6) * 18, driftY = -s * 14;
    const L = lay(mainOf(l), 70, F.black, W - 2 * M, 2);
    drawLaid(L, M, 140, W - 2 * M, ink, rise(s, 0));
    const top = 180 + L.height + 50;
    c.save();
    c.translate(driftX, driftY);
    items.forEach((it, i) => {
      const k = easeOut3(clamp((s - 0.25 - i * 0.1) / 0.5));
      if (k <= 0) return;
      const from = (i % 2 ? 1 : -1) * 260;
      const x = M + from * (1 - k), y = top + i * 112;
      c.globalAlpha = clamp(k * 1.5);
      c.fillStyle = i === 0 ? rgba(accent, 0.18) : "transparent";
      if (i === 0) {
        c.beginPath();
        c.roundRect(x - 14, y - 10, W - 2 * M + 28, 92, 20);
        c.fill();
      }
      c.globalAlpha = 1;
      icon(it.icon, x, y + 16, 44, i === 0 ? accent : soft);
      text(plain(it.label), x + 70, y + 54, 40, F.bold, ink, clamp(k * 1.5), "left", W - 2 * M - 200);
      if (it.sub || it.number) text(plain(it.sub || it.number), W - M + (1 - k) * from * -0.3, y + 54, 26, F.mono, soft, clamp(k * 1.5), "right", 200);
      c.fillStyle = rgba(ink, 0.08 * k);
      c.fillRect(x, y + 90, W - 2 * M, 1.5);
    });
    c.restore();
  }

  /* ---------- video-shotcraft ports, batch 10: camera dives, live data and impacts ---------- */

  /** overhead-tabletop-drop: cards lie on a table seen from above; the camera glides past, pauses, then drops into one */
  function tabletopDrop(l: Line, s: number) {
    const items = itemsOf(l, 3);
    const n = items.length;
    const target = Math.min(n - 1, 1);
    const cw = 420, ch = 560, gap = 60;
    const glide = ease(clamp((s - 0.2) / (1.0 * tempo)));
    const drop = ease(clamp((s - 0.2 - 1.0 * tempo - 0.25) / 0.6));
    const camX = (target - 1 + glide) * (cw + gap);
    const flat = 0.45 + 0.55 * drop;
    const z = 0.7 + 0.75 * drop;
    c.fillStyle = mix(bg, "#000000", 0.25);
    c.fillRect(0, 0, W, H);
    c.save();
    c.translate(W / 2, H * 0.55);
    c.scale(z, z * flat);
    c.translate(-camX, -ch / 2);
    items.forEach((it, i) => {
      const x = i * (cw + gap) - cw / 2;
      c.save();
      c.shadowColor = "rgba(0,0,0,.5)";
      c.shadowBlur = 40;
      c.shadowOffsetY = 30;
      c.fillStyle = i === target ? mix(panelFill, accent, 0.1) : panelFill;
      c.beginPath();
      c.roundRect(x, 0, cw, ch, 26);
      c.fill();
      c.restore();
      tile(x + 30, 30, 90, it.icon, 1);
      const L = lay(plain(it.label), 54, F.black, cw - 60, 3);
      drawLaid(L, x + 30, ch - 60 - L.height - (it.sub ? 40 : 0), cw - 60, ink, 1);
      if (it.sub) text(plain(it.sub), x + 30, ch - 50, 28, F.medium, soft, 1, "left", cw - 60);
    });
    c.restore();
    const L = lay(mainOf(l), 60, F.black, W - 2 * M, 2);
    drawLaid(L, M, 110, W - 2 * M, ink, rise(s, 0) * (1 - drop));
  }

  /** drone-dive-landing: the dashboard lies flat far below; the camera dives, levels out and lands on the hero card */
  function droneDive(l: Line, s: number) {
    const k = clamp((s - 0.2) / (1.4 * tempo));
    const e = k < 0.6 ? (k / 0.6) ** 2 * 0.8 : 0.8 + 0.2 * (1 - (1 - (k - 0.6) / 0.4) ** 4);
    const flat = 0.25 + 0.75 * e;
    const z = 0.35 + 0.7 * e;
    const pw = W - 80, ph = H - 300;
    c.save();
    c.translate(W / 2, H * 0.5);
    c.scale(z, z * flat);
    c.rotate((1 - e) * 0.35);
    c.translate(-W / 2, -H / 2);
    mockPage(40, 150, pw, ph, l, 1, e > 0.85 ? 0 : -1);
    c.restore();
    if (e > 0.9 && l.sub) text(l.sub, W / 2, H * 0.92, 36, F.medium, soft, clamp((e - 0.9) / 0.1), "center", W - 2 * M);
  }

  /** bullet-time-freeze-orbit: bars growing on a panel freeze mid-burst while the camera swings around them */
  function bulletTime(l: Line, s: number) {
    const items = itemsOf(l, 7);
    const vals = items.map((x, i) => numberOf(x.number || "") || 3 + i * 1.5);
    const max = Math.max(...vals);
    const freeze = 0.9 * tempo;
    const t = Math.min(s, freeze) + Math.max(0, s - freeze - 1.4) ;
    const orbit = s > freeze ? Math.sin(clamp((s - freeze) / 1.4) * Math.PI) * 0.5 : 0;
    const pw = W - 2 * M, ph = 560, cx = W / 2, cy = H * 0.52;
    c.save();
    c.translate(cx, cy);
    c.transform(Math.cos(orbit), Math.sin(orbit) * 0.15, -Math.sin(orbit) * 0.3, 1, 0, 0);
    c.scale(1 - 0.08 * Math.abs(orbit), 1);
    c.fillStyle = dark ? "rgba(255,255,255,.06)" : "rgba(0,0,0,.05)";
    c.beginPath();
    c.roundRect(-pw / 2, -ph / 2, pw, ph, 26);
    c.fill();
    const bw = (pw - 80) / items.length;
    items.forEach((it, i) => {
      const g = ease(clamp((t - 0.1 - i * 0.07) / 0.6));
      const h = (vals[i] / max) * (ph - 160) * g;
      const x = -pw / 2 + 40 + i * bw, y = ph / 2 - 60;
      c.fillStyle = i === items.length - 1 ? accent : mix(accent, bg, 0.4);
      c.fillRect(x + 6, y - h, bw - 12, h);
      // particles spraying from the top, frozen in mid-air
      for (let p = 0; p < 6; p++) {
        const pt = clamp((t - 0.2 - i * 0.07 - p * 0.05) / 0.8);
        if (pt <= 0) continue;
        c.fillStyle = rgba(accent, 0.8 * (1 - pt));
        c.beginPath();
        c.arc(x + bw / 2 + (rnd(i * 9 + p, 181) - 0.5) * 50, y - h - pt * 140, 4, 0, Math.PI * 2);
        c.fill();
      }
      text(plain(it.label), x + bw / 2, y + 36, 20, F.mono, soft, 1, "center", bw);
    });
    c.restore();
    if (s > freeze && s < freeze + 1.4) {
      text("❚❚ frozen", W - M, 150, 24, F.mono, accentInk, 1, "right", 300);
    }
    const L = lay(mainOf(l), 64, F.black, W - 2 * M, 2);
    drawLaid(L, M, 110, W - 2 * M, ink, rise(s, 0));
  }

  /** oscilloscope-stream: a live trace scrolls left from a fixed write head, spikes once, then brakes to a stop */
  function oscilloscope(l: Line, s: number) {
    const stopAt = 2.0 * tempo;
    const tt = s < stopAt ? s : stopAt + (1 - Math.exp(-(s - stopAt) * 4)) / 4;
    const spike = 1.1 * tempo;
    const x0 = M, x1 = W - M, cy = H * 0.52, amp = 110;
    c.strokeStyle = rgba(accent, 0.12);
    c.lineWidth = 1;
    for (let gx = x0; gx <= x1; gx += 40) {
      c.beginPath();
      c.moveTo(gx, cy - 260);
      c.lineTo(gx, cy + 260);
      c.stroke();
    }
    for (let gy = -6; gy <= 6; gy++) {
      c.beginPath();
      c.moveTo(x0, cy + gy * 40);
      c.lineTo(x1, cy + gy * 40);
      c.stroke();
    }
    const sig = (t: number) => Math.sin(t * 7) * 0.5 + Math.sin(t * 13.3) * 0.25 + (Math.abs(t - spike) < 0.15 ? 2.2 * Math.sin(((t - spike + 0.15) / 0.3) * Math.PI) : 0);
    c.save();
    c.strokeStyle = accent;
    c.shadowColor = accent;
    c.shadowBlur = 12;
    c.lineWidth = 3;
    c.beginPath();
    for (let x = x0; x <= x1; x += 3) {
      const t = tt - (x1 - x) / 260;
      if (t < 0) continue;
      const y = cy - sig(t) * amp;
      if (x === x0 || t - 3 / 260 < 0) c.moveTo(x, y);
      else c.lineTo(x, y);
    }
    c.stroke();
    c.restore();
    c.fillStyle = "#ffffff";
    c.beginPath();
    c.arc(x1, cy - sig(tt) * amp, 7, 0, Math.PI * 2);
    c.fill();
    const hot = Math.abs(tt - spike) < 0.3;
    const reading = plain(l.number || "");
    if (reading) text(hot ? reading : reading.replace(/[\d.]+/, (m) => String(Math.round(parseFloat(m) * (0.4 + 0.1 * Math.sin(tt * 5)) ))), W - M, cy - 300, hot ? 80 : 56, F.black, hot ? accentInk : soft, 1, "right", W);
    const L = lay(mainOf(l), 64, F.black, W - 2 * M, 2);
    drawLaid(L, M, 110, W - 2 * M, ink, rise(s, 0));
    if (l.label) text(plain(l.label), M, cy + 330, 32, F.medium, soft, rise(s, 0.2), "left", W - 2 * M);
  }

  /** unit-dot-swarm-regroup: hundreds of dots scatter, cluster into groups, line up as bars, then form the number */
  function dotSwarm(l: Line, s: number) {
    const items = itemsOf(l, 3);
    const big = plain(l.number || "100");
    const N = 180;
    const p1 = ease(clamp((s - 0.4) / 0.5)), p2 = ease(clamp((s - 1.1) / 0.5)), p3 = ease(clamp((s - 1.8) / 0.6));
    // where each dot lands in the final number: sample points inside the digits
    const size = Math.min(220, fit(big, F.black, 220, W - 2 * M));
    if (!maskBuf || maskBuf.width !== 360) maskBuf = new OffscreenCanvas(360, 640);
    const m = maskBuf.getContext("2d")!;
    m.setTransform(1, 0, 0, 1, 0, 0);
    m.clearRect(0, 0, 360, 640);
    m.font = font(F.black, size / 2);
    m.textAlign = "center";
    m.fillStyle = "#000";
    m.fillText(big, 180, 320 + size * 0.18);
    const data = m.getImageData(0, 0, 360, 640).data;
    const spots: [number, number][] = [];
    for (let y = 0; y < 640; y += 5) for (let x = 0; x < 360; x += 5) if (data[(y * 360 + x) * 4 + 3] > 128) spots.push([x * 2, y * 2]);
    const groups = Math.max(1, items.length);
    for (let i = 0; i < N; i++) {
      const g = i % groups;
      const sx = rnd(i, 191) * W, sy = 200 + rnd(i, 192) * (H - 400);
      const cx = W * ((g + 0.5) / groups), cyc = H * 0.5;
      const ang = rnd(i, 193) * Math.PI * 2, rr = Math.sqrt(rnd(i, 194)) * 90;
      const kx = cx + Math.cos(ang) * rr, ky = cyc + Math.sin(ang) * rr;
      const per = Math.floor(i / groups), colW = (W - 2 * M) / groups;
      const bx = M + g * colW + 30 + (per % 8) * 14, by = H * 0.72 - Math.floor(per / 8) * 14;
      const sp = spots.length ? spots[(i * 7) % spots.length] : [W / 2, H / 2];
      let x = sx + (kx - sx) * p1, y = sy + (ky - sy) * p1;
      x += (bx - x) * p2;
      y += (by - y) * p2;
      x += (sp[0] - x) * p3;
      y += (sp[1] - y) * p3;
      c.fillStyle = g === groups - 1 ? accent : mix(accent, ink, 0.4 + 0.2 * g);
      c.beginPath();
      c.arc(x, y, 5, 0, Math.PI * 2);
      c.fill();
    }
    if (p2 > 0.5 && p3 < 0.5)
      items.forEach((it, g) => text(plain(it.label), M + g * ((W - 2 * M) / groups) + 80, H * 0.72 + 50, 24, F.bold, soft, 1 - p3 * 2, "center", 200));
    const L = lay(mainOf(l), 60, F.black, W - 2 * M, 2);
    drawLaid(L, M, 110, W - 2 * M, ink, rise(s, 0));
    if (p3 > 0.8 && l.label) text(plain(l.label), W / 2, H * 0.86, 34, F.medium, soft, clamp((p3 - 0.8) / 0.2), "center", W - 2 * M);
  }

  /** tape-scroll-fixed-pointer: a long scale slides past a pointer that never moves; the distance travelled is the value */
  function tapePointer(l: Line, s: number) {
    const target = numberOf(l.number || "50");
    const k = clamp((s - 0.3) / (1.5 * tempo));
    const e = k < 0.8 ? (k / 0.8) * 1.04 : 1.04 - 0.04 * ease((k - 0.8) / 0.2);
    const v = target * e;
    const cy = H * 0.5, px = W * 0.4, unit = 14;
    for (let y = -40; y < H + 40; y += 2) {
      const val = v + (cy - y) / unit;
      if (Math.abs(val - Math.round(val)) > 0.04) continue;
      const iv = Math.round(val);
      if (iv < 0) continue;
      const fade = 1 - Math.min(1, Math.abs(y - cy) / (H * 0.5));
      const major = iv % 10 === 0;
      c.fillStyle = rgba(ink, (major ? 0.7 : 0.3) * fade);
      c.fillRect(px - (major ? 60 : 30), y, major ? 60 : 30, major ? 3 : 1.5);
      if (major) text(String(iv), px - 80, y + 10, 26, F.mono, rgba(ink, 0.7 * fade), 1, "right", 160);
    }
    c.fillStyle = accent;
    c.beginPath();
    c.moveTo(px + 10, cy);
    c.lineTo(px + 50, cy - 22);
    c.lineTo(px + 50, cy + 22);
    c.closePath();
    c.fill();
    const shown = plain(l.number || "").replace(/[\d.,]+/, String(Math.round(v)));
    text(shown, px + 70, cy + 24, Math.min(72, fit(shown, F.black, 72, W - px - 90)), F.black, accentInk, 1, "left", W - px - 80);
    const L = lay(mainOf(l), 60, F.black, W - 2 * M, 2);
    c.fillStyle = rgba(bg, 0.85);
    c.fillRect(0, 80, W, L.height + 80);
    drawLaid(L, M, 110, W - 2 * M, ink, rise(s, 0));
    if (l.label) text(plain(l.label), px + 70, cy + 70, 28, F.medium, soft, rise(s, 0.2), "left", W - px - 80);
  }

  /** anime-impact: the camera slams onto a card and for three frames the picture inverts with speed lines and colour fringing */
  function animeImpact(l: Line, s: number) {
    const items = itemsOf(l, 4);
    const target = Math.min(items.length - 1, 1);
    const hit = 0.9 * tempo;
    const k = ease(clamp((s - 0.4) / (hit - 0.4)));
    const cw = (W - 2 * M - 24) / 2, ch = 260, top = 360;
    const tx = M + (target % 2) * (cw + 24) + cw / 2, ty = top + Math.floor(target / 2) * (ch + 24) + ch / 2;
    const after = s - hit;
    const shake = after > 0 ? 6 * Math.exp(-after / 0.06) * Math.sin(after * 120) : 0;
    const z = 1 + 0.9 * k;
    const draw = () => {
      c.save();
      c.translate(W / 2 + shake, H / 2);
      c.scale(z, z);
      c.translate(-(W / 2 + (tx - W / 2) * k), -(H / 2 + (ty - H / 2) * k));
      const L = lay(mainOf(l), 64, F.black, W - 2 * M, 2);
      drawLaid(L, M, 150, W - 2 * M, ink, 1);
      items.forEach((it, i) => {
        const x = M + (i % 2) * (cw + 24), y = top + Math.floor(i / 2) * (ch + 24);
        card(x, y, cw, ch, 22, 1);
        if (i === target) {
          c.strokeStyle = accent;
          c.lineWidth = 3;
          c.beginPath();
          c.roundRect(x, y, cw, ch, 22);
          c.stroke();
        }
        tile(x + 20, y + 20, 60, it.icon, 1);
        text(plain(it.number || ""), x + cw - 20, y + 66, 44, F.black, i === target ? accentInk : soft, 1, "right", cw - 100);
        text(plain(it.label), x + 20, y + ch - 30, 32, F.black, ink, 1, "left", cw - 40);
      });
      c.restore();
    };
    draw();
    if (after > 0 && after < 0.1) {
      c.save();
      c.globalCompositeOperation = "difference";
      c.fillStyle = "#ffffff";
      c.fillRect(0, 0, W, H);
      c.restore();
      c.strokeStyle = "rgba(0,0,0,.85)";
      for (let i = 0; i < 60; i++) {
        const a = rnd(i, 201) * Math.PI * 2, r0 = 160 + rnd(i, 202) * 120;
        c.lineWidth = 1 + rnd(i, 203) * 4;
        c.beginPath();
        c.moveTo(W / 2 + Math.cos(a) * r0, H / 2 + Math.sin(a) * r0);
        c.lineTo(W / 2 + Math.cos(a) * 1200, H / 2 + Math.sin(a) * 1200);
        c.stroke();
      }
      c.fillStyle = "rgba(255,0,80,.18)";
      c.fillRect(-8, 0, W, H);
      c.fillStyle = "rgba(0,220,255,.18)";
      c.fillRect(8, 0, W, H);
    }
  }

  /** impact-burst-kit: a card slams into an empty slot; the shockwave visibly shoves the neighbouring cards aside */
  function impactBurst(l: Line, s: number) {
    const items = itemsOf(l, 3);
    const n = items.length;
    const hero = Math.floor(n / 2);
    const hit = 0.7;
    const cw = 200, ch = 280, gap = 24, total = n * cw + (n - 1) * gap, x0 = (W - total) / 2, y = H * 0.48;
    const after = s - hit;
    const shake = after > 0 ? 10 * Math.exp(-after / 0.07) * Math.sin(after * 90) : 0;
    c.save();
    c.translate(shake * 0.3, shake);
    items.forEach((it, i) => {
      const x = x0 + i * (cw + gap);
      if (i === hero) {
        c.setLineDash([8, 8]);
        c.strokeStyle = rgba(ink, 0.3);
        c.lineWidth = 2;
        c.beginPath();
        c.roundRect(x, y, cw, ch, 20);
        c.stroke();
        c.setLineDash([]);
        const k = clamp((s - 0.25) / (hit - 0.25));
        const sc = after > 0 ? 1 + 0.06 * Math.exp(-after / 0.1) * Math.cos(after * 30) : 2.4 - 1.4 * k * k;
        c.save();
        c.translate(x + cw / 2, y + ch / 2);
        c.scale(sc, sc);
        c.globalAlpha = clamp(k * 3);
        c.fillStyle = accent;
        c.shadowColor = "rgba(0,0,0,.4)";
        c.shadowBlur = 30;
        c.beginPath();
        c.roundRect(-cw / 2, -ch / 2, cw, ch, 20);
        c.fill();
        c.restore();
        if (after > 0) {
          icon(it.icon, x + cw / 2 - 40, y + 50, 80, onAccent);
          text(plain(it.label), x + cw / 2, y + ch - 40, 30, F.black, onAccent, 1, "center", cw - 20);
        }
        return;
      }
      const dir = i < hero ? -1 : 1;
      const push = after > 0.05 ? 40 * Math.exp(-(after - 0.05) / 0.15) * Math.cos((after - 0.05) * 20) : 0;
      card(x + dir * push, y, cw, ch, 20, rise(s, 0.05 * i));
      icon(it.icon, x + dir * push + cw / 2 - 30, y + 50, 60, accent);
      text(plain(it.label), x + dir * push + cw / 2, y + ch - 40, 26, F.bold, ink, rise(s, 0.05 * i), "center", cw - 20);
    });
    if (after > 0 && after < 0.6) {
      const r = easeOut3(clamp(after / 0.45)) * 420;
      c.strokeStyle = rgba(accent, 1 - clamp(after / 0.6));
      c.lineWidth = 6;
      c.beginPath();
      c.arc(W / 2, y + ch / 2, r, 0, Math.PI * 2);
      c.stroke();
      for (let i = 0; i < 14; i++) {
        const a = rnd(i, 211) * Math.PI * 2, d = easeOut3(clamp(after / 0.5)) * (200 + rnd(i, 212) * 200);
        c.fillStyle = rgba(i % 2 ? accent : ink, 1 - clamp(after / 0.5));
        c.fillRect(W / 2 + Math.cos(a) * d, y + ch / 2 + Math.sin(a) * d, 8, 8);
      }
    }
    c.restore();
    const L = lay(mainOf(l), 70, F.black, W - 2 * M, 2, "center");
    drawLaid(L, M, 140, W - 2 * M, ink, rise(s, 0));
    if (l.sub) text(l.sub, W / 2, H * 0.85, 36, F.medium, soft, rise(s - 1.1, 0), "center", W - 2 * M);
  }

  /** kanada-perspective-snap: a card whips in from the side in wild fish-eye perspective and snaps flat in the centre */
  function kanadaSnap(l: Line, s: number) {
    const k = clamp((s - 0.15) / 0.55);
    const e = 1 - (1 - k) ** 4;
    const snap = k >= 1 ? Math.exp(-(s - 0.7) / 0.08) * Math.cos((s - 0.7) * 40) : 0;
    const persp = (1 - e) * 0.9 + snap * 0.12;
    const cw = W - 2 * M - 20, ch = 640, cx = W / 2 - (1 - e) * 600, cy = H * 0.5;
    c.save();
    c.translate(cx, cy);
    c.rotate((1 - e) * -0.5);
    c.transform(1 - persp * 0.5, persp * 0.35, 0, 1 + persp * 0.3, 0, 0);
    c.fillStyle = panelFill;
    c.shadowColor = "rgba(0,0,0,.5)";
    c.shadowBlur = 60;
    c.beginPath();
    c.roundRect(-cw / 2, -ch / 2, cw, ch, 30);
    c.fill();
    c.shadowColor = "transparent";
    const g = c.createLinearGradient(-cw / 2, -ch / 2, cw / 2, ch / 2);
    g.addColorStop(0, rgba(accent, 0.35));
    g.addColorStop(1, rgba(accent2, 0.15));
    c.fillStyle = g;
    c.beginPath();
    c.roundRect(-cw / 2 + 24, -ch / 2 + 24, cw - 48, 260, 20);
    c.fill();
    if (l.kicker) text(plain(l.kicker).toUpperCase(), -cw / 2 + 48, -ch / 2 + 80, 24, F.mono, accentInk, 1, "left", cw - 96);
    const L = lay(mainOf(l), 64, F.black, cw - 80, 3);
    drawLaid(L, -cw / 2 + 40, -ch / 2 + 320, cw - 80, ink, 1);
    if (l.sub) text(l.sub, -cw / 2 + 40, ch / 2 - 50, 32, F.medium, soft, 1, "left", cw - 80);
    c.restore();
    if (k < 1) {
      for (let i = 0; i < 12; i++) {
        c.strokeStyle = rgba(ink, 0.15 * (1 - e));
        c.lineWidth = 2;
        const y = 200 + rnd(i, 221) * (H - 400);
        c.beginPath();
        c.moveTo(cx - 400, y);
        c.lineTo(cx - 900, y);
        c.stroke();
      }
    }
  }

  /** glow-wake-sleep-panel: a light sweeps left to right over a tilted panel, waking each part as it passes */
  function glowWake(l: Line, s: number) {
    const sweep = clamp((s - 0.2) / (1.8 * tempo));
    const lx = -100 + sweep * (W + 300);
    c.save();
    c.translate(W / 2, H * 0.52);
    c.transform(1, -0.12, 0.18, 1, 0, 0);
    c.translate(-W / 2, -H * 0.52);
    const pw = W - 100, ph = H * 0.6, px = 50, py = H * 0.22;
    c.fillStyle = mix(bg, "#000000", 0.3);
    c.beginPath();
    c.roundRect(px, py, pw, ph, 24);
    c.fill();
    const items = itemsOf(l, 5);
    const lit = (x: number) => clamp(1 - Math.abs(x - lx) / 260) + (x < lx ? 0.18 : 0);
    const L = lay(mainOf(l), 56, F.black, pw - 60, 2);
    drawLaid(L, px + 30, py + 40, pw - 60, rgba(ink, 0.2 + 0.8 * lit(px + pw / 3)), 1);
    items.forEach((it, i) => {
      const y = py + 80 + L.height + i * 90, x = px + 30;
      const a = lit(x + 200);
      c.fillStyle = rgba(ink, 0.05 + 0.08 * a);
      c.beginPath();
      c.roundRect(x, y, pw - 60, 72, 14);
      c.fill();
      icon(it.icon, x + 18, y + 18, 36, rgba(accent, 0.2 + 0.8 * a));
      text(plain(it.label), x + 70, y + 46, 28, F.bold, rgba(ink, 0.2 + 0.8 * a), 1, "left", pw - 160);
    });
    // a glowing line along the top edge, lit where the light is
    const g = c.createLinearGradient(lx - 220, 0, lx + 220, 0);
    g.addColorStop(0, rgba(accent, 0));
    g.addColorStop(0.5, rgba(mix(accent, "#b28dff", 0.5), 1));
    g.addColorStop(1, rgba(accent, 0));
    c.strokeStyle = g;
    c.lineWidth = 4;
    c.shadowColor = accent;
    c.shadowBlur = 20;
    c.beginPath();
    c.roundRect(px, py, pw, ph, 24);
    c.stroke();
    c.restore();
    const spot = c.createRadialGradient(lx, H * 0.45, 20, lx, H * 0.45, 380);
    spot.addColorStop(0, "rgba(255,255,255,.1)");
    spot.addColorStop(1, "rgba(255,255,255,0)");
    c.fillStyle = spot;
    c.fillRect(0, 0, W, H);
  }

  /** slide-spotlight-pan: a page slides steadily left while a spotlight moves right across it, lighting what it touches */
  function slideSpotlight(l: Line, s: number) {
    const pan = s * 60;
    const lx = 80 + clamp(s / (2.4 * tempo)) * (W - 160);
    c.save();
    c.translate(-pan + 60, 0);
    mockPage(20, 160, W + 120, H - 320, l, 1, -1);
    c.restore();
    const dark2 = c.createRadialGradient(lx, H * 0.42, 60, lx, H * 0.42, 420);
    dark2.addColorStop(0, "rgba(0,0,0,0)");
    dark2.addColorStop(1, "rgba(0,0,0,.82)");
    c.fillStyle = dark2;
    c.fillRect(0, 0, W, H);
    const g = c.createLinearGradient(lx - 200, 0, lx + 200, 0);
    g.addColorStop(0, "rgba(178,141,255,0)");
    g.addColorStop(0.5, "rgba(178,141,255,.9)");
    g.addColorStop(1, "rgba(178,141,255,0)");
    c.save();
    c.shadowColor = "#b28dff";
    c.shadowBlur = 18;
    c.fillStyle = g;
    c.fillRect(0, 158, W, 4);
    c.restore();
  }

  /** palette-theme-ripple: a command is typed in a palette, and the gallery behind turns dark in a ripple from the centre */
  function paletteRipple(l: Line, s: number) {
    const items = itemsOf(l, 6);
    const cmd = plain(l.label || "Switch to dark");
    const per = 0.05 * tempo;
    const typed = Math.max(0, Math.min(cmd.length, Math.floor((s - 0.4) / per)));
    const go = 0.4 + cmd.length * per + 0.3;
    const rip = clamp((s - go) / 0.7);
    const R = ease(rip) * Math.hypot(W, H);
    const cx = W / 2, cy = H * 0.55;
    const grid = (night: boolean) => {
      c.fillStyle = night ? "#111216" : "#f4f2ed";
      c.fillRect(0, 0, W, H);
      const cw = (W - 2 * M - 20) / 2;
      items.forEach((it, i) => {
        const x = M + (i % 2) * (cw + 20), y = 330 + Math.floor(i / 2) * 250;
        c.fillStyle = night ? "#1d1f25" : "#ffffff";
        c.beginPath();
        c.roundRect(x, y, cw, 230, 20);
        c.fill();
        c.fillStyle = rgba(i % 2 ? accent : accent2, night ? 0.5 : 0.35);
        c.beginPath();
        c.roundRect(x + 14, y + 14, cw - 28, 140, 14);
        c.fill();
        text(plain(it.label), x + 18, y + 196, 26, F.bold, night ? "#eeeef0" : "#17181b", 1, "left", cw - 36);
      });
      const L = lay(mainOf(l), 60, F.black, W - 2 * M, 2);
      drawLaid(L, M, 120, W - 2 * M, night ? "#eeeef0" : "#17181b", 1);
    };
    grid(false);
    if (rip > 0) {
      c.save();
      c.beginPath();
      c.arc(cx, cy, R, 0, Math.PI * 2);
      c.clip();
      grid(true);
      c.restore();
    }
    if (s < go + 0.2) {
      const pa = rise(s - 0.2, 0) * (1 - clamp((s - go) / 0.2));
      c.save();
      c.globalAlpha = pa;
      c.fillStyle = "#ffffff";
      c.shadowColor = "rgba(0,0,0,.4)";
      c.shadowBlur = 50;
      c.beginPath();
      c.roundRect(M - 10, cy - 60, W - 2 * M + 20, 120, 24);
      c.fill();
      c.restore();
      icon("search", M + 20, cy - 18, 36, "#666");
      text(cmd.slice(0, typed), M + 70, cy + 12, 34, F.medium, "#17181b", pa, "left", W - 2 * M - 100);
    }
  }

  /* ---------- video-shotcraft ports, batch 11: hidden cuts, blueprints and quiet beats ---------- */

  /** invisible-cut: something blurry sweeps right past the lens and, hidden behind it, the scene swaps */
  function invisibleCut(l: Line, s: number) {
    const sw = clamp((s - 0.7) / 0.45);
    const fx = W * 1.6 - sw * W * 2.2;
    const swapped = fx < W * 0.5;
    const L = lay(swapped ? mainOf(l) : plain(l.kicker || l.label || "Before"), swapped ? 92 : 80, F.black, W - 2 * M, 4, "center");
    if (swapped) {
      c.fillStyle = mix(bg, accent, 0.15);
      c.fillRect(0, 0, W, H);
    }
    drawLaid(L, M, H * 0.45 - L.height / 2, W - 2 * M, swapped ? ink : rgba(ink, 0.75), 1);
    if (swapped && l.sub) text(l.sub, W / 2, H * 0.45 + L.height / 2 + 60, 36, F.medium, soft, rise(s - 1.1, 0), "center", W - 2 * M);
    if (sw > 0 && sw < 1) {
      c.save();
      c.filter = "blur(30px)";
      c.fillStyle = mix(accent, "#000000", 0.4);
      c.beginPath();
      c.ellipse(fx, H / 2, W * 0.75, H * 0.9, 0.2, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }
  }

  /** wireframe-draw-on: the screen is drawn first as blueprint lines, then a glowing line sweeps across and makes it real */
  function wireframeDraw(l: Line, s: number) {
    const items = itemsOf(l, 4);
    const draw = clamp((s - 0.1) / 0.9);
    const sweep = clamp((s - 1.1) / (0.7 * tempo));
    const sx = sweep * (W + 40) - 20;
    const boxes: [number, number, number, number][] = [[M, 150, W - 2 * M, 150]];
    items.forEach((_, i) => boxes.push([M + (i % 2) * ((W - 2 * M) / 2 + 8), 330 + Math.floor(i / 2) * 260, (W - 2 * M) / 2 - 8, 240]));
    boxes.push([M, 330 + Math.ceil(items.length / 2) * 260, W - 2 * M, 90]);
    c.fillStyle = rgba("#7aa2ff", 0.08);
    for (let y = 20; y < H; y += 30) for (let x = 15; x < W; x += 30) c.fillRect(x, y, 2, 2);
    // the real screen, revealed left of the sweep line
    c.save();
    c.beginPath();
    c.rect(0, 0, Math.max(0, sx), H);
    c.clip();
    boxes.forEach(([x, y, w, h], i) => {
      if (i === 0) {
        const L = lay(mainOf(l), 56, F.black, w - 20, 2);
        drawLaid(L, x + 10, y + 30, w - 20, ink, 1);
      } else if (i === boxes.length - 1) {
        c.fillStyle = accent;
        c.beginPath();
        c.roundRect(x, y, w, h, 20);
        c.fill();
        text(plain(l.sub || "Get started"), x + w / 2, y + h / 2 + 12, 32, F.black, onAccent, 1, "center", w);
      } else {
        const it = items[i - 1];
        card(x, y, w, h, 20, 1);
        tile(x + 18, y + 18, 56, it.icon, 1);
        text(plain(it.label), x + 18, y + h - 50, 30, F.black, ink, 1, "left", w - 36);
        if (it.sub || it.number) text(plain(it.sub || it.number), x + 18, y + h - 18, 22, F.medium, soft, 1, "left", w - 36);
      }
    });
    c.restore();
    // the blueprint, right of the sweep line
    c.save();
    c.beginPath();
    c.rect(Math.max(0, sx), 0, W, H);
    c.clip();
    c.strokeStyle = "rgba(122,162,255,.75)";
    c.lineWidth = 1.5;
    boxes.forEach(([x, y, w, h], i) => {
      const k = clamp(draw * (boxes.length + 1) - i);
      if (k <= 0) return;
      const per = 2 * (w + h);
      c.setLineDash([per * k, per]);
      c.beginPath();
      c.roundRect(x, y, w, h, 20);
      c.stroke();
      c.setLineDash([]);
      if (k > 0.6 && i > 0 && i < boxes.length - 1) {
        c.strokeRect(x + 18, y + 18, 56, 56);
        c.beginPath();
        c.moveTo(x + 18, y + h - 60);
        c.lineTo(x + w * 0.7, y + h - 60);
        c.stroke();
      }
    });
    c.restore();
    if (sweep > 0 && sweep < 1) {
      c.save();
      c.fillStyle = "#ffffff";
      c.shadowColor = accent;
      c.shadowBlur = 24;
      c.fillRect(sx - 1.5, 0, 3, H);
      c.restore();
      const g = c.createLinearGradient(sx - 120, 0, sx, 0);
      g.addColorStop(0, rgba(accent, 0));
      g.addColorStop(1, rgba(accent, 0.18));
      c.fillStyle = g;
      c.fillRect(sx - 120, 0, 120, H);
    }
  }

  /** graze-face-tour: the camera skims low across the page surface; words float above it and settle onto it as it passes */
  function grazeTour(l: Line, s: number) {
    const items = itemsOf(l, 4);
    const pan = ease(clamp((s - 0.2) / (1.8 * tempo)));
    c.save();
    c.translate(W / 2, H * 0.55);
    c.transform(1, 0, -0.55, 0.55, 0, 0);
    c.translate(-W / 2 - pan * 200, -H * 0.55 + 200 - pan * 600);
    c.fillStyle = panelFill;
    c.beginPath();
    c.roundRect(20, 60, W + 300, H + 600, 26);
    c.fill();
    items.forEach((it, i) => {
      const y = 200 + i * 260;
      const land = ease(clamp((s - 0.4 - i * 0.35 * tempo) / 0.5));
      const lift = (1 - land) * 80;
      c.fillStyle = `rgba(0,0,0,${0.25 * (1 - land) + 0.05})`;
      c.filter = `blur(${2 + 10 * (1 - land)}px)`;
      c.fillRect(70, y - 30, 420, 60);
      c.filter = "none";
      c.save();
      c.translate(0, -lift);
      icon(it.icon, 70, y - 36, 56, accent);
      text(plain(it.label), 150, y + 12, 52, F.black, ink, 0.4 + 0.6 * land, "left", 600);
      c.restore();
      c.fillStyle = rgba(ink, 0.08);
      c.fillRect(70, y + 70, 600, 2);
    });
    c.restore();
    const L = lay(mainOf(l), 60, F.black, W - 2 * M, 2);
    c.fillStyle = rgba(bg, 0.85);
    c.fillRect(0, 70, W, L.height + 90);
    drawLaid(L, M, 100, W - 2 * M, ink, rise(s, 0));
  }

  /** steep-tilt-glide: a page held at a steep angle slides sideways through 3D while the camera stays put */
  function steepGlide(l: Line, s: number) {
    const slide = s * 90 - 120;
    c.save();
    c.translate(W / 2, H * 0.55);
    c.transform(0.62, -0.32, 0, 1, 0, 0);
    c.translate(-W / 2 - slide, -H * 0.55);
    mockPage(-200, 220, W + 500, H - 380, l, 1, -1);
    c.restore();
    const fade = c.createLinearGradient(0, 0, W, 0);
    fade.addColorStop(0, rgba(bg, 0.9));
    fade.addColorStop(0.25, rgba(bg, 0));
    fade.addColorStop(0.8, rgba(bg, 0));
    fade.addColorStop(1, rgba(bg, 0.9));
    c.fillStyle = fade;
    c.fillRect(0, 0, W, H);
    if (l.sub) text(l.sub, W / 2, H * 0.92, 36, F.medium, soft, rise(s, 0.3), "center", W - 2 * M);
  }

  /** sakuga-timing-shift: drawn like an animator's sheet, the motion steps on threes, then snaps to smooth ones */
  function sakugaCut(l: Line, s: number) {
    c.fillStyle = dark ? "#f2eee4" : "#fbf8f0";
    c.fillRect(0, 0, W, H);
    const pen = "#1c1a17";
    c.fillStyle = "rgba(28,26,23,.15)";
    [W * 0.3, W / 2, W * 0.7].forEach((x) => {
      c.beginPath();
      c.arc(x, 60, 14, 0, Math.PI * 2);
      c.fill();
    });
    c.strokeStyle = "rgba(90,140,220,.25)";
    for (let y = 120; y < H; y += 40) {
      c.beginPath();
      c.moveTo(40, y);
      c.lineTo(W - 40, y);
      c.stroke();
    }
    const smoothAt = 1.3 * tempo;
    const step = s < smoothAt ? Math.floor(s * 8) / 8 : s;
    const ang = step * 2.4;
    const cx = W / 2, cy = H * 0.5;
    for (let g = 0; g < (s < smoothAt ? 3 : 1); g++) {
      const ga = ang - g * 0.3;
      c.globalAlpha = g === 0 ? 1 : 0.18;
      c.save();
      c.translate(cx + Math.cos(ga) * 160, cy + Math.sin(ga) * 220);
      c.rotate(ga);
      c.strokeStyle = pen;
      c.lineWidth = 5;
      c.fillStyle = g === 0 ? accent2 : "transparent";
      c.beginPath();
      c.arc(0, 0, 60, 0, Math.PI * 2);
      if (g === 0) c.fill();
      c.stroke();
      c.restore();
    }
    c.globalAlpha = 1;
    text(s < smoothAt ? "ON 3s" : "ON 1s", W - 60, 140, 28, F.mono, accent2, 1, "right", 200);
    const L = lay(mainOf(l), 72, F.black, W - 2 * M, 3);
    drawLaid(L, M, H * 0.76, W - 2 * M, pen, rise(s, 0));
  }

  /** contact-shadow-lift: cards lying flat lift off the table one at a time as their name is called, shadow spreading */
  function shadowLift(l: Line, s: number) {
    const items = itemsOf(l, 3);
    const n = items.length;
    const per = 0.6 * tempo;
    const cw = (W - 2 * M - (n - 1) * 20) / n, ch = 360, y = H * 0.48;
    c.save();
    c.translate(W / 2, y + ch / 2);
    c.transform(1, 0, 0, 0.82, 0, 0);
    c.translate(-W / 2, -(y + ch / 2));
    items.forEach((it, i) => {
      const x = M + i * (cw + 20);
      const t = s - 0.3 - i * per;
      const up = t > 0 ? ease(clamp(t / 0.3)) * (1 - ease(clamp((t - per + 0.1) / 0.3))) : 0;
      const lift = up * 46;
      c.save();
      c.filter = `blur(${4 + up * 18}px)`;
      c.fillStyle = `rgba(0,0,0,${0.35 - 0.15 * up})`;
      c.beginPath();
      c.roundRect(x + 6 + up * 10, y + 10 + up * 20, cw - 12, ch, 22);
      c.fill();
      c.restore();
      c.save();
      c.translate(x + cw / 2, y + ch / 2 - lift);
      c.scale(1 + 0.04 * up, 1 + 0.04 * up);
      c.translate(-(x + cw / 2), -(y + ch / 2));
      c.fillStyle = up > 0.3 ? mix(panelFill, accent, 0.12) : panelFill;
      c.beginPath();
      c.roundRect(x, y, cw, ch, 22);
      c.fill();
      if (up > 0.3) {
        c.strokeStyle = accent;
        c.lineWidth = 3;
        c.stroke();
      }
      icon(it.icon, x + cw / 2 - 40, y + 60, 80, up > 0.3 ? accent : soft);
      text(plain(it.label), x + cw / 2, y + ch - 50, 28, F.black, ink, 1, "center", cw - 20);
      c.restore();
    });
    c.restore();
    const L = lay(mainOf(l), 70, F.black, W - 2 * M, 2, "center");
    drawLaid(L, M, 150, W - 2 * M, ink, rise(s, 0));
    const cur = Math.min(n - 1, Math.max(0, Math.floor((s - 0.3) / per)));
    if (items[cur]?.sub && s > 0.3) text(plain(items[cur].sub), W / 2, H * 0.88, 34, F.medium, soft, 1, "center", W - 2 * M);
  }

  /** glass-pill-dictation: a frosted pill settles, warm light waits inside, then the sentence types and the light fades */
  function dictationPill(l: Line, s: number) {
    const inK = ease(clamp(s / 0.5));
    const sc = 1.25 - 0.25 * inK;
    const msg = plain(l.say && l.say.length > 3 ? l.say : mainOf(l));
    const per = Math.min(0.06, 1.6 / Math.max(1, msg.length)) * tempo;
    const typed = Math.max(0, Math.min(msg.length, Math.floor((s - 0.7) / per)));
    const done = typed / Math.max(1, msg.length);
    const pw = W - 2 * M + 20, cx = W / 2, cy = H * 0.5;
    c.font = font(F.medium, 34);
    const lines: string[] = [];
    let cur = "";
    for (const w of msg.slice(0, typed).split(" ")) {
      const t = cur ? `${cur} ${w}` : w;
      if (c.measureText(t).width > pw - 80 && cur) {
        lines.push(cur);
        cur = w;
      } else cur = t;
    }
    lines.push(cur);
    const ph = Math.max(110, 60 + lines.length * 46);
    c.save();
    c.translate(cx, cy);
    c.scale(sc, sc);
    c.globalAlpha = inK;
    c.fillStyle = dark ? "rgba(255,255,255,.09)" : "rgba(255,255,255,.7)";
    c.strokeStyle = "rgba(255,255,255,.25)";
    c.lineWidth = 1.5;
    c.beginPath();
    c.roundRect(-pw / 2, -ph / 2, pw, ph, ph / 2 > 55 ? 40 : ph / 2);
    c.fill();
    c.stroke();
    const warm = c.createLinearGradient(-pw / 2, 0, pw / 2, 0);
    warm.addColorStop(0, rgba(accent, 0));
    warm.addColorStop(1, rgba(accent, 0.35 * (1 - done)));
    c.fillStyle = warm;
    c.fill();
    c.restore();
    lines.forEach((ln, i) => text(ln, cx - pw / 2 + 40, cy - ph / 2 + 70 + i * 46, 34, F.medium, ink, inK, "left", pw - 80));
    if (typed < msg.length || Math.floor(s * 2.5) % 2 === 0) {
      c.font = font(F.medium, 34);
      const lw = c.measureText(lines[lines.length - 1]).width;
      c.fillStyle = accent;
      c.fillRect(cx - pw / 2 + 44 + lw, cy - ph / 2 + 40 + (lines.length - 1) * 46, 3, 38);
    }
    if (l.kicker) text(plain(l.kicker), cx, cy - ph / 2 - 40, 26, F.mono, soft, inK, "center", W);
  }

  /** chip-slot-handled: "Your [chip] handled": the chip rolls through words and the sentence around it makes room */
  function chipHandled(l: Line, s: number) {
    const opts = itemsOf(l, 5).map((x) => plain(x.label));
    const parts = /^(.*?)\*[^*]+\*(.*)$/.exec(mainOf(l));
    const lead = plain(parts?.[1] || l.kicker || "Your").trim();
    const tail = plain(parts?.[2] || "handled").replace(/^[\s,.:;-]+/, "").trim();
    const per = 0.55 * tempo;
    const st = Math.max(0, Math.min(opts.length - 1, (s - 0.3) / per));
    const si = Math.floor(st), fr = st - si;
    const mv = fr < 0.6 ? 0 : ease((fr - 0.6) / 0.4);
    const size = 64;
    c.font = font(F.black, size);
    const ws = opts.map((o) => c.measureText(o).width + 60);
    const chipW = ws[si] + ((ws[Math.min(opts.length - 1, si + 1)] ?? ws[si]) - ws[si]) * mv;
    const lw = c.measureText(lead).width, tw = c.measureText(tail).width;
    const gap = 20;
    const multi = lw + chipW + tw + gap * 2 > W - 2 * M;
    const cy = H * 0.46;
    if (!multi) {
      const x0 = (W - (lw + chipW + tw + gap * 2)) / 2;
      text(lead, x0, cy + size * 0.36, size, F.black, ink, rise(s, 0), "left", W);
      drawChip(x0 + lw + gap, cy, chipW, size, opts, si, mv, true);
      text(tail, x0 + lw + gap + chipW + gap, cy + size * 0.36, size, F.black, ink, rise(s, 0), "left", W);
    } else {
      text(lead, W / 2, cy - size * 1.2, size, F.black, ink, rise(s, 0), "center", W);
      drawChip(W / 2 - chipW / 2, cy, chipW, size, opts, si, mv, false);
      text(tail, W / 2, cy + size * 1.6, size, F.black, ink, rise(s, 0), "center", W);
    }
    if (l.sub) text(l.sub, W / 2, H * 0.72, 36, F.medium, soft, rise(s, 0.3), "center", W - 2 * M);
  }
  function drawChip(x: number, cy: number, w: number, size: number, opts: string[], si: number, mv: number, ghosts: boolean) {
    const h = size * 1.4;
    c.fillStyle = darkInk;
    c.beginPath();
    c.roundRect(x, cy - h / 2, w, h, h / 2);
    c.fill();
    c.save();
    c.beginPath();
    if (ghosts) c.rect(x, cy - h * 1.3, w, h * 2.6);
    else c.roundRect(x, cy - h / 2, w, h, h / 2);
    c.clip();
    for (let d = -1; d <= 2; d++) {
      const i = si + d;
      if (i < 0 || i >= opts.length) continue;
      const y = cy + (d - mv) * h * 0.9;
      const on = Math.abs(d - mv) < 0.5;
      text(opts[i], x + w / 2, y + size * 0.36, size, F.black, on ? "#ffffff" : "rgba(140,140,150,.45)", 1, "center", w + 200);
    }
    c.restore();
  }

  /** crash-impact: a hard push-in that stops dead on the key item with a short, heavy shake */
  function crashStop(l: Line, s: number) {
    const items = itemsOf(l, 6);
    const target = Math.min(items.length - 1, 2);
    const hit = 0.85 * tempo;
    const k = clamp((s - 0.35) / (hit - 0.35));
    const e = k * k * k;
    const after = s - hit;
    const shake = after > 0 && after < 0.2 ? 12 * Math.exp(-after / 0.05) * Math.sin(after * 140) : 0;
    const cw = (W - 2 * M - 20) / 2, ch = 200, top = 330;
    const tx = M + (target % 2) * (cw + 20) + cw / 2, ty = top + Math.floor(target / 2) * (ch + 20) + ch / 2;
    const z = 1 + 1.6 * e;
    c.save();
    c.translate(W / 2 + shake, H / 2 + shake * 0.5);
    c.scale(z, z);
    c.translate(-(W / 2 + (tx - W / 2) * e), -(H / 2 + (ty - H / 2) * e));
    const L = lay(mainOf(l), 60, F.black, W - 2 * M, 2);
    drawLaid(L, M, 140, W - 2 * M, ink, 1);
    items.forEach((it, i) => {
      const x = M + (i % 2) * (cw + 20), y = top + Math.floor(i / 2) * (ch + 20);
      card(x, y, cw, ch, 20, i === target || after < 0 ? 1 : 0.5);
      if (i === target && after > 0) {
        c.strokeStyle = accent;
        c.lineWidth = 2;
        c.beginPath();
        c.roundRect(x, y, cw, ch, 20);
        c.stroke();
      }
      tile(x + 18, y + 18, 52, it.icon, 1);
      text(plain(it.label), x + 18, y + ch - 50, 28, F.black, ink, 1, "left", cw - 36);
      if (it.sub || it.number) text(plain(it.sub || it.number), x + 18, y + ch - 18, 20, F.medium, soft, 1, "left", cw - 36);
    });
    c.restore();
  }

  /** vertical-ticker: columns of words roll past on a leaning 3D drum, the centre row lit */
  function wordTicker(l: Line, s: number) {
    const items = itemsOf(l, 8);
    const n = items.length;
    const rowH = 110, cy = H * 0.55;
    const L = lay(mainOf(l), 64, F.black, W - 2 * M, 2, "center");
    drawLaid(L, M, 110, W - 2 * M, ink, rise(s, 0));
    for (let col = 0; col < 2; col++) {
      const dir = col ? -1 : 1;
      const off = (s * 70 * dir) % (n * rowH);
      const cx = col ? W * 0.7 : W * 0.3;
      for (let r = -n; r < n * 2; r++) {
        const y = cy + r * rowH - off;
        const d = (y - cy) / (H * 0.42);
        if (Math.abs(d) > 1) continue;
        const it = items[((r % n) + n + col * 3) % n];
        const sc = Math.cos(d * 1.2);
        const yy = cy + Math.sin(d * 1.2) * H * 0.36;
        const on = Math.abs(y - cy) < rowH / 2;
        c.save();
        c.translate(cx, yy);
        c.scale(1, Math.max(0.1, sc));
        text(plain(it.label), 0, 14, 44, F.black, on ? accentInk : rgba(ink, 0.25 + 0.5 * sc), 1, "center", W / 2 - 20);
        c.restore();
      }
    }
    c.strokeStyle = rgba(accent, 0.5);
    c.lineWidth = 2;
    c.strokeRect(M - 10, cy - rowH / 2, W - 2 * M + 20, rowH);
  }

  function scene(l: Line, s: number) {
    switch (l.template) {
      case "statement": return statement(l, s);
      case "big_number": return bigNumber(l, s);
      case "gauge": return gauge(l, s);
      case "steps": return rows(l, s, "steps");
      case "checklist": return rows(l, s, "checklist");
      case "numbered": return rows(l, s, "numbered");
      case "rules": return rows(l, s, "rules");
      case "journey": return timeline(l, s, true);
      case "timeline": return timeline(l, s, false);
      case "calendar": return grid(l, s, "calendar");
      case "dots": return grid(l, s, "dots");
      case "tiles": return grid(l, s, "tiles");
      case "bucket": return grid(l, s, "bucket");
      case "bars": return bars(l, s);
      case "line_chart": return lineChart(l, s, false);
      case "area_chart": return lineChart(l, s, true);
      case "donut": return donut(l, s);
      case "bento": return bento(l, s);
      case "hub": return hub(l, s, "hub");
      case "radial": return hub(l, s, "radial");
      case "org": return hub(l, s, "org");
      case "kinetic": return kinetic(l, s);
      case "glow": return glowWord(l, s);
      case "frame": return frameTitle(l, s);
      case "poster": return poster(l, s);
      case "stack": return stackWords(l, s);
      case "editorial": return editorial(l, s);
      case "cta": return cta(l, s);
      case "typewriter": return typewriter(l, s);
      case "word_swap": return wordSwap(l, s);
      case "big_split": return bigSplit(l, s);
      case "word_pile": return wordPile(l, s);
      case "marquee": return marquee(l, s);
      case "highlight": return highlighter(l, s);
      case "code": return codeEditor(l, s);
      case "terminal": return terminal(l, s);
      case "diff": return codeDiff(l, s);
      case "bar_race": return barRace(l, s);
      case "waffle": return waffle(l, s);
      case "venn": return venn(l, s);
      case "flow": return flow(l, s);
      case "phone_chat": return phoneChat(l, s);
      case "notifications": return notifications(l, s);
      case "search": return search(l, s);
      case "burst": return burst(l, s);
      case "swarm": return swarm(l, s);
      case "shapes": return shapes(l, s);
      case "character": return character(l, s);
      case "character_board": return characterBoard(l, s);
      case "character_duo": return characterDuo(l, s);
      case "photo_mask": return l.image ? photoMask(l, s) : statement(l, s);
      case "photo_split": return l.image ? photoSplit(l, s) : statement(l, s);
      case "photo_strip": return l.image ? photoStrip(l, s) : statement(l, s);
      case "beat_words": return beatWords(l, s);
      case "equalizer": return equalizer(l, s);
      case "pulse_rings": return pulseRings(l, s);
      case "outline_fill": return outlineFill(l, s);
      case "gradient_sweep": return gradientSweep(l, s);
      case "glitch_cycle": return glitchCycle(l, s);
      case "word_roll": return wordRoll(l, s);
      case "text_mask": return textMask(l, s);
      case "freeze_frame": return freezeFrame(l, s);
      case "letterspace": return letterspace(l, s);
      case "orbit_ring": return orbitRing(l, s);
      case "neon_build": return neonBuild(l, s);
      case "spotlight_card": return spotlightCard(l, s);
      case "crash_zoom": return crashZoom(l, s);
      case "grain_dissolve": return grainDissolve(l, s);
      case "neon_marquee": return neonMarquee(l, s);
      case "gauge_trio": return gaugeTrio(l, s);
      case "before_after": return beforeAfter(l, s);
      case "timeline_travel": return timelineTravel(l, s);
      case "chart_burst": return chartBurst(l, s);
      case "marker_underline": return markerUnderline(l, s);
      case "blur_slide": return blurSlide(l, s);
      case "flying_words": return flyingWords(l, s);
      case "brace_expand": return braceExpand(l, s);
      case "countdown_arc": return countdownArc(l, s);
      case "pill_slot": return pillSlot(l, s);
      case "paper_title": return paperTitle(l, s);
      case "deck_deal": return deckDeal(l, s);
      case "list_press": return listPress(l, s);
      case "radial_wave": return radialWave(l, s);
      case "doc_typewriter": return docTypewriter(l, s);
      case "score_slam": return scoreSlam(l, s);
      case "scan_bracket": return scanBracket(l, s);
      case "spotlight_reveal": return spotlightReveal(l, s);
      case "riso_hit": return risoHit(l, s);
      case "reticle_lock": return reticleLock(l, s);
      case "hit_combo": return hitCombo(l, s);
      case "aurora_flip": return auroraFlip(l, s);
      case "chip_select": return chipSelect(l, s);
      case "filter_grid": return filterGrid(l, s);
      case "voice_wave": return voiceWave(l, s);
      case "theme_sweep": return themeSweep(l, s);
      case "picker_wheel": return pickerWheel(l, s);
      case "hashtag_pill": return hashtagPill(l, s);
      case "icon_field": return iconField(l, s);
      case "fracture": return fracture(l, s);
      case "lead_zoom": return leadZoom(l, s);
      case "column_converge": return columnConverge(l, s);
      case "title_demote": return titleDemote(l, s);
      case "word_relay": return wordRelay(l, s);
      case "relay_geometry": return relayGeometry(l, s);
      case "carousel_3d": return carousel3d(l, s);
      case "card_fan": return cardFan(l, s);
      case "trace_draw": return traceDraw(l, s);
      case "bento_light": return bentoLight(l, s);
      case "quad_split": return quadSplit(l, s);
      case "flash_crops": return flashCrops(l, s);
      case "comic_panels": return comicPanels(l, s);
      case "rank_iris": return rankIris(l, s);
      case "wordmark_lockup": return wordmarkLockup(l, s);
      case "strip_away": return stripAway(l, s);
      case "split_rise": return splitRise(l, s);
      case "letter_drift": return letterDrift(l, s);
      case "text_on_path": return textOnPath(l, s);
      case "letter_drop": return letterDrop(l, s);
      case "weight_pump": return weightPump(l, s);
      case "karaoke_fill": return karaokeFill(l, s);
      case "typo_retype": return typoRetype(l, s);
      case "brand_ink": return brandInk(l, s);
      case "sweep_light": return sweepLight(l, s);
      case "sheen_card": return sheenCard(l, s);
      case "attention_bounce": return attentionBounce(l, s);
      case "flyline": return flyline(l, s);
      case "glow_orbs": return glowOrbs(l, s);
      case "phone_ripple": return phoneRipple(l, s);
      case "scan_assemble": return scanAssemble(l, s);
      case "scroll_brake": return scrollBrake(l, s);
      case "diagram_build": return diagramBuild(l, s);
      case "collab_cursors": return collabCursors(l, s);
      case "segmented_thumb": return segmentedThumb(l, s);
      case "gap_dial": return gapDial(l, s);
      case "magician_card": return magicianCard(l, s);
      case "beat_list": return beatListCycle(l, s);
      case "jump_punch": return jumpPunch(l, s);
      case "versus_slam": return versusSlam(l, s);
      case "letterform_zoom": return letterformZoom(l, s);
      case "avatar_bracket": return avatarBracket(l, s);
      case "bezier_merge": return bezierMerge(l, s);
      case "cloner_echo": return clonerEcho(l, s);
      case "product_assemble": return productAssemble(l, s);
      case "group_photo": return groupPhoto(l, s);
      case "space_steps": return spaceSteps(l, s);
      case "cursor_tour": return cursorTour(l, s);
      case "parallax_layers": return parallaxLayers(l, s);
      case "tilt_reveal": return tiltReveal(l, s);
      case "exploded_view": return explodedView(l, s);
      case "pull_back": return pullBack(l, s);
      case "terminal_hop": return terminalHop(l, s);
      case "skeleton_type": return skeletonType(l, s);
      case "brand_frame": return brandFrame(l, s);
      case "scan_annotate": return scanAnnotate(l, s);
      case "panel_to_canvas": return panelToCanvas(l, s);
      case "crane_rise": return craneRise(l, s);
      case "dataviz_landscape": return datavizLandscape(l, s);
      case "icon_bloom": return iconBloom(l, s);
      case "input_morph": return inputMorph(l, s);
      case "trailer_bumper": return trailerBumper(l, s);
      case "card_tumble": return cardTumble(l, s);
      case "barn_door": return barnDoor(l, s);
      case "ink_bleed": return inkBleed(l, s);
      case "portal_wipe": return portalWipe(l, s);
      case "whip_brake": return whipBrake(l, s);
      case "light_leak": return lightLeak(l, s);
      case "doc_park": return docPark(l, s);
      case "research_stack": return researchStack(l, s);
      case "row_embed": return rowEmbed(l, s);
      case "value_bars": return valueBars(l, s);
      case "hub_map": return hubMap(l, s);
      case "neon_forerun": return neonForerun(l, s);
      case "waterfall_wall": return waterfallWall(l, s);
      case "list_drift": return listDrift(l, s);
      case "tabletop_drop": return tabletopDrop(l, s);
      case "drone_dive": return droneDive(l, s);
      case "bullet_time": return bulletTime(l, s);
      case "oscilloscope": return oscilloscope(l, s);
      case "dot_swarm": return dotSwarm(l, s);
      case "tape_pointer": return tapePointer(l, s);
      case "anime_impact": return animeImpact(l, s);
      case "impact_burst": return impactBurst(l, s);
      case "kanada_snap": return kanadaSnap(l, s);
      case "glow_wake": return glowWake(l, s);
      case "slide_spotlight": return slideSpotlight(l, s);
      case "palette_ripple": return paletteRipple(l, s);
      case "invisible_cut": return invisibleCut(l, s);
      case "wireframe_draw": return wireframeDraw(l, s);
      case "graze_tour": return grazeTour(l, s);
      case "steep_glide": return steepGlide(l, s);
      case "sakuga_cut": return sakugaCut(l, s);
      case "shadow_lift": return shadowLift(l, s);
      case "dictation_pill": return dictationPill(l, s);
      case "chip_handled": return chipHandled(l, s);
      case "crash_stop": return crashStop(l, s);
      case "word_ticker": return wordTicker(l, s);
      case "illustration": return l.image ? illustration(l, s) : statement(l, s);
      default: return quote(l, s);
    }
  }

  /* ---------- background ---------- */

  function background(t: number, li: number) {
    c.fillStyle = bg;
    c.fillRect(0, 0, W, H);
    const side = li % 2 === 0 ? 1 : -1;
    if (dark) {
      glow(W * (0.5 + 0.28 * side) + 60 * Math.sin(t * 0.35), H * 0.3 + 50 * Math.cos(t * 0.3), 560, GREEN, 0.3);
      glow(W * (0.5 - 0.3 * side) + 50 * Math.cos(t * 0.28), H * 0.74 + 40 * Math.sin(t * 0.4), 520, LIME, 0.2);
    } else {
      glow(W * 0.8 + 40 * Math.sin(t * 0.3), H * 0.2, 520, GREEN, 0.2);
      glow(W * 0.15, H * 0.82 + 40 * Math.cos(t * 0.3), 480, LIME, 0.16);
    }
    ornament(t);
    if (dark) {
      const g = c.createRadialGradient(W / 2, H * 0.48, 0, W / 2, H * 0.48, H * 0.75);
      g.addColorStop(0, "rgba(0,0,0,0)");
      g.addColorStop(1, "rgba(0,0,0,.8)");
      c.fillStyle = g;
      c.fillRect(0, 0, W, H);
    }
  }

  function ornament(t: number) {
    const col = dark ? "rgba(255,255,255,.08)" : rgba(GREEN, 0.1);
    c.save();
    c.strokeStyle = col;
    c.fillStyle = col;
    switch (v.ornament ?? 0) {
      case 1:
        c.lineWidth = 2;
        for (let i = 1; i <= 7; i++) {
          c.beginPath();
          c.arc(W * 1.05, H * 0.12, 120 * i + 20 * Math.sin(t * 0.4 + i), 0, Math.PI * 2);
          c.stroke();
        }
        break;
      case 2: {
        c.lineWidth = 2;
        const off = (t * 12) % 48;
        for (let x = -H; x < W + H; x += 48) {
          c.beginPath();
          c.moveTo(x + off, 0);
          c.lineTo(x + off + H * 0.6, H);
          c.stroke();
        }
        break;
      }
      case 3:
        c.lineWidth = 1;
        for (let x = 0; x <= W; x += 40) c.fillRect(x, 0, 1, H);
        for (let y = 0; y <= H; y += 40) c.fillRect(0, y, W, 1);
        break;
      case 4:
        for (let i = 0; i < 16; i++) {
          const x = ((i * 977) % 720), sp = 10 + ((i * 37) % 20), rr = 12 + ((i * 53) % 46);
          let y = (((i * 613) % 1280) - t * sp) % H;
          if (y < 0) y += H;
          c.fillStyle = rgba(i % 3 === 0 ? LIME : GREEN, dark ? 0.1 : 0.08);
          c.beginPath();
          c.arc(x, y, rr, 0, Math.PI * 2);
          c.fill();
        }
        break;
      case 5:
        c.translate(W * 0.75, H * 0.3);
        c.rotate((t * 4 * Math.PI) / 180);
        c.lineWidth = 3;
        c.beginPath();
        c.roundRect(-260, -260, 520, 520, 90);
        c.stroke();
        break;
      default:
        c.fillStyle = dark ? "rgba(255,255,255,.06)" : rgba(GREEN, 0.1);
        for (let y = 24; y < H; y += 32) for (let x = 24; x < W; x += 32) c.fillRect(x - 1.3, y - 1.3, 2.6, 2.6);
    }
    c.restore();
  }

  const lineAt = (t: number) => {
    for (let i = 0; i < lines.length; i++) if (t < lines[i].sceneEnd) return i;
    return lines.length - 1;
  };

  return {
    duration: total,
    draw(ctx: C, t: number) {
      c = ctx;
      SCALE = ctx.canvas.width / W;
      c.save();
      c.setTransform(SCALE, 0, 0, SCALE, 0, 0);
      c.textBaseline = "alphabetic";
      const li = lineAt(t);
      const l = lines[li];
      const local = Math.max(0, t - l.start);
      const sceneLen = Math.min(l.sceneEnd, total) - l.start;
      const exit = sceneLen - local;
      background(t, li);
      c.save();
      // camera
      // Motion rule: the frame is never still. A drift, a gentle float, or a push-in that slows as it ends
      if (v.camera === 1) c.translate(14 * Math.sin(t * 0.5), 10 * Math.cos(t * 0.4));
      else if (v.camera === 3) c.translate(8 * Math.sin(t * 0.32), 6 * Math.sin(t * 0.27 + 1));
      else {
        const pz = clamp(local / Math.max(1, sceneLen));
        const z = 1 + 0.025 * (1 - (1 - pz) * (1 - pz));
        c.translate(W / 2, H * 0.42);
        c.scale(z, z);
        c.translate(-W / 2, -H * 0.42);
      }
      // scene change
      const inn = ease(clamp(local / 0.32)), out = clamp(exit / 0.22);
      let fade = clamp(exit / 0.15) * clamp(local / 0.08 + 0.2);
      switch (v.transition ?? 0) {
        case 1: c.translate(0, (1 - inn) * H * 0.18 - (1 - out) * H * 0.14); break;
        case 2: c.translate((1 - inn) * W * 0.55 - (1 - out) * W * 0.5, 0); break;
        case 3: {
          const sc = (1.18 - 0.18 * inn) * (1 - 0.08 * (1 - out));
          c.translate(W / 2, H / 2);
          c.scale(sc, sc);
          c.translate(-W / 2, -H / 2);
          break;
        }
        case 4:
          if (inn < 1) {
            c.beginPath();
            c.arc(W / 2, H * 0.47, Math.max(1, inn * H * 0.9), 0, Math.PI * 2);
            c.clip();
          }
          fade = clamp(exit / 0.15);
          break;
        // Ported from video-shotcraft (Apache-2.0): wipe-transitions/BlindsSlice, reworked as vertical blinds opening in a wave
        case 6: {
          const n = 9, sw = W / n;
          if (local < 0.5) {
            c.beginPath();
            for (let i = 0; i < n; i++) {
              const k = ease(clamp((local - i * 0.028) / 0.2));
              if (k > 0) c.rect(i * sw + (sw * (1 - k)) / 2, 0, sw * k + 0.5, H);
            }
            c.clip();
          }
          fade = clamp(exit / 0.15);
          break;
        }
        // card-flip-reveal: the whole scene turns in on its vertical axis, with a little overshoot
        case 7: {
          const kin = local < 0.42 ? easeBack(clamp(local / 0.42)) : 1;
          const kout = exit < 0.22 ? clamp(exit / 0.22) : 1;
          const sx = Math.max(0.001, Math.min(kin, kout));
          c.translate(W / 2, 0);
          c.scale(sx, 1);
          c.translate(-W / 2, 0);
          fade = 1;
          break;
        }
        // line-carry-transition: an accent line with a pen dot draws down the screen, the scene appearing above it
        case 8:
          if (local < 0.5) {
            c.beginPath();
            c.rect(0, 0, W, ease(clamp(local / 0.45)) * (H + 20));
            c.clip();
          }
          fade = clamp(exit / 0.15);
          break;
        // page-turn-transitions (barn door): the scene shows through a gap that opens from the centre
        case 9:
          if (local < 0.5) {
            const g = (W / 2 + 20) * clamp(local / 0.45) ** 2;
            c.beginPath();
            c.rect(W / 2 - g, 0, g * 2, H);
            c.clip();
          }
          fade = clamp(exit / 0.15);
          break;
        // mosaic-reframe: tiles pop in along a diagonal
        case 10:
          if (local < 0.6) {
            const cols = 5, rows = 9, tw = W / cols, th = H / rows;
            c.beginPath();
            for (let r0 = 0; r0 < rows; r0++)
              for (let c0 = 0; c0 < cols; c0++) {
                const k = easeBack(clamp((local - (r0 + c0) * 0.025) / 0.18));
                if (k <= 0) continue;
                const w = tw * Math.min(1.02, k), h = th * Math.min(1.02, k);
                c.rect(c0 * tw + (tw - w) / 2, r0 * th + (th - h) / 2, w, h);
              }
            c.clip();
          }
          fade = clamp(exit / 0.15);
          break;
        // print-texture-transitions (ink bleed): a ragged ink blot spreads from a drop point
        case 11:
          if (local < 0.7) {
            const rad = (H * 1.25) * ease(clamp((local - 0.05) / 0.6));
            c.beginPath();
            for (let a = 0; a <= 64; a++) {
              const ang = (a / 64) * Math.PI * 2;
              const wob = 1 + 0.08 * Math.sin(ang * 5 + local * 9) + 0.05 * Math.sin(ang * 11 - local * 7);
              const x = W * 0.45 + Math.cos(ang) * rad * wob, y = H * 0.4 + Math.sin(ang) * rad * wob;
              if (a === 0) c.moveTo(x, y);
              else c.lineTo(x, y);
            }
            c.clip();
          }
          fade = clamp(exit / 0.15);
          break;
        // gradient-transition: a coloured gradient band sweeps diagonally, the scene behind it
        case 12:
          if (local < 0.55) {
            const x = -W * 0.6 + ease(clamp(local / 0.5)) * W * 2.2;
            c.beginPath();
            c.moveTo(-W, 0);
            c.lineTo(x, 0);
            c.lineTo(x - W * 0.6, H);
            c.lineTo(-W, H);
            c.clip();
          }
          fade = clamp(exit / 0.15);
          break;
        // white-flash cut: a punch in on the new scene under a flash of light
        case 13: {
          const k = clamp(local / 0.5);
          const z = 1 + 0.08 * (1 - ease(k));
          c.translate(W / 2, H / 2);
          c.scale(z, z);
          c.translate(-W / 2, -H / 2);
          fade = clamp(exit / 0.12);
          break;
        }
        // bottom-push-stack-wipe: the new scene pushes up from the bottom edge with a heavy ease-out
        case 14:
          if (local < 0.6) c.translate(0, H * (1 - easeOut3(clamp(local / 0.55))));
          fade = clamp(exit / 0.15);
          break;
      }
      c.globalAlpha = fade;
      try {
        scene(l, local);
      } catch {
        /* a bad scene shouldn't stop the video */
      }
      c.restore();
      transitionOver(local, exit, t);
      c.restore();
    },
  };
}
