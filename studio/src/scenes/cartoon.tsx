// Code-drawn cartoon people (original drawings, 2026-12-02) for myth-kit and any other scene.
//   <Presenter pose="point" ... />  bust with hoodie, curly hair and beard; poses switch with a small bounce,
//                                    blinks every ~3 s, breathes, waves. Poses: idle point think shocked wave cheer phone.
//   <Crowd at={0.8} n={9} ... />      small cheering people that pop up one by one and keep jumping.
import React from "react";
import { interpolate, random, spring, useCurrentFrame, useVideoConfig } from "remotion";

export type Pose = "idle" | "point" | "think" | "shocked" | "wave" | "cheer" | "phone" | "sad";
export type Look = { skin?: string; skinShade?: string; hair?: string; hoodie?: string; hoodieShade?: string; accent?: string };
const DEF: Required<Look> = { skin: "#D9925E", skinShade: "#BF7848", hair: "#1E1712", hoodie: "#1C1C1E", hoodieShade: "#2A2A2D", accent: "#E5341D" };

/** Curly hair: a cluster of overlapping circles over the crown. */
const Hair: React.FC<{ c: string }> = ({ c }) => {
  const curls: [number, number, number][] = [];
  for (let i = 0; i < 26; i++) {
    const a = Math.PI * (1.02 + (i / 25) * 0.96);
    const r = 128 + (i % 3) * 10;
    curls.push([250 + Math.cos(a) * r, 236 + Math.sin(a) * r * 0.92, 30 + (i % 4) * 5]);
  }
  for (let i = 0; i < 12; i++) curls.push([170 + i * 15, 150 + (i % 3) * 14, 34]);
  return <g fill={c}>{curls.map(([x, y, r], i) => <circle key={i} cx={x} cy={y} r={r} />)}</g>;
};

const Hand: React.FC<{ x: number; y: number; rot: number; kind: "point" | "open" | "fist" | "flat"; skin: string; shade: string; s?: number }> = ({ x, y, rot, kind, skin, shade, s = 1 }) => (
  <g transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`}>
    {kind === "open" ? (
      <>
        {[-30, -12, 6, 24].map((dx, i) => <rect key={i} x={dx - 7} y={-62 + Math.abs(i - 1.5) * 6} width={15} height={48} rx={7.5} fill={skin} stroke={shade} strokeWidth={3} />)}
        <rect x={30} y={-26} width={14} height={36} rx={7} fill={skin} stroke={shade} strokeWidth={3} transform="rotate(35 37 -8)" />
      </>
    ) : null}
    {kind === "point" ? <rect x={-8} y={-78} width={17} height={62} rx={8.5} fill={skin} stroke={shade} strokeWidth={3} /> : null}
    <rect x={-34} y={-26} width={68} height={56} rx={24} fill={skin} stroke={shade} strokeWidth={3} />
    {kind === "fist" || kind === "point" ? [-20, -4, 12].map((dx, i) => <line key={i} x1={dx} y1={-14} x2={dx} y2={4} stroke={shade} strokeWidth={3} strokeLinecap="round" />) : null}
  </g>
);

/** Sleeve from the shoulder to the wrist (thick rounded line in hoodie colour). */
const Sleeve: React.FC<{ x1: number; y1: number; x2: number; y2: number; c: string; edge: string }> = ({ x1, y1, x2, y2, c, edge }) => (
  <>
    <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#4A4A50" strokeWidth={90} strokeLinecap="round" />
    <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={edge} strokeWidth={84} strokeLinecap="round" />
    <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={c} strokeWidth={78} strokeLinecap="round" />
  </>
);

type Arm = { sx: number; sy: number; wx: number; wy: number; hand: "point" | "open" | "fist" | "flat"; rot: number };
const ARMS: Record<Pose, Arm[]> = {
  idle: [],
  point: [{ sx: 130, sy: 560, wx: 60, wy: 420, hand: "point", rot: -42 }],
  think: [{ sx: 150, sy: 600, wx: 215, wy: 420, hand: "fist", rot: 20 }],
  shocked: [{ sx: 120, sy: 560, wx: 150, wy: 360, hand: "open", rot: 10 }, { sx: 380, sy: 560, wx: 350, wy: 360, hand: "open", rot: -10 }],
  wave: [{ sx: 380, sy: 560, wx: 445, wy: 360, hand: "open", rot: 12 }],
  cheer: [{ sx: 120, sy: 560, wx: 70, wy: 330, hand: "fist", rot: -15 }, { sx: 380, sy: 560, wx: 430, wy: 330, hand: "fist", rot: 15 }],
  phone: [{ sx: 140, sy: 600, wx: 150, wy: 500, hand: "fist", rot: 0 }],
  sad: [],   // bad news: inner brows up, frown, head dipped (added 2026-12-02)
};

/** talk 0..1: mouth opening from the voice loudness (amplitude-driven lip flap, auto-shorts 2026-12-02). */
const Face: React.FC<{ pose: Pose; blink: boolean; look: Required<Look>; talk?: number }> = ({ pose, blink, look, talk = 0 }) => {
  const ink = "#1A1310";
  const brow = pose === "shocked" ? -16 : pose === "think" ? -6 : pose === "cheer" ? -8 : 0;
  const eyesClosed = blink || pose === "cheer";
  const eyeY = pose === "think" ? 252 : 258;
  const eyeDX = pose === "think" ? 6 : 0;
  return (
    <g>
      {/* beard and moustache */}
      <path d="M150 300 Q160 410 250 420 Q340 410 350 300 Q330 360 250 362 Q170 360 150 300 Z" fill={look.hair} />
      <path d="M200 322 Q250 300 300 322 Q250 316 200 322 Z" fill={look.hair} />
      {/* eyebrows */}
      <rect x={176} y={212 + brow} width={52} height={12} rx={6} fill={ink} transform={pose === "think" ? "rotate(-8 202 218)" : pose === "sad" ? "rotate(-14 202 218)" : undefined} />
      <rect x={272} y={212 + (pose === "think" ? brow - 8 : brow)} width={52} height={12} rx={6} fill={ink} transform={pose === "sad" ? "rotate(14 298 218)" : undefined} />
      {/* eyes */}
      {eyesClosed ? (
        <>
          <path d={`M184 ${eyeY} Q202 ${eyeY - 14} 220 ${eyeY}`} stroke={ink} strokeWidth={6} fill="none" strokeLinecap="round" />
          <path d={`M280 ${eyeY} Q298 ${eyeY - 14} 316 ${eyeY}`} stroke={ink} strokeWidth={6} fill="none" strokeLinecap="round" />
        </>
      ) : (
        <>
          <ellipse cx={202} cy={eyeY} rx={pose === "shocked" ? 17 : 15} ry={pose === "shocked" ? 20 : 17} fill="#fff" />
          <ellipse cx={298} cy={eyeY} rx={pose === "shocked" ? 17 : 15} ry={pose === "shocked" ? 20 : 17} fill="#fff" />
          <circle cx={204 + eyeDX} cy={eyeY + 2 - (pose === "think" ? 6 : 0)} r={9} fill={ink} />
          <circle cx={300 + eyeDX} cy={eyeY + 2 - (pose === "think" ? 6 : 0)} r={9} fill={ink} />
          <circle cx={207 + eyeDX} cy={eyeY - 2 - (pose === "think" ? 6 : 0)} r={3} fill="#fff" />
          <circle cx={303 + eyeDX} cy={eyeY - 2 - (pose === "think" ? 6 : 0)} r={3} fill="#fff" />
        </>
      )}
      {/* nose */}
      <path d="M250 268 Q262 300 246 306" stroke={look.skinShade} strokeWidth={6} fill="none" strokeLinecap="round" />
      {/* mouth */}
      {pose === "shocked" ? <ellipse cx={250} cy={350} rx={20} ry={26} fill="#5A1E16" /> : null}
      {pose === "cheer" ? <path d="M210 335 Q250 395 290 335 Z" fill="#5A1E16" stroke="#fff" strokeWidth={4} /> : null}
      {pose === "think" && talk < 0.12 ? <path d="M228 345 L272 340" stroke="#5A1E16" strokeWidth={7} strokeLinecap="round" /> : null}
      {pose === "sad" && talk < 0.12 ? <path d="M222 352 Q250 330 278 352" stroke="#5A1E16" strokeWidth={7} fill="none" strokeLinecap="round" /> : null}
      {pose !== "shocked" && pose !== "cheer" && pose !== "think" && pose !== "sad" && talk < 0.12 ? <path d="M220 336 Q250 360 280 336" stroke="#5A1E16" strokeWidth={7} fill="none" strokeLinecap="round" /> : null}
      {pose !== "shocked" && pose !== "cheer" && talk >= 0.12 ? <ellipse cx={250} cy={344} rx={22 + talk * 6} ry={5 + talk * 18} fill="#5A1E16" /> : null}
    </g>
  );
};

export const Presenter: React.FC<{
  pose: Pose; since?: number; x: number; y: number; w: number; look?: Look; flip?: boolean;
  /** voice loudness per frame of this scene, 0-9 (from the narration): drives the mouth and a small head bob */
  level?: number[];
}> = ({ pose, since = 0, x, y, w, look = {}, flip, level }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const L = { ...DEF, ...look };
  const age = f - Math.round(since * fps);
  // pose change: quick squash and settle (~6 frames), like the reference's pose swaps
  const pop = spring({ frame: Math.max(0, age), fps, config: { damping: 9, stiffness: 260, mass: 0.6 } });
  const sy = interpolate(pop, [0, 1], [0.94, 1]);
  const sx = interpolate(pop, [0, 1], [1.04, 1]);
  const breathe = Math.sin(f / 22) * 4;
  const blink = (f + 37) % 96 < 4;
  const waveRot = pose === "wave" ? Math.sin(f / 4) * 14 : 0;
  const h = w * 1.4;
  const talk = level ? (level[Math.floor(f)] ?? 0) / 9 : 0;
  const bob = -talk * 5 + (pose === "sad" ? 6 : 0);
  return (
    <svg viewBox="0 0 500 700" style={{ position: "absolute", left: x, top: y + breathe + bob, width: w, height: h, overflow: "visible", transform: `${flip ? "scaleX(-1) " : ""}scale(${sx}, ${sy})`, transformOrigin: "50% 100%" }}>
      {/* body */}
      {/* light edge so the dark hoodie still reads on the dark tone */}
      <path d="M20 700 Q20 520 140 490 L360 490 Q480 520 480 700 Z" fill={L.hoodie} stroke="#4A4A50" strokeWidth={6} />
      <path d="M170 486 Q250 560 330 486 Q330 520 250 540 Q170 520 170 486 Z" fill={L.hoodieShade} />
      <line x1={226} y1={540} x2={220} y2={620} stroke="#8C8C90" strokeWidth={5} strokeLinecap="round" />
      <line x1={274} y1={540} x2={280} y2={620} stroke="#8C8C90" strokeWidth={5} strokeLinecap="round" />
      <rect x={330} y={580} width={34} height={34} rx={6} fill={L.accent} />
      {/* neck, ears, head */}
      <rect x={205} y={400} width={90} height={100} rx={30} fill={L.skinShade} />
      <ellipse cx={128} cy={270} rx={24} ry={34} fill={L.skin} stroke={L.skinShade} strokeWidth={4} />
      <ellipse cx={372} cy={270} rx={24} ry={34} fill={L.skin} stroke={L.skinShade} strokeWidth={4} />
      <ellipse cx={250} cy={268} rx={122} ry={146} fill={L.skin} />
      <Hair c={L.hair} />
      <Face pose={pose} blink={blink} look={L} talk={talk} />
      {/* arms in front */}
      {ARMS[pose].map((a, i) => (
        <g key={i}>
          <Sleeve x1={a.sx} y1={a.sy} x2={a.wx} y2={a.wy + 20} c={L.hoodie} edge={L.hoodieShade} />
          <Hand x={a.wx} y={a.wy} rot={a.rot + (pose === "wave" ? waveRot : 0)} kind={a.hand} skin={L.skin} shade={L.skinShade} s={1.15} />
        </g>
      ))}
      {pose === "phone" ? (
        <g transform="translate(118 395) rotate(-8)">
          <rect width={78} height={140} rx={14} fill="#151515" />
          <rect x={7} y={10} width={64} height={118} rx={9} fill="#F5F3EE" />
          {[0, 1, 2, 3].map((k) => <rect key={k} x={14} y={22 + k * 24} width={50 - (k % 2) * 16} height={9} rx={4} fill={k === 0 ? L.accent : "#BDB9B0"} />)}
        </g>
      ) : null}
    </svg>
  );
};

/** A row of small cheering people that pop up one by one, then keep hopping. */
const SKINS = ["#F1C27D", "#C68642", "#8D5524", "#E0AC69", "#FFDBAC", "#A86B3C"];
const HAIRS = ["#1E1712", "#4A2C17", "#111", "#7A4A21", "#2B2B2B", "#B5651D"];
const SHIRTS = ["#2E9E4F", "#E5341D", "#2563EB", "#F2B705", "#7C3AED", "#0EA5A0", "#E8E6E0", "#151515"];
export const Crowd: React.FC<{ at: number; n?: number; x: number; y: number; w: number; size?: number }> = ({ at, n = 9, x, y, w, size = 110 }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  return (
    <>
      {Array.from({ length: n }).map((_, i) => {
        const start = Math.round((at + i * 0.07) * fps);
        const k = spring({ frame: f - start, fps, config: { damping: 11, stiffness: 200, mass: 0.6 } });
        if (f < start) return null;
        const hop = Math.max(0, Math.sin((f - start) / 5 + random(`h${i}`) * 6)) * 16;
        const row = i % 2;
        const px = x + (i / Math.max(1, n - 1)) * (w - size) + (random(`x${i}`) - 0.5) * 20;
        const py = y + row * size * 0.38 - hop;
        const s = size * (0.9 + random(`s${i}`) * 0.2) * (row ? 1.05 : 0.95);
        const skin = SKINS[i % SKINS.length], hair = HAIRS[(i * 2) % HAIRS.length], shirt = SHIRTS[(i * 3) % SHIRTS.length];
        const armsUp = Math.sin((f - start) / 6 + i) > -0.3;
        return (
          <svg key={i} viewBox="0 0 100 140" style={{ position: "absolute", left: px, top: py + (1 - k) * 120, width: s, height: s * 1.4, opacity: Math.min(1, k * 2), zIndex: row }}>
            <path d={armsUp ? "M24 78 L8 40" : "M24 80 L12 112"} stroke={shirt} strokeWidth={14} strokeLinecap="round" />
            <path d={armsUp ? "M76 78 L92 40" : "M76 80 L88 112"} stroke={shirt} strokeWidth={14} strokeLinecap="round" />
            <circle cx={armsUp ? 8 : 12} cy={armsUp ? 38 : 114} r={8} fill={skin} />
            <circle cx={armsUp ? 92 : 88} cy={armsUp ? 38 : 114} r={8} fill={skin} />
            <rect x={22} y={70} width={56} height={70} rx={22} fill={shirt} />
            <circle cx={50} cy={46} r={28} fill={skin} />
            <path d={i % 3 === 0 ? "M22 42 Q50 4 78 42 Q66 26 50 26 Q34 26 22 42 Z" : i % 3 === 1 ? "M20 46 Q18 12 50 14 Q82 12 80 46 Q74 30 50 28 Q28 30 20 46 Z" : "M24 36 Q50 10 76 36 L76 30 Q50 0 24 30 Z"} fill={hair} />
            <circle cx={40} cy={48} r={3.5} fill="#1A1310" />
            <circle cx={60} cy={48} r={3.5} fill="#1A1310" />
            <path d="M40 58 Q50 68 60 58" stroke="#5A1E16" strokeWidth={3.5} fill="none" strokeLinecap="round" />
          </svg>
        );
      })}
    </>
  );
};
