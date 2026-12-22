/*
  The looks a Studio Short can be drawn in, from the owner's Claude video editor (its Remotion engine, bundled in
  public/studio/engine.js; source in /studio). Shared by the Studio screen and the server that fills the scenes.
*/

export type Family = "mythkit" | "swiss" | "glow" | "pack" | "talk" | "mix";
export type StudioLook = { id: string; name: string; blurb: string; family: Family; /** Style pack or talk style name in the engine */ style?: string };

export const LOOKS: StudioLook[] = [
  { id: "mythkit", name: "Presenter story", blurb: "Cartoon presenter, headline that builds as you speak, one card per line. Your channel's main look.", family: "mythkit" },
  { id: "swiss", name: "Swiss", blurb: "Paper grid, giant black type, one red element. Best for numbers and business stories.", family: "swiss" },
  { id: "glow", name: "Orange glow", blurb: "Dark grid, glowing cards, rolling counters, yellow captions. Best for tech and AI.", family: "glow" },
  { id: "mix", name: "Mix", blurb: "The best scene for each line, picked from every look.", family: "mix" },
  { id: "sage", name: "Sage editorial", blurb: "Cream paper, heavy serif. Calm opinion and stories.", family: "pack", style: "sage-editorial" },
  { id: "violet", name: "Midnight violet", blurb: "Deep navy and violet. Apps, tools and features.", family: "pack", style: "midnight-violet" },
  { id: "yellow", name: "Paper yellow", blurb: "Black, white and yellow. Punchy lists and warnings.", family: "pack", style: "paper-yellow" },
  { id: "noir", name: "Spotlight noir", blurb: "Black stage, one light, lime accent.", family: "talk", style: "spotlight-noir" },
  { id: "navy", name: "Spotlight navy", blurb: "Blue stage with glass panels.", family: "talk", style: "spotlight-navy" },
  { id: "lime", name: "Studio lime", blurb: "Soft studio white, huge black words, lime tags.", family: "talk", style: "studio-lime" },
  { id: "sun", name: "Paper sun", blurb: "White page and bright yellow.", family: "talk", style: "paper-sun" },
  { id: "gold", name: "Warm gold", blurb: "Gold light with red poster type.", family: "talk", style: "warm-gold" },
  { id: "red", name: "Promo red", blurb: "White and red, bold promo type.", family: "talk", style: "promo-red" },
  { id: "street", name: "Street pop", blurb: "Stacked red, blue and orange words on night blue.", family: "talk", style: "street-pop" },
];
export const lookOf = (id?: string | null) => LOOKS.find((l) => l.id === id) ?? LOOKS[0];

/** Rebuilt reference shots that need no footage: their text slots and the longest wording each one holds. */
export type ShotSpec = { shot: string; seconds: number; text?: Record<string, number>; list?: Record<string, [count: number, chars: number]>; use: string };
export const SHOTS: Record<string, ShotSpec[]> = {
  "spotlight-noir": [
    { shot: "noir/price", seconds: 3, text: { lead: 14, script: 12, joiner: 5, hero: 9 }, use: "a sentence with one script word and one huge last word" },
    { shot: "noir/value", seconds: 1.6, text: { lead: 14, script: 12, joiner: 5, hero: 9 }, use: "the answer or reveal in one huge word" },
    { shot: "noir/question", seconds: 1.4, text: { lead: 20, hero: 8, tail: 12 }, use: "a short question" },
    { shot: "noir/payoff", seconds: 1.4, text: { lead: 16, hero: 8 }, use: "a payoff line" },
  ],
  "spotlight-navy": [
    { shot: "navy/growing", seconds: 2.1, text: { lead: 14, hero: 10 }, use: "a rise: one word on a glass phone" },
    { shot: "navy/arrow", seconds: 1.3, text: { caption: 22 }, use: "a fall: a red panel with a falling arrow" },
    { shot: "navy/costs", seconds: 2, text: { lead: 20, hero: 9, bubble: 2 }, use: "a cost; bubble is one symbol such as ₹ or $" },
  ],
  "studio-lime": [
    { shot: "lime/profile", seconds: 2.1, text: { lead: 22, hero: 9, tail: 26, handle: 14, tagA: 14, tagB: 10 }, list: { highlights: [4, 9] }, use: "a phone with a profile page" },
    { shot: "lime/trust", seconds: 3, text: { chart: 22, badge: 6, lead: 36, hero: 8, tail: 24 }, use: "a small chart card and one big word" },
    { shot: "lime/connect", seconds: 2.4, text: { meter: 14, lead: 28, hero: 9, tail: 20, note: 16 }, list: { names: [3, 12] }, use: "people or things being connected" },
    { shot: "lime/outro", seconds: 2, text: { lead: 20, hero: 9, tail: 30, button: 14 }, use: "the closing line, with a button" },
  ],
  "promo-red": [
    { shot: "red/counter", seconds: 1.3, text: { count: 5 }, list: { labels: [3, 9] }, use: "one number with three small labels above it" },
    { shot: "red/message", seconds: 1.4, text: { app: 12, message: 28 }, use: "a message someone sent" },
    { shot: "red/speaks", seconds: 1.1, text: { line: 24 }, use: "one quiet handwritten line" },
    { shot: "red/ring", seconds: 1.7, text: { value: 5, lead: 22, hero: 15 }, use: "a percentage in a ring" },
    { shot: "red/dm", seconds: 0.6, text: { line: 12 }, use: "a two-word flash" },
  ],
  "warm-gold": [
    { shot: "gold/nodes", seconds: 1.2, text: { hero: 7, sub: 20 }, use: "one short word with linked points" },
    { shot: "gold/pale", seconds: 1.2, text: { line: 24 }, use: "one calm line" },
    { shot: "gold/understand", seconds: 2.7, text: { hero: 11 }, list: { lines: [2, 22] }, use: "people around one idea" },
  ],
  "street-pop": [
    { shot: "street/hook", seconds: 1.8, text: { a: 5, b: 8, c: 6, d: 7, e: 12 }, use: "a five-part sentence, b and d are the big words" },
    { shot: "street/launch", seconds: 1, text: { a: 5, b: 9, c: 5 }, use: "three words, b is the big one" },
    { shot: "street/tier", seconds: 1.9, text: { a: 6, b: 6, c: 11, d: 12 }, use: "four stacked words" },
    { shot: "street/dont", seconds: 1.8, text: { a: 5, b: 8, c: 14, d: 10 }, use: "what someone does not do" },
    { shot: "street/count", seconds: 2.4, text: { over: 6, count: 7, unit: 9 }, list: { words: [3, 10] }, use: "a big count" },
    { shot: "street/signs", seconds: 1.9, list: { lines: [3, 12] }, use: "three old things crossed out" },
  ],
  "paper-sun": [
    { shot: "paper/worst", seconds: 1.4, text: { hero: 9, tail: 12 }, use: "one strong word and its tail" },
    { shot: "paper/reason", seconds: 0.9, list: { lines: [3, 10] }, use: "three short lines, the last one highlighted" },
  ],
};
