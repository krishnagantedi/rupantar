// "Swiss" look, from the Skydive long video (system + exception: a rigid paper grid, ink type, one red element that
// breaks it). One family, Archivo. A segment holds up to three arts; each one replaces the last at its own time.
//   data: { ink?: true, n?: "03", kicker?: "small technical note", arts: [{ type, at, ...fields }] }
//   big {lines:[{t, red?, grey?}]} · num {value, from?, decimals?, prefix?, suffix?, note, red?, land} · vs {a:[..], b:[..], red}
//   rows {title, items:[{left, right, red?, at}]} · bars {items:[{label, value, show, red?}], note} · quote {text, by}
//   chapter {n, title} · circle {label, note} · stamps {n, note} · steps {items:[text]} · line {points, from, to, note, red}
import React, { useContext } from "react";
import { measureText } from "@remotion/layout-utils";
import { AbsoluteFill, Easing, Sequence, useCurrentFrame, useVideoConfig } from "remotion";
import { fontFamily } from "../fonts";
import { SceneWords } from "./cue";

const PAPER = "#F2F0EA", INK = "#111111", RED = "#E30613", GREY = "#8D8A82", LINE = "#CFCBC1";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Art = { type: string; at?: number; [k: string]: any };
type D = { ink?: boolean; n?: string; kicker?: string; arts?: Art[] };

const face = () => fontFamily("Archivo");
const clamp = (v: number) => Math.min(1, Math.max(0, v));
const hard = Easing.bezier(0.76, 0, 0.24, 1);   // knife cuts and wipes
const soft = Easing.bezier(0.16, 1, 0.3, 1);
const useT = () => useCurrentFrame() / useVideoConfig().fps;
const go = (t: number, a: number, d: number, e = soft) => e(clamp((t - a) / d));
const L = 72, W = 936;   // left edge and width of the type column

/** The largest size at which every line fits the column. */
const fit = (lines: string[], max: number, weight = 900, width = W) => {
  const widest = Math.max(1, ...lines.map((text) => measureText({ text, fontFamily: face(), fontSize: 100, fontWeight: weight, letterSpacing: "-0.045em" }).width));
  return Math.min(max, Math.floor((width / widest) * 100));
};

/** A line that rises out of its own baseline. */
const Rise: React.FC<{ at: number; children: React.ReactNode; style?: React.CSSProperties }> = ({ at, children, style }) => {
  const k = go(useT(), at, 0.34);
  return <div style={{ overflow: "hidden", paddingBottom: "0.12em", marginBottom: "-0.12em", ...style }}><div style={{ translate: `0px ${(1 - k) * 108}%` }}>{children}</div></div>;
};
const Note: React.FC<{ at: number; children?: React.ReactNode; ink: string; style?: React.CSSProperties }> = ({ at, children, ink, style }) =>
  children ? <div style={{ fontFamily: face(), fontWeight: 500, fontSize: 38, lineHeight: 1.25, color: ink, opacity: go(useT(), at, 0.3), ...style }}>{children}</div> : null;

const Big: React.FC<{ a: Art; ink: string }> = ({ a, ink }) => {
  const lines: { t: string; red?: boolean; grey?: boolean }[] = a.lines ?? [];
  const size = fit(lines.map((l) => l.t), a.size ?? 260);
  return (
    <div style={{ position: "absolute", left: L, top: 560, width: W, fontFamily: face(), fontWeight: 900, fontSize: size, lineHeight: 0.92, letterSpacing: "-0.045em" }}>
      {lines.map((l, i) => <Rise key={i} at={i * 0.09}><span style={{ color: l.red ? RED : l.grey ? GREY : ink, whiteSpace: "nowrap" }}>{l.t}</span></Rise>)}
    </div>
  );
};

const Num: React.FC<{ a: Art; ink: string }> = ({ a, ink }) => {
  const t = useT();
  const land = Math.max(0.35, a.land ?? 0.9);
  const from = a.from ?? 0;
  const dec = a.decimals ?? 0;
  const text = (v: number) => `${a.prefix ?? ""}${v.toLocaleString(a.indian ? "en-IN" : "en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec })}${a.suffix ?? ""}`;
  const v = from + (a.value - from) * go(t, 0, land, Easing.out(Easing.cubic));
  const size = fit([text(a.value)], 460);
  return (
    <div style={{ position: "absolute", left: L, top: 560, width: W }}>
      <div style={{ fontFamily: face(), fontWeight: 900, fontSize: size, lineHeight: 0.95, letterSpacing: "-0.045em", color: a.red ? RED : ink, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>{text(v)}</div>
      <div style={{ height: 14, background: a.red ? RED : ink, width: `${go(t, 0, land, Easing.inOut(Easing.quad)) * 100}%`, margin: "28px 0 26px" }} />
      <Note at={0.2} ink={ink}>{a.note}</Note>
    </div>
  );
};

const Vs: React.FC<{ a: Art; ink: string }> = ({ a, ink }) => {
  const t = useT();
  const side = (x: string[], red: boolean, at: number, top: number) => {
    const size = fit([x[0]], 150);
    return (
      <div style={{ position: "absolute", left: L, top, width: W }}>
        <Rise at={at}><span style={{ fontFamily: face(), fontWeight: 900, fontSize: size, lineHeight: 1, letterSpacing: "-0.045em", color: red ? RED : ink, whiteSpace: "nowrap" }}>{x[0]}</span></Rise>
        <Note at={at + 0.15} ink={ink} style={{ marginTop: 14 }}>{x[1]}</Note>
      </div>
    );
  };
  const second = a.second ?? 0.6;
  return (
    <>
      {side(a.a, a.red === "a", 0, 520)}
      <div style={{ position: "absolute", left: L, top: 850, height: 6, background: ink, width: go(t, 0.1, 0.4, hard) * W }} />
      {side(a.b, a.red !== "a", second, 900)}
    </>
  );
};

const Rows: React.FC<{ a: Art; ink: string }> = ({ a, ink }) => {
  const t = useT();
  const items: { left: string; right?: string; red?: boolean; at?: number }[] = a.items ?? [];
  const h = Math.min(190, Math.floor(760 / Math.max(1, items.length)));
  return (
    <div style={{ position: "absolute", left: L, top: 440, width: W, fontFamily: face() }}>
      {a.title ? <Note at={0} ink={GREY} style={{ marginBottom: 18 }}>{a.title}</Note> : null}
      {items.map((r, i) => {
        const at = r.at ?? 0.15 + i * 0.25;
        const k = go(t, at, 0.35);
        const size = fit([r.right ?? r.left], 74, 800, r.right ? 620 : W);
        return (
          <div key={i} style={{ height: h, position: "relative", display: "flex", alignItems: "center", gap: 30, color: r.red ? RED : ink }}>
            <div style={{ position: "absolute", left: 0, top: 0, height: 4, background: r.red ? RED : ink, width: `${go(t, at - 0.1, 0.4, hard) * 100}%` }} />
            {r.right ? <div style={{ width: 280, fontWeight: 500, fontSize: 38, lineHeight: 1.1, opacity: k }}>{r.left}</div> : null}
            <div style={{ fontWeight: 800, fontSize: size, letterSpacing: "-0.035em", lineHeight: 1, opacity: k, translate: `${(1 - k) * 60}px 0px`, whiteSpace: "nowrap" }}>{r.right ?? r.left}</div>
          </div>
        );
      })}
    </div>
  );
};

const Bars: React.FC<{ a: Art; ink: string }> = ({ a, ink }) => {
  const t = useT();
  const items: { label: string; value: number; show?: string; red?: boolean }[] = a.items ?? [];
  const max = Math.max(1, ...items.map((i) => i.value));
  const h = Math.min(250, Math.floor(820 / Math.max(1, items.length)));
  return (
    <div style={{ position: "absolute", left: L, top: 460, width: W, fontFamily: face() }}>
      {items.map((b, i) => {
        const k = go(t, 0.1 + i * 0.22, 0.7);
        const w = Math.max(0.02, b.value / max);
        return (
          <div key={i} style={{ height: h, color: ink }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", fontSize: 40, fontWeight: 600 }}><span>{b.label}</span><span style={{ fontWeight: 900, fontSize: 62, letterSpacing: "-0.04em", color: b.red ? RED : ink, opacity: go(t, 0.35 + i * 0.22, 0.3) }}>{b.show ?? b.value.toLocaleString("en-US")}</span></div>
            <div style={{ height: Math.min(110, h - 100), marginTop: 10, background: b.red ? RED : ink, width: `${k * w * 100}%` }} />
          </div>
        );
      })}
      <Note at={0.4} ink={GREY}>{a.note}</Note>
    </div>
  );
};

const Quote: React.FC<{ a: Art; ink: string }> = ({ a, ink }) => {
  const t = useT();
  const words = String(a.text ?? "").split(" ");
  const size = words.length > 16 ? 76 : words.length > 10 ? 92 : 112;
  return (
    <div style={{ position: "absolute", left: L, top: 500, width: W, fontFamily: face() }}>
      <div style={{ width: 90, height: 14, background: RED, marginBottom: 36 }} />
      <div style={{ fontWeight: 800, fontSize: size, lineHeight: 1.02, letterSpacing: "-0.04em", color: ink }}>
        {words.map((w, i) => <span key={i} style={{ opacity: go(t, i * 0.045, 0.18), marginRight: "0.24em", display: "inline-block" }}>{w}</span>)}
      </div>
      <Note at={0.4} ink={GREY} style={{ marginTop: 34 }}>{a.by}</Note>
    </div>
  );
};

const Chapter: React.FC<{ a: Art; ink: string }> = ({ a, ink }) => {
  const t = useT();
  const k = go(t, 0, 0.45, hard);
  return (
    <>
      <div style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: 1080 * (1 - k), background: RED }} />
      <div style={{ position: "absolute", left: L - 16, top: 380, fontFamily: face(), fontWeight: 900, fontSize: 620, lineHeight: 0.85, letterSpacing: "-0.07em", color: ink, opacity: k }}>{a.n}</div>
      <Rise at={0.25} style={{ position: "absolute", left: L, top: 980, width: W }}><span style={{ fontFamily: face(), fontWeight: 800, fontSize: fit([a.title ?? ""], 96, 800), letterSpacing: "-0.04em", color: ink, whiteSpace: "nowrap" }}>{a.title}</span></Rise>
    </>
  );
};

const Circle: React.FC<{ a: Art; ink: string }> = ({ a, ink }) => {
  const t = useT();
  const k = go(t, 0, 0.5);
  const drift = Math.min(60, t * 14);
  return (
    <>
      <div style={{ position: "absolute", left: 300 + drift, top: 380, width: 640, height: 640, borderRadius: 320, background: RED, scale: String(0.2 + 0.8 * k) }} />
      <Rise at={0.2} style={{ position: "absolute", left: L, top: 640, width: W }}><span style={{ fontFamily: face(), fontWeight: 900, fontSize: fit([a.label ?? ""], 230), lineHeight: 1, letterSpacing: "-0.05em", color: ink, whiteSpace: "nowrap" }}>{a.label}</span></Rise>
      <Note at={0.4} ink={ink} style={{ position: "absolute", left: L, top: 1070, width: W }}>{a.note}</Note>
    </>
  );
};

/** One square per thing counted, the last one red. */
const Stamps: React.FC<{ a: Art; ink: string }> = ({ a, ink }) => {
  const t = useT();
  const n = Math.max(1, Math.min(48, Math.round(a.n ?? 8)));
  const cols = n <= 4 ? 2 : n <= 9 ? 3 : n <= 16 ? 4 : n <= 30 ? 5 : 6;
  const gap = 18, s = Math.min((W - gap * (cols - 1)) / cols, (800 - gap * (Math.ceil(n / cols) - 1)) / Math.ceil(n / cols));
  const step = Math.min(0.12, 1 / n);
  return (
    <div style={{ position: "absolute", left: L, top: 430, width: W }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap }}>
        {Array.from({ length: n }, (_, i) => <div key={i} style={{ width: s, height: s, background: i === n - 1 ? RED : ink, scale: String(go(t, i * step, 0.18)) }} />)}
      </div>
      <Note at={0.3} ink={ink} style={{ marginTop: 30 }}>{a.note}</Note>
    </div>
  );
};

/** A rising or falling line across the grid; the figure at its end. */
const Trend: React.FC<{ a: Art; ink: string }> = ({ a, ink }) => {
  const t = useT();
  const pts: number[] = (a.points ?? [1, 2, 3]).map(Number);
  const lo = Math.min(...pts), hi = Math.max(...pts), H = 560;
  const xy = pts.map((p, i) => [(i / Math.max(1, pts.length - 1)) * W, H - ((p - lo) / Math.max(1e-9, hi - lo)) * H] as const);
  const k = go(t, 0.1, 1.1, Easing.inOut(Easing.quad));
  const c = a.red === false ? ink : RED;
  const end = xy[xy.length - 1];
  return (
    <div style={{ position: "absolute", left: L, top: 520, width: W, fontFamily: face() }}>
      <svg width={W} height={H + 20} style={{ overflow: "visible" }}>
        {[0, 1, 2, 3, 4].map((i) => <line key={i} x1={0} x2={W} y1={(i * H) / 4} y2={(i * H) / 4} stroke={LINE} strokeWidth={2} />)}
        <polyline points={xy.map((p) => p.join(",")).join(" ")} fill="none" stroke={c} strokeWidth={16} strokeLinejoin="round" pathLength={1} strokeDasharray="1" strokeDashoffset={1 - k} />
        <circle cx={end[0]} cy={end[1]} r={26 * go(t, 1.1, 0.25)} fill={c} />
      </svg>
      <div style={{ display: "flex", justifyContent: "space-between", marginTop: 26, color: ink, fontSize: 44, fontWeight: 600 }}><span>{a.start}</span><span style={{ fontWeight: 900, fontSize: 84, letterSpacing: "-0.04em", color: c, opacity: go(t, 1, 0.3) }}>{a.end}</span></div>
      <Note at={0.3} ink={GREY}>{a.note}</Note>
    </div>
  );
};

const ARTS: Record<string, React.FC<{ a: Art; ink: string }>> = { big: Big, num: Num, vs: Vs, rows: Rows, bars: Bars, quote: Quote, chapter: Chapter, circle: Circle, stamps: Stamps, trend: Trend };

/** The words being said, a short phrase at a time, on the page's lower column line. */
const Said: React.FC<{ ink: string }> = ({ ink }) => {
  const words = useContext(SceneWords);
  const t = useT();
  const groups: { text: string; start: number }[] = [];
  let cur: typeof words = [];
  words.forEach((w, i) => {
    cur.push(w);
    if (cur.length >= 5 || /[.,?!:]$/.test(w.text) || i === words.length - 1) { groups.push({ text: cur.map((x) => x.text).join(" "), start: cur[0].start }); cur = []; }
  });
  const now = [...groups].reverse().find((g) => t >= g.start - 0.04);
  if (!now) return null;
  return <div style={{ position: "absolute", left: L, top: 1400, width: W, fontFamily: face(), fontWeight: 700, fontSize: 60, lineHeight: 1.1, letterSpacing: "-0.03em", color: ink }}>{now.text}</div>;
};

const Swiss: React.FC<{ data?: D }> = ({ data = {} }) => {
  const { fps } = useVideoConfig();
  const t = useT();
  const arts = data.arts ?? [];
  const now = Math.max(0, arts.reduce((k, a, i) => (t >= (a.at ?? 0) - 1e-6 ? i : k), 0));
  const art = arts[now];
  const bg = data.ink ? INK : PAPER, ink = data.ink ? PAPER : INK;
  const Art = art ? ARTS[art.type] : null;
  const from = Math.round((art?.at ?? 0) * fps);
  // A red bar crosses the page as one art takes over from another: covers it, then leaves
  const k = now > 0 ? clamp((t - (art.at ?? 0)) / 0.24) : 1;
  return (
    <AbsoluteFill style={{ background: bg, overflow: "hidden" }}>
      {[1, 2, 3].map((i) => <div key={i} style={{ position: "absolute", left: L + (W / 4) * i, top: 0, bottom: 0, width: 1.5, background: data.ink ? "#2A2A2A" : "#DEDBD2" }} />)}
      <div style={{ position: "absolute", left: L, top: 190, width: W, height: 4, background: ink }} />
      <div style={{ position: "absolute", left: L, top: 210, width: W, display: "flex", justifyContent: "space-between", fontFamily: face(), fontWeight: 600, fontSize: 30, color: ink }}><span>{data.kicker ?? ""}</span><span style={{ color: RED }}>{data.n ?? ""}</span></div>
      {Art && art ? <Sequence from={from}><Art a={art} ink={ink} /></Sequence> : null}
      <Said ink={ink} />
      {k < 1 ? <div style={{ position: "absolute", left: hard(k) * 1080, top: 260, width: (1 - hard(k)) * 1080, height: 1080, background: RED }} /> : null}
    </AbsoluteFill>
  );
};

export const swissScenes: Record<string, React.FC<{ data?: D }>> = { swiss: Swiss };
