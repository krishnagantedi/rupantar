// Shared pieces. Motion rule for every pack: opacity, small moves and UNIFORM scale only.
// No 3D flips, no one-axis squash, no slow drift on text: those caused the glitches in the references.
import React from "react";
import { Easing, interpolate, useCurrentFrame } from "remotion";
import { fontFamily } from "../fonts";
import type { Theme, Tone } from "./themes";

export const CLAMP = { extrapolateLeft: "clamp" as const, extrapolateRight: "clamp" as const };

/** 0 -> 1 starting at frame `from`, eased out. */
export const useProgress = (from: number, frames = 10) => {
  const frame = useCurrentFrame();
  return interpolate(frame, [from, from + frames], [0, 1], { ...CLAMP, easing: Easing.out(Easing.cubic) });
};

export const rise = (p: number, distance = 28): React.CSSProperties => ({
  opacity: p,
  translate: `0px ${Math.round((1 - p) * distance)}px`,
});

export const Rise: React.FC<{ at: number; style?: React.CSSProperties; distance?: number; children?: React.ReactNode }> = ({
  at,
  style,
  distance,
  children,
}) => {
  const p = useProgress(at);
  return <div style={{ ...style, ...rise(p, distance) }}>{children}</div>;
};

export type Look = { theme: Theme; tone: Tone; body: string; heading: string };

export const lookFor = (theme: Theme, tone: Tone): Look => ({
  theme,
  tone,
  body: fontFamily(theme.bodyFont),
  heading: fontFamily(theme.headingFont),
});

export const card = ({ theme, tone }: Look): React.CSSProperties => ({
  background: tone.surface,
  border: `2px solid ${tone.border}`,
  borderRadius: theme.radius,
  boxShadow: tone.shadow,
  boxSizing: "border-box",
});

const PATHS: Record<string, string> = {
  check: "M5 13l4 4L19 7",
  cross: "M7 7l10 10M17 7L7 17",
  clock: "M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18zM12 7v5l3 2",
  spark: "M12 3l2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2z",
  warning: "M12 4l9 16H3zM12 10v4M12 17v.5",
  play: "M8 5l11 7-11 7z",
  bolt: "M13 3L5 14h6l-1 7 8-11h-6z",
  mic: "M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM6 11a6 6 0 0 0 12 0M12 17v4",
  cut: "M6 4a3 3 0 1 0 0 6a3 3 0 0 0 0-6zM6 14a3 3 0 1 0 0 6a3 3 0 0 0 0-6zM8.5 8.5L20 18M8.5 15.5L20 6",
  bookmark: "M7 4h10v17l-5-4-5 4z",
  chat: "M4 5h16v11H9l-5 4z",
  file: "M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6",
};

export const ICONS = Object.keys(PATHS);

export const Icon: React.FC<{ name: string; size: number; color: string }> = ({ name, size, color }) => {
  const d = PATHS[name];
  if (!d) throw new Error(`Unknown icon "${name}". Known: ${ICONS.join(", ")}`);
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
      <path d={d} />
    </svg>
  );
};

/** Counts up inside strings such as "100%", "$1,500", "18°C" or "02:00:00". */
export const countUp = (value: string, p: number) => {
  const clock = value.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (clock) {
    const parts = clock.slice(1).filter((x) => x !== undefined);
    let total = parts.reduce((n, x) => n * 60 + Number(x), 0);
    total = Math.round(total * p);
    const out: string[] = [];
    for (let i = parts.length - 1; i >= 0; i--) {
      const unit = i === 0 ? total : total % 60;
      out.unshift(String(unit).padStart(2, "0"));
      total = Math.floor(total / 60);
    }
    return out.join(":");
  }
  const m = value.match(/^(\D*)(\d[\d,]*(?:\.\d+)?)(.*)$/);
  if (!m) return value;
  const [, before, digits, after] = m;
  const decimals = digits.split(".")[1]?.length ?? 0;
  let text = (Number(digits.replace(/,/g, "")) * p).toFixed(decimals);
  if (digits.includes(",")) text = Number(text).toLocaleString("en-US", { minimumFractionDigits: decimals });
  return before + text + after;
};
