// The graphic under the headline. Each block lays itself out in an 875 px wide column.
import React from "react";
import { useCurrentFrame, useVideoConfig } from "remotion";
import { card, countUp, Icon, Rise, useProgress, type Look } from "./parts";

export type Step = { title: string; note?: string; label?: string; badge?: string; icon?: string; active?: boolean };
export type Stat = { value: string; label: string; color?: "accent" | "accent2" | "ink" };

export type PackBlock =
  | { type: "steps"; items: Step[]; layout?: "stairs" | "list" }
  | { type: "stats"; items: Stat[]; meter?: number; heading?: string; countEnd?: number }
  | { type: "ring"; value: string; label: string; progress?: number; chips?: { title: string; value?: string }[]; countEnd?: number }
  | { type: "toggles"; items: { title: string; note?: string; on?: boolean }[] }
  | { type: "stack"; items: { label: string; value: string; note?: string }[] }
  | { type: "verdict"; kicker?: string; text: string; icon?: string; chips?: string[] }
  | { type: "timeline"; title: string; time?: string; tracks: { name: string; clips?: number }[]; badge?: string };

/** More than this does not fit above the captions. */
export const LIMITS = { steps: 4, stats: 2, ring: 4, toggles: 4, stack: 3, verdict: 2, timeline: 4 } as const;

/** Block animation starts after the headline is in. */
const AT = 12;
const WIDTH = 875;

/** Count progress. countEnd = seconds into the scene when the number is spoken, so it finishes then. */
const useCount = (from: number, frames: number, countEnd?: number) => {
  const { fps } = useVideoConfig();
  return useProgress(from, countEnd === undefined ? frames : Math.max(6, Math.round(countEnd * fps) - from));
};

const Chip: React.FC<{ look: Look; children: React.ReactNode; style?: React.CSSProperties }> = ({ look, children, style }) => (
  <div
    style={{
      ...card(look),
      borderRadius: 999,
      padding: "12px 24px",
      fontSize: 28,
      fontWeight: 700,
      display: "inline-flex",
      alignItems: "center",
      gap: 12,
      whiteSpace: "nowrap",
      ...style,
    }}
  >
    <span style={{ width: 12, height: 12, borderRadius: 6, background: look.tone.accent }} />
    {children}
  </div>
);

const Steps: React.FC<{ look: Look; block: Extract<PackBlock, { type: "steps" }> }> = ({ look, block }) => {
  const { tone } = look;
  const n = block.items.length;
  const stairs = block.layout !== "list";
  const cardWidth = stairs ? 660 : WIDTH;
  const shift = stairs && n > 1 ? (WIDTH - cardWidth) / (n - 1) : 0;
  const line = useProgress(AT - 4, 22);
  const gap = n > 3 ? 22 : 34;
  const height = 134;
  const total = n * height + (n - 1) * gap;
  const points = block.items.map((_, i) => `${i * shift + 80},${i * (height + gap) + height / 2}`).join(" ");
  return (
    <div style={{ position: "relative", width: WIDTH, height: total }}>
      <svg width={WIDTH} height={total} style={{ position: "absolute", inset: 0 }}>
        <polyline points={points} fill="none" stroke={tone.accent} strokeWidth={4} strokeLinejoin="round" pathLength={1} strokeDasharray="1" strokeDashoffset={1 - line} opacity={0.75} />
      </svg>
      {block.items.map((item, i) => (
        <Rise key={i} at={AT + i * 6} style={{ position: "absolute", left: i * shift, top: i * (height + gap), width: cardWidth, height }}>
          <div
            style={{
              ...card(look),
              width: "100%",
              height: "100%",
              display: "flex",
              alignItems: "center",
              gap: 24,
              padding: "0 28px",
              border: item.active ? `3px solid ${tone.accent}` : card(look).border,
            }}
          >
            <div style={{ width: 68, height: 68, borderRadius: 16, background: item.active ? tone.accent : tone.glow, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
              {item.icon ? (
                <Icon name={item.icon} size={40} color={item.active ? tone.onAccent : tone.accentText} />
              ) : (
                <span style={{ fontFamily: look.heading, fontWeight: look.theme.headingWeight, fontSize: 32, color: item.active ? tone.onAccent : tone.accentText }}>{i + 1}</span>
              )}
            </div>
            <div style={{ flex: 1, minWidth: 0, whiteSpace: "nowrap", overflow: "hidden" }}>
              {item.label ? <div style={{ fontSize: 22, fontWeight: 700, letterSpacing: 1.5, color: tone.muted, textTransform: "uppercase" }}>{item.label}</div> : null}
              <div style={{ fontSize: 40, fontWeight: 700, lineHeight: 1.15 }}>{item.title}</div>
              {item.note ? <div style={{ fontSize: 26, color: tone.muted }}>{item.note}</div> : null}
            </div>
            {item.badge ? (
              <div style={{ fontSize: 23, fontWeight: 700, color: tone.accentText, background: tone.glow, borderRadius: 999, padding: "8px 18px", whiteSpace: "nowrap" }}>{item.badge}</div>
            ) : null}
          </div>
        </Rise>
      ))}
    </div>
  );
};

const Stats: React.FC<{ look: Look; block: Extract<PackBlock, { type: "stats" }> }> = ({ look, block }) => {
  const { tone } = look;
  const p = useCount(AT + 4, 30, block.countEnd);
  const longest = Math.max(...block.items.map((s) => s.value.length));
  const space = WIDTH / block.items.length - 90;
  const size = Math.min(block.items.length > 1 ? 130 : 200, Math.floor(space / (longest * 0.62)));
  return (
    <Rise at={AT} style={{ width: WIDTH }}>
      <div style={{ ...card(look), padding: "44px 40px" }}>
        {block.heading ? <div style={{ fontSize: 30, fontWeight: 700, color: tone.muted, textAlign: "center", marginBottom: 18 }}>{block.heading}</div> : null}
        <div style={{ display: "flex", justifyContent: "space-around" }}>
          {block.items.map((item, i) => (
            <div key={i} style={{ textAlign: "center" }}>
              <div style={{ fontFamily: look.heading, fontWeight: look.theme.headingWeight, fontSize: size, lineHeight: 1.1, fontVariantNumeric: "tabular-nums", color: tone[item.color ?? (i ? "accent2" : "accent")] }}>
                {countUp(item.value, p)}
              </div>
              <div style={{ fontSize: 30, color: tone.muted, marginTop: 6 }}>{item.label}</div>
            </div>
          ))}
        </div>
        {block.meter !== undefined ? (
          <div style={{ height: 18, borderRadius: 9, background: tone.glow, marginTop: 38, overflow: "hidden" }}>
            <div style={{ width: `${Math.max(0, Math.min(1, block.meter)) * p * 100}%`, height: "100%", background: tone.accent, borderRadius: 9 }} />
          </div>
        ) : null}
      </div>
    </Rise>
  );
};

const Ring: React.FC<{ look: Look; block: Extract<PackBlock, { type: "ring" }> }> = ({ look, block }) => {
  const { tone } = look;
  const p = useCount(AT, 32, block.countEnd);
  const r = 235;
  const valueSize = Math.min(96, Math.floor(300 / (block.value.length * 0.62)));
  const spots: React.CSSProperties[] = [{ left: 0, top: 40 }, { right: 0, top: 40 }, { left: 0, bottom: 40 }, { right: 0, bottom: 40 }];
  return (
    <div style={{ position: "relative", width: WIDTH, height: 600 }}>
      <svg width={WIDTH} height={600} style={{ position: "absolute", inset: 0 }}>
        <circle cx={WIDTH / 2} cy={300} r={r + 42} fill="none" stroke={tone.pattern} strokeWidth={3} strokeDasharray="4 12" />
        <circle cx={WIDTH / 2} cy={300} r={r} fill="none" stroke={tone.glow} strokeWidth={14} />
        <circle cx={WIDTH / 2} cy={300} r={r} fill="none" stroke={tone.accent} strokeWidth={14} strokeLinecap="round" pathLength={1} strokeDasharray="1" strokeDashoffset={1 - p * (block.progress ?? 1)} transform={`rotate(-90 ${WIDTH / 2} 300)`} />
      </svg>
      <Rise at={AT} style={{ position: "absolute", left: WIDTH / 2 - 175, top: 125, width: 350, height: 350 }}>
        <div style={{ ...card(look), borderRadius: "50%", width: "100%", height: "100%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
          <div style={{ fontFamily: look.heading, fontWeight: look.theme.headingWeight, fontSize: valueSize, fontVariantNumeric: "tabular-nums" }}>{countUp(block.value, p)}</div>
          <div style={{ fontSize: 30, color: tone.muted }}>{block.label}</div>
        </div>
      </Rise>
      {(block.chips ?? []).map((chip, i) => (
        <Rise key={i} at={AT + 8 + i * 4} style={{ position: "absolute", ...spots[i] }}>
          <div style={{ ...card(look), padding: "16px 26px", whiteSpace: "nowrap" }}>
            <div style={{ fontSize: 28, fontWeight: 700 }}>{chip.title}</div>
            {chip.value ? <div style={{ fontSize: 28, fontWeight: 700, color: tone.accentText }}>{chip.value}</div> : null}
          </div>
        </Rise>
      ))}
    </div>
  );
};

const Toggle: React.FC<{ look: Look; on: boolean; at: number }> = ({ look, on, at }) => {
  const p = useProgress(at, 8) * (on ? 1 : 0);
  return (
    <div style={{ width: 108, height: 60, borderRadius: 30, background: p > 0.5 ? look.tone.accent : look.tone.pattern, position: "relative", flexShrink: 0 }}>
      <div style={{ position: "absolute", width: 46, height: 46, borderRadius: 23, top: 7, left: 7 + 48 * p, background: "#FFFFFF", boxShadow: "0 3px 10px rgba(0,0,0,0.3)" }} />
    </div>
  );
};

const Toggles: React.FC<{ look: Look; block: Extract<PackBlock, { type: "toggles" }> }> = ({ look, block }) => (
  <div style={{ width: WIDTH, display: "flex", flexDirection: "column", gap: 22 }}>
    {block.items.map((item, i) => (
      <Rise key={i} at={AT + i * 5}>
        <div style={{ ...card(look), display: "flex", alignItems: "center", justifyContent: "space-between", gap: 24, padding: "24px 34px" }}>
          <div>
            <div style={{ fontSize: 40, fontWeight: 700 }}>{item.title}</div>
            {item.note ? <div style={{ fontSize: 27, color: look.tone.muted }}>{item.note}</div> : null}
          </div>
          <Toggle look={look} on={item.on !== false} at={AT + 14 + i * 7} />
        </div>
      </Rise>
    ))}
  </div>
);

const Stack: React.FC<{ look: Look; block: Extract<PackBlock, { type: "stack" }> }> = ({ look, block }) => {
  const n = block.items.length;
  return (
    <div style={{ position: "relative", width: WIDTH, height: 360 + (n - 1) * 40 }}>
      {block.items.map((item, i) => {
        const front = i === n - 1;
        return (
          <Rise key={i} at={AT + i * 6} style={{ position: "absolute", left: i * 150 + (3 - n) * 75, top: (n - 1 - i) * 40, width: 575 }}>
            <div style={{ ...card(look), borderTop: `7px solid ${i % 2 ? look.tone.accent2 : look.tone.accent}`, height: 340, padding: "34px 40px" }}>
              <div style={{ fontSize: 27, fontWeight: 700, letterSpacing: 1.5, textTransform: "uppercase", color: look.tone.accentText, whiteSpace: "nowrap" }}>{item.label}</div>
              {/* Back cards keep only their label, so no half-hidden words show. */}
              <div style={{ visibility: front ? "visible" : "hidden" }}>
                <div style={{ fontFamily: look.heading, fontWeight: look.theme.headingWeight, fontSize: 92, lineHeight: 1.25, whiteSpace: "nowrap" }}>{item.value}</div>
                {item.note ? <div style={{ fontSize: 30, color: look.tone.muted }}>{item.note}</div> : null}
              </div>
            </div>
          </Rise>
        );
      })}
    </div>
  );
};

const Verdict: React.FC<{ look: Look; block: Extract<PackBlock, { type: "verdict" }> }> = ({ look, block }) => {
  const { tone } = look;
  const draw = useProgress(AT + 6, 16);
  return (
    <div style={{ position: "relative", width: WIDTH, paddingTop: 36 }}>
      <Rise at={AT}>
        <div style={{ ...card(look), width: 640, margin: "0 auto", padding: "60px 40px", display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center" }}>
          <div style={{ width: 150, height: 150, borderRadius: 75, border: `4px solid ${tone.accent}`, display: "flex", alignItems: "center", justifyContent: "center", scale: String(0.7 + 0.3 * draw) }}>
            <Icon name={block.icon ?? "check"} size={86} color={tone.accent} />
          </div>
          {block.kicker ? <div style={{ fontSize: 30, fontWeight: 700, letterSpacing: 4, textTransform: "uppercase", color: tone.accentText, marginTop: 34 }}>{block.kicker}</div> : null}
          <div style={{ fontSize: 46, fontWeight: 700, marginTop: 12, lineHeight: 1.2 }}>{block.text}</div>
        </div>
      </Rise>
      {(block.chips ?? []).map((chip, i) => (
        <Rise key={i} at={AT + 12 + i * 5} style={{ position: "absolute", top: 8, ...(i ? { right: 20 } : { left: 20 }) }}>
          <Chip look={look}>{chip}</Chip>
        </Rise>
      ))}
    </div>
  );
};

const Timeline: React.FC<{ look: Look; block: Extract<PackBlock, { type: "timeline" }> }> = ({ look, block }) => {
  const { tone } = look;
  const frame = useCurrentFrame();
  const head = Math.min(1, Math.max(0, (frame - AT) / 75));
  const label = 150;
  const lane = WIDTH - 60 - label;
  return (
    <Rise at={AT} style={{ width: WIDTH }}>
      <div style={{ ...card(look), padding: 30, position: "relative" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 26 }}>
          {["#E5534B", "#E3A93C", "#3FB46B"].map((c) => (
            <span key={c} style={{ width: 16, height: 16, borderRadius: 8, background: c }} />
          ))}
          <span style={{ flex: 1, marginLeft: 8, fontSize: 28, fontWeight: 700, whiteSpace: "nowrap", overflow: "hidden" }}>{block.title}</span>
          {block.time ? <span style={{ fontSize: 28, color: tone.muted, fontVariantNumeric: "tabular-nums" }}>{block.time}</span> : null}
        </div>
        <div style={{ position: "relative" }}>
          {block.tracks.map((track, i) => {
            const clips = Math.max(0, Math.min(8, track.clips ?? 4));
            return (
              <div key={i} style={{ display: "flex", alignItems: "center", height: 82, marginTop: i ? 14 : 0, background: tone.glow, borderRadius: 12 }}>
                <div style={{ width: label, paddingLeft: 20, fontSize: 27, fontWeight: 700, whiteSpace: "nowrap" }}>{track.name}</div>
                <div style={{ width: lane, display: "flex", gap: 10, paddingRight: 14, boxSizing: "border-box" }}>
                  {clips === 0 ? <div style={{ fontSize: 24, color: tone.muted }}>empty</div> : null}
                  {Array.from({ length: clips }, (_, k) => (
                    <div key={k} style={{ flex: 1 + ((i + k) % 3) * 0.4, height: 40, borderRadius: 8, background: i % 2 ? tone.accent2 : tone.accent, opacity: frame >= AT + 8 + (i + k) * 3 ? 0.85 : 0 }} />
                  ))}
                </div>
              </div>
            );
          })}
          <div style={{ position: "absolute", top: -12, bottom: -8, left: label + head * (lane - 30), width: 4, background: tone.ink }} />
        </div>
        {block.badge ? (
          <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 26 }}>
            <Chip look={look}>{block.badge}</Chip>
          </div>
        ) : null}
      </div>
    </Rise>
  );
};

export const Block: React.FC<{ look: Look; block: PackBlock }> = ({ look, block }) => {
  const count =
    block.type === "ring" || block.type === "verdict"
      ? block.chips?.length ?? 0
      : block.type === "timeline"
        ? block.tracks.length
        : block.items?.length;
  if (!(block.type in LIMITS)) throw new Error(`Unknown pack block "${block.type}". Known: ${Object.keys(LIMITS).join(", ")}`);
  if (count > LIMITS[block.type]) throw new Error(`Pack block "${block.type}" fits ${LIMITS[block.type]} items, got ${count}.`);
  switch (block.type) {
    case "steps":
      return <Steps look={look} block={block} />;
    case "stats":
      return <Stats look={look} block={block} />;
    case "ring":
      return <Ring look={look} block={block} />;
    case "toggles":
      return <Toggles look={look} block={block} />;
    case "stack":
      return <Stack look={look} block={block} />;
    case "verdict":
      return <Verdict look={look} block={block} />;
    case "timeline":
      return <Timeline look={look} block={block} />;
  }
};
