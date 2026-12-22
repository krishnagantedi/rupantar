// "glow-split" look, copied from the user's four sample Shorts (2026-12-02, projects/style-ref-04, breakdown in
// out/STYLE_BREAKDOWN.md): near-black grid, Claude-orange glow UI, split screen (graphic top / face bottom),
// full-graphic and full-face beats, yellow uppercase phrase captions, white title pill, serif numbers with orange
// italic sub-lines, odometer counters, 1-frame black / pale-blue flash cuts, blur-in + stagger keyframes.
// Hook extras (asked for): punch-in zooms, shakes and whip-blur entries.
//
// One segment = one beat:
//   {"scene": "shg", "src": "<cut footage>", "in": <second in it>, "out": ..., "data": {
//     layout: "face" | "split" | "full",   enter: "black" | "flash" | "whip" | "blur" | "none",
//     title?: "pill text", zoom?: 1.0, punch?: [{at, to}], shake?: [at, ...], g?: {type, ...graphic fields} }}
// Captions: the edit's words (captions.hide covers the whole video so the engine draws none); phrases of <= 3
// words, broken at punctuation, drawn here in the sample's style.
import React, { useContext } from "react";
import { Video } from "../video";
import { AbsoluteFill, Easing, interpolate, random, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { asset } from "../asset";
import { fontFamily } from "../fonts";
import { wrapLines } from "../layout";
import { Presenter, type Pose } from "./cartoon";
import { SceneWords } from "./cue";

const OR = "#E07A4F";
const OR_GLOW = "rgba(224,122,79,0.45)";
const YEL = "#F2EC4A";
const BG = "#0A0A0B";
const CARD = "#141416";
const GREEN = "#3DDC84";
const FLASH = "#CFE3F7";
const GRADE = "contrast(1.07) saturate(1.1) sepia(0.06) brightness(1.02)";

const inter = () => fontFamily("Inter");
const serif = () => fontFamily("InstrumentSerif");
const play = () => fontFamily("PlayfairDisplay");
const mono = () => fontFamily("SpaceMono");
const cond = () => fontFamily("Oswald");

type G = { type: string; [k: string]: any };
type D = {
  layout?: "face" | "split" | "full"; enter?: "black" | "flash" | "whip" | "blur" | "none"; title?: string;
  zoom?: number; punch?: { at: number; to: number }[]; shake?: number[]; g?: G; noCaps?: boolean;
  /** No footage in the app: the drawn presenter takes the speaker's half (split) */
  presenter?: { poses: { pose: Pose; at: number }[]; level?: number[] };
};
type P = { src?: string; from?: number; data?: D };

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const OUT = Easing.bezier(0.16, 1, 0.3, 1); // blur-in: 80% of the move in the first 2 frames
const SC = Easing.bezier(0.65, 0, 0.35, 1); // lines and strikes
const useT = () => useCurrentFrame() / useVideoConfig().fps;
const prog = (t: number, a: number, d: number, e = OUT) => e(clamp((t - a) / d));

/** Blur-in: opacity, blur 12 -> 0, scale .96 -> 1, y +12 -> 0 over 5 frames. */
const In: React.FC<{ at: number; children: React.ReactNode; style?: React.CSSProperties; pop?: boolean }> = ({ at, children, style, pop }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const k = f - Math.round(at * fps);
  if (k < 0) return null;
  if (pop) {
    const s = spring({ frame: k, fps, config: { damping: 11, stiffness: 220, mass: 0.6 } }); // ~6% overshoot
    return <div style={{ ...style, scale: String(0.6 + 0.4 * s), opacity: clamp(k / 3) }}>{children}</div>;
  }
  const p = OUT(clamp(k / 5));
  return <div style={{ ...style, opacity: p, filter: p < 1 ? `blur(${(1 - p) * 12}px)` : undefined, scale: String(0.96 + 0.04 * p), translate: `0px ${(1 - p) * 12}px` }}>{children}</div>;
};

const Grid: React.FC = () => (
  <>
    <AbsoluteFill style={{ background: BG }} />
    <AbsoluteFill style={{ backgroundImage: "linear-gradient(rgba(255,255,255,0.045) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.045) 1px, transparent 1px)", backgroundSize: "44px 44px" }} />
    <AbsoluteFill style={{ background: "radial-gradient(ellipse at 50% 38%, rgba(120,50,20,0.32) 0%, rgba(10,10,11,0) 62%)" }} />
  </>
);

const Card: React.FC<{ children: React.ReactNode; style?: React.CSSProperties; glow?: boolean }> = ({ children, style, glow = true }) => (
  <div style={{ background: CARD, borderRadius: 22, border: `2px solid ${glow ? OR : "#2A2A2E"}`, boxShadow: glow ? `0 0 26px ${OR_GLOW}, inset 0 0 18px rgba(224,122,79,0.08)` : "none", ...style }}>{children}</div>
);

// ------------------------------------------------------------------ face, punch, shake
const usePunchShake = (d: D) => {
  const t = useT();
  let z = d.zoom ?? 1;
  for (const p of d.punch ?? []) z = interpolate(prog(t, p.at, 0.2), [0, 1], [z, p.to]); // 6-frame ease-out punch
  let sx = 0, sy = 0;
  for (const s of d.shake ?? []) {
    const k = (t - s) * 30;
    if (k >= 0 && k < 6) {
      const a = 16 * (1 - k / 6);
      sx += Math.sin(k * 2.7 + s) * a;
      sy += Math.cos(k * 3.3 + s) * a;
    }
  }
  return { z, sx, sy };
};

const Face: React.FC<{ src: string; from: number; d: D; box: { top: number; h: number }; offset: number }> = ({ src, from, d, box, offset }) => {
  const { fps } = useVideoConfig();
  const { z } = usePunchShake(d);
  return (
    <div style={{ position: "absolute", left: 0, top: box.top, width: 1080, height: box.h, overflow: "hidden" }}>
      <div style={{ position: "absolute", left: 0, top: -offset, width: 1080, height: 1920, scale: String(z), transformOrigin: "50% 36%" }}>
        <Video src={asset(src)} trimBefore={Math.round(from * fps)} muted style={{ width: "100%", height: "100%", objectFit: "cover", filter: GRADE }} />
      </div>
    </div>
  );
};

// ------------------------------------------------------------------ captions
type W = { text: string; start: number; end: number };
const phrases = (words: W[]) => {
  const out: { text: string; start: number }[] = [];
  let cur: W[] = [];
  const flush = () => { if (cur.length) out.push({ text: cur.map((w) => w.text).join(" "), start: cur[0].start }); cur = []; };
  words.forEach((w) => {
    cur.push(w);
    if (/[.,?!:]$/.test(w.text) || cur.length >= 3) flush();
  });
  flush();
  return out;
};
const Caption: React.FC<{ layout: string }> = ({ layout }) => {
  const words = useContext(SceneWords) as W[];
  const t = useT();
  const ph = phrases(words);
  const cur = [...ph].reverse().find((p) => t >= p.start - 0.04);
  if (!cur) return null;
  const text = cur.text.replace(/[.,!:]+$/g, "").toUpperCase();
  const boxed = layout !== "full";
  const y = layout === "full" ? 1290 : layout === "split" ? 960 : 1430;
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: y, translate: "0px -50%", display: "flex", justifyContent: "center" }}>
      <span style={{ fontFamily: cond(), fontWeight: 600, fontSize: 60, letterSpacing: "0.01em", color: YEL, padding: boxed ? "4px 14px 6px" : 0, background: boxed ? "rgba(8,8,9,0.92)" : "transparent", border: boxed ? "2px solid #222" : "none", borderRadius: 6, textShadow: boxed ? "none" : "0 2px 10px rgba(0,0,0,0.8)", whiteSpace: "nowrap" }}>{text}</span>
    </div>
  );
};

const TitlePill: React.FC<{ text: string; top: number }> = ({ text, top }) => (
  <In at={0} pop style={{ position: "absolute", left: 0, right: 0, top, display: "flex", justifyContent: "center" }}>
    <span style={{ background: "#fff", color: "#0A0A0B", fontFamily: inter(), fontWeight: 800, fontSize: 50, letterSpacing: "-0.02em", padding: "10px 24px 12px", borderRadius: 16, boxShadow: "0 6px 0 rgba(0,0,0,0.35)" }}>
      {text}
    </span>
  </In>
);

// ------------------------------------------------------------------ graphics
/** Odometer: one dark box per digit; digits roll and land on `value` at `at + dur`. */
const Odometer: React.FC<{ value: number; at: number; dur: number; size: number; x?: number; y: number; from?: number; prefix?: string }> = ({ value, at, dur, size, y, from = 0, prefix }) => {
  const t = useT();
  const p = prog(t, at, dur, Easing.bezier(0.2, 0.7, 0.3, 1));
  const cur = Math.round(from + (value - from) * p);
  const digits = value.toLocaleString("en-US").length;
  const s = cur.toLocaleString("en-US").padStart(digits, " ");
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: y, display: "flex", justifyContent: "center", gap: size * 0.1 }}>
      {prefix ? <span style={{ fontFamily: inter(), fontWeight: 900, fontSize: size * 1.1, lineHeight: `${size * 1.2}px`, color: OR, marginRight: size * 0.1 }}>{prefix}</span> : null}
      {s.split("").map((ch, i) =>
        ch === " " ? null : ch === "," ? <span key={i} style={{ fontFamily: mono(), fontSize: size * 0.8, color: "#777", alignSelf: "flex-end" }}>,</span> : (
          <div key={i} style={{ width: size * 0.82, height: size * 1.2, borderRadius: size * 0.16, background: "#151517", border: "2px solid #2B2B30", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: mono(), fontWeight: 700, fontSize: size, color: p >= 1 ? "#fff" : "#E8E8EA", boxShadow: p >= 1 ? `0 0 16px ${OR_GLOW}` : "none", filter: p < 1 && ch !== " " ? `blur(${(1 - p) * 2.5}px)` : undefined }}>
            {ch.trim()}
          </div>
        ),
      )}
    </div>
  );
};

/** Big white serif number with an orange italic serif sub-line (the samples' "9B+ / 9 billion free tokens"). */
const BigNum: React.FC<{ head?: string; big: string; sub?: string; at: number; bigAt?: number; y: number; bigSize?: number }> = ({ head, big, sub, at, bigAt = at + 0.18, y, bigSize = 260 }) => (
  <div style={{ position: "absolute", left: 0, right: 0, top: y, textAlign: "center" }}>
    {head ? <In at={at}><div style={{ fontFamily: inter(), fontWeight: 700, fontSize: 52, color: "#fff", letterSpacing: "-0.02em" }}>{head}</div></In> : null}
    {sub ? <In at={at + 0.1}><div style={{ fontFamily: play(), fontStyle: "italic", fontWeight: 800, fontSize: 58, color: OR, marginTop: 4 }}>{sub}</div></In> : null}
    <In at={bigAt} pop><div style={{ fontFamily: inter(), fontWeight: 900, fontSize: bigSize, lineHeight: 1.05, color: "#fff", letterSpacing: "-0.05em", textShadow: `0 0 40px ${OR_GLOW}` }}>{big}</div></In>
  </div>
);

const Strike: React.FC<{ word: string; at: number; next?: string; nextAt?: number; y: number }> = ({ word, at, next, nextAt = at + 0.5, y }) => {
  const t = useT();
  // One line each, however long the words are
  const fit = (text: string, family: string, size: number, weight: number) => Math.min(size, Math.floor((size * 900) / Math.max(1, wrapLines(text, family, size, weight, 9999).width)));
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: y, textAlign: "center", whiteSpace: "nowrap" }}>
      <In at={0}><span style={{ position: "relative", fontFamily: inter(), fontWeight: 900, fontSize: fit(word, inter(), 150, 900), color: "#6B6B70", letterSpacing: "-0.04em" }}>
        {word}
        <span style={{ position: "absolute", left: -10, top: "52%", height: 16, borderRadius: 8, background: OR, boxShadow: `0 0 18px ${OR_GLOW}`, width: `${prog(t, at, 0.22, SC) * 108}%` }} />
      </span></In>
      {next ? <In at={nextAt} pop><div style={{ fontFamily: play(), fontStyle: "italic", fontWeight: 800, fontSize: fit(next, play(), 190, 800), color: OR, marginTop: 30, textShadow: `0 0 40px ${OR_GLOW}` }}>{next}</div></In> : null}
    </div>
  );
};

/** Rows that pop in one by one: icon, text, small note, a word on the right. */
const Rows: React.FC<{ items: { text: string; note?: string; right?: string; icon?: string; at: number }[]; y: number }> = ({ items, y }) => (
  <div style={{ position: "absolute", left: 90, right: 90, top: y }}>
    {items.map((r, i) => (
      <In key={i} at={r.at} pop style={{ marginBottom: 22 }}>
        <Card style={{ display: "flex", alignItems: "center", gap: 26, padding: "32px 30px", rotate: `${(i % 2 ? 1 : -1) * 1.2}deg` }}>
          <div style={{ width: 70, height: 70, flexShrink: 0, borderRadius: 18, background: OR, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 40, color: "#fff", fontFamily: inter(), fontWeight: 900 }}>{r.icon || i + 1}</div>
          <div style={{ fontFamily: inter(), minWidth: 0 }}><div style={{ fontWeight: 800, fontSize: 50, color: "#fff", lineHeight: 1.08 }}>{r.text}</div>{r.note ? <div style={{ fontSize: 34, color: "#A2A2A8", marginTop: 6 }}>{r.note}</div> : null}</div>
          {r.right ? <div style={{ marginLeft: "auto", paddingLeft: 12, whiteSpace: "nowrap", fontFamily: mono(), fontWeight: 700, fontSize: 42, color: GREEN }}>{r.right}</div> : null}
        </Card>
      </In>
    ))}
  </div>
);

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const Calendar: React.FC<{ at: number; hiAt: number; stampAt: number; y: number; year: number; month: number; day: number; stamp?: string }> = ({ at, hiAt, stampAt, y, year, month, day, stamp }) => {
  const t = useT();
  const days = Array.from({ length: new Date(Date.UTC(year, month, 0)).getUTCDate() }, (_, i) => i + 1);
  const lead = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  return (
    <In at={at} style={{ position: "absolute", left: 150, width: 780, top: y }}>
      <Card style={{ padding: "26px 30px 30px", position: "relative" }}>
        <div style={{ display: "flex", fontFamily: inter(), fontWeight: 800, fontSize: 42, color: "#fff", marginBottom: 16 }}>{MONTHS[month - 1]} {year}<span style={{ marginLeft: "auto", fontFamily: mono(), fontSize: 24, color: "#8A8A8E", fontWeight: 400, alignSelf: "center" }}></span></div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 10, fontFamily: inter(), fontSize: 28, color: "#C9C9CD", textAlign: "center" }}>
          {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => <div key={i} style={{ color: "#6B6B70", fontSize: 22 }}>{d}</div>)}
          {Array.from({ length: lead }).map((_, i) => <div key={`l${i}`} />)}
          {days.map((d) => {
            const hi = d === day && t >= hiAt;
            return <div key={d} style={{ height: 62, lineHeight: "62px", borderRadius: 31, background: hi ? OR : "transparent", color: hi ? "#fff" : undefined, fontWeight: hi ? 900 : 500, boxShadow: hi ? `0 0 22px ${OR_GLOW}` : "none", scale: hi ? String(1 + 0.25 * (1 - prog(t, hiAt, 0.25))) : "1" }}>{d}</div>;
          })}
        </div>
        {stamp ? <In at={stampAt} pop style={{ position: "absolute", right: -20, bottom: 26, rotate: "-12deg" }}>
          <div style={{ border: `6px solid ${GREEN}`, color: GREEN, fontFamily: inter(), fontWeight: 900, fontSize: 52, padding: "4px 18px", borderRadius: 12, background: "rgba(10,10,11,0.85)", boxShadow: "0 0 24px rgba(61,220,132,0.4)" }}>{stamp}</div>
        </In> : null}
      </Card>
    </In>
  );
};

const Globe: React.FC<{ at: number; badgeAt: number; y: number; badge: string; label?: string }> = ({ at, badgeAt, y, badge, label }) => {
  const t = useT();
  const dots = [];
  for (let i = 0; i < 26; i++) for (let j = 0; j < 26; j++) {
    const x = (i - 12.5) / 12.5, yy = (j - 12.5) / 12.5;
    if (x * x + yy * yy > 1) continue;
    const land = random(`g${Math.floor((i + t * 6) / 3)}-${Math.floor(j / 3)}`) > 0.55;
    dots.push(<div key={`${i}-${j}`} style={{ position: "absolute", left: 240 + x * 230 + 230 - 5, top: 240 + yy * 230 - 5, width: 10, height: 10, borderRadius: 5, background: land ? OR : "#2C2C31", opacity: land ? 0.9 : 0.6 }} />);
  }
  return (
    <div style={{ position: "absolute", left: 50, top: y, width: 980, height: 560 }}>
      <In at={at} style={{ position: "absolute", left: 0, top: 0, width: 980, height: 560 }}>{dots}</In>
      <In at={badgeAt} pop style={{ position: "absolute", left: 570, top: 120 }}>
        <Card style={{ padding: "18px 30px", textAlign: "center" }}>
          <div style={{ fontFamily: inter(), fontWeight: 900, fontSize: Math.min(150, Math.floor(620 / Math.max(3, badge.length))), lineHeight: 1, color: "#fff" }}>{badge}</div>
          <div style={{ fontFamily: mono(), fontSize: 24, color: OR, letterSpacing: "0.12em" }}>{label ?? ""}</div>
        </Card>
      </In>
    </div>
  );
};

const Progress: React.FC<{ at: number; doneAt: number; y: number; label?: string; to?: string; stamp?: string; part?: number }> = ({ at, doneAt, y, label, to, stamp, part = 1 }) => {
  const t = useT();
  const p = prog(t, at + 0.2, doneAt - at - 0.2, Easing.bezier(0.3, 0.1, 0.25, 1));
  const done = t >= doneAt;
  return (
    <div style={{ position: "absolute", left: 90, right: 90, top: y }}>
      <In at={at}><div style={{ fontFamily: mono(), fontSize: 26, color: "#8A8A8E", letterSpacing: "0.12em", marginBottom: 16 }}>{(label ?? "").toUpperCase()}</div></In>
      <In at={at}><div style={{ height: 46, borderRadius: 23, background: "#18181B", border: "2px solid #2B2B30", overflow: "hidden", position: "relative" }}>
        <div style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: `${p * part * 100}%`, background: `linear-gradient(90deg, #8A3E1E, ${OR})`, boxShadow: `0 0 24px ${OR_GLOW}` }} />
      </div></In>
      <div style={{ display: "flex", justifyContent: "space-between", fontFamily: mono(), fontSize: 24, color: "#6B6B70", marginTop: 10 }}><span>0</span><span style={{ color: done ? OR : "#6B6B70" }}>{to ?? ""}</span></div>
      {done && stamp ? <In at={doneAt} pop style={{ position: "absolute", right: 0, top: 110 }}><div style={{ background: OR, color: "#fff", fontFamily: inter(), fontWeight: 900, fontSize: 40, padding: "8px 20px", borderRadius: 14, boxShadow: `0 0 30px ${OR_GLOW}` }}>{stamp}</div></In> : null}
    </div>
  );
};

const Ratio: React.FC<{ at: number; subsAt: number; memAt: number; y: number; pct: number; whole: [string, string]; part: [string, string] }> = ({ at, subsAt, memAt, y, pct, whole, part }) => {
  const t = useT();
  const ring = prog(t, memAt, 0.8);
  const R = 150, C = 2 * Math.PI * R;
  return (
    <div style={{ position: "absolute", left: 60, right: 60, top: y, display: "flex", alignItems: "center", gap: 40 }}>
      <In at={at} style={{ width: 380, height: 380, position: "relative" }}>
        <svg width={380} height={380} viewBox="0 0 380 380">
          <circle cx={190} cy={190} r={R} stroke="#2B2B30" strokeWidth={34} fill="none" />
          <circle cx={190} cy={190} r={R} stroke={OR} strokeWidth={34} fill="none" strokeDasharray={`${C * (pct / 100) * ring} ${C}`} transform="rotate(-90 190 190)" strokeLinecap="round" style={{ filter: `drop-shadow(0 0 10px ${OR})` }} />
        </svg>
        <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: inter(), fontWeight: 900, fontSize: 92, color: "#fff" }}>{(pct * ring).toFixed(pct % 1 ? 1 : 0)}%</div>
      </In>
      <div style={{ flex: 1, fontFamily: inter() }}>
        <In at={subsAt}><div style={{ fontSize: 30, color: "#8A8A8E", fontFamily: mono() }}>{whole[0].toUpperCase()}</div><div style={{ fontWeight: 900, fontSize: 96, color: "#fff", letterSpacing: "-0.04em" }}>{whole[1]}</div></In>
        <In at={memAt}><div style={{ fontSize: 30, color: OR, fontFamily: mono(), marginTop: 20 }}>{part[0].toUpperCase()}</div><div style={{ fontWeight: 900, fontSize: 96, color: OR, letterSpacing: "-0.04em", textShadow: `0 0 28px ${OR_GLOW}` }}>{part[1]}</div></In>
      </div>
    </div>
  );
};

const Months: React.FC<{ at: number; hiAt: number; y: number; tiles: string[]; value: string }> = ({ at, hiAt, y, tiles, value }) => {
  const t = useT();
  const m = tiles;
  return (
    <div style={{ position: "absolute", left: 70, right: 70, top: y, display: "flex", gap: 16 }}>
      {m.map((x, i) => {
        const hi = i === m.length - 1 && t >= hiAt;
        return (
          <In key={x} at={at + i / 30} style={{ flex: 1 }}>
            <Card glow={hi} style={{ height: 190, padding: "18px 8px", textAlign: "center", opacity: i === m.length - 1 || t < hiAt ? 1 : 0.35, scale: hi ? String(1.08 - 0.08 * prog(t, hiAt, 0.25)) : "1" }}>
              <div style={{ fontFamily: mono(), fontSize: 24, color: hi ? OR : "#8A8A8E" }}>{x}</div>
              <div style={{ fontFamily: inter(), fontWeight: 900, fontSize: hi ? 44 : 30, color: "#fff", marginTop: 26 }}>{hi ? value : "-"}</div>
              <div style={{ height: 6, borderRadius: 3, margin: "22px 10px 0", background: hi ? OR : "#2B2B30" }} />
            </Card>
          </In>
        );
      })}
    </div>
  );
};

const VsCards: React.FC<{ a: [string, string]; b: [string, string]; mid?: string; at: number; bAt: number; y: number }> = ({ a, b, mid = "", at, bAt, y }) => {
  const one = (x: [string, string], hot: boolean, start: number) => (
    <div style={{ flex: 1, minWidth: 0 }}><In at={start}>
      <Card glow={hot} style={{ height: 520, padding: 30, textAlign: "center", display: "flex", flexDirection: "column", justifyContent: "center" }}>
        <div style={{ fontFamily: mono(), fontWeight: 700, fontSize: 36, color: hot ? OR : "#B4B4BA", letterSpacing: "0.04em" }}>{x[0]}</div>
        <div style={{ fontFamily: inter(), fontSize: 34, color: "#8A8A8E", margin: "18px 0" }}>{mid}</div>
        <div style={{ fontFamily: play(), fontStyle: "italic", fontWeight: 800, fontSize: x[1].length > 7 ? 64 : x[1].length > 5 ? 84 : 104, color: hot ? OR : "#E8E8EA" }}>{x[1]}</div>
      </Card>
    </In></div>
  );
  return (
    <div style={{ position: "absolute", left: 60, right: 60, top: y, display: "flex", gap: 70, alignItems: "center" }}>
      {one(a, false, at)}
      <In at={bAt} pop style={{ position: "absolute", left: 480 - 6, top: 215, zIndex: 2 }}><div style={{ width: 96, height: 96, borderRadius: 48, background: BG, border: `3px solid ${OR}`, boxShadow: `0 0 20px ${OR_GLOW}`, color: OR, fontFamily: inter(), fontWeight: 900, fontSize: 36, display: "flex", alignItems: "center", justifyContent: "center" }}>VS</div></In>
      {one(b, true, bAt)}
    </div>
  );
};

const VideoGrid: React.FC<{ at: number; y: number; countAt: number; text: string }> = ({ at, y, countAt, text }) => {
  const t = useT();
  const cols = 6, rows = 5;
  const shown = Math.floor(prog(t, at, 1.6, Easing.bezier(0.5, 0, 0.5, 1)) * cols * rows);
  return (
    <div style={{ position: "absolute", left: 60, right: 60, top: y }}>
      <div style={{ display: "grid", gridTemplateColumns: `repeat(${cols}, 1fr)`, gap: 12 }}>
        {Array.from({ length: cols * rows }).map((_, i) => (
          <div key={i} style={{ height: 130, borderRadius: 12, background: i < shown ? `linear-gradient(150deg, #2A2A2F, hsl(${(i * 37) % 360} 25% 22%))` : "#141416", border: `1.5px solid ${i < shown ? "#3A3A40" : "#1E1E22"}`, position: "relative", scale: i === shown - 1 ? "1.08" : "1" }}>
            {i < shown ? <div style={{ position: "absolute", left: "38%", top: "34%", width: 0, height: 0, borderLeft: "26px solid rgba(255,255,255,0.7)", borderTop: "16px solid transparent", borderBottom: "16px solid transparent" }} /> : null}
          </div>
        ))}
      </div>
      <In at={countAt} pop style={{ position: "absolute", left: 0, right: 0, top: 260, display: "flex", justifyContent: "center" }}>
        <div style={{ background: OR, color: "#fff", fontFamily: inter(), fontWeight: 900, fontSize: 64, padding: "12px 30px", borderRadius: 18, boxShadow: `0 0 40px ${OR_GLOW}` }}>{text}</div>
      </In>
    </div>
  );
};

const Belong: React.FC<{ at: number; y: number; label: string; text: string }> = ({ at, y, label, text }) => {
  const t = useT();
  const beat = 1 + 0.06 * Math.max(0, Math.sin((t - at) * 7));
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: y, display: "flex", justifyContent: "center" }}>
      <In at={at} pop>
        <Card style={{ width: 640, padding: "34px 36px", textAlign: "center", scale: String(beat) }}>
          <svg width={120} height={108} viewBox="0 0 24 22" style={{ filter: `drop-shadow(0 0 14px ${OR})` }}><path d="M12 21.6 10.3 20C4.2 14.5 0 10.8 0 6.3 0 2.7 2.8 0 6.3 0c2 0 4 .9 5.7 2.5C13.7.9 15.7 0 17.7 0 21.2 0 24 2.7 24 6.3c0 4.5-4.2 8.2-10.3 13.7L12 21.6Z" fill={OR} /></svg>
          <div style={{ fontFamily: mono(), fontSize: 26, color: OR, letterSpacing: "0.14em", marginTop: 12 }}>{label.toUpperCase()}</div>
          <div style={{ fontFamily: play(), fontStyle: "italic", fontWeight: 800, fontSize: 92, color: "#fff", marginTop: 8 }}>{text}</div>
        </Card>
      </In>
    </div>
  );
};

const CommentBox: React.FC<{ at: number; text: string; y: number }> = ({ at, text, y }) => {
  const t = useT();
  const n = Math.floor(clamp((t - at - 0.5) / 1.2) * text.length);
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: y, textAlign: "center" }}>
      <In at={at} pop><span style={{ background: "#fff", color: BG, fontFamily: inter(), fontWeight: 900, fontSize: 84, padding: "8px 28px 12px", borderRadius: 18 }}>Comment</span></In>
      <In at={at + 0.25} style={{ margin: "40px 90px 0" }}>
        <Card style={{ padding: "26px 30px", textAlign: "left", fontFamily: inter(), fontSize: 40, color: "#fff", display: "flex" }}>
          <span>{text.slice(0, n)}<span style={{ opacity: Math.floor(t * 3) % 2 ? 1 : 0, color: OR }}>|</span></span>
          <span style={{ marginLeft: "auto", width: 56, height: 56, borderRadius: 14, background: OR, textAlign: "center", lineHeight: "56px", fontSize: 34 }}>↑</span>
        </Card>
      </In>
    </div>
  );
};

const Graphic: React.FC<{ g: G; top: number; split: boolean }> = ({ g, top, split }) => {
  // Full screen: lower on the page, above the caption. Split: inside the top half, clear of the title pill
  const y = (v: number) => top + (split ? Math.max(190, v - 200) : v + 110);
  switch (g.type) {
    case "odometer": return <><BigNum head={g.head} big={g.big} sub={g.sub} at={g.at ?? 0} y={y(g.bigY ?? 300)} bigSize={g.bigSize} /><Odometer value={g.value} at={g.countAt ?? 0} dur={g.dur ?? 0.8} size={g.size ?? 86} y={y(g.y ?? 760)} from={g.from} prefix={g.prefix} /></>;
    case "bignum": return <BigNum head={g.head} big={g.big} sub={g.sub} at={g.at ?? 0} bigAt={g.bigAt} y={y(g.y ?? 420)} bigSize={g.bigSize} />;
    case "strike": return <Strike word={g.word} at={g.at} next={g.next} nextAt={g.nextAt} y={y(g.y ?? 460)} />;
    case "rows": return <Rows items={g.items ?? []} y={y(g.y ?? 330)} />;
    case "calendar": return <Calendar at={g.at ?? 0} hiAt={g.hiAt} stampAt={g.stampAt ?? g.hiAt + 0.3} y={y(g.y ?? 300)} year={g.year} month={g.month} day={g.day} stamp={g.stamp} />;
    case "globe": return <Globe at={g.at ?? 0} badgeAt={g.badgeAt} y={y(g.y ?? 340)} badge={g.badge} label={g.label} />;
    case "progress": return <><Odometer value={g.value} at={g.at ?? 0} dur={g.doneAt - (g.at ?? 0)} size={76} y={y(g.y ?? 420)} /><Progress at={g.at ?? 0} doneAt={g.doneAt} y={y((g.y ?? 420) + 200)} label={g.label} to={g.to} stamp={g.stamp} part={g.part} /></>;
    case "ratio": return <Ratio at={g.at ?? 0} subsAt={g.wholeAt ?? 0.3} memAt={g.partAt} y={y(g.y ?? 420)} pct={g.pct} whole={g.whole} part={g.part} />;
    case "months": return <><BigNum big={g.big ?? ""} sub={g.sub} at={g.at ?? 0} y={y(g.bigY ?? 260)} bigSize={g.bigSize ?? 200} /><Months at={g.tilesAt ?? 0.3} hiAt={g.hiAt} y={y(g.y ?? 760)} tiles={g.tiles ?? []} value={g.value ?? ""} /></>;
    case "vs": return <VsCards a={g.a} b={g.b} mid={g.mid} at={g.at ?? 0} bAt={g.bAt} y={y(g.y ?? 420)} />;
    case "videogrid": return <VideoGrid at={g.at ?? 0} countAt={g.countAt} y={y(g.y ?? 320)} text={g.text} />;
    case "heart": return <Belong at={g.at ?? 0} y={y(g.y ?? 420)} label={g.label ?? ""} text={g.text ?? ""} />;
    case "comment": return <CommentBox at={g.at ?? 0} text={g.text} y={y(g.y ?? 460)} />;
    default: return null;
  }
};

// ------------------------------------------------------------------ transitions
const Enter: React.FC<{ kind: D["enter"] }> = ({ kind }) => {
  const f = useCurrentFrame();
  if (kind === "black" && f < 1) return <AbsoluteFill style={{ background: "#000" }} />;
  if (kind === "flash" && f < 1) return <AbsoluteFill style={{ background: FLASH }} />;
  return null;
};

const GlowSplit: React.FC<P> = ({ src, from = 0, data = {} }) => {
  const f = useCurrentFrame();
  const layout = data.layout ?? "split";
  const { sx, sy } = usePunchShake(data);
  // whip: the whole beat slides in from the right with motion blur over 5 frames; blur: first frame defocused
  const whip = data.enter === "whip" ? 1 - OUT(clamp(f / 5)) : 0;
  const defocus = data.enter === "blur" && f < 2 ? (2 - f) * 9 : 0;
  const top = 0;
  const t = useT();
  const now = [...(data.presenter?.poses ?? [])].reverse().find((p) => t >= p.at) ?? { pose: "idle" as Pose, at: 0 };
  return (
    <AbsoluteFill style={{ overflow: "hidden", background: BG }}>
      <AbsoluteFill style={{ translate: `${whip * 420 + sx}px ${sy}px`, filter: whip > 0.02 ? `blur(${whip * 22}px)` : defocus ? `blur(${defocus}px)` : undefined }}>
        {layout !== "face" ? <Grid /> : null}
        {layout === "face" && src ? <Face src={src} from={from} d={data} box={{ top: 0, h: 1920 }} offset={0} /> : null}
        {layout === "split" && src ? <Face src={src} from={from} d={{ ...data, punch: data.punch }} box={{ top: 960, h: 960 }} offset={130} /> : null}
        {layout === "split" && data.presenter ? (
          <div style={{ position: "absolute", left: 0, top: 960, width: 1080, height: 960, overflow: "hidden" }}>
            <Presenter pose={now.pose} since={now.at} x={540 - 350} y={80} w={700} level={data.presenter.level} />
          </div>
        ) : null}
        {layout !== "face" && data.g ? (
          <div style={{ position: "absolute", left: 0, right: 0, top: 0, height: layout === "split" ? 960 : 1920, overflow: "hidden" }}>
            <Graphic g={data.g} top={top} split={layout === "split"} />
          </div>
        ) : null}
        {layout === "face" && data.g ? <Graphic g={data.g} top={0} split={false} /> : null}
        {layout === "split" ? <div style={{ position: "absolute", left: 0, right: 0, top: 958, height: 4, background: OR, boxShadow: `0 0 18px ${OR}, 0 0 4px ${OR}` }} /> : null}
        {data.title ? <TitlePill text={data.title} top={layout === "split" ? 60 : 110} /> : null}
        {!data.noCaps ? <Caption layout={layout} /> : null}
      </AbsoluteFill>
      <Enter kind={data.enter} />
    </AbsoluteFill>
  );
};

export const glowsplitScenes: Record<string, React.FC<P>> = { shg: GlowSplit };
