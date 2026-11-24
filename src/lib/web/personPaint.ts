// Graphics around the speaker, drawn like the app's PersonGraphics.java (same layout and motion), for previews
// and the website. A canvas is 1080x1920; face is {x, y, h} as shares of the frame.

export type PersonItem = { icon: string; label: string; number: string };
export type PersonMoment = { startMs: number; endMs: number; look: string; main: string; label: string; number: string; icon: string; query: string; items: PersonItem[] };
type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

const W = 1080, H = 1920;
const ease = (x: number) => 1 - Math.pow(1 - Math.max(0, Math.min(1, x)), 3);
const spring = (x: number) => {
  x = Math.max(0, Math.min(1, x));
  return 1 + 2.2 * Math.pow(x - 1, 3) + 1.2 * Math.pow(x - 1, 2);
};
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const FONT = "Inter, system-ui, sans-serif";

export function countUp(s: string, p: number) {
  const m = /(\d[\d,]*\.?\d*)/.exec(s);
  if (!m) return s;
  const v = Number(m[1].replace(/,/g, ""));
  if (!Number.isFinite(v)) return s;
  const now = v * ease(p);
  const n = m[1].includes(".") ? now.toFixed(1) : m[1].includes(",") ? Math.round(now).toLocaleString("en-US") : String(Math.round(now));
  return s.slice(0, m.index) + n + s.slice(m.index + m[1].length);
}

function rgba(hex: string, a: number) {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.split("").map((c) => c + c).join("") : h.slice(0, 6), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${clamp01(a)})`;
}

export function drawPerson(c: Ctx, moments: PersonMoment[], tMs: number, face: { x: number; y: number; h: number } | null, accent = "#ff4d4d", icon?: (c: Ctx, name: string, x: number, y: number, size: number, color: string) => void) {
  const m = moments.find((x) => tMs >= x.startMs && tMs < x.endMs);
  if (!m) return;
  const fx = face?.x ?? 0.5, fy = face?.y ?? 0.3, fh = face && face.h >= 0.04 ? face.h : 0.16;
  const s = (tMs - m.startMs) / 1000, left = (m.endMs - tMs) / 1000;
  const out = left < 0.28 ? Math.max(0, left / 0.28) : 1;
  const cx = fx * W, cy = fy * H, hh = fh * H;
  // Beside the face when there's room on one side; otherwise on the chest, below the chin
  const roomR = W - 50 - (cx + hh * 0.5), roomL = cx - hh * 0.5 - 50;
  const beside = Math.max(roomR, roomL) >= 430;
  const right = roomR >= roomL;
  const centre = !beside;
  const sideL = centre ? W / 2 - 330 : right ? cx + hh * 0.5 : 50, sideR = centre ? W / 2 + 330 : right ? W - 50 : cx - hh * 0.5;
  const sideTop = centre ? Math.min(H * 0.5, cy + hh * 0.72) : Math.max(90, cy - hh * 0.7), chest = Math.min(H * 0.6, cy + hh * 1.35);
  const al0: CanvasTextAlign = centre ? "center" : right ? "left" : "right";
  const ax = centre ? W / 2 : right ? sideL : sideR;

  const measure = (font: string, t: string) => { c.font = font; return c.measureText(t).width; };
  const fit = (weight: number, t: string, width: number, max: number) => {
    if (!t) return max;
    const w = measure(`${weight} ${max}px ${FONT}`, t);
    return w <= width ? max : Math.max(28, (max * width) / w);
  };
  const shadowed = (t: string, x: number, y: number, weight: number, size: number, color: string, alpha: number, align: CanvasTextAlign) => {
    if (!t || alpha <= 0) return;
    c.save();
    c.font = `${weight} ${size}px ${FONT}`;
    c.textAlign = align;
    c.globalAlpha = clamp01(alpha);
    c.shadowColor = `rgba(0,0,0,${0.75 * clamp01(alpha)})`;
    c.shadowBlur = size * 0.28;
    c.shadowOffsetY = size * 0.05;
    // a thin dark edge keeps it readable on bright walls and shirts, without a panel
    c.lineWidth = Math.max(3, size * 0.07);
    c.lineJoin = "round";
    c.strokeStyle = `rgba(0,0,0,${0.35 * clamp01(alpha)})`;
    c.strokeText(t, x, y);
    c.shadowColor = "transparent";
    c.fillStyle = color;
    c.fillText(t, x, y);
    c.restore();
  };
  const drawIcon = (name: string, x: number, y: number, size: number, color: string) => {
    if (icon) icon(c, name, x, y, size, color);
    else { c.save(); c.strokeStyle = color; c.lineWidth = size / 10; c.strokeRect(x + size * 0.2, y + size * 0.2, size * 0.6, size * 0.6); c.restore(); }
  };

  const word = (cxw: number, y: number) => {
    const w = (m.main || m.label).replace(/\*/g, "").toUpperCase();
    const inn = Math.min(1, s / 0.22), k = 1.45 - 0.45 * ease(inn);
    const shake = s < 0.4 && s > 0.2 ? Math.sin(s * 90) * 8 * ((0.4 - s) / 0.2) : 0;
    const size = fit(900, w, W - 120, 170);
    c.save();
    c.translate(W / 2 + shake, y);
    c.scale(k, k);
    c.save();
    c.filter = "blur(30px)";
    c.font = `900 ${size}px ${FONT}`;
    c.textAlign = "center";
    c.fillStyle = rgba(accent, 0.55 * out * inn);
    c.fillText(w, 0, size * 0.35);
    c.restore();
    shadowed(w, 0, size * 0.35, 900, size, accent, inn * out, "center");
    c.restore();
    void cxw;
  };

  const number = () => {
    const inn = spring(s / 0.45);
    const full = m.number || m.main.replace(/\*/g, "");
    const shown = countUp(full, Math.min(1, s / 1.1));
    const w = sideR - sideL;
    const size = fit(900, full, w, 210);
    const x = ax, y = sideTop + size * 0.95;
    const align = al0;
    const k = 0.7 + 0.3 * inn;
    c.save();
    c.translate(x, y - size / 2);
    c.scale(k, k);
    c.translate(-x, -(y - size / 2));
    shadowed(shown, x, y, 900, size, "#fff", inn * out, align);
    const lab = m.label || (m.number ? m.main.replace(/\*/g, "") : "");
    if (lab) shadowed(lab, x, y + size * 0.42 + 10, 700, Math.min(64, fit(700, lab, w, 64)), accent, clamp01((s - 0.25) / 0.3) * out, align);
    const u = ease(clamp01((s - 0.35) / 0.5));
    const lw = Math.min(w, measure(`900 ${size}px ${FONT}`, full)) * u;
    const ly = y + size * 0.42 + 44;
    c.strokeStyle = rgba(accent, out);
    c.lineWidth = 12;
    c.lineCap = "round";
    c.beginPath();
    if (centre) { c.moveTo(x - lw / 2, ly); c.lineTo(x + lw / 2, ly); } else if (right) { c.moveTo(x, ly); c.lineTo(x + lw, ly); } else { c.moveTo(x - lw, ly); c.lineTo(x, ly); }
    c.stroke();
    c.restore();
  };

  const list = () => {
    if (!m.items.length) return word(W / 2, sideTop + 200);
    const w = sideR - sideL;
    let y = sideTop + 40;
    const lr = centre || right;
    const align: CanvasTextAlign = lr ? "left" : "right";
    if (m.main) {
      const t = m.main.replace(/\*/g, "");
      shadowed(t, ax, y + 40, 900, Math.min(76, fit(900, t, w, 76)), "#fff", out * Math.min(1, s / 0.25), al0);
      y += 90;
    }
    m.items.forEach((it, i) => {
      const a = clamp01((s - 0.2 - i * 0.32) / 0.3);
      if (a <= 0) return;
      const e = spring(a), yy = y + i * 118 + 50 + (1 - e) * 40, al = Math.min(1, a * 1.5) * out;
      const ix = lr ? sideL : sideR - 84;
      c.save();
      c.fillStyle = rgba(accent, al);
      c.beginPath();
      c.arc(ix + 42, yy - 14, 42, 0, Math.PI * 2);
      c.fill();
      c.restore();
      drawIcon(it.icon || "check", ix + 18, yy - 38, 48, `rgba(255,255,255,${al})`);
      const lab = it.number ? `${it.number}  ${it.label}` : it.label;
      shadowed(lab, lr ? ix + 104 : ix - 20, yy + 6, 700, Math.min(58, fit(700, lab, w - 110, 58)), "#fff", al, align);
    });
  };

  const endpoint = (ic: string, label: string, x: number, y: number, al: number) => {
    if (al <= 0) return;
    c.save();
    c.fillStyle = `rgba(255,255,255,${al * 0.9})`;
    c.beginPath();
    c.arc(x, y - 70, 62, 0, Math.PI * 2);
    c.fill();
    c.restore();
    drawIcon(ic || "target", x - 34, y - 104, 68, `rgba(20,20,26,${al})`);
    shadowed(label, x, y + 46, 900, Math.min(60, fit(900, label, 330, 60)), "#fff", al, "center");
  };

  const flow = () => {
    const a = m.items[0], b = m.items[m.items.length - 1];
    const la = a?.label ?? "A", lb = b && m.items.length > 1 ? b.label : m.main;
    const y = Math.max(cy + hh * 1.3, Math.min(H * 0.58, chest + hh * 0.3));
    const xa = 200, xb = W - 200;
    endpoint(a?.icon ?? "", la, xa, y, Math.min(1, s / 0.25) * out);
    const p = ease(clamp01((s - 0.25) / 0.6));
    const p0 = { x: xa + 90, y: y - 40 }, p1 = { x: W / 2, y: y - 150 }, p2 = { x: xb - 90, y: y - 40 };
    const at = (t: number) => ({ x: (1 - t) ** 2 * p0.x + 2 * (1 - t) * t * p1.x + t * t * p2.x, y: (1 - t) ** 2 * p0.y + 2 * (1 - t) * t * p1.y + t * t * p2.y });
    c.save();
    c.strokeStyle = rgba(accent, out);
    c.lineWidth = 10;
    c.lineCap = "round";
    c.setLineDash([26, 18]);
    c.lineDashOffset = s * 120;
    c.beginPath();
    for (let k = 0; k <= 40; k++) {
      const q = at((k / 40) * p);
      if (k === 0) c.moveTo(q.x, q.y); else c.lineTo(q.x, q.y);
    }
    c.stroke();
    c.restore();
    if (p > 0.02) {
      const q = at(p);
      c.save();
      c.fillStyle = rgba(accent, out * 0.35);
      c.beginPath(); c.arc(q.x, q.y, 34, 0, Math.PI * 2); c.fill();
      c.fillStyle = `rgba(255,255,255,${out})`;
      c.beginPath(); c.arc(q.x, q.y, 16, 0, Math.PI * 2); c.fill();
      c.restore();
    }
    endpoint(m.items.length > 1 ? b.icon : "", lb, xb, y, clamp01((s - 0.75) / 0.25) * out);
  };

  const versus = () => {
    const a = m.items[0]?.label ?? m.main, b = m.items[1]?.label ?? m.label;
    const y = cy + hh * 0.15;
    const ea = spring(Math.min(1, s / 0.4)), eb = spring(clamp01((s - 0.3) / 0.4));
    const lr = Math.max(200, cx - hh * 0.6 - 60), rr = Math.max(200, W - cx - hh * 0.6 - 60);
    shadowed(a, cx - hh * 0.6 - (1 - ea) * 80, y, 900, Math.min(84, fit(900, a, lr, 84)), "#fff", Math.min(1, ea) * out, "right");
    shadowed(b, cx + hh * 0.6 + (1 - eb) * 80, y, 900, Math.min(84, fit(900, b, rr, 84)), accent, Math.min(1, eb) * out, "left");
    const v = clamp01((s - 0.55) / 0.2);
    shadowed("VS", cx, cy + hh * 1.05, 900, 70 * (0.6 + 0.4 * spring(v)), "#fff", v * out, "center");
  };

  const chart = () => {
    if (m.items.length < 2) return number();
    const base = centre ? sideTop + 470 : Math.max(sideTop + 320, Math.min(chest, sideTop + 560)), w = Math.min(sideR - sideL, centre ? 600 : 520);
    const x0 = centre ? W / 2 - w / 2 : right ? sideL : sideR - w, gap = w / m.items.length, bw = gap * 0.62;
    const v = m.items.map((it, i) => Number((/(\d[\d,]*\.?\d*)/.exec(it.number)?.[1] ?? String(i + 1)).replace(/,/g, "")) || i + 1);
    const max = Math.max(...v);
    if (m.main) { const t = m.main.replace(/\*/g, ""); shadowed(t, centre ? W / 2 : right ? x0 : x0 + w, sideTop + 50, 900, Math.min(70, fit(900, t, w, 70)), "#fff", out * Math.min(1, s / 0.25), al0); }
    m.items.forEach((it, i) => {
      const g = ease(clamp01((s - 0.15 - i * 0.18) / 0.6));
      const hgt = (base - sideTop - 140) * (v[i] / max) * g, bx = x0 + i * gap;
      c.save();
      c.fillStyle = i === m.items.length - 1 ? rgba(accent, out) : `rgba(255,255,255,${out * 0.85})`;
      c.beginPath();
      c.roundRect(bx, base - hgt, bw, hgt, 14);
      c.fill();
      c.restore();
      if (it.number) shadowed(countUp(it.number, g), bx + bw / 2, base - hgt - 18, 900, 42, "#fff", g * out, "center");
      shadowed(it.label, bx + bw / 2, base + 46, 700, Math.min(34, fit(700, it.label, gap - 8, 34)), "#fff", g * out, "center");
    });
  };

  const search = () => {
    const q = m.query || m.main.replace(/\*/g, "");
    const w = 640, h = 104;
    const x = centre ? W / 2 - w / 2 : right ? Math.min(W - w - 40, cx + hh * 0.45) : Math.max(40, cx - hh * 0.45 - w), y = centre ? sideTop + 20 : Math.max(110, cy - hh * 1.2);
    const inn = spring(Math.min(1, s / 0.35)), k = 0.8 + 0.2 * inn;
    c.save();
    c.translate(x + w / 2, y + h / 2); c.scale(k, k); c.translate(-(x + w / 2), -(y + h / 2));
    c.fillStyle = `rgba(255,255,255,${0.94 * out * Math.min(1, inn)})`;
    c.shadowColor = "rgba(0,0,0,0.33)"; c.shadowBlur = 30; c.shadowOffsetY = 10;
    c.beginPath(); c.roundRect(x, y, w, h, h / 2); c.fill();
    c.shadowColor = "transparent";
    drawIcon("search", x + 30, y + 26, 52, `rgba(90,90,100,${out})`);
    const n = Math.min(q.length, Math.max(0, Math.floor((s - 0.3) / 0.05)));
    c.font = `700 ${Math.min(46, fit(700, q, w - 130, 46))}px ${FONT}`;
    c.textAlign = "left";
    c.fillStyle = `rgba(20,20,26,${out})`;
    c.fillText(q.slice(0, n) + (Math.floor(s * 2.5) % 2 === 0 && n < q.length ? "|" : ""), x + 100, y + h / 2 + 16);
    c.restore();
    m.items.slice(0, 3).forEach((it, i) => {
      const a = clamp01((s - 0.3 - q.length * 0.05 - i * 0.18) / 0.25);
      if (a > 0) shadowed(`↗ ${it.label}`, x + 34, y + h + 70 + i * 66, 700, 44, "#fff", a * out, "left");
    });
  };

  switch (m.look) {
    case "number": return number();
    case "list": return list();
    case "flow": return flow();
    case "versus": return versus();
    case "chart": return chart();
    case "search": return search();
    default: return word(cx, chest);
  }
}
