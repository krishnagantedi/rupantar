import type { EditProps, Segment } from "./types";

export type PlacedSegment = Segment & { index: number; fromFrame: number; frames: number };

export const segmentSeconds = (s: Segment): number => {
  if (s.type === "image" || !s.src) {
    return s.duration ?? (s.out !== undefined ? s.out - (s.in ?? 0) : 3);
  }
  const speed = s.speed ?? 1;
  if (s.out !== undefined) return (s.out - (s.in ?? 0)) / speed;
  if (s.duration !== undefined) return s.duration;
  throw new Error(`Segment ${s.src} needs "out" (render.py fills it in automatically)`);
};

/** Frame positions are rounded from cumulative seconds so rounding errors never add up. */
export const placeSegments = (segments: Segment[], fps: number): PlacedSegment[] => {
  let t = 0;
  return segments.map((s, index) => {
    const fromFrame = Math.round(t * fps);
    t += segmentSeconds(s);
    return { ...s, index, fromFrame, frames: Math.max(1, Math.round(t * fps) - fromFrame) };
  });
};

export const totalFrames = (props: EditProps): number => {
  const placed = placeSegments(props.segments, props.fps);
  if (placed.length) {
    const last = placed[placed.length - 1];
    return last.fromFrame + last.frames;
  }
  const ends = [
    ...(props.titles ?? []),
    ...(props.cards ?? []),
    ...(props.highlights ?? []),
    ...(props.captions?.words ?? []),
  ].map((x) => x.end);
  return Math.max(1, Math.round(Math.max(3, ...ends) * props.fps));
};

export const isActive = (t: number, item: { start: number; end: number }) => t >= item.start && t < item.end;
