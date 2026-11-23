"use client";

import type { VideoSample, VideoSampleSink } from "mediabunny";
import { autoKey, type CapDoc, type Layer } from "@/lib/captionDoc";
import { getAsset } from "@/lib/web/library";
import { fam, H, loadFont, W } from "@/lib/web/paint";

/*
  Everything drawn over and around the speaker in a finished clip, frame by frame:
  key-word zooms, transitions between kept parts, B-roll pictures and videos, and text.
  Times are ms on the finished clip's clock (after cuts).
*/

type Ctx = OffscreenCanvasRenderingContext2D;
type Media =
  | { kind: "image"; bmp: ImageBitmap }
  | { kind: "video"; sink: VideoSampleSink; it: AsyncIterator<VideoSample> | null; cur: VideoSample | null; next: VideoSample | null; ended: boolean };

const ease = (x: number) => 1 - (1 - Math.max(0, Math.min(1, x))) ** 3;

/**
 * How much the speaker is enlarged at t: punch-ins on every other caption's key word (for that caption's length)
 * and the zoom transition where kept parts meet. doc on the finished clock.
 */
export function zoomer(doc: CapDoc, joins: number[]) {
  const amp = doc.zoom === "strong" ? 0.16 : doc.zoom === "subtle" ? 0.08 : 0;
  const zooms: [number, number][] = [];
  if (amp) {
    doc.caps.forEach((c, i) => {
      if (c.hidden || i % 2) return;
      const k = c.key === undefined ? autoKey(c.words) : c.key;
      if (k < 0 || k >= c.words.length) return;
      zooms.push([c.wordMs[k] ?? c.startMs, c.endMs]);
    });
  }
  const layers = doc.layers ?? [];
  const fullCover = (t: number) => layers.some((l) => l.kind === "media" && l.fit === "full" && t >= l.startMs && t < l.endMs);
  return (t: number) => {
    let z = 1;
    if (amp && !fullCover(t)) {
      for (const [a, b] of zooms) {
        if (t < a || t > b + 250) continue;
        const up = ease((t - a) / 250);
        const down = t > b ? 1 - ease((t - b) / 250) : 1;
        z = Math.max(z, 1 + amp * up * down);
      }
    }
    if (doc.transition === "zoom") {
      for (const j of joins) if (t >= j && t < j + 320) z *= 1 + 0.2 * (1 - ease((t - j) / 320));
    }
    return z;
  };
}

export type Composer = {
  /** How much to enlarge the speaker at t (1 = not at all) */
  zoomAt: (t: number) => number;
  /** Everything over the speaker at t: transitions, then layers */
  over: (ctx: Ctx, t: number) => Promise<void>;
  close: () => void;
};

/** doc: already on the finished clock (throughCuts); joins: where kept parts meet, ms */
export async function composer(doc: CapDoc, language: string, joins: number[]): Promise<Composer> {
  const { Input, BlobSource, ALL_FORMATS, VideoSampleSink } = await import("mediabunny");
  const layers = doc.layers ?? [];
  const media = new Map<string, Media>();
  for (const l of layers) {
    if (l.kind !== "media" || media.has(l.id)) continue;
    const a = await getAsset(l.asset);
    if (!a) continue;
    if (!l.video) {
      media.set(l.id, { kind: "image", bmp: await createImageBitmap(a.blob) });
    } else {
      const input = new Input({ source: new BlobSource(a.blob), formats: ALL_FORMATS });
      const track = await input.getPrimaryVideoTrack();
      if (track && (await track.canDecode())) media.set(l.id, { kind: "video", sink: new VideoSampleSink(track), it: null, cur: null, next: null, ended: false });
    }
  }
  if (layers.some((l) => l.kind === "text")) {
    await Promise.all(["InterTight.ttf", language === "te" ? "AnekTelugu.ttf" : language === "hi" ? "AnekDevanagari.ttf" : language === "ta" ? "AnekTamil.ttf" : ""].filter(Boolean).map((f) => loadFont(f).catch(() => undefined)));
  }

  const cutJoins = joins;
  const zoomAt = zoomer(doc, joins);

  async function videoFrame(m: Extract<Media, { kind: "video" }>, sec: number): Promise<VideoSample | null> {
    if (!m.it) {
      m.it = m.sink.samples(0)[Symbol.asyncIterator]();
      const a = await m.it.next();
      m.cur = a.done ? null : a.value;
      const b = await m.it.next();
      m.next = b.done ? null : b.value;
    }
    while (m.next && m.next.timestamp <= sec + 1e-4) {
      m.cur?.close();
      m.cur = m.next;
      const n = await m.it.next();
      m.next = n.done ? null : n.value;
    }
    return m.cur;
  }

  function drawMedia(ctx: Ctx, src: CanvasImageSource | VideoSample, sw: number, sh: number, l: Extract<Layer, { kind: "media" }>, t: number, k: number) {
    const life = (t - l.startMs) / Math.max(1, l.endMs - l.startMs);
    const push = l.video ? 1 : 1 + 0.06 * life; // slow push on still pictures
    const put = (dx: number, dy: number, dw: number, dh: number) => {
      // cover the box, centred
      const s = Math.max(dw / sw, dh / sh) * push;
      const cw = dw / s, ch = dh / s;
      const sx = (sw - cw) / 2, sy = (sh - ch) / 2;
      if ("draw" in src) src.draw(ctx, sx, sy, cw, ch, dx, dy, dw, dh);
      else ctx.drawImage(src, sx, sy, cw, ch, dx, dy, dw, dh);
    };
    ctx.save();
    ctx.globalAlpha = k;
    if (l.fit === "full") {
      const s = 1.04 - 0.04 * k;
      ctx.translate(W / 2, H / 2);
      ctx.scale(s, s);
      ctx.translate(-W / 2, -H / 2);
      put(0, 0, W, H);
    } else if (l.fit === "top") {
      ctx.translate(0, -40 * (1 - k));
      put(0, 0, W, H / 2);
    } else {
      // A card in the upper part of the frame
      const w = 900, h = Math.min(H * 0.42, (w * sh) / sw);
      const x = (W - w) / 2, y = H * 0.12 + 30 * (1 - k);
      ctx.shadowColor = "rgba(0,0,0,.5)";
      ctx.shadowBlur = 40;
      ctx.fillStyle = "#fff";
      ctx.beginPath();
      ctx.roundRect(x - 8, y - 8, w + 16, h + 16, 34);
      ctx.fill();
      ctx.shadowColor = "transparent";
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, 28);
      ctx.clip();
      put(x, y, w, h);
    }
    ctx.restore();
  }

  function drawText(ctx: Ctx, l: Extract<Layer, { kind: "text" }>, k: number) {
    const size = (l.style === "title" ? 88 : l.style === "box" ? 70 : 60) * l.size;
    const indic = language === "te" ? "AnekTelugu.ttf" : language === "hi" ? "AnekDevanagari.ttf" : language === "ta" ? "AnekTamil.ttf" : "";
    ctx.save();
    ctx.font = `${l.style === "plain" ? 600 : 800} ${size}px "${fam("InterTight.ttf")}"${indic ? `, "${fam(indic)}"` : ""}, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    // wrap to the frame's width
    const lines: string[] = [];
    for (const para of l.text.split("\n")) {
      let line = "";
      for (const w of para.split(/\s+/)) {
        const next = line ? `${line} ${w}` : w;
        if (ctx.measureText(next).width > 880 && line) {
          lines.push(line);
          line = w;
        } else line = next;
      }
      lines.push(line);
    }
    const lh = size * 1.15;
    const cx = l.x * W, cy = l.y * H + (1 - k) * 30;
    ctx.globalAlpha = k;
    if (l.style === "box") {
      const bw = Math.max(...lines.map((s) => ctx.measureText(s).width)) + size * 0.9;
      const bh = lh * lines.length + size * 0.6;
      ctx.fillStyle = "#fff";
      ctx.beginPath();
      ctx.roundRect(cx - bw / 2, cy - bh / 2, bw, bh, size * 0.35);
      ctx.fill();
      ctx.fillStyle = "#0d0d11";
    } else {
      ctx.shadowColor = "rgba(0,0,0,.7)";
      ctx.shadowBlur = size * 0.3;
      ctx.shadowOffsetY = size * 0.05;
      ctx.fillStyle = "#fff";
    }
    lines.forEach((s, i) => ctx.fillText(s, cx, cy + (i - (lines.length - 1) / 2) * lh));
    ctx.restore();
  }

  return {
    zoomAt,
    async over(ctx, t) {
      // Layers, in the order they were added
      for (const l of layers) {
        if (t < l.startMs || t >= l.endMs) continue;
        const k = Math.min(ease((t - l.startMs) / 220), Math.min(1, (l.endMs - t) / 150));
        if (l.kind === "text") drawText(ctx, l, k);
        else {
          const m = media.get(l.id);
          if (!m) continue;
          if (m.kind === "image") drawMedia(ctx, m.bmp, m.bmp.width, m.bmp.height, l, t, k);
          else {
            const f = await videoFrame(m, (t - l.startMs) / 1000);
            if (f) drawMedia(ctx, f, f.displayWidth, f.displayHeight, l, t, k);
          }
        }
      }
      // Transitions where kept parts meet
      for (const j of cutJoins) {
        if (doc.transition === "fade" && Math.abs(t - j) < 160) {
          ctx.fillStyle = `rgba(0,0,0,${1 - Math.abs(t - j) / 160})`;
          ctx.fillRect(0, 0, W, H);
        } else if (doc.transition === "flash" && t >= j && t < j + 200) {
          ctx.fillStyle = `rgba(255,255,255,${0.85 * (1 - (t - j) / 200)})`;
          ctx.fillRect(0, 0, W, H);
        }
      }
    },
    close() {
      for (const m of media.values()) {
        if (m.kind === "image") m.bmp.close();
        else {
          m.cur?.close();
          m.next?.close();
        }
      }
    },
  };
}
