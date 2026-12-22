// One data-driven scene: { "scene": "pack", "duration": 3.5, "data": {...} }.
import { measureText } from "@remotion/layout-utils";
import React from "react";
import { AbsoluteFill, Easing, interpolate, useCurrentFrame } from "remotion";
import { Block, type PackBlock } from "./blocks";
import { card, CLAMP, Icon, lookFor, Rise, useProgress, type Look } from "./parts";
import type { Theme } from "./themes";

export type PackData = {
  tone?: "main" | "alt";
  kicker?: string;
  /** Second, quieter chip next to the kicker. */
  tag?: string;
  /** *Words between stars* take the accent colour. "\n" starts a new line. */
  title: string;
  /** Draw a line under the accent words (default true). */
  underline?: boolean;
  subtitle?: string;
  /** Huge faint word behind the header. */
  ghost?: string;
  block?: PackBlock;
  footer?: { text: string; button?: string; icon?: string };
};

/** Content column: inside the 9:16 safe zone and above the captions. */
export const COLUMN = { left: 76, top: 288, width: 875, height: 1010 };
export const WIPE_IN = 6;
export const WIPE_OUT = 5;

type Part = { text: string; accent: boolean };

const parseTitle = (title: string): Part[][] => {
  let accent = false;
  return title.split("\n").map((line) => {
    const parts: Part[] = [];
    line.split("*").forEach((text, i) => {
      if (i > 0) accent = !accent;
      if (text) parts.push({ text, accent });
    });
    return parts;
  });
};

const Headline: React.FC<{ look: Look; data: PackData }> = ({ look, data }) => {
  const { theme, tone, heading } = look;
  const lines = parseTitle(data.title);
  if (lines.length > 3) throw new Error(`Pack title has ${lines.length} lines; 3 is the most that fits.`);
  const widest = Math.max(
    ...lines.map(
      (l) =>
        measureText({
          text: l.map((p) => p.text).join(""),
          fontFamily: heading,
          fontSize: theme.headingSize,
          fontWeight: theme.headingWeight,
          letterSpacing: `${theme.headingTracking}em`,
        }).width,
    ),
  );
  // Shrink to fit, so a long headline never runs off the frame.
  const size = Math.floor(theme.headingSize * Math.min(1, (COLUMN.width - 12) / widest));
  const underline = useProgress(11, 12);
  return (
    <div style={{ fontFamily: heading, fontWeight: theme.headingWeight, fontSize: size, lineHeight: 1.08, letterSpacing: `${theme.headingTracking}em` }}>
      {lines.map((line, i) => (
        <Rise key={i} at={3 + i * 3} style={{ whiteSpace: "pre" }}>
          {line.map((part, k) => (
            <span key={k} style={{ position: "relative", display: "inline-block", color: part.accent ? tone.accent : tone.ink }}>
              {part.text}
              {part.accent && data.underline !== false ? (
                <span style={{ position: "absolute", left: 0, bottom: -2, height: Math.max(5, size * 0.065), width: `${underline * 100}%`, borderRadius: 4, background: `linear-gradient(90deg, ${tone.accent}, ${tone.accent2})` }} />
              ) : null}
            </span>
          ))}
        </Rise>
      ))}
    </div>
  );
};

const Kicker: React.FC<{ look: Look; text: string; tag?: string }> = ({ look, text, tag }) => {
  const { theme, tone } = look;
  const dark = theme.kicker === "dark" && tone === theme.main;
  const style: React.CSSProperties = dark
    ? { background: tone.ink, color: tone.bg }
    : theme.kicker === "outline"
      ? { background: tone.glow, border: `2px solid ${tone.accent}`, color: tone.accentText }
      : { ...card(look), borderRadius: 999, color: tone.accentText };
  return (
    <Rise at={0} distance={16} style={{ display: "flex", alignItems: "center", gap: 18 }}>
      <div style={{ ...style, borderRadius: 999, padding: "12px 26px", fontSize: 28, fontWeight: 700, letterSpacing: 2.5, textTransform: "uppercase", display: "flex", alignItems: "center", gap: 12, whiteSpace: "nowrap" }}>
        <span style={{ width: 12, height: 12, borderRadius: 6, background: tone.accent }} />
        {text}
      </div>
      {tag ? <div style={{ fontSize: 28, fontWeight: 700, color: tone.muted, whiteSpace: "nowrap" }}>{tag}</div> : null}
    </Rise>
  );
};

const Backdrop: React.FC<{ look: Look }> = ({ look }) => {
  const { theme, tone } = look;
  const pattern: React.CSSProperties =
    theme.pattern === "dots"
      ? { backgroundImage: `radial-gradient(circle, ${tone.pattern} 2px, transparent 2.6px)`, backgroundSize: "48px 48px" }
      : { backgroundImage: `linear-gradient(${tone.pattern} 2px, transparent 2px), linear-gradient(90deg, ${tone.pattern} 2px, transparent 2px)`, backgroundSize: "96px 96px" };
  return (
    <AbsoluteFill style={{ backgroundColor: tone.bg }}>
      {/* The pattern fades out before the captions. */}
      <AbsoluteFill style={{ ...pattern, maskImage: "linear-gradient(#000 60%, transparent 73%)" }} />
      <AbsoluteFill style={{ background: `radial-gradient(ellipse 70% 42% at 55% 36%, ${tone.glow}, transparent 70%)` }} />
    </AbsoluteFill>
  );
};

/** Solid accent panel crossing left to right; it fully covers the frame on the cut itself. */
const Wipe: React.FC<{ color: string; frames: number; enter: boolean; exit: boolean }> = ({ color, frames, enter, exit }) => {
  const frame = useCurrentFrame();
  let x: number | null = null;
  if (enter && frame < WIPE_IN) x = interpolate(frame, [0, WIPE_IN], [0, 100], { ...CLAMP, easing: Easing.in(Easing.quad) });
  if (exit && frame >= frames - WIPE_OUT) x = interpolate(frame, [frames - WIPE_OUT, frames - 1], [-100, 0], { ...CLAMP, easing: Easing.out(Easing.quad) });
  return x === null ? null : <AbsoluteFill style={{ background: color, translate: `${x}% 0px` }} />;
};

export const PackScene: React.FC<{ theme: Theme; data: PackData; frames: number; enter: boolean; exit: boolean }> = ({
  theme,
  data,
  frames,
  enter,
  exit,
}) => {
  // An empty background for several seconds was one of the reference faults.
  if (!data?.title) throw new Error('Every pack scene needs "data.title".');
  const tone = data.tone === "alt" ? theme.alt : theme.main;
  if (!tone) throw new Error('This style pack has no "alt" tone.');
  const look = lookFor(theme, tone);
  const ghostSize = data.ghost ? Math.min(220, Math.floor(980 / (data.ghost.length * 0.68))) : 0;
  return (
    <AbsoluteFill style={{ fontFamily: look.body, color: tone.ink }}>
      <Backdrop look={look} />
      {data.ghost ? (
        <div style={{ position: "absolute", right: 30, top: COLUMN.top - ghostSize * 0.7, fontFamily: look.heading, fontWeight: theme.headingWeight, fontSize: ghostSize, textTransform: "uppercase", opacity: 0.05, whiteSpace: "nowrap" }}>
          {data.ghost}
        </div>
      ) : null}
      <div style={{ position: "absolute", left: COLUMN.left, top: COLUMN.top, width: COLUMN.width, height: COLUMN.height, display: "flex", flexDirection: "column" }}>
        {data.kicker ? <Kicker look={look} text={data.kicker} tag={data.tag} /> : null}
        <div style={{ marginTop: 22 }}>
          <Headline look={look} data={data} />
        </div>
        {data.subtitle ? (
          <Rise at={9} distance={16} style={{ fontSize: 36, color: tone.muted, marginTop: 14, lineHeight: 1.3 }}>
            {data.subtitle}
          </Rise>
        ) : null}
        <div style={{ flex: 1, minHeight: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
          {data.block ? <Block look={look} block={data.block} /> : null}
        </div>
        {data.footer ? (
          <Rise at={24}>
            <div style={{ ...card(look), display: "flex", alignItems: "center", gap: 20, padding: "18px 24px" }}>
              <div style={{ width: 54, height: 54, borderRadius: 14, background: tone.accent, display: "flex", alignItems: "center", justifyContent: "center" }}>
                <Icon name={data.footer.icon ?? "chat"} size={34} color={tone.onAccent} />
              </div>
              <div style={{ flex: 1, fontSize: 32, fontWeight: 700 }}>{data.footer.text}</div>
              {data.footer.button ? (
                <div style={{ background: tone.accent, color: tone.onAccent, borderRadius: 999, padding: "12px 26px", fontSize: 28, fontWeight: 700, whiteSpace: "nowrap" }}>{data.footer.button}</div>
              ) : null}
            </div>
          </Rise>
        ) : null}
      </div>
      <Wipe color={theme.main.accent} frames={frames} enter={enter} exit={exit} />
    </AbsoluteFill>
  );
};
