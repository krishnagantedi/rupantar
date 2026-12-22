// Backdrops, the caption renderer, cut effects and the edit.json defaults for talk styles.
import React from "react";
import { AbsoluteFill, random, useCurrentFrame, useVideoConfig } from "remotion";
import type { CaptionPage } from "../layout";
import { placeSegments, type PlacedSegment } from "../timeline";
import type { EditProps } from "../types";
import { fitStack, pageLines, Stack } from "./Stack";
import { talkOf, type CutType, type TalkStyle } from "./styles";

/** Turns "theme": {"talk": ...} into defaults. Anything set in edit.json still wins. */
export const applyTalk = (props: EditProps): EditProps => {
  const style = talkOf(props.theme?.talk);
  if (!style) return props;
  if (props.format !== "9:16") throw new Error("Talk styles are designed for 9:16 only.");
  return {
    ...props,
    theme: { font: style.faces.hero.font, accent: style.accent, ...props.theme },
    // The backdrop colours are exact, so no default grade or vignette.
    grade: { brightness: 1, contrast: 1, saturation: 1, warmth: 0, vignette: 0, ...props.grade },
    captions: props.captions && {
      ...props.captions,
      style: { mode: "stack", maxWords: 4, maxChars: 22, ...props.captions.style },
    },
  };
};

export const Backdrop: React.FC<{ style: TalkStyle }> = ({ style }) => {
  const b = style.backdrop;
  return (
    <AbsoluteFill style={{ background: b.background }}>
      {b.pattern ? <AbsoluteFill style={{ backgroundImage: b.pattern, backgroundSize: "44px 44px", maskImage: "radial-gradient(circle at 50% 42%, #000 0%, transparent 52%)" }} /> : null}
      {b.spot ? (
        <>
          {/* Blur the wrapper, so the cone's clipped edges come out soft. */}
          <AbsoluteFill style={{ filter: "blur(48px)" }}>
            <AbsoluteFill style={{ background: "linear-gradient(180deg, rgba(255,255,255,0.28), rgba(255,255,255,0.03) 62%, transparent)", clipPath: "polygon(43% 0, 57% 0, 86% 82%, 14% 82%)" }} />
          </AbsoluteFill>
          <AbsoluteFill style={{ background: "radial-gradient(ellipse 52% 9% at 50% 84%, rgba(235,238,225,0.55), transparent 72%)" }} />
        </>
      ) : null}
      {b.floor ? <AbsoluteFill style={{ background: `radial-gradient(ellipse 36% 4% at 50% 88%, ${b.floor}, transparent 75%)` }} /> : null}
    </AbsoluteFill>
  );
};

const segmentNow = (placed: PlacedSegment[], frame: number) => placed.find((s) => frame >= s.fromFrame && frame < s.fromFrame + s.frames);

/** Contrast shade over real footage. */
export const Shade: React.FC<{ props: EditProps; placed: PlacedSegment[] }> = ({ props, placed }) => {
  const frame = useCurrentFrame();
  const segment = segmentNow(placed, frame);
  const style = talkOf(segment?.talk ?? props.theme?.talk);
  if (!style || !segment?.src || segment.backdrop) return null;
  return <AbsoluteFill style={{ background: style.shade }} />;
};

export const StackCaption: React.FC<{ props: EditProps; page: CaptionPage; keywords: Set<string> }> = ({ props, page, keywords }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const placed = placeSegments(props.segments, props.fps);
  const segment = segmentNow(placed, frame);
  // The page keeps the style of the segment it started in.
  const style = talkOf(segmentNow(placed, Math.round(page.start * fps))?.talk ?? props.theme?.talk);
  if (!style) throw new Error('Caption mode "stack" needs "theme": { "talk": "..." }.');
  const { rect, scale } = page.box;
  const lines = fitStack(pageLines(page.words, keywords, style), style, rect.w * 0.96, scale).lines;
  const turn = Math.round(page.start * 3);
  const out = Math.min(1, Math.max(0, (page.end * fps - frame) / 3));
  return (
    <AbsoluteFill>
      <div style={{ position: "absolute", left: rect.x, top: rect.y, width: rect.w, height: rect.h, display: "flex", flexDirection: "column", justifyContent: "center", opacity: out }}>
        <Stack style={style} colors={segment?.backdrop ? style.onBackdrop : style.onFootage} lines={lines} t={frame / fps} turn={turn} />
      </div>
    </AbsoluteFill>
  );
};

const REACH: Record<CutType, number> = { whip: 5, blur: 6, zoom: 5, pixel: 6, flash: 5, none: 0 };

/** The cut effect around the nearest segment start: k is 1 on the cut and 0 outside its reach. */
const cutAt = (props: EditProps, placed: PlacedSegment[], base: TalkStyle, frame: number) => {
  for (const s of placed.slice(1)) {
    if (s.transition) continue;
    const style = talkOf(s.talk) ?? base;
    const type = s.cut ?? style.cut;
    const d = frame - s.fromFrame;
    if (Math.abs(d) < REACH[type]) return { type, d, k: 1 - Math.abs(d) / REACH[type], index: s.index, accent: style.accent };
  }
  return null;
};

export const Cuts: React.FC<{ props: EditProps; placed: PlacedSegment[]; children: React.ReactNode }> = ({ props, placed, children }) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const style = talkOf(props.theme?.talk);
  if (!style || props.layer === "graphics") return <>{children}</>;
  const cut = cutAt(props, placed, style, frame);
  let css: React.CSSProperties = {};
  if (cut?.type === "whip") {
    // The scale covers the shift, so no edge ever shows.
    css = { translate: `0px ${(cut.d < 0 ? -1 : 1) * cut.k * cut.k * 260}px`, scale: String(1 + cut.k * 0.32), filter: `url(#whip) blur(${cut.k * 3}px)` };
  } else if (cut?.type === "blur") {
    css = { filter: `blur(${cut.k * 30}px)`, scale: String(1 + cut.k * 0.06) };
  } else if (cut?.type === "zoom") {
    css = { filter: `blur(${cut.k * 18}px)`, scale: String(1 + cut.k * 0.22) };
  }
  const cell = 135;
  const columns = Math.ceil(width / cell);
  return (
    <AbsoluteFill style={{ background: "#000" }}>
      {cut?.type === "whip" ? (
        <svg width="0" height="0">
          <filter id="whip" x="0" y="-20%" width="100%" height="140%">
            <feGaussianBlur stdDeviation={`0 ${cut.k * 55}`} />
          </filter>
        </svg>
      ) : null}
      <AbsoluteFill style={{ background: "#000", ...css }}>{children}</AbsoluteFill>
      {cut?.type === "flash" ? <AbsoluteFill style={{ background: cut.accent, opacity: Math.min(1, cut.k * 1.15) }} /> : null}
      {cut?.type === "pixel"
        ? Array.from({ length: columns * Math.ceil(height / cell) }, (_, i) =>
            random(`px${cut.index}-${i}`) < cut.k * 0.85 ? (
              <div key={i} style={{ position: "absolute", left: (i % columns) * cell, top: Math.floor(i / columns) * cell, width: cell, height: cell, background: cut.accent, opacity: 0.55 + random(`po${i}`) * 0.45 }} />
            ) : null,
          )
        : null}
    </AbsoluteFill>
  );
};
