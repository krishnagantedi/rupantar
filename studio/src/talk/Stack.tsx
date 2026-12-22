// Mixed-size "stacked" text: a small lead line, a big hero line and a small tail.
import { measureText } from "@remotion/layout-utils";
import React from "react";
import { fontFamily } from "../fonts";
import type { Word } from "../types";
import type { Colors, Role, TalkStyle } from "./styles";

export type TimedWord = { text: string; start: number; highlight?: boolean };
export type StackLine = { role: Role; words: TimedWord[]; size: number };

const plain = (word: string) => word.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");

const shown = (text: string, style: TalkStyle, role: Role) => {
  const face = style.faces[role];
  return face.upper ? text.toUpperCase() : face.lower ? text.toLowerCase() : text;
};

const width = (text: string, style: TalkStyle, role: Role, size: number) => {
  const face = style.faces[role];
  return measureText({
    text,
    fontFamily: fontFamily(face.font),
    fontSize: size,
    fontWeight: face.weight,
    letterSpacing: `${face.tracking ?? 0}em`,
    additionalStyles: { fontStyle: face.italic ? "italic" : "normal" },
  } as Parameters<typeof measureText>[0]).width;
};

/** Splits a caption page around its marked words. Without one, autoHero styles pick the longest word. */
export const pageLines = (words: Word[], keywords: Set<string>, style: TalkStyle): { role: Role; words: TimedWord[] }[] => {
  const marked = words.map((w) => Boolean(w.highlight) || keywords.has(plain(w.text)));
  if (!marked.includes(true) && style.autoHero) {
    const lengths = words.map((w) => plain(w.text).length);
    marked[lengths.indexOf(Math.max(...lengths))] = true;
  }
  if (!marked.includes(true)) return [{ role: "tail", words }];
  const first = marked.indexOf(true);
  const last = marked.lastIndexOf(true);
  const lines: { role: Role; words: TimedWord[] }[] = [
    { role: "lead", words: words.slice(0, first) },
    { role: "hero", words: words.slice(first, last + 1) },
    { role: "tail", words: words.slice(last + 1) },
  ];
  return lines.filter((l) => l.words.length);
};

/** Fits every line to the column: no word is ever wider than it. Returns sizes and total height. */
export const fitStack = (lines: { role: Role; words: TimedWord[] }[], style: TalkStyle, maxWidth: number, scale = 1) => {
  let height = 0;
  const fitted: StackLine[] = lines.map((line) => {
    let size = style.faces[line.role].size * scale;
    const texts = line.words.map((w) => shown(w.text, style, line.role));
    const longest = Math.max(...texts.map((t) => width(t, style, line.role, size)));
    if (longest > maxWidth) size *= maxWidth / longest;
    size = Math.floor(size);
    const rows = Math.max(1, Math.ceil(width(texts.join(" "), style, line.role, size) / maxWidth));
    height += rows * size * 1.06;
    return { ...line, size };
  });
  return { lines: fitted, height: Math.ceil(height) + 16 };
};

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

/** How one word looks `age` seconds after it is spoken. Opacity, blur and small moves only. */
const wordMotion = (style: TalkStyle, age: number): React.CSSProperties => {
  const p = 1 - Math.pow(1 - clamp01((age + 0.04) / 0.2), 3);
  switch (style.reveal) {
    case "fill":
      return { opacity: 0.28 + 0.72 * p };
    case "blur":
      return { opacity: p, filter: p < 1 ? `blur(${(1 - p) * 16}px)` : undefined };
    case "pop":
      return { opacity: p, translate: `${(1 - p) * 90}px 0px`, filter: p < 1 ? `blur(${(1 - p) * 12}px)` : undefined };
    default:
      return { opacity: p, translate: `0px ${Math.round((1 - p) * 34)}px` };
  }
};

export const Stack: React.FC<{
  style: TalkStyle;
  colors: Colors;
  lines: StackLine[];
  /** Seconds on the output timeline. */
  t: number;
  /** Which palette colour the hero takes (street look). */
  turn?: number;
  align?: "left" | "center" | "right";
}> = ({ style, colors, lines, t, turn = 0, align = "center" }) => (
  <div style={{ display: "flex", flexDirection: "column", alignItems: align === "left" ? "flex-start" : align === "right" ? "flex-end" : "center" }}>
    {lines.map((line, i) => {
      const face = style.faces[line.role];
      const color =
        line.role === "hero" && style.heroPalette ? style.heroPalette[turn % style.heroPalette.length] : colors[line.role];
      return (
        <div
          key={i}
          style={{
            display: "flex",
            flexWrap: "wrap",
            justifyContent: align === "center" ? "center" : align === "left" ? "flex-start" : "flex-end",
            columnGap: line.size * (face.italic || line.role === "script" ? 0.22 : 0.24),
            fontFamily: fontFamily(face.font),
            fontWeight: face.weight,
            fontStyle: face.italic ? "italic" : "normal",
            fontSize: line.size,
            letterSpacing: `${face.tracking ?? 0}em`,
            lineHeight: 1.06,
            textAlign: align,
            color,
            textShadow: colors.shadow,
          }}
        >
          {line.words.map((word, k) => {
            const text = shown(word.text, style, line.role);
            const dot = style.heroDot && line.role === "hero" && text.endsWith(".");
            return (
              <span key={k} style={{ display: "inline-block", ...wordMotion(style, t - word.start) }}>
                {dot ? text.slice(0, -1) : text}
                {dot ? <span style={{ color: style.accent }}>.</span> : null}
              </span>
            );
          })}
        </div>
      );
    })}
  </div>
);
