// One layout pass for the whole video: every text block gets a fixed spot that avoids the face and
// the other blocks on screen at the same time. Deterministic, so every render thread agrees.
import { measureText } from "@remotion/layout-utils";
import { fontFamily } from "./fonts";
import { faceRectOver, placeBlock, safeZone, SIZE, type Rect } from "./geometry";
import { placeSegments } from "./timeline";
import { fitStack, pageLines } from "./talk/Stack";
import { talkOf } from "./talk/styles";
import { momentRect } from "./talk/Moments";
import type { Card, EditProps, FontName, Highlight, LowerThird, Screenshot, Title, Word } from "./types";

export type Box = { rect: Rect; scale: number; overlaps: boolean };

export type CaptionPage = { start: number; end: number; words: Word[]; box: Box; fontSize: number };

export type Block =
  | { kind: "title"; item: Title; box: Box }
  | { kind: "highlight"; item: Highlight; box: Box }
  | { kind: "lowerThird"; item: LowerThird; box: Box }
  | { kind: "card"; item: Card; box: Box }
  | { kind: "screenshot"; item: Screenshot; box: Box };

export const baseSizes = (props: EditProps) => {
  const vertical = props.format === "9:16";
  return {
    title: vertical ? 108 : 104,
    highlight: props.theme?.look === "minimal" ? (vertical ? 52 : 46) : vertical ? 88 : 80,
    lowerName: vertical ? 52 : 46,
    cardTitle: vertical ? 56 : 48,
    cardBody: vertical ? 38 : 32,
    caption: props.captions?.style?.fontSize ?? (vertical ? 76 : 60),
  };
};

const textWidth = (text: string, family: string, size: number, weight: number) =>
  measureText({ text, fontFamily: family, fontSize: size, fontWeight: weight }).width;

/** Number of lines when words wrap inside maxWidth. */
export const wrapLines = (text: string, family: string, size: number, weight: number, maxWidth: number) => {
  const words = text.split(/\s+/).filter(Boolean);
  let lines = 1;
  let line = "";
  let widest = 0;
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    const w = textWidth(next, family, size, weight);
    if (w > maxWidth && line) {
      lines++;
      line = word;
    } else {
      line = next;
    }
    widest = Math.max(widest, Math.min(maxWidth, textWidth(line, family, size, weight)));
  }
  return { lines, width: widest };
};

export const groupWords = (words: Word[], maxWords: number, maxChars: number, single: boolean) => {
  const pages: Word[][] = [];
  let page: Word[] = [];
  for (const word of words) {
    const prev = page[page.length - 1];
    const chars = page.reduce((n, w) => n + w.text.length + 1, 0) + word.text.length;
    if (
      prev &&
      (single ||
        page.length >= maxWords ||
        chars > maxChars ||
        word.start - prev.end > 0.5 ||
        prev.line_end ||
        /[.!?]$/.test(prev.text))
    ) {
      pages.push(page);
      page = [];
    }
    page.push(word);
  }
  if (page.length) pages.push(page);
  return pages;
};

const sameTime = (a: { start: number; end: number }, b: { start: number; end: number }) =>
  a.start < b.end && b.start < a.end;

export const computeLayout = (props: EditProps) => {
  const { width, height } = SIZE[props.format];
  const safe = safeZone(props.format);
  const vertical = props.format === "9:16";
  const placed = placeSegments(props.segments, props.fps);
  const sizes = baseSizes(props);
  const font: FontName = props.theme?.font ?? "Montserrat";
  const family = fontFamily(font);
  const blocks: Block[] = [];
  const warnings: string[] = [];

  const behind: { start: number; end: number; rect: Rect }[] = (props.behindText ?? []).map((b) => {
    const h = height * 0.14;
    return { start: b.start, end: b.end, rect: { x: safe.x, y: (b.y ?? 0.24) * height - h / 2, w: safe.w, h } };
  });

  const blockersFor = (range: { start: number; end: number }) => [
    faceRectOver(props, placed, range.start, range.end),
    ...blocks.filter((b) => sameTime(b.item, range)).map((b) => b.box.rect),
  ];

  const place = (
    label: string,
    range: { start: number; end: number },
    y: number,
    size: { w: number; h: number; x?: number },
    extra: Rect[] = [],
    scales?: number[],
  ): Box => {
    const p = placeBlock(props.format, y, size, [...blockersFor(range), ...extra], scales);
    const w = size.w * p.scale;
    const h = size.h * p.scale;
    if (p.overlaps) {
      warnings.push(`${label} at ${range.start.toFixed(2)}s has no free space: it overlaps the face or other text`);
    }
    return { rect: { x: p.left, y: p.top, w, h }, scale: p.scale, overlaps: p.overlaps };
  };

  for (const item of props.titles ?? []) {
    const t = wrapLines(item.text, family, sizes.title, 900, safe.w);
    const h = t.lines * sizes.title * 1.12 + (item.subtitle ? sizes.title * 0.75 : 0);
    const subW = item.subtitle ? textWidth(item.subtitle, family, sizes.title * 0.4, 700) : 0;
    const w = Math.min(safe.w, Math.max(t.width, subW) + 60);
    blocks.push({
      kind: "title",
      item,
      box: place(`Title "${item.text}"`, item, item.y ?? 0.22, { w, h }),
    });
  }
  for (const item of props.lowerThirds ?? []) {
    const nameW = textWidth(item.name, family, sizes.lowerName, 900);
    const roleW = item.role ? textWidth(item.role, family, sizes.lowerName * 0.65, 500) : 0;
    const w = Math.min(safe.w, Math.max(nameW, roleW) + 80);
    const h = sizes.lowerName * (item.role ? 2.6 : 1.8);
    blocks.push({
      kind: "lowerThird",
      item,
      box: place(`Lower third "${item.name}"`, item, item.y ?? (vertical ? 0.74 : 0.82), { w, h, x: safe.x }),
    });
  }
  for (const item of props.highlights ?? []) {
    const t = wrapLines(item.text, family, sizes.highlight, 900, safe.w - 60);
    const size = { w: Math.min(safe.w, t.width + 60), h: t.lines * sizes.highlight * 1.3 };
    blocks.push({
      kind: "highlight",
      item,
      box: place(`Highlight "${item.text}"`, item, item.y ?? (vertical ? 0.22 : 0.2), size),
    });
  }
  for (const item of props.cards ?? []) {
    const w = vertical ? safe.w * 0.94 : safe.w * 0.42;
    const title = wrapLines(item.title, family, sizes.cardTitle, 900, w - 80);
    const body = item.body ? wrapLines(item.body, family, sizes.cardBody, 500, w - 80) : { lines: 0 };
    const h =
      60 +
      (item.badge ? sizes.cardBody * 1.5 : 0) +
      title.lines * sizes.cardTitle * 1.2 +
      body.lines * sizes.cardBody * 1.35 +
      (item.body ? 16 : 0);
    // In 16:9 the card sits beside the speaker: whichever side the face is not on.
    let x: number | undefined;
    if (!vertical) {
      const face = faceRectOver(props, placed, item.start, item.end);
      x = face && face.x + face.w / 2 > width / 2 ? safe.x : safe.x + safe.w - w;
    }
    blocks.push({
      kind: "card",
      item,
      box: place(`Card "${item.title}"`, item, item.y ?? (vertical ? 0.24 : 0.4), { w, h, x }),
    });
  }
  for (const item of props.screenshots ?? []) {
    const w = (item.width ?? (vertical ? 0.7 : 0.4)) * width;
    const h = w * (item.aspect ?? 0.5625);
    const x = item.x !== undefined ? item.x * width - w / 2 : undefined;
    blocks.push({
      kind: "screenshot",
      item,
      box: place(`Screenshot ${item.src}`, item, item.y ?? 0.28, { w, h, x }),
    });
  }

  const pages: CaptionPage[] = [];
  const captions = props.captions;
  if (captions?.words.length) {
    const style = captions.style ?? {};
    const captionFamily = fontFamily(style.font ?? font);
    const groups = groupWords(
      captions.words,
      style.maxWords ?? (vertical ? 3 : 6),
      style.maxChars ?? (vertical ? 18 : 38),
      style.mode === "single",
    );
    groups.forEach((words, i) => {
      const start = words[0].start;
      const next = groups[i + 1]?.[0].start ?? Infinity;
      const end = Math.min(next, words[words.length - 1].end + 0.35);
      if (captions.hide?.some((h) => sameTime(h, { start, end }))) return;
      let text = words.map((w) => w.text).join(" ");
      if (style.uppercase) text = text.toUpperCase();
      // A talk-style headline on screen replaces the caption.
      if (props.moments?.some((m) => m.type === "headline" && sameTime(m, { start, end }))) return;
      const home = placed.find((s) => start * props.fps + 0.5 >= s.fromFrame && start * props.fps + 0.5 < s.fromFrame + s.frames);
      const talk = style.mode === "stack" ? talkOf(home?.talk ?? props.theme?.talk) : undefined;
      if (talk) {
        const plain = (w: string) => w.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
        const keywords = new Set((captions.highlight ?? []).map(plain));
        const stack = fitStack(pageLines(words, keywords, talk), talk, safe.w * 0.96);
        // On a backdrop with the person, the text goes in the free space above the head.
        const now = placed.find((s) => start * props.fps >= s.fromFrame && start * props.fps < s.fromFrame + s.frames);
        const y = now?.captionY ?? style.y ?? (now?.backdrop && now.src ? 0.25 : talk.y);
        const graphics = (props.moments ?? [])
          .filter((m) => sameTime(m, { start, end }))
          .flatMap((m) => momentRect(m, width, height) ?? []);
        const box = place(`Caption "${text}"`, { start, end }, y, { w: safe.w, h: stack.height },
          [...graphics, ...behind.filter((b) => sameTime(b, { start, end })).map((b) => b.rect)], [1, 0.85, 0.72]);
        pages.push({ start, end, words, box, fontSize: sizes.caption * box.scale });
        return;
      }
      // Leave room for the active-word pop and the outline.
      const maxW = safe.w * 0.92;
      let size = sizes.caption;
      let t = wrapLines(text, captionFamily, size, 900, maxW);
      const longest = Math.max(...text.split(" ").map((w) => textWidth(w, captionFamily, size, 900)));
      if (longest > maxW) {
        size = Math.floor((size * maxW) / longest);
        t = wrapLines(text, captionFamily, size, 900, maxW);
      }
      const box = place(
        `Caption "${text}"`,
        { start, end },
        style.y ?? (vertical ? 0.71 : 0.86),
        { w: safe.w, h: t.lines * size * 1.22 + 12 },
        behind.filter((b) => sameTime(b, { start, end })).map((b) => b.rect),
        [1, 0.85], // captions must stay readable
      );
      pages.push({ start, end, words, box, fontSize: size * box.scale });
    });
  }

  return { placed, blocks, pages, warnings, family };
};
