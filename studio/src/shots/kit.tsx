// Shared pieces for the shot-by-shot rebuilds of the reference videos (scene "ref:<style>/<shot>").
// All positions are for 1080x1920; all frame numbers are local to the shot, at 30 fps.
import { measureText } from "@remotion/layout-utils";
import { Video } from "../video";
import React from "react";
import { AbsoluteFill, Easing, Img, interpolate, random, useCurrentFrame, useVideoConfig } from "remotion";
import { asset } from "../asset";
import { fontFamily } from "../fonts";
import { TALK } from "../talk/styles";
import type { FontName } from "../types";

export type ShotData = {
  /** Text slots; every shot has own-worded defaults. */
  text?: Record<string, string>;
  /** Word lists (rows, cards, labels). */
  list?: Record<string, string[]>;
  /** person = transparent cut-out, footage = full-frame clip, pictures = stills for cards. */
  /** cutout = the footage again with a transparent background, to put words behind the speaker. */
  media?: { person?: string; footage?: string; cutout?: string; pictures?: string[] };
  /** Seconds into the clips where this shot starts. Default: the shot's own start on the timeline. */
  from?: number;
  /** Where the cut-out goes, if the default box does not suit the footage. */
  person?: { x?: number; y?: number; scale?: number };
};
export type ShotProps = { data: ShotData; frames: number };
export type ShotDef = { C: React.FC<ShotProps>; seconds: number };

export const say = (d: ShotData, key: string, fallback: string) => d.text?.[key] ?? fallback;
export const many = (d: ShotData, key: string, fallback: string[]) => d.list?.[key] ?? fallback;

const CLAMP = { extrapolateLeft: "clamp" as const, extrapolateRight: "clamp" as const };
export const out3 = Easing.out(Easing.cubic);
export const io = Easing.inOut(Easing.cubic);
/** Keyframes: values at frames, clamped, eased between each pair. */
export const kf = (f: number, at: number[], v: number[], easing: (x: number) => number = out3) => interpolate(f, at, v, { ...CLAMP, easing });
/** 0 -> 1 over `len` frames from `from`. */
export const go = (f: number, from: number, len = 8, easing: (x: number) => number = out3) => interpolate(f, [from, from + len], [0, 1], { ...CLAMP, easing });
export const back = (p: number) => (p >= 1 ? 1 : 1 + 2.7 * Math.pow(p - 1, 3) + 1.7 * Math.pow(p - 1, 2));
export const rnd = (seed: string) => random(seed);

export const At: React.FC<{ x?: number; y: number; style?: React.CSSProperties; children?: React.ReactNode }> = ({ x = 540, y, style, children }) => (
  <div style={{ position: "absolute", left: x, top: y, translate: "-50% -50%", whiteSpace: "nowrap", ...style }}>{children}</div>
);

export type TextStyle = { font: FontName; size: number; weight?: number; italic?: boolean; color?: string; track?: number; shadow?: string; fill?: string; fit?: number };

/** One line of type. `fill` paints a gradient inside the letters; `fit` caps the width in px. */
export const T: React.FC<TextStyle & { children: string; style?: React.CSSProperties }> = ({ font, size, weight = 700, italic, color = "#fff", track = -0.02, shadow, fill, fit, children, style }) => {
  // Rough width guard so long replacement words never leave the frame.
  const guess = children.length * size * (font === "Anton" ? 0.46 : 0.56);
  const s = fit && guess > fit ? (size * fit) / guess : size;
  return (
    <span
      style={{
        display: "inline-block",
        fontFamily: fontFamily(font),
        fontWeight: weight,
        fontStyle: italic ? "italic" : "normal",
        fontSize: s,
        letterSpacing: `${track}em`,
        lineHeight: 1.08,
        whiteSpace: "pre",
        color: fill ? "transparent" : color,
        backgroundImage: fill,
        WebkitBackgroundClip: fill ? "text" : undefined,
        backgroundClip: fill ? "text" : undefined,
        textShadow: fill ? undefined : shadow,
        paddingBottom: fill ? s * 0.08 : undefined,
        ...style,
      }}
    >
      {children}
    </span>
  );
};

export type Mode = "blur" | "up" | "down" | "left" | "right" | "grow" | "shrink" | "pop" | "fade";

/** Entrance (and optional exit) wrapper. Uniform scale, moves, blur and opacity only. */
export const In: React.FC<{ at?: number; len?: number; mode?: Mode; out?: number; outTo?: "left" | "right" | "up" | "blur"; children: React.ReactNode; style?: React.CSSProperties }> = ({ at = 0, len = 8, mode = "blur", out, outTo = "blur", children, style }) => {
  const f = useCurrentFrame();
  const p = go(f, at, len);
  const q = out === undefined ? 0 : go(f, out, 7, Easing.in(Easing.cubic));
  const r = 1 - p;
  let tx = mode === "left" ? -r * 160 : mode === "right" ? r * 160 : 0;
  let ty = mode === "up" ? r * 70 : mode === "down" ? -r * 70 : 0;
  const scale = mode === "grow" ? 0.55 + 0.45 * p : mode === "shrink" ? 1 + r * 0.9 : mode === "pop" ? 0.4 + 0.6 * back(p) : 1;
  let blur = mode === "blur" || mode === "shrink" ? r * 22 : mode === "left" || mode === "right" ? r * 14 : 0;
  if (q > 0) {
    if (outTo === "left") tx -= q * 700;
    if (outTo === "right") tx += q * 700;
    if (outTo === "up") ty -= q * 260;
    blur += q * 20;
  }
  return (
    <div style={{ ...style, opacity: f < at ? 0 : Math.min(1, p * 1.5) * (1 - q), translate: `${tx}px ${ty}px`, scale: String(scale), filter: blur > 0.3 ? `blur(${blur}px)` : undefined }}>
      {children}
    </div>
  );
};

/** Words appear one after another. */
export const Words: React.FC<TextStyle & { text: string; at: number; step?: number; mode?: Mode; gap?: number }> = ({ text, at, step = 3, mode = "blur", gap = 0.24, ...style }) => (
  <div style={{ display: "flex", justifyContent: "center", columnGap: style.size * gap }}>
    {text.split(" ").map((w, i) => (
      <In key={i} at={at + i * step} mode={mode}>
        <T {...style}>{w}</T>
      </In>
    ))}
  </div>
);

/** Letters rise one by one. */
export const Letters: React.FC<TextStyle & { text: string; at: number; step?: number }> = ({ text, at, step = 2, fit, ...style }) => {
  // The whole word is measured, since each letter alone always "fits"
  const wide = measureText({ text, fontFamily: fontFamily(style.font), fontSize: style.size, fontWeight: style.weight ?? 700 }).width + [...text].length * (style.track ?? -0.02) * style.size;
  const size = fit && wide > fit ? (style.size * fit) / wide : style.size;
  return (
    <div style={{ display: "flex", justifyContent: "center" }}>
      {[...text].map((c, i) => (
        <In key={i} at={at + i * step} mode="up">
          <T {...style} size={size}>{c === " " ? "\u00a0" : c}</T>
        </In>
      ))}
    </div>
  );
};

/** Characters typed out. */
export const Typed: React.FC<TextStyle & { text: string; at: number; perFrame?: number }> = ({ text, at, perFrame = 1.6, ...style }) => {
  const f = useCurrentFrame();
  const n = Math.max(0, Math.floor((f - at) * perFrame));
  return (
    <div style={{ position: "relative" }}>
      <T {...style} style={{ opacity: 0 }}>{text}</T>
      <div style={{ position: "absolute", left: 0, top: 0 }}>
        <T {...style}>{text.slice(0, n)}</T>
      </div>
    </div>
  );
};

/** A big word that assembles from vertical slices. */
export const Sliced: React.FC<TextStyle & { text: string; at: number; slices?: number }> = ({ text, at, slices = 7, ...style }) => {
  const f = useCurrentFrame();
  return (
    <div style={{ position: "relative", opacity: f < at ? 0 : 1 }}>
      <T {...style} style={{ opacity: 0 }}>{text}</T>
      {Array.from({ length: slices }, (_, i) => {
        const p = go(f, at + (i % 3) * 2, 9);
        return (
          <div key={i} style={{ position: "absolute", left: 0, top: 0, clipPath: `inset(-20% ${100 - ((i + 1) / slices) * 100 - 0.3}% -20% ${(i / slices) * 100}%)`, translate: `0px ${(i % 2 ? 1 : -1) * (1 - p) * 60}px`, opacity: Math.min(1, 0.2 + p), filter: p < 1 ? `blur(${(1 - p) * 9}px)` : undefined }}>
            <T {...style}>{text}</T>
          </div>
        );
      })}
    </div>
  );
};

const isImage = (src: string) => /\.(png|jpe?g|webp|gif|bmp)$/i.test(src);

/** Seconds into the clips at which the current shot starts. */
export const ClipStart = React.createContext(0);

export const Media: React.FC<{ src?: string; style: React.CSSProperties; empty?: string }> = ({ src, style, empty = "linear-gradient(160deg,#8892a6,#3a4152)" }) => {
  const start = React.useContext(ClipStart);
  const { fps } = useVideoConfig();
  if (!src) return <div style={{ ...style, background: empty }} />;
  return isImage(src) ? <Img src={asset(src)} style={style} /> : <Video src={asset(src)} muted trimBefore={Math.round(start * fps)} style={style} />;
};

/** The cut-out person, standing on the bottom of its box. */
export const Person: React.FC<{ data: ShotData; box: { x: number; top: number; width: number; bottom?: number }; style?: React.CSSProperties; silhouette?: string }> = ({ data, box, style, silhouette }) => {
  const p = data.person ?? {};
  const bottom = box.bottom ?? 1920;
  const height = bottom - box.top;
  return (
    <div style={{ position: "absolute", left: box.x - box.width / 2 + (p.x ?? 0), top: box.top + (p.y ?? 0), width: box.width, height, scale: String(p.scale ?? 1), transformOrigin: "50% 100%", ...style }}>
      <Media
        src={data.media?.person}
        empty="transparent"
        style={{ width: "100%", height: "100%", objectFit: "contain", objectPosition: "50% 100%", filter: silhouette === "white" ? "brightness(0) invert(1)" : silhouette === "yellow" ? "brightness(0) invert(0.85) sepia(1) saturate(9)" : undefined }}
      />
    </div>
  );
};

export const Footage: React.FC<{ data: ShotData; zoom?: number; blur?: number; dim?: number; origin?: string; pan?: number }> = ({ data, zoom = 1, blur = 0, dim = 0, origin = "50% 35%", pan = 0 }) => (
  <AbsoluteFill>
    <Media empty={TALK["street-pop"].backdrop.background} src={data.media?.footage} style={{ width: "100%", height: "100%", objectFit: "cover", scale: String(zoom), transformOrigin: origin, translate: `${pan}px 0px`, filter: blur ? `blur(${blur}px)` : undefined }} />
    {dim ? <AbsoluteFill style={{ background: `rgba(0,0,0,${dim})` }} /> : null}
  </AbsoluteFill>
);

/** Shot-level cut effects: how the shot starts and ends. */
export const Cut: React.FC<{ frames: number; enter?: "defocus" | "whip" | "zoom"; exit?: "defocus" | "whip" | "zoom"; len?: number; children: React.ReactNode }> = ({ frames, enter, exit, len = 6, children }) => {
  const f = useCurrentFrame();
  const a = enter ? 1 - go(f, 0, len) : 0;
  const b = exit ? go(f, frames - len, len, Easing.in(Easing.cubic)) : 0;
  const k = Math.max(a, b);
  const type = a > b ? enter : exit;
  const css: React.CSSProperties =
    k <= 0 ? {} : type === "whip" ? { translate: `0px ${(a > b ? 1 : -1) * k * k * 280}px`, scale: String(1 + k * 0.34), filter: "url(#shot-whip)" } : type === "zoom" ? { scale: String(1 + k * 0.28), filter: `blur(${k * 20}px)` } : { scale: String(1 + k * 0.08), filter: `blur(${k * 34}px)` };
  return (
    <AbsoluteFill style={{ background: "#000" }}>
      {type === "whip" && k > 0 ? (
        <svg width="0" height="0">
          <filter id="shot-whip" x="0" y="-20%" width="100%" height="140%">
            <feGaussianBlur stdDeviation={`0 ${k * 60}`} />
          </filter>
        </svg>
      ) : null}
      <AbsoluteFill style={css}>{children}</AbsoluteFill>
    </AbsoluteFill>
  );
};

/** Small flickering squares clustered round a point. */
export const Squares: React.FC<{ x: number; y: number; w: number; h: number; color: string; at: number; until: number; count?: number; size?: number; seed?: string }> = ({ x, y, w, h, color, at, until, count = 9, size = 46, seed = "sq" }) => {
  const f = useCurrentFrame();
  if (f < at || f > until) return null;
  return (
    <>
      {Array.from({ length: count }, (_, i) => {
        const on = rnd(`${seed}${i}-${Math.floor(f / 3)}`) > 0.35;
        const sx = x - w / 2 + Math.round((rnd(`${seed}x${i}`) * w) / size) * size;
        const sy = y - h / 2 + Math.round((rnd(`${seed}y${i}`) * h) / size) * size;
        return on ? <div key={i} style={{ position: "absolute", left: sx, top: sy, width: size, height: size, background: color, opacity: 0.45 + rnd(`${seed}o${i}`) * 0.55 }} /> : null;
      })}
    </>
  );
};

/** A hand-drawn stroke that draws itself. */
export const Draw: React.FC<{ d: string; at: number; len?: number; color: string; width?: number; opacity?: number; out?: number; fill?: string }> = ({ d, at, len = 12, color, width = 8, opacity = 1, out, fill = "none" }) => {
  const f = useCurrentFrame();
  const p = go(f, at, len, io);
  const q = out === undefined ? 0 : go(f, out, len, io);
  if (p <= 0 || q >= 1) return null;
  return (
    <svg width={1080} height={1920} style={{ position: "absolute", left: 0, top: 0, overflow: "visible" }}>
      <path d={d} pathLength={1} fill={fill} stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={`${p - q} 2`} strokeDashoffset={-q} opacity={opacity} />
    </svg>
  );
};

/** A closed, slightly irregular loop centred on cx, cy. */
export const blob = (cx: number, cy: number, r: number, wobble: number, seed: string, t = 0) => {
  const n = 10;
  const pts = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    const rr = r * (1 + wobble * (rnd(`${seed}${i}`) - 0.5) + wobble * 0.25 * Math.sin(t / 7 + i * 2));
    return [cx + Math.cos(a) * rr, cy + Math.sin(a) * rr];
  });
  const mid = (a: number[], b: number[]) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const start = mid(pts[n - 1], pts[0]);
  return `M ${start[0]} ${start[1]} ` + pts.map((p, i) => { const m = mid(p, pts[(i + 1) % n]); return `Q ${p[0]} ${p[1]} ${m[0]} ${m[1]}`; }).join(" ") + " Z";
};

export const useF = () => useCurrentFrame();
