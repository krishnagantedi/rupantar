"use client";

import { drawIcon } from "@/lib/web/icons";
import { fam, loadFont } from "@/lib/web/paint";
import type { FontSpec } from "@/lib/styles";

/*
  Motion-graphics AI videos in the browser, in the spirit of the Android app's KeynoteRenderer: every spoken
  line gets a scene from the layout library (statements, numbers, gauges, charts, lists, timelines, hubs,
  word-led titles, the closing call to action), timed to the voice, in the video's palette and font pairing.
  Scenes are laid out on a 720x1280 grid and drawn at 1080x1920.
*/

export const OUT_W = 1080;
export const OUT_H = 1920;
const W = 720, H = 1280, M = 60, SCALE = OUT_W / W;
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
  await Promise.all([...new Set(files)].map((x) => loadFont(x).catch(() => undefined)));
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
    if (num) st.add(size * 0.9, 20, (y) => text(countUp(num, ease(clamp(s / 0.7))), M, y + size * 0.76, size, F.black, ink, rise(s, 0), "left", W));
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
          if (it.number && it.label) text(countUp(it.number, clamp((s - start - i * step) / 0.6)), W - M - 20, ry + 72, 40, F.black, accentInk, k, "right", 160);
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
    if (num) st.add(150, 10, (y) => text(countUp(num, ease(clamp(s / 0.7))), M, y + 130, 150, F.black, ink, rise(s, 0), "left", W - 2 * M));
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
        text(countUp(num, ease(clamp((s - 0.2) / 0.9))), cx, cy + ns * 0.32, ns, F.black, ink, rise(s, 0.1), "center", rad * 1.6);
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
          if (it.number) text(countUp(it.number, clamp((s - 0.3 - i * 0.15) / 0.6)), x + 26, yy + 160, 64, F.black, i === 0 ? accentInk : ink, a, "left", (wide ? W - 2 * M : cw) - 52);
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
      text(countUp(big, ease(clamp((s - 0.15) / 0.8))), 0, size * 0.36, size, F.black, accentInk, 1, "center", W - 2 * M);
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
    text(countUp(big, ease(clamp(s / 0.9))), 0, size * 0.36, size, F.black, accentInk, rise(s, 0), "center", 600);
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
      if (!maskBuf) maskBuf = new OffscreenCanvas(OUT_W, OUT_H);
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
      tile(M + 40, top + 40, 90, it?.icon || (after ? "check" : "close"), after ? 1 : 0.5);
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
      text(countUp(big, ease(clamp((s - 0.4) / 0.9))), cx, cy + size * 0.36, size, F.black, accentInk, rise(s, 0.3), "center", W);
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
      if (v.camera === 1) c.translate(14 * Math.sin(t * 0.5), 10 * Math.cos(t * 0.4));
      else if (v.camera !== 3) {
        const z = 1 + 0.025 * clamp(local / Math.max(1, sceneLen));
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
