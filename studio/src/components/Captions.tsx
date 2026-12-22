import React from "react";
import { AbsoluteFill, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { fontFamily } from "../fonts";
import type { CaptionPage } from "../layout";
import { WIPE_IN, WIPE_OUT } from "../stylepacks/PackScene";
import { themeOf } from "../stylepacks/themes";
import { StackCaption } from "../talk/Stage";
import { isActive, placeSegments } from "../timeline";
import type { EditProps } from "../types";

const plain = (word: string) => word.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");

export const Captions: React.FC<{ props: EditProps; pages: CaptionPage[] }> = ({ props, pages }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const page = pages.find((p) => isActive(t, p));
  if (!page) return null;
  const style = props.captions?.style ?? {};
  const mode = style.mode ?? "highlight";
  const keywords = new Set((props.captions?.highlight ?? []).map(plain));
  const family = fontFamily(style.font ?? props.theme?.font);
  const accent = props.theme?.accent ?? "#FFD60A";
  if (mode === "phrase") return <Phrase props={props} page={page} keywords={keywords} family={family} />;
  if (mode === "stack") return <StackCaption props={props} page={page} keywords={keywords} />;
  const enter = spring({ frame: frame - Math.round(page.start * fps), fps, config: { damping: 16, stiffness: 220 }, durationInFrames: 6 });
  const { rect } = page.box;
  return (
    <AbsoluteFill>
      <div
        style={{
          position: "absolute",
          left: rect.x,
          top: rect.y,
          width: rect.w,
          height: rect.h,
          display: "flex",
          flexWrap: "wrap",
          alignContent: "center",
          justifyContent: "center",
          columnGap: page.fontSize * 0.34,
          transform: `scale(${0.92 + 0.08 * enter})`,
          fontFamily: family,
          fontWeight: 900,
          fontSize: page.fontSize,
          lineHeight: 1.22,
          textTransform: style.uppercase ? "uppercase" : "none",
        }}
      >
        {page.words.map((word, i) => {
          const next = page.words[i + 1]?.start ?? page.end;
          const active = t >= word.start && t < next;
          const key = word.highlight || keywords.has(plain(word.text));
          const color = key
            ? style.highlightColor ?? accent
            : active && mode === "highlight"
              ? style.activeColor ?? accent
              : style.color ?? "#FFFFFF";
          return (
            <span
              key={i}
              style={{
                display: "inline-block",
                color,
                opacity: mode === "reveal" && t < word.start ? 0 : 1,
                transform: `scale(${active ? 1.07 : 1})`,
                position: "relative",
              }}
            >
              {/* Outline and letters are two layers: older Android web engines draw an outline over the letters */}
              <span style={{ WebkitTextStroke: `${page.fontSize * 0.14}px ${style.strokeColor ?? "#000000"}`, color: style.strokeColor ?? "#000000", textShadow: "0 4px 18px rgba(0,0,0,0.45)" }}>{word.text}</span>
              <span style={{ position: "absolute", left: 0, top: 0 }}>{word.text}</span>
            </span>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};

/** Style-pack captions: no outline, no word pop, the whole short page fades in with one keyword coloured. */
const Phrase: React.FC<{ props: EditProps; page: CaptionPage; keywords: Set<string>; family: string }> = ({
  props,
  page,
  keywords,
  family,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const style = props.captions?.style ?? {};
  const theme = themeOf(props.theme?.pack);
  const placed = placeSegments(props.segments, props.fps);
  const segment = placed.find((s) => frame >= s.fromFrame && frame < s.fromFrame + s.frames);
  const alt = segment?.data?.tone === "alt" ? theme?.alt : undefined;
  // Step aside while the wipe panel crosses a scene change.
  let clear = 1;
  if (segment?.scene === "pack") {
    const local = frame - segment.fromFrame;
    if (placed[segment.index - 1]?.scene === "pack") {
      clear = Math.min(clear, Math.max(0, local - WIPE_IN + 3) / 3);
    }
    if (placed[segment.index + 1]?.scene === "pack") {
      clear = Math.min(clear, Math.max(0, segment.frames - WIPE_OUT - local) / 3);
    }
  }
  // A page whose words were all spoken in the previous scene must not linger into this one.
  if (segment && page.words[page.words.length - 1].start * fps < segment.fromFrame) clear = 0;
  const enter = Math.min(1, (frame - Math.round(page.start * fps) + 1) / 5);
  // With no keyword given, colour the longest word on the page.
  const marked = page.words.map((w) => Boolean(w.highlight) || keywords.has(plain(w.text)));
  if (!marked.includes(true)) {
    const lengths = page.words.map((w) => plain(w.text).length);
    marked[lengths.indexOf(Math.max(...lengths))] = true;
  }
  const { rect } = page.box;
  return (
    <AbsoluteFill>
      <div
        style={{
          position: "absolute",
          left: rect.x,
          top: rect.y,
          width: rect.w,
          height: rect.h,
          display: "flex",
          flexWrap: "wrap",
          alignContent: "center",
          justifyContent: "center",
          columnGap: page.fontSize * 0.26,
          opacity: Math.min(enter, clear),
          translate: `0px ${Math.round((1 - enter) * 10)}px`,
          fontFamily: family,
          fontWeight: theme?.captionWeight ?? 800,
          fontSize: page.fontSize,
          lineHeight: 1.18,
          textTransform: style.uppercase ? "uppercase" : "none",
        }}
      >
        {page.words.map((word, i) => (
          <span
            key={i}
            style={{
              display: "inline-block",
              color: marked[i]
                ? alt?.accent ?? style.highlightColor ?? props.theme?.accent ?? "#FFD60A"
                : alt?.ink ?? style.color ?? "#FFFFFF",
            }}
          >
            {word.text}
          </span>
        ))}
      </div>
    </AbsoluteFill>
  );
};
