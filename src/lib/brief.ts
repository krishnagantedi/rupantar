/*
  The video brief, from the creator's production template: how a video is cut, captioned, voiced and finished.
  The AI fills it in for each video (see src/lib/server/brief.ts); the template's fixed rules are the defaults here.
*/

export type GraphicRule = { when: string; show: string };
export type Brief = {
  /** Short 9:16 ~45 s is what Rupantar draws today; long-form 16:9 is kept for later */
  format: "short" | "long";
  /** "my-style", or a reference and what to copy from it (captions / pacing / colour) */
  style: string;
  /** Voice speed, from the cut rules (1.1 = 10% quicker) */
  speed: number;
  tightPauses: boolean;
  laterTakeWins: boolean;
  /** when I say X → show Y */
  graphics: GraphicRule[];
  numbersBig: boolean;
  wordsPerCaption: 3 | 4;
  highlightKeyWords: boolean;
  teluguCaptions: boolean;
  lufs: number;
  sfx: "none" | "few" | "normal";
  spellings: string[];
  cta: string;
  /** Stop for the plan and 3 style frames before the full video is drawn */
  approveStyleFrames: boolean;
  /** The frame holds still: no camera zoom, pan or drifting background */
  stillFrame: boolean;
  /** The first line to say (per video) */
  hook?: string;
};

export const BRIEF_DEFAULTS: Brief = {
  format: "short",
  style: "my-style",
  speed: 1.1,
  tightPauses: true,
  laterTakeWins: true,
  graphics: [],
  numbersBig: true,
  wordsPerCaption: 3,
  highlightKeyWords: true,
  teluguCaptions: false,
  lufs: -14,
  sfx: "few",
  spellings: [],
  cta: "Follow for more",
  // Fully automatic: the AI plans, designs and checks without waiting for an OK
  approveStyleFrames: false,
  stillFrame: true,
};

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** Keeps only known fields, in range */
export function cleanBrief(raw: unknown): Brief {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const b: Brief = { ...BRIEF_DEFAULTS };
  if (r.format === "short" || r.format === "long") b.format = r.format;
  if (typeof r.style === "string") b.style = str(r.style, 400);
  if (typeof r.speed === "number" && r.speed >= 1 && r.speed <= 1.3) b.speed = Math.round(r.speed * 100) / 100;
  for (const k of ["tightPauses", "laterTakeWins", "numbersBig", "highlightKeyWords", "teluguCaptions", "approveStyleFrames", "stillFrame"] as const) if (typeof r[k] === "boolean") b[k] = r[k] as boolean;
  if (Array.isArray(r.graphics))
    b.graphics = r.graphics
      .map((g) => ({ when: str((g as GraphicRule)?.when, 60), show: str((g as GraphicRule)?.show, 160) }))
      .filter((g) => g.when && g.show)
      .slice(0, 20);
  if (r.wordsPerCaption === 3 || r.wordsPerCaption === 4) b.wordsPerCaption = r.wordsPerCaption;
  if (typeof r.lufs === "number" && r.lufs >= -24 && r.lufs <= -9) b.lufs = Math.round(r.lufs);
  if (r.sfx === "none" || r.sfx === "few" || r.sfx === "normal") b.sfx = r.sfx;
  if (Array.isArray(r.spellings)) b.spellings = r.spellings.map((s) => str(s, 40)).filter(Boolean).slice(0, 30);
  if (typeof r.cta === "string") b.cta = str(r.cta, 80);
  if (typeof r.hook === "string" && r.hook.trim()) b.hook = str(r.hook, 200);
  return b;
}

/** The brief as instructions for the script writer and the scene designer */
export function briefText(b: Brief): string {
  const lines = [
    b.hook ? `HOOK: the first line says "${b.hook}"` : "",
    b.style && b.style !== "my-style" ? `STYLE: ${b.style}` : "",
    b.spellings.length ? `SPELLINGS (write these exactly): ${b.spellings.join(", ")}` : "",
    b.cta ? `CTA: the last line ends with "${b.cta}"` : "",
    b.graphics.length ? `GRAPHICS: ${b.graphics.map((g) => `when the line says "${g.when}" → show ${g.show}`).join("; ")}` : "",
    b.numbersBig ? "NUMBERS: every number is shown as big animated text" : "",
  ];
  return lines.filter(Boolean).join("\n");
}

/** The graphics rules a spoken line triggers */
export function graphicsFor(b: Brief, say: string): GraphicRule[] {
  const s = say.toLowerCase();
  return b.graphics.filter((g) => s.includes(g.when.toLowerCase()));
}
