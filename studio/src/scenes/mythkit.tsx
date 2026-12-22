// "myth-kit" look, copied from the user's reference (2026-12-02, projects/style-ref-03, notes in work/style_notes.md):
// paper / dark / red chapters, mono chapter line + counter, word-by-word headline (grey -> ink, accent words in red
// italic serif), a big typed title, ONE mock-up card with a hard offset shadow, a folder logo bottom left, the speaker
// bottom right, halftone-dot wipes between tones. All graphics are redrawn; the creator's avatar, brand and screens
// are not used.
//
// One segment = one beat:  {"scene": "shk", "duration": 3.2, "data": { ... }}
//   tone        "paper" | "dark" | "red"            prevTone   tone of the beat before (halftone wipe when different)
//   chapter     "// 01 - one folder . every reel"   counter    "MYTHS 0/3"            brand  folder label ("MY KIT")
//   words       [{w, at, accent?, br?}]  headline, at = seconds into the beat (accent = red italic serif word)
//   title       {text, at, accent?: index of the red word}   big typed title under the headline
//   card        {type, at, ...}  terminal | timeline | checklist | phones | myth | counters | gauge | comments | styles
//               | news {kicker,date,head:[{text,at?}],body,source} | photo {image,label,credit} | number {value,land,decimals,suffix,label} | versus {rows:[{left,right,at}]}
//   images      {key: path} pictures for photo cards (bundled by tools/render.py)
//   exit        true: the card flies out top-right in the last 0.2 s
//   cutout      speaker cut-out (webm with alpha), cutoutFrom (seconds into it), person {scale, x, y}
//   presenter   code-drawn cartoon instead of the cut-out: {poses: [{pose, at}], look?, flip?, w?, align?: "center" | "right"}
//               poses: idle point think shocked wave cheer phone (scenes/cartoon.tsx)
//   crowd       small cheering people popping up: {at, n?, y?}
import React from "react";
import { Video } from "../video";
import { AbsoluteFill, Easing, Img, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { asset } from "../asset";
import { fontFamily } from "../fonts";
import { wrapLines } from "../layout";
import { Crowd, Presenter, type Look, type Pose } from "./cartoon";

type Tone = "paper" | "dark" | "red";
type Word = { w: string; at: number; accent?: boolean; br?: boolean };
type Card = { type: string; at?: number; [k: string]: any };
type D = {
  tone?: Tone; prevTone?: Tone; chapter?: string; counter?: string; brand?: string; words?: Word[];
  title?: { text: string; at?: number; accent?: number; y?: number }; card?: Card; exit?: boolean;
  cutout?: string; cutoutFrom?: number; person?: { scale?: number; x?: number; y?: number };
  presenter?: { poses: { pose: Pose; at: number }[]; look?: Look; flip?: boolean; w?: number; level?: number[]; align?: "center" | "right" };
  punch?: number;   // seconds into the beat: camera punch-in (4 %) on the stressed word of a high-energy beat
  crowd?: { at: number; n?: number; y?: number };
  images?: Record<string, string>; brandSub?: string; noBrand?: boolean;   // noBrand: no folder logo (Shorts rule: no logo)
};
type P = { src?: string; from?: number; data?: D };

const RED = "#E5341D";
const TONES: Record<Tone, { bg: string; dot: string; ink: string; faint: string; mono: string; card: string; shadow: string }> = {
  paper: { bg: "#E8E6E0", dot: "rgba(0,0,0,0.07)", ink: "#141414", faint: "#A6A39C", mono: "#8C8981", card: "#F5F3EE", shadow: RED },
  dark: { bg: "#151515", dot: "rgba(255,255,255,0.05)", ink: "#F1EFEA", faint: "#5E5C58", mono: "#77746E", card: "#F5F3EE", shadow: RED },
  red: { bg: "#E4391F", dot: "rgba(0,0,0,0.08)", ink: "#151515", faint: "#F08A78", mono: "#5A1A10", card: "#F5F3EE", shadow: "#151515" },
};
const sans = () => fontFamily("InterTight");
const serif = () => fontFamily("InstrumentSerif");
const mono = () => fontFamily("SpaceMono");

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const ease = (t: number, a: number, b: number) => Easing.bezier(0.22, 1, 0.36, 1)(clamp((t - a) / (b - a)));
const useT = () => useCurrentFrame() / useVideoConfig().fps;
const useSpring = () => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  return (at: number, damping = 13, stiffness = 170) => spring({ frame: f - Math.round(at * fps), fps, config: { damping, stiffness, mass: 0.7 } });
};

// ------------------------------------------------------------------ frame
const Chrome: React.FC<{ tone: Tone; chapter?: string; counter?: string }> = ({ tone, chapter, counter }) => {
  const c = TONES[tone];
  return (
    <>
      <AbsoluteFill style={{ background: c.bg }} />
      <AbsoluteFill style={{ backgroundImage: `radial-gradient(${c.dot} 1.3px, transparent 1.6px)`, backgroundSize: "18px 18px" }} />
      <div style={{ position: "absolute", left: 68, right: 68, top: 70, display: "flex", justifyContent: "space-between", fontFamily: mono(), fontSize: 19, letterSpacing: "0.02em", color: c.mono }}>
        <span>{chapter ?? ""}</span>
        <span>{counter ? <>{counter.replace(/\d+\/\d+$/, "")}<span style={{ color: tone === "red" ? c.ink : RED }}>{counter.match(/\d+\/\d+$/)?.[0] ?? ""}</span></> : ""}</span>
      </div>
    </>
  );
};

/** Headline that builds word by word: each word lands grey and turns ink ~0.1 s later (accent: red italic serif). */
const Headline: React.FC<{ words: Word[]; tone: Tone }> = ({ words, tone }) => {
  const t = useT();
  const { fps } = useVideoConfig();
  const c = TONES[tone];
  const lines: Word[][] = [[]];
  words.forEach((w) => {
    if (w.br && lines[lines.length - 1].length) lines.push([]);
    lines[lines.length - 1].push(w);
  });
  return (
    <div style={{ position: "absolute", left: 68, top: 150, width: 940, fontFamily: sans(), fontWeight: 500, fontSize: 66, lineHeight: 1.0, letterSpacing: "-0.03em", color: c.ink }}>
      {lines.map((ln, i) => (
        <div key={i}>
          {ln.map((w, j) => {
            const shown = t >= w.at;
            const settled = t >= w.at + 0.1;
            const col = w.accent ? (tone === "red" ? c.ink : RED) : !settled ? c.faint : c.ink; // on red the accent is ink italic
            const age = (t - w.at) * fps;   // stressed word pop: 0.8 -> 1.05 (3 frames) -> 1.0 (6 frames)
            const pop = !w.accent || age >= 6 ? 1 : age < 3 ? 0.8 + 0.25 * (age / 3) : 1.05 - 0.05 * ((age - 3) / 3);
            return (
              <span key={j} style={{ scale: String(pop), transformOrigin: "50% 80%", opacity: shown ? 1 : 0, color: col, fontFamily: w.accent ? serif() : undefined, fontStyle: w.accent ? "italic" : "normal", fontWeight: w.accent ? 400 : 500, fontSize: w.accent ? 76 : undefined, marginRight: "0.24em", display: "inline-block" }}>
                {w.w}
              </span>
            );
          })}
        </div>
      ))}
    </div>
  );
};

/** Big title typed letter by letter (one letter every 2 frames), accent word red with an underline drawing in. */
const Title: React.FC<{ text: string; at: number; accent?: number; tone: Tone; y?: number }> = ({ text, at, accent, tone, y = 300 }) => {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const c = TONES[tone];
  const start = Math.round(at * fps);
  let n = 0;
  const words = text.split(" ");
  const total = text.replace(/ /g, "").length;
  const done = f - start >= total * 2 + 2;
  const longest = words.reduce((a, b) => (b.length > a.length ? b : a), "");
  const size = Math.min(150, Math.floor((150 * 900) / Math.max(1, wrapLines(longest, sans(), 150, 900, 9999).width)));
  const hot = tone === "red" ? "#FFFFFF" : RED;
  return (
    <div style={{ position: "absolute", left: 60, right: 60, top: y, textAlign: "center", fontFamily: sans(), fontWeight: 900, fontSize: size, letterSpacing: "-0.05em", lineHeight: 1 }}>
      {words.map((w, wi) => (
        <span key={wi} style={{ position: "relative", display: "inline-block", marginRight: wi === words.length - 1 ? 0 : 26, color: wi === accent ? hot : c.ink }}>
          {w.split("").map((ch, k) => {
            const i = n++;
            const age = f - start - i * 2;
            if (age < 0) return <span key={k} style={{ opacity: 0 }}>{ch}</span>;
            return <span key={k} style={{ opacity: age < 2 ? 0.45 : 1, display: "inline-block", translate: `0px ${age < 2 ? -8 : 0}px` }}>{ch}</span>;
          })}
          {wi === accent ? (
            <span style={{ position: "absolute", left: 0, bottom: -10, height: 8, background: hot, width: `${done ? 100 : clamp((f - start - total * 2) / 8) * 100}%` }} />
          ) : null}
        </span>
      ))}
    </div>
  );
};

/** Folder logo bottom left (redrawn; label is the user's own brand). */
const Folder: React.FC<{ brand: string; tone: Tone; sub?: string }> = ({ brand, sub }) => (
  <div style={{ position: "absolute", left: 36, top: 1560, width: 230, height: 150 }}>
    <div style={{ position: "absolute", left: 6, top: 0, width: 110, height: 24, background: RED, borderRadius: "6px 6px 0 0", border: "2px solid #151515", fontFamily: mono(), fontSize: 11, color: "#fff", padding: "3px 8px" }}>{brand.toLowerCase()}</div>
    <div style={{ position: "absolute", left: 0, top: 22, width: 218, height: 122, background: "#F5F3EE", border: "3px solid #151515", borderRadius: 6, boxShadow: `7px 7px 0 ${RED}` }}>
      <div style={{ position: "absolute", left: 16, top: 22, padding: "6px 12px", border: "2.5px solid #151515", borderRadius: 4, background: "#fff", fontFamily: sans(), fontWeight: 900, fontSize: Math.min(28, Math.floor(250 / Math.max(1, brand.length))), letterSpacing: "-0.03em" }}>
        {brand.toUpperCase()}
        <div style={{ fontFamily: mono(), fontSize: 9, fontWeight: 400, letterSpacing: 0 }}>{sub ?? "04 STYLES + 1 FOLDER"}</div>
      </div>
      <div style={{ position: "absolute", right: 10, top: 8, bottom: 8, width: 14, background: RED, borderLeft: "2px solid #151515" }} />
    </div>
  </div>
);

/** Card shell: cream, ink border, hard offset shadow; enters rotated from below with a spring, exits top-right. */
const Shell: React.FC<{ at: number; exit?: boolean; x: number; y: number; w: number; h: number; tone: Tone; dark?: boolean; children: React.ReactNode }> = ({ at, exit, x, y, w, h, tone, dark, children }) => {
  const s = useSpring();
  const f = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const k = s(at, 12, 190);
  const out = exit ? clamp((f - (durationInFrames - 7)) / 6) : 0;
  const ox = out * 900, oy = -out * 700;
  return (
    <div style={{ position: "absolute", left: x + ox, top: y + (1 - k) * 420 + oy, width: w, height: h, rotate: `${(1 - k) * 9 + out * 14}deg`, opacity: clamp(k * 3) * (1 - out * 0.6), filter: out > 0 ? `blur(${out * 10}px)` : undefined, background: dark ? "#1B1B1B" : TONES[tone].card, border: "3px solid #151515", borderRadius: 14, boxShadow: `12px 12px 0 ${TONES[tone].shadow}`, overflow: "hidden" }}>
      {children}
    </div>
  );
};
const Bar: React.FC<{ title: string; right?: React.ReactNode; dark?: boolean }> = ({ title, right, dark }) => (
  <div style={{ height: 46, display: "flex", alignItems: "center", gap: 10, padding: "0 18px", borderBottom: `2px solid ${dark ? "#333" : "#151515"}`, fontFamily: mono(), fontSize: 17, color: dark ? "#9a978f" : "#151515" }}>
    <span style={{ color: RED }}>●</span><span style={{ color: "#d0cdc5" }}>●</span><span style={{ color: "#d0cdc5" }}>●</span>
    <span style={{ marginLeft: 6 }}>{title}</span><span style={{ marginLeft: "auto" }}>{right}</span>
  </div>
);

// ------------------------------------------------------------------ cards
const Terminal: React.FC<{ c: Card; tone: Tone; exit?: boolean }> = ({ c, tone, exit }) => {
  const t = useT();
  const at = c.at ?? 0;
  const text: string = c.text ?? "make a reel about why casinos have no clocks";
  const n = Math.floor(clamp((t - at - 0.25) / Math.max(0.3, (c.typeFor ?? 1.6))) * text.length);
  const hi: string[] = c.highlight ?? [];
  const typed = text.slice(0, n);
  return (
    <Shell at={at} exit={exit} x={80} y={c.y ?? 520} w={920} h={c.keyboard ? 520 : 260} tone={tone} dark>
      <Bar title={c.bar ?? "prompt"} dark />
      <div style={{ padding: "20px 26px", fontFamily: mono(), fontSize: 26, color: "#E8E6E0" }}>
        <div style={{ color: "#8a877f", fontSize: 19, marginBottom: 14 }}><span style={{ color: RED }}>✱</span> {c.lead ?? "type here"}</div>
        <div style={{ border: `2px solid ${RED}`, borderRadius: 8, padding: "14px 16px" }}>
          <span style={{ color: RED }}>&gt; </span>
          {typed.split(" ").map((w, i) => <span key={i} style={{ color: hi.includes(w.replace(/\W/g, "")) ? RED : undefined }}>{w} </span>)}
          <span style={{ opacity: Math.floor(t * 3) % 2 ? 1 : 0, background: "#E8E6E0" }}>&nbsp;</span>
        </div>
        <div style={{ marginTop: 10, fontSize: 16, color: "#8a877f", display: "flex" }}><span style={{ color: RED }}>typing</span><span style={{ marginLeft: "auto" }}>{n} chars</span></div>
      </div>
      {c.keyboard ? (
        <div style={{ padding: "6px 30px", display: "grid", gap: 10 }}>
          {["QWERTYUIOP", "ASDFGHJKL", "ZXCVBNM"].map((row, r) => (
            <div key={r} style={{ display: "flex", gap: 10, justifyContent: "center" }}>
              {row.split("").map((k) => {
                const pressed = typed.length > 0 && typed[typed.length - 1].toUpperCase() === k;
                return <div key={k} style={{ width: 64, height: 58, borderRadius: 8, background: pressed ? RED : "#F2F0EB", color: "#151515", fontFamily: sans(), fontWeight: 700, fontSize: 24, display: "flex", alignItems: "center", justifyContent: "center", translate: `0px ${pressed ? 3 : 0}px` }}>{k}</div>;
              })}
            </div>
          ))}
        </div>
      ) : null}
    </Shell>
  );
};

const Timeline: React.FC<{ c: Card; tone: Tone; exit?: boolean }> = ({ c, tone, exit }) => {
  const t = useT();
  const at = c.at ?? 0;
  const rows = ["V6", "V5", "V4", "V3", "V2", "V1", "A1", "A2", "A3", "A4", "A5"];
  const fail = c.failAt != null && t >= c.failAt;
  return (
    <Shell at={at} exit={exit} x={70} y={c.y ?? 470} w={940} h={640} tone={tone}>
      <Bar title={c.bar ?? "timeline"} right={<span style={{ color: RED }}>{fail ? "failed" : "running…"}</span>} />
      <div style={{ padding: "14px 18px", fontFamily: mono(), fontSize: 15, color: "#6f6c66", display: "flex" }}><span>{c.left ?? ""}</span><span style={{ marginLeft: "auto" }}>{c.right ?? ""}</span></div>
      {rows.map((r, i) => (
        <div key={r} style={{ display: "flex", alignItems: "center", gap: 8, padding: "5px 18px" }}>
          <span style={{ width: 34, fontFamily: mono(), fontSize: 14, color: "#6f6c66" }}>{r}</span>
          {Array.from({ length: 7 }).map((_, k) => {
            const w = 40 + ((i * 37 + k * 53) % 70);
            const col = (i + k) % 3 === 0 ? "#151515" : (i * k) % 4 === 1 ? "#C9C6BE" : RED;
            return <div key={k} style={{ width: w, height: 22, borderRadius: 4, background: col, opacity: clamp((t - at - 0.1 - (i + k) * 0.015) * 6) }} />;
          })}
        </div>
      ))}
      <div style={{ position: "absolute", left: 130 + ((t - at) * 140) % 760, top: 96, bottom: 10, width: 3, background: RED }} />
      {fail ? (
        <div style={{ position: "absolute", left: 120, top: 200, width: 520, background: "#fff", border: "3px solid #151515", borderRadius: 10, boxShadow: "8px 8px 0 #151515", scale: String(0.9 + 0.1 * ease(t, c.failAt, c.failAt + 0.2)) }}>
          <div style={{ background: RED, color: "#fff", fontFamily: sans(), fontWeight: 700, fontSize: 24, padding: "10px 16px" }}>✕ {c.failTitle ?? "Failed"}</div>
          <div style={{ padding: "16px", fontFamily: mono(), fontSize: 20, display: "flex", alignItems: "center", gap: 10 }}>{c.failText ?? ""}<span style={{ marginLeft: "auto", border: "2px solid #151515", borderRadius: 6, padding: "2px 10px" }}>Retry</span><span style={{ background: "#151515", color: "#fff", borderRadius: 6, padding: "2px 10px" }}>OK</span></div>
        </div>
      ) : null}
    </Shell>
  );
};

const Checklist: React.FC<{ c: Card; tone: Tone; exit?: boolean }> = ({ c, tone, exit }) => {
  const t = useT();
  const at = c.at ?? 0;
  const steps: { label: string; at: number; note?: string }[] = c.steps ?? [
    { label: "Write script", at: at + 0.4, note: "142 words" }, { label: "Record voiceover", at: at + 1.0, note: "vo.mp3 · 0:41" },
    { label: "Animate scenes", at: at + 1.6, note: "scene 9/9" }, { label: "Render file", at: at + 2.2, note: "100%" },
  ];
  const done = steps.filter((s) => t >= s.at).length;
  return (
    <Shell at={at} exit={exit} x={90} y={c.y ?? 470} w={900} h={90 + steps.length * 108} tone={tone}>
      <div style={{ padding: "16px 20px", display: "flex", fontFamily: sans(), fontWeight: 700, fontSize: 26 }}><span style={{ color: RED, marginRight: 10 }}>+</span>{c.heading ?? ""}<span style={{ marginLeft: "auto", fontFamily: mono(), fontWeight: 400, fontSize: 18, color: "#6f6c66" }}>{done}/{steps.length}</span></div>
      {steps.map((s, i) => {
        const on = t >= s.at;
        const active = !on && (i === 0 || t >= steps[i - 1].at);
        return (
          <div key={i} style={{ margin: "0 14px 10px", padding: "14px 16px", borderRadius: 10, background: active ? "#F7D3CB" : "transparent", display: "flex", alignItems: "center", gap: 16 }}>
            <div style={{ width: 34, height: 34, borderRadius: 17, border: `3px solid ${on ? "#151515" : "#bdb9b0"}`, background: on ? "#151515" : "transparent", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 20 }}>{on ? "✓" : ""}</div>
            <div style={{ fontFamily: sans(), fontWeight: 600, fontSize: 26 }}>{s.label}<div style={{ fontFamily: mono(), fontWeight: 400, fontSize: 15, color: active ? RED : "#8a877f" }}>{on ? s.note ?? "done" : active ? "working" : "waiting"}</div></div>
            <div style={{ marginLeft: "auto", display: "flex", gap: 3 }}>{Array.from({ length: 8 }).map((_, k) => <div key={k} style={{ width: 4, height: 8 + ((k * 7 + i * 5) % 18), background: on ? "#151515" : "#cfcbc2" }} />)}</div>
          </div>
        );
      })}
      <div style={{ position: "absolute", right: -300, top: 0 }} />
    </Shell>
  );
};

/** A phone outline with abstract screen content (no real screenshots). */
const PhoneCard: React.FC<{ x: number; y: number; w: number; rot: number; o?: number; hue: number; label?: string }> = ({ x, y, w, rot, o = 1, hue, label }) => (
  <div style={{ position: "absolute", left: x, top: y, width: w, height: w * 1.9, rotate: `${rot}deg`, opacity: o, background: "#151515", borderRadius: w * 0.14, padding: w * 0.04, boxShadow: "6px 6px 0 rgba(0,0,0,0.25)" }}>
    <div style={{ width: "100%", height: "100%", borderRadius: w * 0.11, overflow: "hidden", background: `linear-gradient(160deg, hsl(${hue} 30% 92%) 0%, hsl(${hue} 30% 92%) 38%, hsl(${hue} 45% 35%) 38%, hsl(${(hue + 40) % 360} 55% 22%) 100%)`, position: "relative" }}>
      <div style={{ position: "absolute", left: "10%", top: "8%", width: "70%", height: "5%", background: "#151515", opacity: 0.8, borderRadius: 3 }} />
      <div style={{ position: "absolute", left: "10%", top: "16%", width: "50%", height: "4%", background: "#151515", opacity: 0.3, borderRadius: 3 }} />
      {label ? <div style={{ position: "absolute", left: "8%", bottom: "6%", background: RED, color: "#fff", fontFamily: sans(), fontWeight: 800, fontSize: w * 0.09, padding: "2px 8px", borderRadius: 4 }}>{label}</div> : null}
    </div>
  </div>
);

const Phones: React.FC<{ c: Card; tone: Tone; exit?: boolean }> = ({ c }) => {
  const s = useSpring();
  const at = c.at ?? 0;
  const n = c.count ?? 7;
  return (
    <>
      {Array.from({ length: n }).map((_, i) => {
        const k = s(at + i * 0.05, 12, 150);
        const mid = (n - 1) / 2;
        const tx = 540 + (i - mid) * 118, ty = 640 + Math.abs(i - mid) * 26;
        return <PhoneCard key={i} x={interpolate(k, [0, 1], [470, tx - 80])} y={interpolate(k, [0, 1], [1120, ty])} w={170} rot={(i - mid) * 9 * k} o={clamp(k * 4)} hue={(i * 47) % 360} />;
      })}
    </>
  );
};

const Myth: React.FC<{ c: Card; tone: Tone; exit?: boolean }> = ({ c, tone, exit }) => {
  const t = useT();
  const at = c.at ?? 0;
  const words: string[] = (c.text ?? "they won't go viral").split(" ");
  const strike: string | undefined = c.strike;
  const strikeAt: number = c.strikeAt ?? at + 1.4;
  return (
    <>
      {tone === "dark" && c.grid ? (  /* tile wall behind the card: off by default (user, 2026-12-02: boxes beside the card) */
        <div style={{ position: "absolute", left: 60, top: 560, display: "grid", gridTemplateColumns: "repeat(4, 220px)", gap: 22 }}>
          {Array.from({ length: 12 }).map((_, i) => <div key={i} style={{ height: 170, borderRadius: 12, background: "#222", border: "2px solid #2c2c2c", opacity: clamp((t - at - i * 0.04) * 5), fontFamily: mono(), fontSize: 16, color: "#666", padding: 10, display: "flex", alignItems: "flex-end" }}>▶ {(i * 7 + 3) % 30}</div>)}
        </div>
      ) : null}
      <Shell at={at + 0.15} exit={exit} x={110} y={c.y ?? 450} w={860} h={300} tone={tone}>
        <div style={{ padding: "22px 30px" }}>
          <div style={{ fontFamily: mono(), fontSize: 20 }}><span style={{ background: "#151515", color: "#fff", padding: "2px 10px", marginRight: 12 }}>{c.tag ?? "MYTH 01"}</span>{c.kicker ?? "you might think"}</div>
          <div style={{ fontFamily: sans(), fontWeight: 700, fontSize: 60, letterSpacing: "-0.03em", marginTop: 16 }}>
            {words.map((w, i) => {
              const on = t >= at + 0.35 + i * 0.18;
              const isStrike = strike && w.replace(/\W/g, "") === strike;
              return (
                <span key={i} style={{ color: on ? "#151515" : "#c9c6be", marginRight: 16, position: "relative", display: "inline-block", whiteSpace: "nowrap", fontFamily: isStrike && t >= strikeAt ? serif() : undefined, fontStyle: isStrike && t >= strikeAt ? "italic" : undefined }}>
                  <span style={{ position: "relative", color: isStrike && t >= strikeAt ? RED : undefined }}>
                    {w}
                    {isStrike ? <span style={{ position: "absolute", left: -4, top: "52%", height: 6, background: RED, width: `${ease(t, strikeAt, strikeAt + 0.25) * 104}%` }} /> : null}
                  </span>
                  {i === words.length - 1 ? <span style={{ color: on ? "#151515" : "#c9c6be", fontFamily: sans(), fontStyle: "normal" }}>?</span> : null}
                </span>
              );
            })}
          </div>
        </div>
      </Shell>
    </>
  );
};

const Counters: React.FC<{ c: Card; tone: Tone; exit?: boolean }> = ({ c }) => {
  const t = useT();
  const s = useSpring();
  const items: { value: number; at: number }[] = c.items ?? [{ value: 42000, at: 0.3 }, { value: 72000, at: 0.7 }, { value: 36000, at: 1.1 }];
  return (
    <>
      {items.map((it, i) => {
        const k = s(it.at, 12, 160);
        const x = 110 + i * 300;
        const p = ease(t, it.at + 0.1, it.at + 0.9);
        const val = Math.round(it.value * p);
        return (
          <div key={i} style={{ position: "absolute", left: x, top: 480 + (1 - k) * 300, opacity: clamp(k * 3), rotate: `${(i - 1) * 4}deg` }}>
            <PhoneCard x={0} y={0} w={250} rot={0} hue={(i * 90 + 10) % 360} />
            <div style={{ position: "absolute", left: 20, top: 450, background: "#fff", border: "3px solid #151515", borderRadius: 30, padding: "6px 18px", fontFamily: sans(), fontWeight: 800, fontSize: 34, boxShadow: `5px 5px 0 ${RED}` }}>
              <span style={{ color: RED, marginRight: 8 }}>▶</span>{val.toLocaleString("en-US")}
            </div>
          </div>
        );
      })}
    </>
  );
};

const Gauge: React.FC<{ c: Card; tone: Tone; exit?: boolean }> = ({ c, tone, exit }) => {
  const t = useT();
  const at = c.at ?? 0;
  const total = c.total ?? 8;
  const score = Math.round(ease(t, at + 0.3, at + 1.3) * (c.score ?? 7));
  const items: string[] = c.items ?? ["motion", "big moments / s", "flat stretches", "effort"];
  return (
    <Shell at={at} exit={exit} x={70} y={c.y ?? 500} w={940} h={480} tone={tone}>
      <Bar title={c.bar ?? "score"} right={score >= total ? <span style={{ background: "#151515", color: "#fff", padding: "2px 10px" }}>{c.pass ?? "PASS ✓"}</span> : <span style={{ background: RED, color: "#fff", padding: "2px 10px" }}>{c.fail ?? "NOT YET"}</span>} />
      <div style={{ display: "flex", padding: 30, gap: 40 }}>
        <div style={{ position: "relative", width: 330, height: 190 }}>
          {Array.from({ length: total }).map((_, i) => {
            const ang = -180 + (i + 0.5) * (180 / total);
            return <div key={i} style={{ position: "absolute", left: 150, top: 170, width: 150, height: 34, transformOrigin: "0% 50%", rotate: `${ang}deg`, translate: "0px -17px" }}><div style={{ marginLeft: 70, width: 70, height: 26, borderRadius: 3, background: i < score ? (i === score - 1 && score < total ? RED : "#151515") : "#d4d0c7" }} /></div>;
          })}
          <div style={{ position: "absolute", left: 0, right: 0, top: 150, textAlign: "center", fontFamily: sans(), fontWeight: 800, fontSize: 64, color: score >= total ? "#151515" : RED }}>{score}/{total}</div>
        </div>
        <div style={{ flex: 1, fontFamily: mono(), fontSize: 22 }}>
          {items.map((it, i) => {
            const ok = t >= at + 0.5 + i * 0.25 && !(score < total && i === (c.failIndex ?? 2));
            return <div key={i} style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 18, color: ok ? "#151515" : RED }}><span style={{ width: 28, height: 28, borderRadius: 14, background: ok ? "#151515" : RED, color: "#fff", fontSize: 16, display: "flex", alignItems: "center", justifyContent: "center" }}>{ok ? "✓" : "✕"}</span>{it}</div>;
          })}
        </div>
      </div>
    </Shell>
  );
};

const Comments: React.FC<{ c: Card; tone: Tone; exit?: boolean }> = ({ c, tone, exit }) => {
  const t = useT();
  const at = c.at ?? 0;
  const reply: string = c.reply ?? "here's the whole kit";
  const n = Math.floor(clamp((t - at - 0.6) / 0.8) * reply.length);
  return (
    <Shell at={at} exit={exit} x={80} y={c.y ?? 520} w={920} h={430} tone={tone}>
      <div style={{ textAlign: "center", fontFamily: sans(), fontWeight: 700, fontSize: 28, padding: 18, borderBottom: "2px solid #e1ded6" }}>Comments</div>
      {(c.lines ?? ["this is insane", "KIT"]).map((l: string, i: number) => (
        <div key={i} style={{ display: "flex", gap: 16, alignItems: "center", padding: "16px 26px" }}>
          <div style={{ width: 46, height: 46, borderRadius: 23, background: i ? "#151515" : "#9a978f" }} />
          <div><div style={{ fontFamily: mono(), fontSize: 15, color: "#8a877f" }}>viewer_{i + 1}</div><div style={{ fontFamily: sans(), fontWeight: 600, fontSize: 28 }}>{l}</div></div>
        </div>
      ))}
      <div style={{ margin: "10px 26px", border: "2px solid #151515", borderRadius: 26, padding: "10px 20px", fontFamily: sans(), fontSize: 26, display: "flex" }}>
        <span>{reply.slice(0, n)}<span style={{ opacity: Math.floor(t * 3) % 2 }}>|</span></span><span style={{ marginLeft: "auto", color: RED, fontWeight: 700 }}>Post</span>
      </div>
    </Shell>
  );
};

const Styles: React.FC<{ c: Card; tone: Tone; exit?: boolean }> = ({ c }) => {
  const t = useT();
  const s = useSpring();
  const labels: string[] = c.labels ?? ["PRINT", "3D", "TOYBOX", "TALKING HEAD"];
  const at = c.at ?? 0;
  return (
    <>
      {labels.map((l, i) => {
        const k = s(at + i * 0.06, 13, 170);
        const flip = c.reveal?.[i] ?? at + 0.6 + i * 0.35;
        const open = t >= flip;
        return (
          <div key={i} style={{ position: "absolute", left: 70 + i * 232, top: 520 + (1 - k) * 260, width: 250, height: 380, rotate: `${-6 + i * 4}deg`, opacity: clamp(k * 3), background: open ? "#151515" : "#F5F3EE", border: `4px solid ${open ? RED : "#151515"}`, borderRadius: 14, boxShadow: "8px 8px 0 rgba(0,0,0,0.3)", overflow: "hidden" }}>
            {open ? <PhoneCard x={18} y={20} w={206} rot={0} hue={(i * 70 + 200) % 360} /> : <AbsoluteFill style={{ backgroundImage: `radial-gradient(${RED}55 2px, transparent 2.5px)`, backgroundSize: "14px 14px", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: serif(), fontSize: 120, fontStyle: "italic", color: "#151515" }}>?</AbsoluteFill>}
            <div style={{ position: "absolute", left: 10, bottom: 12, background: open ? RED : "#151515", color: "#fff", fontFamily: sans(), fontWeight: 800, fontSize: 22, padding: "3px 10px", borderRadius: 4 }}>{String(i + 1).padStart(2, "0")} {open ? l : "?"}</div>
          </div>
        );
      })}
    </>
  );
};

// ---- cards added 2026-12-02 for news talks (Samay Raina): news clipping, photo, counting number, versus
const YELLOW = "#FFE14D";
/** Text runs; a run with `at` gets a yellow highlighter sweep at that time (seconds into the beat). */
const Runs: React.FC<{ runs: { text: string; at?: number }[] }> = ({ runs }) => {
  const t = useT();
  return (
    <>
      {runs.map((r, i) => {
        if (r.at == null) return <span key={i}>{r.text}</span>;
        const p = ease(t, r.at, r.at + 0.35);
        return <span key={i} style={{ backgroundImage: `linear-gradient(${YELLOW}, ${YELLOW})`, backgroundRepeat: "no-repeat", backgroundSize: `${p * 100}% 78%`, backgroundPosition: "0 70%", boxDecorationBreak: "clone", WebkitBoxDecorationBreak: "clone" }}>{r.text}</span>;
      })}
    </>
  );
};

/** News clipping: kicker + date, serif headline with highlighted runs, body, source line. */
const News: React.FC<{ c: Card; tone: Tone; exit?: boolean }> = ({ c, tone, exit }) => (
  <Shell at={c.at ?? 0} exit={exit} x={70} y={c.y ?? 500} w={940} h={c.h ?? 560} tone={tone}>
    <div style={{ padding: "22px 34px", height: "100%", background: "repeating-linear-gradient(0deg, transparent 0 46px, rgba(0,0,0,0.035) 46px 47px)" }}>
      <div style={{ display: "flex", fontFamily: mono(), fontSize: 18, borderBottom: "3px double #151515", paddingBottom: 10 }}>
        <span style={{ background: "#151515", color: "#fff", padding: "2px 10px" }}>{c.kicker ?? "NEWS"}</span>
        <span style={{ marginLeft: "auto", color: "#6f6c66" }}>{c.date ?? ""}</span>
      </div>
      <div style={{ fontFamily: fontFamily("Gloock"), fontSize: 56, lineHeight: 1.12, letterSpacing: "-0.01em", color: "#151515", marginTop: 20 }}><Runs runs={c.head ?? []} /></div>
      {c.body ? <div style={{ fontFamily: sans(), fontWeight: 500, fontSize: 28, lineHeight: 1.4, color: "#33312d", marginTop: 18 }}><Runs runs={c.body} /></div> : null}
      {c.source ? <div style={{ position: "absolute", left: 34, bottom: 18, fontFamily: mono(), fontSize: 15, color: "#8a877f" }}>{c.source}</div> : null}
    </div>
  </Shell>
);

/** Photo card: picture (data.images[c.image]) with a red label tag and a small credit. */
const Photo: React.FC<{ c: Card; tone: Tone; exit?: boolean; images?: Record<string, string> }> = ({ c, tone, exit, images }) => (
  <Shell at={c.at ?? 0} exit={exit} x={c.x ?? 110} y={c.y ?? 470} w={c.w ?? 560} h={c.h ?? 660} tone={tone}>
    <Img src={asset(images?.[c.image] ?? "")} style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: c.pos ?? "50% 25%" }} />
    {c.label ? <div style={{ position: "absolute", left: 16, bottom: 44, background: RED, color: "#fff", fontFamily: sans(), fontWeight: 800, fontSize: 32, padding: "4px 14px", borderRadius: 4, border: "2.5px solid #151515" }}>{c.label}</div> : null}
    {c.credit ? <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, padding: "6px 12px", background: "rgba(245,243,238,0.92)", fontFamily: mono(), fontSize: 13, color: "#55524c" }}>{c.credit}</div> : null}
  </Shell>
);

/** Counting number: counts up and lands exactly at `land` (seconds into the beat). value, decimals, suffix, label. */
const NumberCard: React.FC<{ c: Card; tone: Tone; exit?: boolean }> = ({ c, tone, exit }) => {
  const t = useT();
  const at = c.at ?? 0;
  const land: number = c.land ?? at + 1;
  const p = ease(t, at + 0.2, land);
  const dec: number = c.decimals ?? 0;
  const v = (c.value as number) * p;
  const txt = (c.prefix ?? "") + (dec ? v.toFixed(dec) : Math.round(v).toLocaleString("en-US"));
  const landed = t >= land;
  return (
    <Shell at={at} exit={exit} x={70} y={c.y ?? 520} w={940} h={360} tone={tone}>
      <Bar title={c.bar ?? ""} right={landed ? <span style={{ background: "#151515", color: "#fff", padding: "2px 10px" }}>{c.badge ?? "✓"}</span> : <span style={{ color: RED }}>counting…</span>} />
      <div style={{ textAlign: "center", fontFamily: sans(), fontWeight: 900, fontSize: Math.min(170, Math.floor(1500 / Math.max(6, `${c.prefix ?? ""}${(c.value as number).toLocaleString("en-US")}${c.suffix ?? ""}`.length))), letterSpacing: "-0.05em", lineHeight: 1.25, color: landed ? RED : "#151515", scale: String(landed ? 1 + 0.06 * (1 - ease(t, land, land + 0.25)) : 1) }}>
        {txt}{c.suffix ?? ""}
      </div>
      <div style={{ textAlign: "center", fontFamily: mono(), fontSize: 26, color: "#55524c" }}>{c.label ?? ""}</div>
    </Shell>
  );
};

/** Versus: two rows, left word -> right word, each revealed at its time. rows [{left, right, at}] */
const Versus: React.FC<{ c: Card; tone: Tone; exit?: boolean }> = ({ c, tone, exit }) => {
  const t = useT();
  const rows: { left: string; right: string; at: number }[] = c.rows ?? [];
  return (
    <Shell at={c.at ?? 0} exit={exit} x={70} y={c.y ?? 520} w={940} h={120 + rows.length * 150} tone={tone}>
      <Bar title={c.bar ?? ""} />
      {rows.map((r, i) => {
        const k = ease(t, r.at, r.at + 0.3);
        return (
          <div key={i} style={{ display: "flex", alignItems: "center", gap: 24, padding: "26px 34px", opacity: clamp(k * 2), translate: `${(1 - k) * 40}px 0px` }}>
            <span style={{ fontFamily: sans(), fontWeight: 900, fontSize: 64, letterSpacing: "-0.04em" }}>{r.left}</span>
            <span style={{ flex: 1, height: 4, background: "#151515", position: "relative" }}><span style={{ position: "absolute", right: -4, top: -10, fontSize: 24 }}>▶</span></span>
            <span style={{ fontFamily: serif(), fontStyle: "italic", fontSize: 76, color: RED }}>{r.right}</span>
          </div>
        );
      })}
    </Shell>
  );
};

/** Calendar (added 2026-12-02, auto-shorts): month grid, the event range filled; `strikeAt` crosses the range out in red
 *  (cancelled), `circleAt` rings it (new date). {year, month (1-12), from, to, label?, strikeAt?, circleAt?, y?} */
const Calendar: React.FC<{ c: Card; tone: Tone; exit?: boolean }> = ({ c, tone, exit }) => {
  const t = useT();
  const at = c.at ?? 0;
  const y0: number = c.year ?? 2027, m: number = c.month ?? 1;
  const first = (new Date(Date.UTC(y0, m - 1, 1)).getUTCDay() + 6) % 7;   // Monday first
  const days = new Date(Date.UTC(y0, m, 0)).getUTCDate();
  const from: number = c.from ?? 1, to: number = Math.min(c.to ?? from, days);
  const names = ["JANUARY", "FEBRUARY", "MARCH", "APRIL", "MAY", "JUNE", "JULY", "AUGUST", "SEPTEMBER", "OCTOBER", "NOVEMBER", "DECEMBER"];
  const cell = 112, gx = 34, gy = 150;
  const cells = [];
  for (let d = 1; d <= days; d++) {
    const i = first + d - 1, col = i % 7, row = Math.floor(i / 7);
    const inR = d >= from && d <= to;
    const on = t >= at + 0.25 + i * 0.012;
    cells.push(<div key={d} style={{ position: "absolute", left: gx + col * (cell + 8), top: gy + row * 78, width: cell, height: 70, borderRadius: 8, background: inR ? "#151515" : "transparent", color: inR ? "#fff" : "#151515", border: inR ? "none" : "2px solid #dedad2", opacity: on ? 1 : 0, fontFamily: sans(), fontWeight: inR ? 900 : 500, fontSize: 30, display: "flex", alignItems: "center", justifyContent: "center" }}>{d}</div>);
  }
  const rows = Math.ceil((first + days) / 7);
  const r0 = Math.floor((first + from - 1) / 7), r1 = Math.floor((first + to - 1) / 7);
  const strike = c.strikeAt != null ? ease(t, c.strikeAt, c.strikeAt + 0.3) : 0;
  const ring = c.circleAt != null ? ease(t, c.circleAt, c.circleAt + 0.35) : 0;
  return (
    <Shell at={at} exit={exit} x={70} y={c.y ?? 470} w={940} h={gy + rows * 78 + 70} tone={tone}>
      <Bar title={c.bar ?? "calendar"} right={strike > 0.5 ? <span style={{ background: RED, color: "#fff", padding: "2px 10px" }}>{c.badge ?? "CANCELLED ✕"}</span> : ring > 0.5 ? <span style={{ background: "#151515", color: "#fff", padding: "2px 10px" }}>{c.badge ?? "NEW DATE ✓"}</span> : null} />
      <div style={{ position: "absolute", left: gx, top: 62, fontFamily: sans(), fontWeight: 900, fontSize: 44, letterSpacing: "-0.03em" }}>{names[m - 1]} <span style={{ color: RED }}>{y0}</span>{c.label ? <span style={{ fontFamily: mono(), fontWeight: 400, fontSize: 20, color: "#6f6c66", marginLeft: 18 }}>{c.label}</span> : null}</div>
      {cells}
      {strike > 0 ? Array.from({ length: r1 - r0 + 1 }).map((_, k) => {
        const r = r0 + k;
        const c0 = r === r0 ? (first + from - 1) % 7 : 0, c1 = r === r1 ? (first + to - 1) % 7 : 6;
        const w = (c1 - c0 + 1) * (cell + 8) + 10;
        return <div key={k} style={{ position: "absolute", left: gx + c0 * (cell + 8) - 10, top: gy + r * 78 + 30, width: w * strike, height: 10, background: RED, rotate: "-1deg", transformOrigin: "0 50%", borderRadius: 5 }} />;
      }) : null}
      {ring > 0 ? (
        <div style={{ position: "absolute", left: gx - 14, top: gy + r0 * 78 - 10, width: 7 * (cell + 8) + 20, height: (r1 - r0 + 1) * 78 + 12, border: `7px solid ${RED}`, borderRadius: 40, opacity: ring, scale: String(1.15 - 0.15 * ring) }} />
      ) : null}
    </Shell>
  );
};

const CARDS: Record<string, React.FC<{ c: Card; tone: Tone; exit?: boolean; images?: Record<string, string> }>> = {
  terminal: Terminal, timeline: Timeline, checklist: Checklist, phones: Phones, myth: Myth, counters: Counters, gauge: Gauge, comments: Comments, styles: Styles,
  news: News, photo: Photo, number: NumberCard, versus: Versus, calendar: Calendar,
};

// ------------------------------------------------------------------ transitions
/** Halftone wipe: the previous tone breaks into dots that shrink away diagonally over 7 frames, uncovering the new tone. */
const HalftoneIn: React.FC<{ from: Tone }> = ({ from }) => {
  const f = useCurrentFrame();
  if (f > 7) return null;
  const c = TONES[from];
  const p = f / 7;
  const cols = 18, rows = 32, cell = W_ / cols;
  const dots = [];
  for (let r = 0; r < rows; r++) for (let q = 0; q < cols; q++) {
    const diag = (q / cols + r / rows) / 2;
    const size = clamp(1.4 - p * 2.2 + diag * 0.9) * cell * 1.45; // 1.45 cells: circles touch, frame fully covered at the start
    if (size > 0.5) dots.push(<div key={`${r}-${q}`} style={{ position: "absolute", left: q * cell + cell / 2 - size / 2, top: r * cell + cell / 2 - size / 2, width: size, height: size, borderRadius: "50%", background: c.bg }} />);
  }
  return <AbsoluteFill>{dots}</AbsoluteFill>;
};
const W_ = 1080;

// ------------------------------------------------------------------ scene
const Speaker: React.FC<{ d: D; from?: number }> = ({ d, from }) => {
  const { fps } = useVideoConfig();
  const t = useT();
  if (d.presenter) {
    const poses = [...d.presenter.poses].sort((a, b) => a.at - b.at);
    const cur = [...poses].reverse().find((p) => t >= p.at) ?? poses[0] ?? { pose: "idle" as Pose, at: 0 };
    const w = d.presenter.w ?? 520;
    // centred by default (user, 2026-12-02: "characters are not in center"); "right" keeps the old corner spot
    const x = d.presenter.align === "right" ? 1080 - w + 20 : (1080 - w) / 2;
    return <Presenter pose={cur.pose} since={cur.at} x={x} y={1920 - w * 1.4 + 30} w={w} look={d.presenter.look} flip={d.presenter.flip} level={d.presenter.level} />;
  }
  if (!d.cutout) return null;
  const sc = d.person?.scale ?? 0.5;
  const w = 1080 * sc, h = 1920 * sc;
  return (
    <div style={{ position: "absolute", left: 1080 - w + (d.person?.x ?? 0.1) * 1080, top: 1920 - h + (d.person?.y ?? 0.02) * 1920, width: w, height: h }}>
      <Video src={asset(d.cutout)} trimBefore={Math.round((d.cutoutFrom ?? from ?? 0) * fps)} muted style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "50% 100%" }} />
    </div>
  );
};

const MythKit: React.FC<P> = ({ data = {}, from }) => {
  const tone = data.tone ?? "paper";
  const Card = data.card ? CARDS[data.card.type] : null;
  const t = useT();
  const lines = data.words?.length ? wrapLines(data.words.map((w) => w.w).join(" "), sans(), 68, 500, 900).lines : 0;
  const clear = 150 + lines * 68 + 70;
  const card = data.card ? { ...data.card, y: Math.max(data.card.y ?? 500, clear) } : null;
  const zoom = data.punch != null ? 1 + 0.04 * ease(t, data.punch, data.punch + 0.17) : 1;   // punch-in, holds to the cut
  return (
    <AbsoluteFill style={{ overflow: "hidden", backgroundColor: TONES[tone].bg }}>
     <AbsoluteFill style={{ scale: String(zoom), transformOrigin: "50% 45%" }}>
      <Chrome tone={tone} chapter={data.chapter} counter={data.counter} />
      {data.words ? <Headline words={data.words} tone={tone} /> : null}
      {data.title ? <Title text={data.title.text} at={data.title.at ?? 0} accent={data.title.accent} tone={tone} y={Math.max(data.title.y ?? 640, clear + (card ? 480 : 60))} /> : null}
      {Card ? <Card c={card!} tone={tone} exit={data.exit} images={data.images} /> : null}
      {data.noBrand ? null : <Folder brand={data.brand ?? "MY KIT"} tone={tone} sub={data.brandSub} />}
      {data.crowd ? <Crowd at={data.crowd.at} n={data.crowd.n ?? 9} x={(1080 - 560) / 2} y={data.crowd.y ?? 1000} w={560} size={104} /> : null}
      <Speaker d={data} from={from} />
     </AbsoluteFill>
      {data.prevTone && data.prevTone !== tone ? <HalftoneIn from={data.prevTone} /> : null}
    </AbsoluteFill>
  );
};

export const mythkitScenes: Record<string, React.FC<P>> = { shk: MythKit };

// ------------------------------------------------------------------ thumbnails
/**
 * The cover (Instagram cover and YouTube thumbnail frame), by the editor's thumbnail playbook: a big face with a clear
 * expression, 2-4 huge words that name the stake, one sticker, nothing important in the bottom quarter.
 *   {tone, lines: [text], accent?: index of the coloured line, sticker?, pose}
 */
const Cover: React.FC<P> = ({ data = {} }) => {
  const d = data as unknown as { tone?: Tone; lines?: string[]; accent?: number; sticker?: string; pose?: Pose };
  const tone = d.tone ?? "dark";
  const c = TONES[tone];
  const hot = tone === "red" ? "#FFFFFF" : RED;
  const lines = d.lines ?? [];
  let y = 120;
  return (
    <AbsoluteFill style={{ overflow: "hidden", background: c.bg }}>
      <Chrome tone={tone} />
      <AbsoluteFill style={{ background: `radial-gradient(ellipse 70% 38% at 50% 74%, ${tone === "dark" ? "rgba(229,52,29,0.55)" : "rgba(229,52,29,0.28)"}, transparent 72%)` }} />
      <Presenter pose={d.pose ?? "shocked"} since={-2} x={540 - 440} y={740} w={880} />
      {lines.map((t, i) => {
        const size = Math.min(300, Math.floor((200 * 960) / Math.max(1, wrapLines(t, sans(), 200, 900, 9999).width * 0.95)));
        const top = y;
        y += size * 0.93;
        return (
          <div key={i} style={{ position: "absolute", left: 0, right: 0, top, textAlign: "center", fontFamily: sans(), fontWeight: 900, fontSize: size, lineHeight: 0.95, letterSpacing: "-0.03em", wordSpacing: "0.05em", whiteSpace: "nowrap" }}>
            {/* Outline and letters are two layers: older Android web engines draw an outline over the letters */}
            <div style={{ color: c.bg, WebkitTextStroke: `${Math.round(size * 0.09)}px ${c.bg}` }}>{t}</div>
            <div style={{ position: "absolute", left: 0, right: 0, top: 0, color: i === (d.accent ?? lines.length - 1) ? hot : c.ink }}>{t}</div>
          </div>
        );
      })}
      {d.sticker ? <div style={{ position: "absolute", right: 46, top: Math.max(700, y + 30), padding: "10px 30px 14px", borderRadius: 18, background: tone === "red" ? "#151515" : RED, color: "#fff", fontFamily: sans(), fontWeight: 900, fontSize: 84, lineHeight: 1, letterSpacing: "-0.03em", rotate: "8deg", boxShadow: "10px 10px 0 rgba(0,0,0,0.45)" }}>{d.sticker}</div> : null}
    </AbsoluteFill>
  );
};

export const mythkitThumb: Record<string, React.FC<P>> = { cover: Cover };
