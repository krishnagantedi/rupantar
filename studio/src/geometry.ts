// Where things are on screen: safe zones, the footage panel, the face, and placement that avoids it.
import type { EditProps, FaceData, Format, Zoom } from "./types";
import { isActive, type PlacedSegment } from "./timeline";

export type Rect = { x: number; y: number; w: number; h: number };

export const SIZE: Record<Format, { width: number; height: number }> = {
  "9:16": { width: 1080, height: 1920 },
  "16:9": { width: 1920, height: 1080 },
};

/** 9:16: top 15% and bottom 20% stay clear for platform buttons and text. */
export const safeZone = (format: Format): Rect => {
  const { width, height } = SIZE[format];
  if (format === "9:16") {
    return { x: width * 0.07, y: height * 0.15, w: width * 0.81, h: height * 0.65 };
  }
  return { x: width * 0.05, y: height * 0.06, w: width * 0.9, h: height * 0.86 };
};

export const overlapArea = (a: Rect, b: Rect) =>
  Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) *
  Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

/** The footage panel. Full frame unless a split screen is active. */
export const panels = (props: EditProps, t: number): { speaker: Rect; media: Rect | null; split: number } => {
  const { width, height } = SIZE[props.format];
  const index = (props.splits ?? []).findIndex((s) => isActive(t, s));
  if (index < 0) return { speaker: { x: 0, y: 0, w: width, h: height }, media: null, split: -1 };
  const vertical = props.format === "9:16";
  const first: Rect = vertical ? { x: 0, y: 0, w: width, h: height / 2 } : { x: 0, y: 0, w: width / 2, h: height };
  const second: Rect = vertical
    ? { x: 0, y: height / 2, w: width, h: height / 2 }
    : { x: width / 2, y: 0, w: width / 2, h: height };
  const speakerFirst = props.splits![index].speaker === "first";
  return { speaker: speakerFirst ? first : second, media: speakerFirst ? second : first, split: index };
};

const faceFor = (props: EditProps, src?: string): FaceData | undefined =>
  props.faces?.find((f) => f.source === src);

const median = (values: number[]) => {
  const v = [...values].sort((a, b) => a - b);
  return v[Math.floor(v.length / 2)];
};

/** Typical face centre over a segment, so the crop stays still instead of chasing every movement. */
export const segmentFaceCentre = (props: EditProps, seg: PlacedSegment) => {
  const face = faceFor(props, seg.src);
  if (!face) return null;
  const from = seg.in ?? 0;
  const to = seg.out ?? from + (seg.frames / props.fps) * (seg.speed ?? 1);
  const boxes = face.samples.filter((s) => s.box && s.t >= from && s.t <= to).map((s) => s.box!);
  if (!boxes.length) return null;
  return {
    x: median(boxes.map((b) => b[0] + b[2] / 2)),
    y: median(boxes.map((b) => b[1] + b[3] / 2)),
    face,
  };
};

/** CSS object-position fractions for a segment inside a panel. */
export const focusFor = (props: EditProps, seg: PlacedSegment, panel: Rect) => {
  if (seg.focus) return seg.focus;
  const c = segmentFaceCentre(props, seg);
  if (!c) return { x: 0.5, y: 0.5 };
  const s = Math.max(panel.w / c.face.width, panel.h / c.face.height);
  const rw = c.face.width * s;
  const rh = c.face.height * s;
  const solve = (size: number, rendered: number, centre: number, target: number) =>
    Math.abs(size - rendered) < 1
      ? 0.5
      : Math.min(1, Math.max(0, (size * target - centre * rendered) / (size - rendered)));
  return { x: solve(panel.w, rw, c.x, 0.5), y: solve(panel.h, rh, c.y, 0.4) };
};

export const zoomAt = (props: EditProps, t: number, fallback: { x: number; y: number }) => {
  const z: Zoom | undefined = props.zooms?.find((item) => isActive(t, item));
  if (!z) return { scale: 1, x: fallback.x, y: fallback.y };
  let k = 1;
  if (z.ease === "smooth") {
    const ramp = Math.min(0.35, (z.end - z.start) / 2);
    const inK = Math.min(1, (t - z.start) / ramp);
    const outK = Math.min(1, (z.end - t) / ramp);
    const m = Math.max(0, Math.min(inK, outK));
    k = m * m * (3 - 2 * m);
  }
  return { scale: 1 + (z.scale - 1) * k, x: z.x ?? fallback.x, y: z.y ?? fallback.y };
};

export const segmentAt = (placed: PlacedSegment[], frame: number) =>
  placed.find((s) => frame >= s.fromFrame && frame < s.fromFrame + s.frames) ?? placed[placed.length - 1];

/** Footage layout at one moment: panel, crop and zoom. Used by the video AND by face mapping. */
export const footageView = (props: EditProps, placed: PlacedSegment[], t: number, seg?: PlacedSegment) => {
  const current = seg ?? segmentAt(placed, Math.floor(t * props.fps + 1e-6));
  const { speaker } = panels(props, t);
  if (!current) return null;
  const focus = focusFor(props, current, speaker);
  const c = segmentFaceCentre(props, current);
  let origin = { x: 0.5, y: 0.4 };
  if (c) {
    const s = Math.max(speaker.w / c.face.width, speaker.h / c.face.height);
    origin = {
      x: ((speaker.w - c.face.width * s) * focus.x + c.x * c.face.width * s) / speaker.w,
      y: ((speaker.h - c.face.height * s) * focus.y + c.y * c.face.height * s) / speaker.h,
    };
  }
  const zoom = zoomAt(props, t, origin);
  return { segment: current, panel: speaker, focus, zoom };
};

/** Face rectangle in output pixels at time t (with padding), or null. */
export const faceRectAt = (props: EditProps, placed: PlacedSegment[], t: number): Rect | null => {
  const view = footageView(props, placed, t);
  if (!view) return null;
  const { segment, panel, focus, zoom } = view;
  const face = faceFor(props, segment.src);
  if (!face || !face.samples.length) return null;
  const local = t - segment.fromFrame / props.fps;
  const sourceTime = (segment.in ?? 0) + local * (segment.speed ?? 1);
  let best = face.samples[0];
  for (const s of face.samples) if (Math.abs(s.t - sourceTime) < Math.abs(best.t - sourceTime)) best = s;
  if (!best.box || Math.abs(best.t - sourceTime) > 1) return null;
  const fit = segment.fit === "contain" ? Math.min : Math.max;
  const s = fit(panel.w / face.width, panel.h / face.height);
  const rw = face.width * s;
  const rh = face.height * s;
  const [bx, by, bw, bh] = best.box;
  const zx = zoom.x * panel.w;
  const zy = zoom.y * panel.h;
  const map = (v: number, o: number) => o + (v - o) * zoom.scale;
  const left = map((panel.w - rw) * focus.x + bx * rw, zx);
  const top = map((panel.h - rh) * focus.y + by * rh, zy);
  const w = bw * rw * zoom.scale;
  const h = bh * rh * zoom.scale;
  // Detector boxes cover brows to chin; pad for forehead, hair and chin.
  return { x: panel.x + left - w * 0.1, y: panel.y + top - h * 0.35, w: w * 1.2, h: h * 1.5 };
};

/** Union of face rectangles over a time range, so text holds one position while it is visible. */
export const faceRectOver = (props: EditProps, placed: PlacedSegment[], start: number, end: number) => {
  let union: Rect | null = null;
  for (let t = start; t < end; t += 0.2) {
    const r = faceRectAt(props, placed, t);
    if (!r) continue;
    if (!union) {
      union = r;
      continue;
    }
    const x = Math.min(union.x, r.x);
    const y = Math.min(union.y, r.y);
    union = {
      x,
      y,
      w: Math.max(union.x + union.w, r.x + r.w) - x,
      h: Math.max(union.y + union.h, r.y + r.h) - y,
    };
  }
  return union;
};

export type Placement = { left: number; top: number; scale: number; overlaps: boolean };

/**
 * Pick a position inside the safe zone that does not cover any of the `avoid` rectangles.
 * Tries the preferred spot, then the nearest free spot above, below or (for narrow items without a
 * fixed x) beside them, shrinking down to 60% if needed.
 */
export const placeBlock = (
  format: Format,
  preferredCentre: number,
  size: { w: number; h: number; x?: number },
  avoid: (Rect | null)[],
  scales: number[] = [1, 0.85, 0.7, 0.6],
): Placement => {
  const safe = safeZone(format);
  const { height } = SIZE[format];
  const blockers = avoid.filter((r): r is Rect => r !== null);
  const clamp = (top: number, h: number) => Math.min(Math.max(top, safe.y), safe.y + safe.h - h);
  let fallback: (Placement & { area: number }) | null = null;
  for (const scale of scales) {
    const w = size.w * scale;
    const h = size.h * scale;
    const centred = size.x ?? safe.x + (safe.w - w) / 2;
    const lefts = size.x !== undefined ? [size.x] : [centred, safe.x, safe.x + safe.w - w];
    const preferred = clamp(preferredCentre * height - h / 2, h);
    const tops = [preferred, safe.y, safe.y + safe.h - h];
    for (const b of blockers) tops.push(clamp(b.y + b.h + 8, h), clamp(b.y - h - 8, h));
    const spots = lefts.flatMap((left) => tops.map((top) => ({ left, top })));
    // Staying centred matters more than staying at the preferred height.
    const cost = (s: { left: number; top: number }) => Math.abs(s.top - preferred) + 1.5 * Math.abs(s.left - centred);
    spots.sort((a, b) => cost(a) - cost(b));
    for (const { left, top } of spots) {
      const area = blockers.reduce((sum, b) => sum + overlapArea({ x: left, y: top, w, h }, b), 0);
      if (area === 0) return { left, top, scale, overlaps: false };
      // Covering less matters; compare as a share of the item so smaller sizes are not favoured unfairly.
      if (!fallback || area / (w * h) < fallback.area) {
        fallback = { left, top, scale, overlaps: true, area: area / (w * h) };
      }
    }
  }
  return { left: fallback!.left, top: fallback!.top, scale: fallback!.scale, overlaps: true };
};
