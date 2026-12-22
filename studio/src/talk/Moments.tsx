// Timed graphics for talk styles: edit.json "moments". x and y are the CENTRE, as fractions.
import { Video } from "../video";
import React from "react";
import { AbsoluteFill, Img, random, Sequence, useCurrentFrame, useVideoConfig } from "remotion";
import { asset } from "../asset";
import { fontFamily } from "../fonts";
import { countUp, Icon } from "../stylepacks/parts";
import type { PlacedSegment } from "../timeline";
import type { EditProps, Timed } from "../types";
import { Diagram, type DiagramItem, type DiagramShape } from "./Diagrams";
import { fitStack, Stack } from "./Stack";
import { talkOf, type Role, type TalkStyle } from "./styles";

type Media = { src?: string; media?: "image" | "video"; label?: string };
type Base = Timed & { x?: number; y?: number; /** Behind the cut-out person (backdrop segments only). */ behind?: boolean };

export type Moment = Base &
  (
    | { type: "headline"; lines: { text: string; as?: Role }[]; align?: "left" | "center" | "right"; width?: number }
    /** "at" = seconds after the moment starts, so an item can appear on its spoken word. */
    | { type: "chips"; items: { text: string; icon?: string; at?: number }[]; layout?: "row" | "tiles" }
    | { type: "cards"; items: Media[] }
    | ({ type: "phone"; width?: number } & Media)
    | { type: "counter"; value: string; label?: string; countEnd?: number }
    | { type: "rows"; items: { text: string; active?: boolean; stars?: number; at?: number }[] }
    | { type: "window"; lines?: number; highlight?: boolean }
    /** Newspaper clipping: text parts, the marked ones get a yellow highlighter sweep at "at" (seconds after start). */
    | { type: "news"; kicker?: string; date?: string; head: { text: string; at?: number }[]; body?: { text: string; at?: number }[]; source?: string; width?: number }
    | { type: "panel"; icon?: string }
    | { type: "mark"; shape: "circle" | "underline" | "strike"; width?: number; height?: number; color?: string }
    | { type: "decor"; shape: "plus" | "pixels" | "arcs" | "rings" }
    | { type: "endcard"; text: string; sub?: string }
    | { type: "diagram"; shape: DiagramShape; title?: string; items: DiagramItem[] }
  );

const DEFAULT_Y: Record<Moment["type"], number> = {
  headline: 0.24, chips: 0.22, cards: 0.52, phone: 0.5, counter: 0.25, rows: 0.56,
  window: 0.26, news: 0.2, panel: 0.34, mark: 0.24, decor: 0.34, endcard: 0.46, diagram: 0.42,
};

/** Rough space a front graphic takes, so captions are placed clear of it. */
export const momentRect = (m: Moment, width: number, height: number) => {
  const tall: Partial<Record<Moment["type"], number>> = { chips: 0.13, cards: 0.22, phone: 0.5, counter: 0.2, window: 0.17, news: 0.24, endcard: 0.15 };
  const h = m.type === "rows" ? 0.065 * m.items.length : tall[m.type];
  if (!h || m.behind) return null;
  const w = width * 0.8;
  return { x: (m.x ?? 0.5) * width - w / 2, y: ((m.y ?? DEFAULT_Y[m.type]) - h / 2) * height, w, h: h * height };
};

const ease = (frame: number, from: number, frames = 8) => {
  const p = Math.min(1, Math.max(0, (frame - from) / frames));
  return 1 - Math.pow(1 - p, 3);
};

const Picture: React.FC<{ item: Media; style: TalkStyle; css: React.CSSProperties }> = ({ item, style, css }) =>
  !item.src ? (
    // No media given: a plain accent block, never a stand-in picture.
    <div style={{ ...css, background: `linear-gradient(160deg, ${style.accent}, ${style.card.bg})` }} />
  ) : item.media === "video" ? (
    <Video src={asset(item.src)} muted style={{ ...css, objectFit: "cover" }} />
  ) : (
    <Img src={asset(item.src)} style={{ ...css, objectFit: "cover" }} />
  );

const Body: React.FC<{ m: Moment; style: TalkStyle; onBackdrop: boolean; t: number }> = ({ m, style, onBackdrop, t }) => {
  const frame = useCurrentFrame();
  const { fps, width } = useVideoConfig();
  const card = style.card;
  const body = fontFamily(style.ui ?? "InterTight");
  const box: React.CSSProperties = { background: card.bg, color: card.ink, border: `2px solid ${card.border}`, borderRadius: card.radius, boxShadow: "0 22px 50px rgba(0,0,0,0.22)", boxSizing: "border-box" };
  const step = (i: number, gap = 4, at?: number): React.CSSProperties => {
    const p = ease(frame, at === undefined ? i * gap : Math.round(at * fps));
    return { opacity: p, translate: `0px ${Math.round((1 - p) * 40)}px`, scale: String(0.9 + 0.1 * p) };
  };

  switch (m.type) {
    case "diagram":
      return <Diagram shape={m.shape} title={m.title} items={m.items} style={style} font={body} />;
    case "headline": {
      const column = (m.width ?? 0.84) * width;
      let k = 0;
      const lines = m.lines.map((l) => ({
        role: l.as ?? ("lead" as Role),
        words: l.text.split(/\s+/).filter(Boolean).map((text) => ({ text, start: m.start + 0.07 * k++ })),
      }));
      return (
        <div style={{ width: column }}>
          <Stack style={style} colors={onBackdrop ? style.onBackdrop : style.onFootage} lines={fitStack(lines, style, column).lines} t={t} align={m.align} />
        </div>
      );
    }
    case "chips": {
      const tiles = m.layout === "tiles";
      return (
        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 22, width: width * 0.86, fontFamily: body }}>
          {m.items.map((item, i) => (
            <div key={i} style={{ ...step(i, 5, item.at), background: style.accent, color: style.onAccent, borderRadius: tiles ? 34 : 999, boxShadow: "0 16px 34px rgba(0,0,0,0.2)", display: "flex", flexDirection: tiles ? "column" : "row", alignItems: "center", justifyContent: "center", gap: 14, padding: tiles ? "28px 20px" : "18px 30px", width: tiles ? 232 : undefined, minHeight: tiles ? 220 : undefined, fontWeight: 700, fontSize: 34, textAlign: "center" }}>
              {item.icon ? <Icon name={item.icon} size={tiles ? 76 : 40} color={style.onAccent} /> : null}
              {item.text}
            </div>
          ))}
        </div>
      );
    }
    case "cards": {
      const n = m.items.length;
      if (n > 4) throw new Error(`"cards" fits 4 items, got ${n}.`);
      const w = 300;
      const spread = Math.min(250, (width * 0.82 - w) / Math.max(1, n - 1));
      return (
        <div style={{ position: "relative", width: w + spread * (n - 1), height: 420 }}>
          {m.items.map((item, i) => (
            <div key={i} style={{ position: "absolute", left: i * spread, top: (i % 2) * 28, width: w, height: 390, ...step(i, 5) }}>
              <div style={{ ...box, width: "100%", height: "100%", padding: 10, rotate: `${(i - (n - 1) / 2) * 5}deg` }}>
                <Picture item={item} style={style} css={{ width: "100%", height: "100%", borderRadius: card.radius - 10 }} />
                {item.label ? (
                  <div style={{ position: "absolute", left: 22, bottom: 22, background: style.accent, color: style.onAccent, fontFamily: body, fontWeight: 700, fontSize: 26, borderRadius: 999, padding: "8px 18px" }}>{item.label}</div>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      );
    }
    case "phone": {
      const w = (m.width ?? 0.46) * width;
      return (
        <div style={{ position: "relative", ...step(0) }}>
          <div style={{ width: w, height: w * 2.03, borderRadius: w * 0.15, background: "#101012", padding: w * 0.028, boxSizing: "border-box", boxShadow: "0 34px 70px rgba(0,0,0,0.3)" }}>
            <div style={{ position: "relative", width: "100%", height: "100%", borderRadius: w * 0.125, overflow: "hidden", background: card.bg }}>
              {m.src ? (
                <Picture item={m} style={style} css={{ width: "100%", height: "100%" }} />
              ) : (
                <div style={{ padding: "22% 9% 0" }}>
                  {[0.9, 0.7, 0.82, 0.55, 0.75, 0.62].map((len, i) => (
                    <div key={i} style={{ height: 22, width: `${len * 100}%`, borderRadius: 11, background: i === 0 ? card.ink : card.muted, opacity: ease(frame, 6 + i * 4) * (i === 0 ? 1 : 0.45), marginBottom: 38 }} />
                  ))}
                </div>
              )}
              <div style={{ position: "absolute", top: w * 0.03, left: "35%", width: "30%", height: w * 0.055, borderRadius: 999, background: "#101012" }} />
            </div>
          </div>
          {m.label ? (
            <div style={{ position: "absolute", left: "50%", top: "46%", translate: "-50% 0px", rotate: "-3deg", background: style.accent, color: style.onAccent, fontFamily: body, fontWeight: 800, fontSize: 44, borderRadius: 14, padding: "12px 26px", whiteSpace: "nowrap", opacity: ease(frame, 10) }}>{m.label}</div>
          ) : null}
        </div>
      );
    }
    case "counter": {
      const frames = m.countEnd === undefined ? 28 : Math.max(6, Math.round((m.countEnd - m.start) * fps));
      const hero = style.faces.hero;
      const colorSet = onBackdrop ? style.onBackdrop : style.onFootage;
      const size = Math.min(300, Math.floor((width * 0.8) / (m.value.length * 0.62)));
      return (
        <div style={{ textAlign: "center", textShadow: colorSet.shadow, ...step(0) }}>
          {m.label ? <div style={{ fontFamily: body, fontWeight: 700, fontSize: 48, color: colorSet.lead }}>{m.label}</div> : null}
          <div style={{ fontFamily: fontFamily(hero.font), fontWeight: hero.weight, fontSize: size, lineHeight: 1.05, fontVariantNumeric: "tabular-nums", color: style.heroPalette ? style.heroPalette[1] : colorSet.hero }}>
            {countUp(m.value, ease(frame, 0, frames))}
          </div>
        </div>
      );
    }
    case "rows": {
      if (m.items.length > 4) throw new Error(`"rows" fits 4 items, got ${m.items.length}.`);
      return (
        <div style={{ display: "flex", flexDirection: "column", gap: 24, width: width * 0.76, fontFamily: body }}>
          {m.items.map((item, i) => (
            <div key={i} style={step(i, 6, item.at)}>
              <div style={{ ...box, borderRadius: 999, background: item.active ? style.accent : card.bg, color: item.active ? style.onAccent : card.ink, display: "flex", alignItems: "center", gap: 24, padding: "26px 34px" }}>
                <div style={{ width: 62, height: 62, borderRadius: 31, background: card.ink, color: card.bg.startsWith("rgba") ? "#000" : card.bg, display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 800, fontSize: 32, flexShrink: 0 }}>{i + 1}</div>
                <div style={{ flex: 1, fontWeight: 700, fontSize: 44, whiteSpace: "nowrap", overflow: "hidden" }}>{item.text}</div>
                {item.stars ? <div style={{ fontSize: 34, letterSpacing: 2, whiteSpace: "nowrap" }}>{"★".repeat(Math.min(5, item.stars))}</div> : null}
              </div>
            </div>
          ))}
        </div>
      );
    }
    case "window": {
      const lines = Math.min(7, m.lines ?? 5);
      return (
        <div style={{ ...box, width: 430, padding: "30px 36px", ...step(0) }}>
          <div style={{ display: "flex", gap: 10, marginBottom: 28 }}>
            {[0, 1, 2].map((i) => <span key={i} style={{ width: 13, height: 13, borderRadius: 7, background: card.muted }} />)}
          </div>
          {Array.from({ length: lines }, (_, i) => (
            <div key={i} style={{ height: 17, borderRadius: 9, marginBottom: 24, width: `${[92, 74, 100, 62, 84, 70, 90][i] * ease(frame, 5 + i * 4, 10)}%`, background: m.highlight && i % 2 === 0 ? style.accent : card.muted }} />
          ))}
        </div>
      );
    }
    case "news": {
      // Paper clipping (first used in scenes/newsdesk.tsx); highlighter sweeps over the marked parts as they are said.
      const p = ease(frame, 0, 10);
      const part = (x: { text: string; at?: number }, i: number) => {
        if (x.at === undefined) return <span key={i}>{x.text}</span>;
        const k = Math.min(1, Math.max(0, (frame - x.at * fps) / (0.5 * fps)));
        const sweep = 1 - Math.pow(1 - k, 3);
        return (
          <span key={i} style={{ position: "relative" }}>
            <span style={{ position: "absolute", left: -6, right: -6, top: "12%", bottom: "4%", background: "#FFE14D", opacity: 0.92, transformOrigin: "0 50%", transform: `scaleX(${sweep}) skewX(-6deg)`, borderRadius: 4 }} />
            <span style={{ position: "relative" }}>{x.text}</span>
          </span>
        );
      };
      return (
        <div style={{ width: (m.width ?? 0.86) * width, padding: "30px 38px 26px", boxSizing: "border-box", background: "#FBF8F1", color: "#141414", borderRadius: 6,
          backgroundImage: "repeating-linear-gradient(0deg, rgba(0,0,0,0.025) 0 1px, transparent 1px 4px)", boxShadow: "0 30px 70px rgba(0,0,0,0.4)",
          opacity: p, translate: `0px ${Math.round((1 - p) * 120)}px`, rotate: `${-1.5 + (1 - p) * 5}deg` }}>
          <div style={{ display: "flex", justifyContent: "space-between", borderBottom: "3px double #222", paddingBottom: 8, marginBottom: 16, fontFamily: body, fontWeight: 800, fontSize: 22, letterSpacing: 3 }}>
            <span>{m.kicker ?? "NEWS"}</span><span>{m.date ?? ""}</span>
          </div>
          <div style={{ fontFamily: fontFamily("Gloock"), fontSize: 58, lineHeight: 1.1 }}>{m.head.map(part)}</div>
          {m.body ? <div style={{ marginTop: 14, fontFamily: fontFamily("Gloock"), fontSize: 34, lineHeight: 1.4, color: "#2A2A2A" }}>{m.body.map(part)}</div> : null}
          {m.source ? <div style={{ marginTop: 14, fontFamily: body, fontWeight: 600, fontSize: 20, color: "#6A6A6A" }}>{m.source}</div> : null}
        </div>
      );
    }
    case "panel": {
      const p = ease(frame, 0, 10);
      return (
        <div style={{ width: width * 0.7, height: width * 1.08, borderRadius: card.radius * 1.4, background: card.bg, border: `3px solid ${card.border}`, opacity: p, scale: String(0.88 + 0.12 * p), position: "relative", boxShadow: `inset 0 40px 120px ${card.bg}` }}>
          <div style={{ position: "absolute", top: 34, left: "41%", width: "18%", height: 26, borderRadius: 13, background: card.ink }} />
          {m.icon ? (
            <div style={{ position: "absolute", right: -50, top: 110, width: 130, height: 130, borderRadius: 36, background: card.bg, border: `3px solid ${card.border}`, display: "flex", alignItems: "center", justifyContent: "center", rotate: "10deg" }}>
              <Icon name={m.icon} size={70} color={card.ink} />
            </div>
          ) : null}
        </div>
      );
    }
    case "mark": {
      const w = (m.width ?? 0.6) * width;
      const h = m.shape === "circle" ? m.height ?? w * 0.4 : 60;
      const d =
        m.shape === "circle"
          ? `M ${w * 0.12} ${h * 0.72} C ${-w * 0.08} ${h * 0.2}, ${w * 0.55} ${-h * 0.08}, ${w * 0.92} ${h * 0.24} C ${w * 1.08} ${h * 0.62}, ${w * 0.5} ${h * 1.08}, ${w * 0.08} ${h * 0.76}`
          : m.shape === "underline"
            ? `M 8 36 C ${w * 0.3} 16, ${w * 0.65} 52, ${w - 8} 24`
            : `M 6 12 L ${w - 6} 48`;
      const color = m.color ?? (m.shape === "strike" ? "#F5120B" : onBackdrop ? style.onBackdrop.hero : style.accent);
      return (
        <svg width={w} height={h} style={{ overflow: "visible" }}>
          <path d={d} fill="none" stroke={color} strokeWidth={m.shape === "strike" ? 16 : 7} strokeLinecap="round" pathLength={1} strokeDasharray="1" strokeDashoffset={1 - ease(frame, 0, 12)} />
        </svg>
      );
    }
    case "decor": {
      const area = { w: width * 0.9, h: 640 };
      return (
        <div style={{ position: "relative", width: area.w, height: area.h }}>
          {m.shape === "arcs" || m.shape === "rings" ? (
            <svg width={area.w} height={area.h}>
              {m.shape === "arcs" ? (
                [0, 180].map((turn) => (
                  <circle key={turn} cx={area.w / 2} cy={area.h / 2} r={300} fill="none" stroke="#FFFFFF" strokeWidth={14} strokeLinecap="round" pathLength={360} strokeDasharray="48 312" transform={`rotate(${turn - 40 + frame * 0.8} ${area.w / 2} ${area.h / 2})`} opacity={ease(frame, 0)} />
                ))
              ) : (
                [200, 290].map((r, i) => (
                  <circle key={r} cx={area.w / 2} cy={area.h / 2} r={r * ease(frame, i * 4, 14)} fill="none" stroke={style.accent} strokeWidth={5} opacity={0.35} />
                ))
              )}
            </svg>
          ) : (
            Array.from({ length: m.shape === "plus" ? 5 : 11 }, (_, i) => {
              const x = (i % 2 ? 0.76 : 0.02) + random(`x${i}`) * 0.18;
              const y = random(`y${i}`) * 0.88;
              const size = m.shape === "plus" ? 30 + random(`s${i}`) * 55 : 34 + Math.round(random(`s${i}`) * 2) * 18;
              const on = m.shape === "plus" ? ease(frame, i * 2) : random(`b${i}-${Math.floor(frame / 3)}`) > 0.35 && frame < 22 ? 1 : 0;
              return (
                <div key={i} style={{ position: "absolute", left: x * area.w, top: y * area.h, width: size, height: size, opacity: on }}>
                  {m.shape === "plus" ? (
                    <div style={{ width: "100%", height: "100%", rotate: `${random(`r${i}`) * 45 + frame * 0.6}deg`, background: style.accent, clipPath: "polygon(38% 0,62% 0,62% 38%,100% 38%,100% 62%,62% 62%,62% 100%,38% 100%,38% 62%,0 62%,0 38%,38% 38%)" }} />
                  ) : (
                    <div style={{ width: "100%", height: "100%", background: style.accent }} />
                  )}
                </div>
              );
            })
          )}
        </div>
      );
    }
    case "endcard": {
      const hero = style.faces.hero;
      return (
        <div style={{ textAlign: "center", width: width * 0.86, color: style.onBackdrop.hero, ...step(0) }}>
          <div style={{ fontFamily: fontFamily(hero.font), fontWeight: hero.weight, fontSize: Math.min(160, Math.floor((width * 0.84) / (m.text.length * 0.58))), whiteSpace: "nowrap" }}>{m.text}</div>
          {m.sub ? <div style={{ fontFamily: body, fontWeight: 500, fontSize: 46, marginTop: 20, color: style.onBackdrop.lead, opacity: ease(frame, 10) }}>{m.sub}</div> : null}
        </div>
      );
    }
    default:
      throw new Error(`Unknown moment type "${(m as { type: string }).type}".`);
  }
};

/** The moments on screen now: either the ones behind the person or the ones in front. */
export const MomentLayer: React.FC<{ props: EditProps; placed: PlacedSegment[]; behind: boolean; offset?: number }> = ({
  props,
  placed,
  behind,
  offset = 0,
}) => {
  const local = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const frame = local + offset;
  if (!talkOf(props.theme?.talk)) return null;
  const segment = placed.find((s) => frame >= s.fromFrame && frame < s.fromFrame + s.frames);
  const onBackdrop = Boolean(segment?.backdrop);
  return (
    <AbsoluteFill>
      {(props.moments ?? []).map((m, i) => {
        const from = Math.round(m.start * fps);
        const to = Math.round(m.end * fps);
        // "behind" only works where the person is a separate layer; elsewhere it draws in front.
        const isBehind = Boolean(m.behind) && onBackdrop;
        if (frame < from || frame >= to || isBehind !== behind) return null;
        const out = Math.min(1, (to - frame) / 5);
        // A graphic wears the style of the segment it starts in.
        const home = placed.find((s) => from + 1 >= s.fromFrame && from + 1 < s.fromFrame + s.frames);
        const style = talkOf(home?.talk ?? props.theme?.talk)!;
        return (
          <MomentClock key={i} age={frame - from}>
            <div style={{ position: "absolute", left: (m.x ?? 0.5) * width, top: (m.y ?? DEFAULT_Y[m.type]) * height, translate: "-50% -50%", opacity: out }}>
              <Body m={m} style={style} onBackdrop={onBackdrop} t={frame / fps} />
            </div>
          </MomentClock>
        );
      })}
    </AbsoluteFill>
  );
};

/** Restarts the frame count at the moment's own start, so every animation begins at 0. */
const MomentClock: React.FC<{ age: number; children: React.ReactNode }> = ({ age, children }) => {
  const frame = useCurrentFrame();
  return (
    <Sequence from={frame - age} layout="none">
      {children}
    </Sequence>
  );
};
