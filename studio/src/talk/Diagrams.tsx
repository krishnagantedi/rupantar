// Line diagrams for talk styles: moment "diagram" with shape "tree", "flow" or "umbrella".
// Lines draw themselves and each item arrives at its own time ("at" = seconds after the moment starts).
import React from "react";
import { useCurrentFrame, useVideoConfig } from "remotion";
import { Icon } from "../stylepacks/parts";
import type { TalkStyle } from "./styles";

export type DiagramItem = { text: string; icon?: string; at?: number };
export type DiagramShape = "tree" | "flow" | "umbrella";

const ease = (frame: number, from: number, frames = 9) => {
  const p = Math.min(1, Math.max(0, (frame - from) / frames));
  return 1 - Math.pow(1 - p, 3);
};
/** A little past the target, then back: lively without stretching anything. */
const pop = (p: number) => (p >= 1 ? 1 : 1 + 2.2 * Math.pow(p - 1, 3) + 1.2 * Math.pow(p - 1, 2));

const Line: React.FC<{ d: string; p: number; color: string; width?: number; fill?: string }> = ({ d, p, color, width = 6, fill = "none" }) =>
  p <= 0 ? null : (
    <path d={d} pathLength={1} fill={fill} stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" strokeDasharray="1 1" strokeDashoffset={1 - p} />
  );

export const Diagram: React.FC<{ shape: DiagramShape; title?: string; items: DiagramItem[]; style: TalkStyle; font: string }> = ({
  shape,
  title,
  items,
  style,
  font,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const ink = style.card.ink;
  const start = (i: number) => (items[i].at === undefined ? 6 + i * 7 : Math.round(items[i].at! * fps));
  const most = shape === "flow" ? 3 : 4;
  if (items.length > most) throw new Error(`"diagram" ${shape} fits ${most} items, got ${items.length}.`);

  const card = (css: React.CSSProperties, p: number, active: boolean, children: React.ReactNode, key: React.Key) => (
    <div
      key={key}
      style={{
        position: "absolute",
        boxSizing: "border-box",
        opacity: Math.min(1, p * 1.6),
        scale: String(0.6 + 0.4 * pop(p)),
        background: active ? style.accent : style.card.bg,
        color: active ? style.onAccent : ink,
        border: `4px solid ${ink}`,
        borderRadius: 30,
        boxShadow: `10px 10px 0 ${ink}22`,
        display: "flex",
        alignItems: "center",
        gap: 24,
        fontFamily: font,
        fontWeight: 800,
        whiteSpace: "nowrap",
        ...css,
      }}
    >
      {children}
    </div>
  );
  /** The newest item to have arrived is the highlighted one. */
  const newest = items.reduce((n, _, i) => (frame >= start(i) ? i : n), -1);

  if (shape === "tree") {
    const rowY = (i: number) => 250 + i * 150;
    return (
      <div style={{ position: "relative", width: 900, height: rowY(items.length - 1) + 130 }}>
        <svg width={900} height={900} style={{ position: "absolute", overflow: "visible" }}>
          {items.map((_, i) => (
            <Line key={i} d={`M90 150 L90 ${rowY(i) + 40} Q90 ${rowY(i) + 60} 112 ${rowY(i) + 60} L180 ${rowY(i) + 60}`} p={ease(frame, start(i) - 5, 8)} color={ink} />
          ))}
          <circle cx={90} cy={150} r={14 * ease(frame, 4)} fill={ink} />
        </svg>
        {card({ left: 30, top: 20, height: 126, padding: "0 46px", fontSize: 54 }, ease(frame, 0), true, title ?? "", "title")}
        {items.map((item, i) =>
          card(
            { left: 180, top: rowY(i), width: 700, height: 120, padding: "0 32px", fontSize: item.text.length > 21 ? 42 : 48 },
            ease(frame, start(i)),
            i === newest,
            <>
              {item.icon ? <Icon name={item.icon} size={56} color={ink} /> : null}
              {item.text}
            </>,
            i,
          ),
        )}
      </div>
    );
  }

  if (shape === "flow") {
    const rowY = (i: number) => i * 270;
    return (
      <div style={{ position: "relative", width: 800, height: rowY(items.length - 1) + 170 }}>
        <svg width={800} height={800} style={{ position: "absolute", overflow: "visible" }}>
          {items.slice(1).map((_, i) => (
            <Line key={i} d={`M400 ${rowY(i) + 172} L400 ${rowY(i + 1) - 14} M370 ${rowY(i + 1) - 44} L400 ${rowY(i + 1) - 12} L430 ${rowY(i + 1) - 44}`} p={ease(frame, start(i + 1) - 8, 10)} color={ink} width={8} />
          ))}
        </svg>
        {items.map((item, i) =>
          card(
            { left: 60, top: rowY(i), width: 680, height: 160, padding: "0 40px", fontSize: 58 },
            ease(frame, start(i)),
            i === newest,
            <>
              <div style={{ width: 100, height: 100, borderRadius: 50, background: ink, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                <Icon name={item.icon ?? "check"} size={58} color={style.accent} />
              </div>
              {item.text}
            </>,
            i,
          ),
        )}
      </div>
    );
  }

  const canopy = "M40 330 C60 40 880 40 900 330 Q792 262 685 330 Q577 262 470 330 Q362 262 255 330 Q148 262 40 330 Z";
  const fillIn = ease(frame, 10, 10);
  return (
    <div style={{ position: "relative", width: 940, height: 800 }}>
      <svg width={940} height={800} style={{ position: "absolute", overflow: "visible" }}>
        <path d={canopy} fill={style.accent} opacity={fillIn} />
        <Line d={canopy} p={ease(frame, 0, 16)} color={ink} width={8} />
        <Line d="M470 330 L470 730 Q470 790 420 790 Q376 790 376 742" p={ease(frame, 8, 18)} color={ink} width={12} />
        <Line d="M470 80 L470 40" p={ease(frame, 12)} color={ink} width={12} />
      </svg>
      <div style={{ position: "absolute", top: 170, width: 940, textAlign: "center", fontFamily: font, fontWeight: 800, fontSize: 64, color: style.onAccent, opacity: fillIn }}>
        {title}
      </div>
      {items.map((item, i) =>
        card(
          { left: i % 2 ? 505 : 25, top: 380 + Math.floor(i / 2) * 160, width: 410, height: 130, justifyContent: "center", fontSize: item.text.length > 12 ? 36 : 44, gap: 16 },
          ease(frame, start(i)),
          false,
          <>
            {item.icon ? <Icon name={item.icon} size={46} color={ink} /> : null}
            {item.text}
          </>,
          i,
        ),
      )}
    </div>
  );
};
