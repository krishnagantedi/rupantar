"use client";

import { drawIcon } from "@/lib/web/icons";
import { fam, requireFonts } from "@/lib/web/paint";

/*
  Explainer videos drawn in the browser, frame for frame like the Android app (ExplainerRenderer.java):
  a picture for every few words from one 3D world, a camera that moves toward what's being talked about,
  zoom-through between pictures, rings/pulses/paths/scans, labels on leader lines, animated diagrams,
  and the caption at the top with words sharpening in and the key word selected. 1080x1920.
*/

export const W = 1080;
export const H = 1920;
type C = OffscreenCanvasRenderingContext2D;

export type XScene = { image: ImageBitmap | null; sx: number; sy: number; sw: number; sh: number; spots: { label: string; x: number; y: number }[] };
type Item = { icon: string; label: string; value: string; sub: string; at: number };
type Shot = { start: number; end: number; scene: number; move: string; focus: string; fx: string; graphic: string; items: Item[] };
type Word = { text: string; at: number; key: boolean; x: number; y: number; w: number };
type Group = { start: number; end: number; words: Word[]; laid: boolean };
type Cam = { zoom: number; dx: number; dy: number; px: number; py: number };

// Times in seconds
export type ExplainerData = {
  shots: { startMs: number; endMs: number; scene: number; move?: string; focus?: string; fx?: string; itemsAt?: number[]; graphic?: { type?: string; items?: { icon?: string; label?: string; value?: string; sub?: string }[] } }[];
  captions: { startMs: number; endMs: number; words: { text: string; at: number; key?: boolean }[] }[];
  mood: { bg: string; accent: string; select: string };
  language: string;
};

const clamp = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (v: number) => {
  v = clamp(v);
  return v * v * (3 - 2 * v);
};
const easeOut = (v: number) => 1 - (1 - clamp(v)) ** 3;
const back = (k: number) => {
  k = clamp(k);
  return 1 + 2.70158 * (k - 1) ** 3 + 1.70158 * (k - 1) ** 2;
};
function rgba(hex: string, a: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${clamp(a)})`;
}
const white = (a: number) => `rgba(255,255,255,${clamp(a)})`;

const CAP_SIZE = 56, CAP_LINE = 74, CAP_Y = 228, CAP_MAX_W = 900, KEY_PAD = 10;
const THROUGH = 0.5, BLEND = 0.6;
const G_TOP = H * 0.36, G_BOTTOM = H * 0.84;

export async function explainerFonts(language: string) {
  const indic = language === "te" ? "AnekTelugu.ttf" : language === "hi" ? "AnekDevanagari.ttf" : language === "ta" ? "AnekTamil.ttf" : "";
  // The Indian-script font must be ready before a frame is drawn, or the text falls back to a default font
  await requireFonts(["InterTight.ttf", indic], [indic, "InterTight.ttf"].filter(Boolean));
  const stack = `"${fam("InterTight.ttf")}"${indic ? `, "${fam(indic)}"` : ""}, sans-serif`;
  return (weight: number, size: number) => `${weight} ${size}px ${stack}`;
}

export function explainerPainter(data: ExplainerData, scenes: XScene[], font: (w: number, s: number) => string) {
  const { bg, accent, select } = data.mood;
  const accentA = (a: number) => rgba(accent, a);
  const shots: Shot[] = data.shots
    .map((o) => {
      const items = (o.graphic?.items ?? []).slice(0, 5).map((it, k) => ({ icon: it.icon || "sparkle", label: it.label ?? "", value: it.value ?? "", sub: it.sub ?? "", at: (o.itemsAt?.[k] ?? o.startMs + 200 * (k + 1)) / 1000 }));
      return { start: o.startMs / 1000, end: o.endMs / 1000, scene: o.scene ?? 0, move: o.move ?? "push", focus: o.focus ?? "", fx: o.fx ?? "none", graphic: items.length ? o.graphic?.type ?? "none" : "none", items };
    })
    .filter((s) => s.end > s.start);
  const groups: Group[] = data.captions.filter((g) => g.words?.length).map((g) => ({ start: g.startMs / 1000, end: g.endMs / 1000, laid: false, words: g.words.map((w) => ({ text: w.text, at: w.at / 1000, key: !!w.key, x: 0, y: 0, w: 0 })) }));
  const capFont = font(620, CAP_SIZE), labelFont = (s: number) => font(520, s), boldFont = (s: number) => font(760, s);

  const sceneOf = (s: Shot) => scenes[Math.max(0, Math.min(scenes.length - 1, s.scene))];
  const shotAt = (t: number) => {
    for (let i = shots.length - 1; i >= 0; i--) if (t >= shots[i].start) return i;
    return 0;
  };

  function camOf(s: Shot, k: number): Cam {
    const sc = sceneOf(s);
    let fx = sc.sx + sc.sw / 2, fy = sc.sy + sc.sh / 2;
    for (const sp of sc.spots) if (sp.label.toLowerCase() === s.focus.toLowerCase()) [fx, fy] = [sp.x, sp.y];
    const c: Cam = { zoom: 1, dx: 0, dy: 0, px: W * (0.5 + (fx - 0.5) * 0.7), py: H * (0.55 + (fy - 0.55) * 0.7) };
    const e = k;
    switch (s.move) {
      case "pull": c.zoom = 1.18 - 0.14 * e; break;
      case "left": c.zoom = 1.1; c.dx = 70 - 140 * e; break;
      case "right": c.zoom = 1.1; c.dx = -70 + 140 * e; break;
      case "up": c.zoom = 1.08 + 0.03 * e; c.dy = 70 - 120 * e; break;
      default: c.zoom = 1.02 + 0.16 * e;
    }
    const toward = (c.zoom - 1) * 1.6;
    c.dx += (W / 2 - c.px) * toward * 0.5;
    c.dy += (H * 0.55 - c.py) * toward * 0.5;
    return c;
  }
  const mix = (a: Cam, b: Cam, k: number): Cam => ({ zoom: a.zoom + (b.zoom - a.zoom) * k, dx: a.dx + (b.dx - a.dx) * k, dy: a.dy + (b.dy - a.dy) * k, px: a.px + (b.px - a.px) * k, py: a.py + (b.py - a.py) * k });

  /** picture pixel (0..1) → frame */
  function project(sc: XScene, k: Cam, x: number, y: number): [number, number] {
    let X: number, Y: number;
    if (sc.image) {
      const iw = sc.image.width, ih = sc.image.height;
      const cover = Math.max(W / iw, H / ih);
      X = x * iw * cover + (W - iw * cover) / 2;
      Y = y * ih * cover + (H - ih * cover) / 2;
    } else [X, Y] = [x * W, y * H];
    X = k.px + (X - k.px) * k.zoom + k.dx;
    Y = k.py + (Y - k.py) * k.zoom + k.dy;
    return [X, Y];
  }

  function picture(c: C, sc: XScene, k: Cam, alpha: number) {
    if (alpha <= 0.01) return;
    c.save();
    c.globalAlpha = alpha;
    if (!sc.image) {
      // No picture: a lit floor in perspective so the frame is never empty
      c.translate(k.dx * 0.5, k.dy * 0.5);
      const g = c.createRadialGradient(W / 2, H * 0.6, 0, W / 2, H * 0.6, W * 0.75);
      g.addColorStop(0, rgba(accent, 0.22));
      g.addColorStop(1, rgba(accent, 0));
      c.fillStyle = g;
      c.fillRect(-200, -200, W + 400, H + 400);
      c.lineWidth = 1.6;
      const horizon = H * 0.46;
      for (let n = -9; n <= 9; n++) {
        c.strokeStyle = rgba(accent, (46 / 255) * (1 - Math.abs(n) / 10));
        c.beginPath();
        c.moveTo(W / 2 + n * 40, horizon);
        c.lineTo(W / 2 + n * 260 * k.zoom, H + 40);
        c.stroke();
      }
      for (let n = 1; n <= 12; n++) {
        const f = n / 12, y = horizon + (H + 40 - horizon) * f * f;
        c.strokeStyle = rgba(accent, (40 / 255) * f);
        c.beginPath();
        c.moveTo(-200, y);
        c.lineTo(W + 200, y);
        c.stroke();
      }
      c.restore();
      return;
    }
    const iw = sc.image.width, ih = sc.image.height;
    const cover = Math.max(W / iw, H / ih);
    c.translate(k.dx, k.dy);
    c.translate(k.px, k.py);
    c.scale(k.zoom, k.zoom);
    c.translate(-k.px, -k.py);
    c.drawImage(sc.image, (W - iw * cover) / 2, (H - ih * cover) / 2, iw * cover, ih * cover);
    c.restore();
  }

  function shade(c: C) {
    const g = c.createLinearGradient(0, 0, 0, H * 0.3);
    g.addColorStop(0, rgba(bg, 0.94));
    g.addColorStop(0.55, rgba(bg, 0.6));
    g.addColorStop(1, rgba(bg, 0));
    c.fillStyle = g;
    c.fillRect(0, 0, W, H * 0.3);
    const r = c.createRadialGradient(W / 2, H * 0.56, 0, W / 2, H * 0.56, H * 0.78);
    r.addColorStop(0, "rgba(0,0,0,0)");
    r.addColorStop(1, "rgba(0,0,0,0.55)");
    c.fillStyle = r;
    c.fillRect(0, 0, W, H);
  }

  function radial(c: C, x: number, y: number, rad: number, a: number) {
    const g = c.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, accentA(a));
    g.addColorStop(1, accentA(0));
    c.fillStyle = g;
    c.beginPath();
    c.arc(x, y, rad, 0, Math.PI * 2);
    c.fill();
  }

  function effects(c: C, s: Shot, sc: XScene, k: Cam, local: number, a: number) {
    if (a <= 0 || s.fx === "none") return;
    let cx = sc.sx + sc.sw / 2, cy = sc.sy + sc.sh / 2;
    for (const sp of sc.spots) if (sp.label.toLowerCase() === s.focus.toLowerCase()) [cx, cy] = [sp.x, sp.y];
    const [x, y] = project(sc, k, cx, cy);
    const size = Math.max(260, sc.sw * W * k.zoom * 0.62);
    c.save();
    c.lineCap = "round";
    if (s.fx === "rings") {
      for (let n = 0; n < 3; n++) {
        const ph = (local / 2.4 + n / 3) % 1;
        const rad = size * (0.55 + 1.6 * ph);
        c.lineWidth = 3.2;
        c.strokeStyle = accentA((200 / 255) * a * (1 - ph) * (1 - ph));
        c.beginPath();
        c.ellipse(x, y, rad, rad * 0.36, 0, 0, Math.PI * 2);
        c.stroke();
      }
    } else if (s.fx === "pulse") {
      const ph = (local / 1.4) % 1;
      radial(c, x, y, size * 0.9, (90 / 255) * a);
      c.lineWidth = 3;
      c.strokeStyle = accentA((230 / 255) * a * (1 - ph));
      c.beginPath();
      c.arc(x, y, size * (0.35 + 0.45 * easeOut(ph)), 0, Math.PI * 2);
      c.stroke();
      c.strokeStyle = accentA((150 / 255) * a);
      c.beginPath();
      c.arc(x, y, size * 0.32, 0, Math.PI * 2);
      c.stroke();
    } else if (s.fx === "path") {
      const sx0 = x < W / 2 ? W * 0.92 : W * 0.08, sy0 = H * 0.86;
      const qx = (sx0 + x) / 2, qy = Math.min(sy0, y) - 160;
      c.lineWidth = 4;
      c.strokeStyle = accentA((210 / 255) * a);
      c.setLineDash([2, 16]);
      c.lineDashOffset = local * 60;
      c.beginPath();
      c.moveTo(sx0, sy0);
      c.quadraticCurveTo(qx, qy, x, y);
      c.stroke();
      c.setLineDash([]);
      const u = (local / 1.8) % 1;
      const px = (1 - u) * (1 - u) * sx0 + 2 * (1 - u) * u * qx + u * u * x;
      const py = (1 - u) * (1 - u) * sy0 + 2 * (1 - u) * u * qy + u * u * y;
      radial(c, px, py, 34, a);
      c.fillStyle = white(a);
      c.beginPath();
      c.arc(px, py, 7, 0, Math.PI * 2);
      c.fill();
      c.beginPath();
      c.arc(x, y, 9, 0, Math.PI * 2);
      c.fill();
    } else if (s.fx === "scan") {
      const [left, top] = project(sc, k, sc.sx, sc.sy);
      const [right, bottom] = project(sc, k, sc.sx + sc.sw, sc.sy + sc.sh);
      const yy = top + (bottom - top) * smooth((local / 2.2) % 1);
      const g = c.createLinearGradient(0, yy - 120, 0, yy);
      g.addColorStop(0, accentA(0));
      g.addColorStop(1, accentA((110 / 255) * a));
      c.fillStyle = g;
      c.fillRect(left - 20, yy - 120, right - left + 40, 120);
      c.lineWidth = 3;
      c.strokeStyle = accentA((240 / 255) * a);
      c.beginPath();
      c.moveTo(left - 20, yy);
      c.lineTo(right + 20, yy);
      c.stroke();
      c.lineWidth = 4;
      const b = 40;
      c.beginPath();
      c.moveTo(left, top + b); c.lineTo(left, top); c.lineTo(left + b, top);
      c.moveTo(right - b, top); c.lineTo(right, top); c.lineTo(right, top + b);
      c.moveTo(right, bottom - b); c.lineTo(right, bottom); c.lineTo(right - b, bottom);
      c.moveTo(left + b, bottom); c.lineTo(left, bottom); c.lineTo(left, bottom - b);
      c.stroke();
    }
    c.restore();
  }

  function labels(c: C, s: Shot, sc: XScene, k: Cam, local: number, i: number) {
    if (!sc.spots.length || local <= 0) return;
    const first = i === 0 || sceneOf(shots[i - 1]) !== sc;
    c.save();
    c.font = labelFont(34);
    c.shadowColor = "rgba(0,0,0,.8)";
    c.shadowBlur = 10;
    c.shadowOffsetY = 2;
    sc.spots.forEach((sp, n) => {
      const focus = sp.label.toLowerCase() === s.focus.toLowerCase();
      if (!first && !focus) return;
      const a = clamp((local - 0.12 * n) / 0.3);
      if (a <= 0) return;
      const [x, y] = project(sc, k, sp.x, sp.y);
      if (x < 40 || x > W - 40 || y < H * 0.24 || y > H - 60) return;
      const right = x >= W / 2;
      const tw = c.measureText(sp.label).width;
      const ex = x + (right ? 70 : -70), ey = y - 56;
      const run = Math.max(40, Math.min(110, right ? W - 50 - tw - ex : ex - 50 - tw));
      const hx = ex + (right ? run : -run);
      const len1 = Math.hypot(ex - x, ey - y), len2 = Math.abs(hx - ex);
      const drawn = easeOut(a) * (len1 + len2);
      c.lineWidth = 2.4;
      c.strokeStyle = white((210 / 255) * Math.min(1, a * 2));
      c.beginPath();
      c.moveTo(x, y);
      if (drawn <= len1) c.lineTo(x + ((ex - x) * drawn) / len1, y + ((ey - y) * drawn) / len1);
      else {
        c.lineTo(ex, ey);
        c.lineTo(ex + (hx - ex) * Math.min(1, (drawn - len1) / Math.max(1, len2)), ey);
      }
      c.stroke();
      if (focus) radial(c, x, y, 40, 0.6);
      c.fillStyle = white(Math.min(1, a * 2));
      c.beginPath();
      c.arc(x, y, 7, 0, Math.PI * 2);
      c.fill();
      const ta = clamp((a - 0.55) / 0.45);
      if (ta > 0) {
        c.fillStyle = white(ta);
        c.fillText(sp.label, right ? hx + 12 : hx - 12 - tw, ey + 12);
      }
    });
    c.restore();
  }

  /* ---------- diagrams ---------- */

  const arrive = (t: number, at: number) => clamp((t - (at - 0.06)) / 0.32);

  function glass(c: C, l: number, t: number, rt: number, b: number, rad: number, a: number, lit: boolean) {
    const g = c.createLinearGradient(0, t, 0, b);
    g.addColorStop(0, white((a * 0x2a) / 255));
    g.addColorStop(1, white((a * 0x0c) / 255));
    c.fillStyle = g;
    c.beginPath();
    c.roundRect(l, t, rt - l, b - t, rad);
    c.fill();
    c.lineWidth = lit ? 3 : 2;
    c.strokeStyle = lit ? accentA(a * 0.9) : white(a * 0.18);
    c.stroke();
    if (lit) {
      const r = c.createRadialGradient((l + rt) / 2, b, 0, (l + rt) / 2, b, (rt - l) * 0.7);
      r.addColorStop(0, accentA(a * 0.22));
      r.addColorStop(1, accentA(0));
      c.fillStyle = r;
      c.fill();
    }
  }

  function label(c: C, s: string, x: number, y: number, size: number, f: (s: number) => string, color: string, align: CanvasTextAlign, maxW: number) {
    if (!s) return;
    c.font = f(size);
    const w = c.measureText(s).width;
    if (w > maxW) c.font = f((size * maxW) / w);
    c.textAlign = align;
    c.fillStyle = color;
    c.fillText(s, x, y);
    c.textAlign = "left";
  }

  function countUp(v: string, k: number) {
    const m = /(\d[\d,]*(?:\.\d+)?)/.exec(v);
    if (!m || k >= 1) return v;
    const num = m[1];
    const target = parseFloat(num.replace(/,/g, ""));
    if (!isFinite(target)) return v;
    const now = target * easeOut(k);
    const n = num.includes(".") ? now.toFixed(1) : num.includes(",") ? Math.round(now).toLocaleString("en-US") : String(Math.round(now));
    return v.slice(0, m.index) + n + v.slice(m.index + num.length);
  }

  function stat(c: C, s: Shot, t: number, out: number) {
    const it = s.items[0];
    const a = easeOut(arrive(t, it.at)) * out;
    if (a <= 0) return;
    const value = it.value || it.label;
    const cy = H * 0.56;
    radial(c, W / 2, cy - 40, 420, 0.28 * a);
    const sc = 0.85 + 0.15 * a;
    c.save();
    c.translate(W / 2, cy);
    c.scale(sc, sc);
    c.translate(-W / 2, -cy);
    c.shadowColor = accentA(0.7 * a);
    c.shadowBlur = 30;
    label(c, countUp(value, clamp((t - it.at) / 0.65)), W / 2, cy + 40, 200, boldFont, white(a), "center", W - 140);
    c.restore();
    const under = !it.value ? it.sub : it.label + (it.sub ? ` · ${it.sub}` : "");
    if (under) {
      c.font = labelFont(44);
      const tw = Math.min(W - 160, c.measureText(under).width);
      const la = clamp((t - it.at - 0.2) / 0.3) * out;
      glass(c, W / 2 - tw / 2 - 36, cy + 110, W / 2 + tw / 2 + 36, cy + 200, 45, la, false);
      label(c, under, W / 2, cy + 170, 44, labelFont, white(la * 0.92), "center", W - 160);
    }
  }

  function iconRow(c: C, s: Shot, t: number, out: number) {
    const n = s.items.length;
    const perRow = n === 4 ? 2 : Math.min(3, n);
    const tile = n <= 3 ? 250 : 220, gap = 36;
    const rows = Math.ceil(n / perRow);
    const totalH = rows * (tile + 70) + (rows - 1) * gap;
    const top = (G_TOP + G_BOTTOM) / 2 - totalH / 2;
    s.items.forEach((it, i) => {
      const row = Math.floor(i / perRow), col = i % perRow;
      const inRow = Math.min(perRow, n - row * perRow);
      const rowW = inRow * tile + (inRow - 1) * gap;
      const x = (W - rowW) / 2 + col * (tile + gap), y = top + row * (tile + 70 + gap);
      const k = arrive(t, it.at);
      if (k <= 0) return;
      const a = easeOut(k) * out;
      const latest = i === n - 1 || arrive(t, s.items[i + 1].at) <= 0;
      const sc = 0.7 + 0.3 * back(k);
      c.save();
      c.translate(x + tile / 2, y + tile / 2);
      c.scale(sc, sc);
      c.translate(-(x + tile / 2), -(y + tile / 2));
      glass(c, x, y, x + tile, y + tile, 44, a, latest);
      drawIcon(c, it.icon, x + tile * 0.3, y + tile * 0.26, tile * 0.4, latest ? accentA(a) : white(a * 0.9));
      c.restore();
      const rp = clamp((t - it.at) / 0.6);
      if (rp > 0 && rp < 1) {
        c.lineWidth = 3;
        c.strokeStyle = accentA((1 - rp) * 0.7 * out);
        c.beginPath();
        c.roundRect(x - 30 * rp, y - 30 * rp, tile + 60 * rp, tile + 60 * rp, 44 + 20 * rp);
        c.stroke();
      }
      label(c, it.label || it.value, x + tile / 2, y + tile + 52, 38, labelFont, white(a * 0.95), "center", tile + gap - 6);
    });
  }

  function cards(c: C, s: Shot, t: number, out: number) {
    const n = s.items.length;
    const h = n <= 2 ? 230 : n === 3 ? 190 : 160, gap = 28, w = 860;
    const totalH = n * h + (n - 1) * gap;
    const top = (G_TOP + G_BOTTOM) / 2 - totalH / 2 + 20;
    const l = (W - w) / 2;
    s.items.forEach((it, i) => {
      const k = arrive(t, it.at);
      if (k <= 0) return;
      const a = easeOut(k) * out;
      const y = top + i * (h + gap) + (1 - easeOut(k)) * 60;
      const latest = i === n - 1 || arrive(t, s.items[i + 1].at) <= 0;
      glass(c, l, y, l + w, y + h, 40, a, latest);
      const mid = y + h / 2;
      const hasIcon = it.icon && it.icon !== "sparkle";
      let tx = l + 48;
      if (hasIcon) {
        drawIcon(c, it.icon, l + 44, mid - 34, 68, latest ? accentA(a) : white(a * 0.8));
        tx = l + 140;
      }
      let valW = 0;
      const vs = h > 180 ? 86 : 70;
      if (it.value) {
        c.font = boldFont(vs);
        valW = Math.min(w * 0.45, c.measureText(it.value).width);
        label(c, countUp(it.value, clamp((t - it.at) / 0.5)), l + w - 48, mid + (h > 180 ? 30 : 24), vs, boldFont, latest ? accentA(a) : white(a), "right", w * 0.45);
      }
      const room = w - (tx - l) - 48 - valW - 30;
      if (!it.sub) label(c, it.label, tx, mid + 16, 48, boldFont, white(a), "left", room);
      else {
        label(c, it.label, tx, mid - 6, 46, boldFont, white(a), "left", room);
        label(c, it.sub, tx, mid + 44, 34, labelFont, white(a * 0.62), "left", room);
      }
    });
  }

  function checks(c: C, s: Shot, t: number, out: number, flow: boolean) {
    const n = s.items.length;
    const rowH = n <= 3 ? 190 : 160;
    const top = (G_TOP + G_BOTTOM) / 2 - (n * rowH) / 2 + 30;
    const x0 = W * 0.2;
    c.lineCap = "round";
    c.lineJoin = "round";
    s.items.forEach((it, i) => {
      const k = arrive(t, it.at);
      if (k <= 0) return;
      const a = easeOut(k) * out;
      const cy = top + i * rowH + rowH / 2;
      if (flow && i > 0) {
        const prevY = top + (i - 1) * rowH + rowH / 2;
        c.lineWidth = 4;
        c.strokeStyle = accentA(0.7 * out);
        c.beginPath();
        c.moveTo(x0, prevY + 52);
        c.lineTo(x0, prevY + 52 + (cy - 52 - prevY - 52) * easeOut(k));
        c.stroke();
      }
      c.fillStyle = bg;
      c.beginPath();
      c.arc(x0, cy, 52, 0, Math.PI * 2);
      c.fill();
      c.lineWidth = 4;
      c.strokeStyle = accentA(a);
      c.stroke();
      radial(c, x0, cy, 90, 0.25 * a);
      if (flow) drawIcon(c, it.icon, x0 - 26, cy - 26, 52, accentA(a));
      else {
        const d = clamp((t - it.at - 0.08) / 0.26);
        c.lineWidth = 8;
        c.strokeStyle = accentA(a);
        const [ax, ay, bx, by, cx2, cy2] = [x0 - 22, cy + 2, x0 - 6, cy + 18, x0 + 24, cy - 16];
        const l1 = Math.hypot(bx - ax, by - ay), l2 = Math.hypot(cx2 - bx, cy2 - by);
        const dd = d * (l1 + l2);
        c.beginPath();
        c.moveTo(ax, ay);
        if (dd <= l1) c.lineTo(ax + ((bx - ax) * dd) / l1, ay + ((by - ay) * dd) / l1);
        else {
          c.lineTo(bx, by);
          c.lineTo(bx + ((cx2 - bx) * (dd - l1)) / l2, by + ((cy2 - by) * (dd - l1)) / l2);
        }
        c.stroke();
      }
      const tx = x0 + 90 + (1 - easeOut(k)) * 40;
      const main = it.label || it.value;
      const sub = !it.label ? it.sub : it.value || it.sub;
      if (!sub) label(c, main, tx, cy + 18, 52, boldFont, white(a), "left", W - tx - 60);
      else {
        label(c, main, tx, cy - 4, 50, boldFont, white(a), "left", W - tx - 60);
        label(c, sub, tx, cy + 46, 36, labelFont, white(a * 0.62), "left", W - tx - 60);
      }
    });
  }

  function chip(c: C, s: Shot, t: number, out: number) {
    const it = s.items[0];
    const k = arrive(t, it.at);
    if (k <= 0) return;
    const a = easeOut(k) * out;
    const txt = it.label || it.value;
    c.font = boldFont(64);
    const tw = Math.min(W - 300, c.measureText(txt).width);
    const w = tw + 120 + 64, h = 150;
    const cx = W / 2, cy = H * 0.6;
    const sc = 0.75 + 0.25 * back(k);
    c.save();
    c.translate(cx, cy);
    c.scale(sc, sc);
    c.translate(-cx, -cy);
    radial(c, cx, cy, w * 0.75, 0.3 * a);
    glass(c, cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2, h / 2, a, true);
    drawIcon(c, it.icon, cx - w / 2 + 44, cy - 32, 64, accentA(a));
    label(c, txt, cx - w / 2 + 128, cy + 22, 64, boldFont, white(a), "left", W - 300);
    c.restore();
    const local = t - it.at;
    for (let n = 0; n < 3; n++) {
      const ang = local * 1.4 + n * 2.1;
      c.fillStyle = accentA(a * 0.8);
      c.beginPath();
      c.arc(cx + Math.cos(ang) * (w / 2 + 40), cy + Math.sin(ang) * (h / 2 + 40), 5, 0, Math.PI * 2);
      c.fill();
    }
  }

  function graphic(c: C, s: Shot, t: number) {
    const local = t - s.start;
    const out = clamp((s.end - t) / 0.18);
    c.save();
    c.translate(0, Math.sin(local * 1.3) * 6);
    if (s.graphic === "stat") stat(c, s, t, out);
    else if (s.graphic === "icons") iconRow(c, s, t, out);
    else if (s.graphic === "cards") cards(c, s, t, out);
    else if (s.graphic === "checks") checks(c, s, t, out, false);
    else if (s.graphic === "flow") checks(c, s, t, out, true);
    else if (s.graphic === "chip") chip(c, s, t, out);
    c.restore();
  }

  function drawShots(c: C, t: number) {
    if (!shots.length || !scenes.length) return;
    const i = shotAt(t);
    const s = shots[i];
    const len = Math.max(0.3, s.end - s.start);
    const local = Math.max(0, t - s.start);
    const camB = camOf(s, local / len);
    const prev = i > 0 ? shots[i - 1] : null;
    const newPicture = !prev || sceneOf(prev) !== sceneOf(s);
    const cam = !newPicture && local < BLEND ? mix(camOf(prev!, 1), camB, smooth(local / BLEND)) : camB;
    if (newPicture && prev && local < THROUGH) {
      const k = smooth(local / THROUGH);
      const camA = camOf(prev, 1);
      camA.zoom *= 1 + 0.35 * k;
      picture(c, sceneOf(prev), camA, 1 - k);
      picture(c, sceneOf(s), { ...cam, zoom: cam.zoom * (0.9 + 0.1 * easeOut(local / THROUGH)) }, k);
    } else picture(c, sceneOf(s), cam, !prev ? smooth(local / 0.4) : 1);
    const settle = newPicture ? clamp((local - THROUGH * 0.6) / 0.35) : 1;
    const g = s.graphic !== "none";
    if (g) {
      c.fillStyle = rgba(bg, (130 / 255) * smooth(local / 0.35));
      c.fillRect(0, 0, W, H);
    } else effects(c, s, sceneOf(s), cam, local, settle);
    if (!g) labels(c, s, sceneOf(s), cam, newPicture ? local - THROUGH * 0.7 : local + 1, i);
    if (g) graphic(c, s, t);
  }

  /* ---------- caption ---------- */

  function layout(c: C, g: Group) {
    c.font = capFont;
    const space = c.measureText(" ").width;
    const rows: Word[][] = [];
    let row: Word[] = [];
    let wRow = 0;
    for (const w of g.words) {
      w.w = c.measureText(w.text).width;
      const own = w.w + (w.key ? 2 * KEY_PAD : 0);
      let add = (row.length ? space : 0) + own;
      if (row.length && wRow + add > CAP_MAX_W) {
        rows.push(row);
        row = [];
        wRow = 0;
        add = own;
      }
      row.push(w);
      wRow += add;
    }
    if (row.length) rows.push(row);
    const top = CAP_Y - ((rows.length - 1) * CAP_LINE) / 2;
    rows.forEach((rw, i) => {
      const total = rw.reduce((n, w) => n + w.w + (w.key ? 2 * KEY_PAD : 0), 0) + space * (rw.length - 1);
      let x = (W - total) / 2;
      for (const w of rw) {
        w.x = x + (w.key ? KEY_PAD : 0);
        w.y = top + i * CAP_LINE;
        x += w.w + space + (w.key ? 2 * KEY_PAD : 0);
      }
    });
    g.laid = true;
  }

  function selection(c: C, w: Word, t: number, out: number) {
    const k = clamp((t - (w.at + 0.06)) / 0.2);
    if (k <= 0) return;
    const e = easeOut(k);
    c.font = capFont;
    const m = c.measureText(w.text);
    const base = w.y + CAP_SIZE * 0.36;
    const left = w.x - KEY_PAD, right = w.x + w.w + KEY_PAD;
    const top = Math.min(w.y - CAP_SIZE * 0.5, base - m.actualBoundingBoxAscent) - 8;
    const bottom = Math.max(w.y + CAP_SIZE * 0.5, base + m.actualBoundingBoxDescent) + 8;
    const rx = left + (right - left) * e;
    c.save();
    c.lineWidth = 3;
    c.strokeStyle = rgba(select, out);
    c.beginPath();
    c.moveTo(left, top); c.lineTo(rx, top);
    c.moveTo(left, bottom); c.lineTo(rx, bottom);
    c.moveTo(left, top); c.lineTo(left, bottom);
    if (e > 0.98) { c.moveTo(right, top); c.lineTo(right, bottom); }
    c.stroke();
    const h = clamp((k - 0.6) / 0.4);
    if (h > 0) {
      const rad = 8 * (0.6 + 0.4 * easeOut(h));
      for (const [x, y] of [[left, top], [right, bottom]]) {
        c.fillStyle = white(out * h);
        c.beginPath();
        c.arc(x, y, rad + 2.5, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = rgba(select, out * h);
        c.beginPath();
        c.arc(x, y, rad, 0, Math.PI * 2);
        c.fill();
      }
    }
    c.restore();
  }

  function caption(c: C, t: number) {
    const g = groups.find((x) => t >= x.start - 0.03 && t < x.end);
    if (!g) return;
    if (!g.laid) layout(c, g);
    const out = clamp((g.end - t) / 0.12);
    let newest = -1;
    g.words.forEach((w, i) => {
      if (t >= w.at - 0.04) newest = i;
    });
    for (let i = 0; i <= newest; i++) {
      const w = g.words[i];
      const inn = easeOut(clamp((t - (w.at - 0.04)) / 0.17));
      let dim = 1;
      if (i < newest && !w.key) dim = 1 - 0.45 * clamp((t - (g.words[i + 1].at - 0.04)) / 0.14);
      const alpha = inn * dim * out;
      if (alpha <= 0.01) continue;
      const blur = (1 - inn) * 16 + (1 - out) * 12;
      const y = w.y + (1 - inn) * 12;
      if (w.key) selection(c, w, t, out);
      c.save();
      c.font = capFont;
      c.fillStyle = white(alpha);
      if (blur > 0.6) c.filter = `blur(${blur / 2}px)`;
      else {
        c.shadowColor = "rgba(0,0,0,.67)";
        c.shadowBlur = 14;
        c.shadowOffsetY = 3;
      }
      c.fillText(w.text, w.x, y + CAP_SIZE * 0.36);
      c.restore();
    }
  }

  return {
    duration: Math.max(...shots.map((s) => s.end), ...groups.map((g) => g.end), 1),
    draw(c: C, t: number) {
      c.fillStyle = bg;
      c.fillRect(0, 0, W, H);
      c.textBaseline = "alphabetic";
      try {
        drawShots(c, t);
        shade(c);
        caption(c, t);
      } catch {
        /* a bad frame shouldn't stop the video */
      }
    },
  };
}
