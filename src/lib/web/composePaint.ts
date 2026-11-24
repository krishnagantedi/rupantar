// Building-block graphics: the AI composes each moment from small elements (text, counters, icons, arrows,
// charts...) placed in a region around the speaker. This draws one moment on a 1080x1920 canvas exactly as
// the app's Composer.java does, for previews and checks. Coordinates in an element are 0-1 within its region.

import { drawIcon } from "@/lib/web/icons";

export type Region = "side" | "chest" | "head" | "frame";
export type El = {
  type: "text" | "count" | "icon" | "logo" | "arrow" | "bars" | "line" | "ring" | "underline" | "circle" | "check" | "chip" | "burst";
  x?: number; y?: number; w?: number; h?: number; x2?: number; y2?: number;
  text?: string; value?: string; name?: string; brand?: string;
  size?: "xs" | "s" | "m" | "l" | "xl" | "xxl";
  weight?: "regular" | "bold" | "heavy";
  color?: "white" | "accent" | "accent2" | "dark" | "muted";
  align?: "start" | "center" | "end";
  bg?: "none" | "disc" | "ring";
  bend?: number; dashed?: boolean; dot?: boolean;
  values?: number[]; labels?: string[]; mark?: number;
  at?: number; dur?: number;
  anim?: "pop" | "rise" | "slam" | "type" | "fade" | "wipe" | "drop";
};
export type Comp = { region: Region; elements: El[] };
export type Face = { x: number; y: number; h: number };
type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
export type Box = { x0: number; y0: number; x1: number; y1: number; flip: boolean };

export const W = 1080, H = 1920;
export const SIZES = { xs: 34, s: 44, m: 60, l: 84, xl: 120, xxl: 170 } as const;
const FONT = "Inter, system-ui, sans-serif";
const WEIGHTS = { regular: 500, bold: 700, heavy: 900 } as const;
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const ease = (x: number) => 1 - Math.pow(1 - clamp01(x), 3);
const spring = (x: number) => { x = clamp01(x); return 1 + 2.2 * Math.pow(x - 1, 3) + 1.2 * Math.pow(x - 1, 2); };

/** The regions around the face, in frame pixels. "side" is the roomier side; x=0 is the edge next to the face. */
export function regions(face: Face | null): Record<Region, Box> {
  const fx = face?.x ?? 0.5, fy = face?.y ?? 0.3, fh = face && face.h >= 0.04 ? face.h : 0.16;
  const cx = fx * W, cy = fy * H, hh = fh * H;
  const bottom = H * 0.64; // captions keep the lower third
  const chest: Box = { x0: 70, y0: Math.min(H * 0.5, cy + hh * 0.72), x1: W - 70, y1: bottom, flip: false };
  const roomR = W - 50 - (cx + hh * 0.5), roomL = cx - hh * 0.5 - 50;
  const side: Box = Math.max(roomR, roomL) < 400 ? chest
    : roomR >= roomL ? { x0: cx + hh * 0.5, y0: Math.max(90, cy - hh * 0.8), x1: W - 50, y1: Math.min(bottom, cy + hh * 1.6), flip: false }
    : { x0: 50, y0: Math.max(90, cy - hh * 0.8), x1: cx - hh * 0.5, y1: Math.min(bottom, cy + hh * 1.6), flip: true };
  const headTop = Math.max(70, cy - hh * 0.62 - 380), headBottom = cy - hh * 0.6;
  const head: Box = headBottom - headTop < 180 ? chest : { x0: Math.max(50, cx - 460), y0: headTop, x1: Math.min(W - 50, cx + 460), y1: headBottom, flip: false };
  const frame: Box = { x0: 60, y0: 90, x1: W - 60, y1: bottom, flip: false };
  return { side, chest, head, frame };
}

function rgba(hex: string, a: number) {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.split("").map((c) => c + c).join("") : h.slice(0, 6), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${clamp01(a)})`;
}

/** An icon that stands in for a brand until its official logo file is added */
export function brandIcon(b: string) {
  return ({ youtube: "play", spotify: "play", netflix: "play", instagram: "video", snapchat: "video", whatsapp: "chat", telegram: "chat", x: "chat", facebook: "users", linkedin: "users", google: "search", chatgpt: "sparkle", claude: "sparkle", gemini: "sparkle", amazon: "gift", flipkart: "gift", zomato: "food", swiggy: "food", paytm: "wallet", phonepe: "wallet", gpay: "wallet", apple: "phone", android: "phone", windows: "grid" } as Record<string, string>)[b] ?? "star";
}

export function countUp(s: string, p: number) {
  const m = /(\d[\d,]*\.?\d*)/.exec(s);
  if (!m) return s;
  const v = Number(m[1].replace(/,/g, ""));
  if (!Number.isFinite(v)) return s;
  const now = v * ease(p);
  const n = m[1].includes(".") ? now.toFixed(1) : m[1].includes(",") ? Math.round(now).toLocaleString("en-US") : String(Math.round(now));
  return s.slice(0, m.index) + n + s.slice(m.index + m[1].length);
}

/**
 * Draws a moment `s` seconds in, `left` seconds before it ends.
 * colors: accent and accent2 from the video's palette. logos: loaded brand images by name.
 */
export function drawComp(c: Ctx, comp: Comp, s: number, left: number, face: Face | null, colors: { accent: string; accent2: string }, logos: Record<string, CanvasImageSource> = {}) {
  const box = regions(face)[comp.region] ?? regions(face).chest;
  const bw = box.x1 - box.x0, bh = box.y1 - box.y0;
  const out = left < 0.28 ? Math.max(0, left / 0.28) : 1;
  const X = (x = 0.5) => (box.flip ? box.x1 - clamp01(x) * bw : box.x0 + clamp01(x) * bw);
  const Y = (y = 0.5) => box.y0 + clamp01(y) * bh;
  const col = (name: El["color"], a: number) =>
    name === "accent" ? rgba(colors.accent, a) : name === "accent2" ? rgba(colors.accent2, a) : name === "dark" ? `rgba(16,16,22,${a})` : name === "muted" ? `rgba(255,255,255,${0.72 * a})` : `rgba(255,255,255,${a})`;
  // "start" means the edge next to the face, so a flipped region mirrors it
  const align = (a: El["align"]): CanvasTextAlign => (a === "center" ? "center" : (a === "end") !== box.flip ? "right" : "left");

  const text = (t: string, x: number, y: number, size: number, weight: number, color: string, a: number, al: CanvasTextAlign, maxW: number) => {
    if (!t || a <= 0) return;
    c.save();
    c.font = `${weight} ${size}px ${FONT}`;
    const w = c.measureText(t).width;
    if (w > maxW) { size = Math.max(26, (size * maxW) / w); c.font = `${weight} ${size}px ${FONT}`; }
    c.textAlign = al;
    c.globalAlpha = clamp01(a);
    c.shadowColor = "rgba(0,0,0,0.75)"; c.shadowBlur = size * 0.28; c.shadowOffsetY = size * 0.05;
    c.lineWidth = Math.max(3, size * 0.07); c.lineJoin = "round"; c.strokeStyle = "rgba(0,0,0,0.35)";
    c.strokeText(t, x, y);
    c.shadowColor = "transparent";
    c.fillStyle = color;
    c.fillText(t, x, y);
    c.restore();
  };
  // Text with *key* words in the accent colour
  const rich = (t: string, x: number, y: number, size: number, weight: number, base: string, a: number, al: CanvasTextAlign, maxW: number) => {
    if (!t.includes("*")) return text(t, x, y, size, weight, base, a, al, maxW);
    const parts = t.split("*");
    c.font = `${weight} ${size}px ${FONT}`;
    const plain = parts.join("");
    let w = c.measureText(plain).width;
    if (w > maxW) { size = Math.max(26, (size * maxW) / w); c.font = `${weight} ${size}px ${FONT}`; w = c.measureText(plain).width; }
    let cur = al === "center" ? x - w / 2 : al === "right" ? x - w : x;
    parts.forEach((p, i) => {
      if (!p) return;
      c.font = `${weight} ${size}px ${FONT}`;
      const pw = c.measureText(p).width;
      text(p, cur, y, size, weight, i % 2 ? rgba(colors.accent, 1) : base, a, "left", pw + 2);
      cur += pw;
    });
  };

  for (const e of comp.elements) {
    const at = Math.max(0, e.at ?? 0), dur = Math.max(0.2, e.dur ?? (e.type === "count" ? 1.0 : 0.8));
    const p = s - at;
    if (p < 0) continue;
    const anim = e.anim ?? "pop";
    const inA = anim === "fade" ? clamp01(p / 0.3) : clamp01(p / 0.18);
    const a = inA * out;
    const k = anim === "pop" ? 0.6 + 0.4 * spring(p / 0.4) : anim === "slam" ? 1.5 - 0.5 * ease(p / 0.2) : anim === "drop" ? 1 : 1;
    // Motion rule: things overshoot a little as they land
    const dy = anim === "rise" ? (1 - spring(p / 0.45)) * 40 : anim === "drop" ? -(1 - spring(p / 0.45)) * 120 : 0;
    const size = SIZES[e.size ?? "m"] ?? 60;
    const x = X(e.x), y = Y(e.y) + dy;
    const weight = WEIGHTS[e.weight ?? "heavy"];
    c.save();
    if (k !== 1) { c.translate(x, y); c.scale(k, k); c.translate(-x, -y); }
    switch (e.type) {
      case "text": {
        let t = e.text ?? "";
        if (anim === "type") t = t.slice(0, Math.floor(clamp01(p / Math.max(0.3, t.length * 0.045)) * t.length));
        if (anim === "wipe") { c.beginPath(); const al = align(e.align); const wv = bw * ease(p / 0.5); c.rect(al === "right" ? x - wv : al === "center" ? x - wv / 2 : x, y - size * 1.2, wv, size * 1.6); c.clip(); }
        rich(t, x, y + size * 0.35, size, weight, col(e.color, 1), a, align(e.align), bw);
        break;
      }
      case "count": {
        const v = e.value ?? e.text ?? "";
        text(countUp(v, clamp01(p / dur)), x, y + size * 0.35, size, 900, col(e.color ?? "white", 1), a, align(e.align), bw);
        break;
      }
      case "icon": {
        const r = size * 0.75;
        if (e.bg === "disc") { c.fillStyle = col(e.color ?? "accent", a); c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill(); }
        if (e.bg === "ring") { c.strokeStyle = col(e.color ?? "accent", a); c.lineWidth = size * 0.07; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.stroke(); }
        // On a disc the icon takes the opposite tone, so a white disc gets a dark icon
        const ink = e.bg === "disc" ? (e.color === "white" || e.color === "muted" ? `rgba(16,16,22,${a})` : `rgba(255,255,255,${a})`) : col(e.color ?? "white", a);
        drawIcon(c as CanvasRenderingContext2D, e.name || "sparkle", x - size * 0.5, y - size * 0.5, size, ink);
        break;
      }
      case "logo": {
        const img = logos[e.brand ?? ""];
        if (img) { c.globalAlpha = a; c.drawImage(img, x - size * 0.6, y - size * 0.6, size * 1.2, size * 1.2); }
        else {
          // No logo file for this brand: a fitting icon on a white tile
          c.fillStyle = `rgba(255,255,255,${a * 0.94})`; c.beginPath(); c.roundRect(x - size * 0.6, y - size * 0.6, size * 1.2, size * 1.2, size * 0.3); c.fill();
          drawIcon(c as CanvasRenderingContext2D, brandIcon(e.brand ?? ""), x - size * 0.4, y - size * 0.4, size * 0.8, `rgba(16,16,22,${a})`);
        }
        break;
      }
      case "arrow": {
        const x2 = X(e.x2 ?? 1), y2 = Y(e.y2 ?? 0.5);
        const mx = (x + x2) / 2, my = (y + y2) / 2, len = Math.hypot(x2 - x, y2 - y);
        const bend = e.bend ?? -0.3;
        const qx = mx + (-(y2 - y) / (len || 1)) * len * bend, qy = my + ((x2 - x) / (len || 1)) * len * bend;
        const pt = (t: number) => ({ x: (1 - t) ** 2 * x + 2 * (1 - t) * t * qx + t * t * x2, y: (1 - t) ** 2 * y + 2 * (1 - t) * t * qy + t * t * y2 });
        const pr = ease(p / dur);
        c.strokeStyle = col(e.color ?? "accent", a); c.lineWidth = 10; c.lineCap = "round";
        if (e.dashed !== false) { c.setLineDash([26, 18]); c.lineDashOffset = -p * 120; }
        c.beginPath();
        for (let i = 0; i <= 40; i++) { const q = pt((i / 40) * pr); if (i) c.lineTo(q.x, q.y); else c.moveTo(q.x, q.y); }
        c.stroke(); c.setLineDash([]);
        const q = pt(pr), q0 = pt(Math.max(0, pr - 0.02));
        if (e.dot !== false && pr > 0.02 && pr < 0.99) { c.fillStyle = col(e.color ?? "accent", a * 0.35); c.beginPath(); c.arc(q.x, q.y, 34, 0, Math.PI * 2); c.fill(); c.fillStyle = `rgba(255,255,255,${a})`; c.beginPath(); c.arc(q.x, q.y, 15, 0, Math.PI * 2); c.fill(); }
        if (pr > 0.97) { const ang = Math.atan2(q.y - q0.y, q.x - q0.x); c.translate(q.x, q.y); c.rotate(ang); c.fillStyle = col(e.color ?? "accent", a); c.beginPath(); c.moveTo(18, 0); c.lineTo(-22, -20); c.lineTo(-22, 20); c.closePath(); c.fill(); }
        break;
      }
      case "bars": {
        const vals = (e.values ?? []).slice(0, 6), n = vals.length;
        if (!n) break;
        const w = (e.w ?? 0.8) * bw, h = (e.h ?? 0.5) * bh, x0 = box.flip ? x - w : x, base = y + h, gap = w / n, bwid = gap * 0.62, max = Math.max(...vals, 1e-6);
        vals.forEach((v, i) => {
          const g = ease(clamp01((p - i * 0.15) / dur));
          const hg = (h - 60) * (v / max) * g, bx = x0 + i * gap;
          c.fillStyle = i === (e.mark ?? n - 1) ? col("accent", a) : `rgba(255,255,255,${a * 0.85})`;
          c.beginPath(); c.roundRect(bx, base - hg - 40, bwid, hg, 12); c.fill();
          const lab = e.labels?.[i];
          if (lab) text(lab, bx + bwid / 2, base, 34, 700, "rgba(255,255,255,1)", a * g, "center", gap - 6);
        });
        break;
      }
      case "line": {
        const vals = (e.values ?? []).slice(0, 12), n = vals.length;
        if (n < 2) break;
        const w = (e.w ?? 0.8) * bw, h = (e.h ?? 0.4) * bh, x0 = box.flip ? x - w : x;
        const min = Math.min(...vals), max = Math.max(...vals), pr = ease(p / dur);
        const P = (i: number) => ({ x: x0 + (w * i) / (n - 1), y: y + h - ((vals[i] - min) / (max - min || 1)) * h });
        c.strokeStyle = col(e.color ?? "accent", a); c.lineWidth = 10; c.lineCap = "round"; c.lineJoin = "round";
        c.shadowColor = "rgba(0,0,0,0.5)"; c.shadowBlur = 14;
        c.beginPath();
        const upto = pr * (n - 1);
        for (let i = 0; i <= Math.floor(upto); i++) { const q = P(i); if (i) c.lineTo(q.x, q.y); else c.moveTo(q.x, q.y); }
        const i0 = Math.floor(upto), f = upto - i0;
        if (i0 < n - 1) { const a0 = P(i0), a1 = P(i0 + 1); c.lineTo(a0.x + (a1.x - a0.x) * f, a0.y + (a1.y - a0.y) * f); }
        c.stroke();
        break;
      }
      case "ring": {
        const r = size, v = clamp01(Number(e.value ?? 0.7)) * ease(p / dur);
        c.lineWidth = size * 0.16; c.lineCap = "round";
        c.strokeStyle = `rgba(255,255,255,${a * 0.25})`; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.stroke();
        c.strokeStyle = col(e.color ?? "accent", a); c.beginPath(); c.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + v * Math.PI * 2); c.stroke();
        if (e.text) text(e.text, x, y + size * 0.18, size * 0.5, 900, "rgba(255,255,255,1)", a, "center", r * 1.7);
        break;
      }
      case "underline": {
        const w = (e.w ?? 0.6) * bw * ease(p / Math.min(dur, 0.6));
        const al = align(e.align);
        const sx = al === "right" ? x - w : al === "center" ? x - w / 2 : x;
        c.strokeStyle = col(e.color ?? "accent", a); c.lineWidth = 12; c.lineCap = "round";
        c.beginPath(); c.moveTo(sx, y); c.lineTo(sx + w, y); c.stroke();
        break;
      }
      case "circle": {
        const w = (e.w ?? 0.5) * bw, h = (e.h ?? 0.2) * bh, pr = ease(p / Math.min(dur, 0.7));
        c.strokeStyle = col(e.color ?? "accent", a); c.lineWidth = 9; c.lineCap = "round";
        c.beginPath(); c.ellipse(x, y, w / 2, h / 2, -0.06, -Math.PI * 0.6, -Math.PI * 0.6 + pr * Math.PI * 2.1); c.stroke();
        break;
      }
      case "check": {
        const pr = ease(p / 0.45), sz = size;
        c.strokeStyle = col(e.color ?? "accent", a); c.lineWidth = sz * 0.16; c.lineCap = "round"; c.lineJoin = "round";
        c.beginPath(); c.moveTo(x - sz * 0.4, y);
        const a1 = Math.min(1, pr * 2.2), a2 = clamp01(pr * 2.2 - 1);
        c.lineTo(x - sz * 0.4 + sz * 0.3 * a1, y + sz * 0.3 * a1);
        if (a2 > 0) c.lineTo(x - sz * 0.1 + sz * 0.55 * a2, y + sz * 0.3 - sz * 0.6 * a2);
        c.stroke();
        break;
      }
      case "chip": {
        const t = e.text ?? "";
        c.font = `700 ${size * 0.62}px ${FONT}`;
        const tw = Math.min(bw - 20, c.measureText(t).width), hgt = size * 1.1, wid = tw + size * (e.name ? 1.7 : 0.9);
        const al = align(e.align), x0 = al === "right" ? x - wid : al === "center" ? x - wid / 2 : x;
        c.fillStyle = col(e.color === "dark" ? "dark" : "white", a * 0.94);
        c.shadowColor = "rgba(0,0,0,0.3)"; c.shadowBlur = 24; c.shadowOffsetY = 8;
        c.beginPath(); c.roundRect(x0, y - hgt / 2, wid, hgt, hgt / 2); c.fill(); c.shadowColor = "transparent";
        const ink = e.color === "dark" ? `rgba(255,255,255,${a})` : `rgba(16,16,22,${a})`;
        if (e.name) drawIcon(c as CanvasRenderingContext2D, e.name, x0 + size * 0.3, y - size * 0.32, size * 0.64, ink);
        c.fillStyle = ink; c.textAlign = "left"; c.font = `700 ${size * 0.62}px ${FONT}`;
        c.fillText(t, x0 + size * (e.name ? 1.15 : 0.45), y + size * 0.22, tw);
        break;
      }
      case "burst": {
        const pr = ease(p / 0.6);
        c.strokeStyle = col(e.color ?? "accent", a * (1 - pr * 0.8)); c.lineWidth = 8; c.lineCap = "round";
        for (let i = 0; i < 10; i++) {
          const ang = (i / 10) * Math.PI * 2, r0 = size * (0.5 + pr * 0.6), r1 = size * (0.8 + pr * 1.1);
          c.beginPath(); c.moveTo(x + Math.cos(ang) * r0, y + Math.sin(ang) * r0); c.lineTo(x + Math.cos(ang) * r1, y + Math.sin(ang) * r1); c.stroke();
        }
        break;
      }
    }
    c.restore();
  }
}
