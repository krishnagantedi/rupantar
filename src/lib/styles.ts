// The preset library: palettes and font pairings. One palette and one pairing per video, used throughout it.
// Fonts are OFL files bundled in the Android app (android/app/src/main/assets/fonts).

import { LIBRARY_STYLES } from "@/lib/styleLibrary";

/** `style` is set on palettes that come from a named style in the style library (style-library/) */
export type Palette = { name: string; bg: string; surface: string; ink: string; soft: string; a1: string; a2: string; a3: string; dark: boolean; hud?: boolean; style?: string };

/** The everyday palettes: offered in the colour rows and used when the look is left to chance */
export const BASE_PALETTES: Palette[] = [
  // From the creator's reference designs
  { name: "ember", bg: "#0A0A0A", surface: "#FBE7DC", ink: "#F6F2EE", soft: "#A9A29C", a1: "#F07A2B", a2: "#FFB48A", a3: "#FFE3D3", dark: true },
  { name: "olive", bg: "#E8ECEE", surface: "#FFFFFF", ink: "#1E2420", soft: "#69726D", a1: "#7A8B2E", a2: "#A9BA58", a3: "#D6DFA3", dark: false },
  { name: "signal", bg: "#F1F2F6", surface: "#FFFFFF", ink: "#15161A", soft: "#6C6E78", a1: "#E3291B", a2: "#8E1810", a3: "#F7B0A8", dark: false },
  { name: "sunbeam", bg: "#F2F2F0", surface: "#FFFFFF", ink: "#1B1B1B", soft: "#6E6E6E", a1: "#F7C600", a2: "#FFE066", a3: "#2B2B2B", dark: false },
  { name: "slate", bg: "#E6ECEE", surface: "#FFFFFF", ink: "#1F2A30", soft: "#5E6E75", a1: "#4E8B95", a2: "#1F5560", a3: "#9CC3C8", dark: false },
  { name: "sage", bg: "#F1EFE8", surface: "#FFFFFF", ink: "#12291F", soft: "#5D6F66", a1: "#1F4A36", a2: "#8FAE97", a3: "#BFE5C9", dark: false },
  { name: "crimson", bg: "#5E0000", surface: "#7A0A0A", ink: "#F3E6CF", soft: "#D9BFA0", a1: "#F3E6CF", a2: "#FF9B7A", a3: "#FFD3A6", dark: true },
  { name: "neon", bg: "#050505", surface: "#161616", ink: "#F4F4F4", soft: "#9A9A9A", a1: "#FF2A2A", a2: "#FF7A7A", a3: "#FFC2C2", dark: true },
  { name: "midnight", bg: "#0B1440", surface: "#16235F", ink: "#F2E8D5", soft: "#8E9BC9", a1: "#F2C9A0", a2: "#FFE2C2", a3: "#FF9E7A", dark: true, hud: true },
  { name: "emerald", bg: "#040605", surface: "#15201C", ink: "#F7F8F7", soft: "#A3ADA8", a1: "#2BB673", a2: "#B6F36B", a3: "#F0806A", dark: true },
  { name: "berry", bg: "#F7F7F9", surface: "#FFFFFF", ink: "#2A1A4A", soft: "#6E6688", a1: "#FF4D6D", a2: "#3B1E6E", a3: "#FFA3B5", dark: false },
  // Library additions
  { name: "saffron", bg: "#FFF4E6", surface: "#FFFFFF", ink: "#2B1A0E", soft: "#7A6250", a1: "#E86A00", a2: "#9A3412", a3: "#FFD29E", dark: false },
  { name: "indigo", bg: "#0F0E2A", surface: "#1C1A45", ink: "#EEF0FF", soft: "#9A9CC8", a1: "#7C6CFF", a2: "#B4A9FF", a3: "#FFB86B", dark: true },
  { name: "lagoon", bg: "#04201F", surface: "#0B3432", ink: "#E8FFFB", soft: "#8FB8B3", a1: "#22D3B6", a2: "#A7F3D0", a3: "#FDE68A", dark: true },
  { name: "peach", bg: "#FFE9DF", surface: "#FFF7F2", ink: "#3A1F1A", soft: "#8A6A62", a1: "#F2522E", a2: "#2E3A8C", a3: "#FFC0A8", dark: false },
  { name: "mono", bg: "#F4F4F2", surface: "#FFFFFF", ink: "#0E0E0E", soft: "#6B6B6B", a1: "#0E0E0E", a2: "#4A4A4A", a3: "#D9D9D9", dark: false },
  { name: "noir", bg: "#0B0B0C", surface: "#18181B", ink: "#FAFAF9", soft: "#A1A1AA", a1: "#F5D90A", a2: "#FAFAF9", a3: "#71717A", dark: true },
  { name: "lavender", bg: "#F3EEFF", surface: "#FFFFFF", ink: "#24124A", soft: "#6E5F92", a1: "#7B3FF2", a2: "#E0559B", a3: "#CDB8FF", dark: false },
  { name: "forest", bg: "#0D1F17", surface: "#173126", ink: "#F1F5EC", soft: "#9DB3A5", a1: "#84CC16", a2: "#FACC15", a3: "#F97316", dark: true },
  { name: "ocean", bg: "#E7F1FB", surface: "#FFFFFF", ink: "#0B2545", soft: "#5B7088", a1: "#1D6FE0", a2: "#0B2545", a3: "#9CC9FF", dark: false },
  { name: "dusk", bg: "#1E0B24", surface: "#2E1236", ink: "#FFF1E6", soft: "#C3A3B8", a1: "#FF6B6B", a2: "#FFB347", a3: "#C77DFF", dark: true },
  { name: "mint", bg: "#E9FBF3", surface: "#FFFFFF", ink: "#0F2A20", soft: "#557367", a1: "#0E9F6E", a2: "#065F46", a3: "#A7F3D0", dark: false },
  { name: "rust", bg: "#F5EDE3", surface: "#FFFBF6", ink: "#2A1B12", soft: "#7D6656", a1: "#B4441F", a2: "#2F5D50", a3: "#E9B98F", dark: false },
  { name: "cobalt", bg: "#061A40", surface: "#0C2A63", ink: "#F1F5FF", soft: "#9AB0D9", a1: "#3D8BFF", a2: "#FFD23F", a3: "#FF6F59", dark: true },
  { name: "rose", bg: "#FFF0F3", surface: "#FFFFFF", ink: "#3B0D1C", soft: "#8E5E6B", a1: "#E11D48", a2: "#9F1239", a3: "#FDA4AF", dark: false },
  { name: "gold", bg: "#121009", surface: "#221E12", ink: "#F7F1DE", soft: "#B3A889", a1: "#E6B325", a2: "#F7D774", a3: "#C9653A", dark: true },
  { name: "lime", bg: "#F7FBE8", surface: "#FFFFFF", ink: "#1A1F0B", soft: "#646B4E", a1: "#4D7C0F", a2: "#1A1F0B", a3: "#D9F99D", dark: false },
  { name: "reef", bg: "#FFF6EC", surface: "#FFFFFF", ink: "#12304A", soft: "#5F7385", a1: "#F2553F", a2: "#12304A", a3: "#FFD6A5", dark: false },
  { name: "matcha", bg: "#EEF2E2", surface: "#FAFCF4", ink: "#20301A", soft: "#66745E", a1: "#5B7F2B", a2: "#B08A2E", a3: "#CFE3A6", dark: false },
  { name: "electric", bg: "#07070F", surface: "#141428", ink: "#F3F4FF", soft: "#9A9BB8", a1: "#00E5FF", a2: "#FF2BD6", a3: "#FFE500", dark: true },
  { name: "clay", bg: "#F2E6DA", surface: "#FFF8F1", ink: "#2C1D15", soft: "#7D695C", a1: "#A8432A", a2: "#3E5C76", a3: "#E5B9A0", dark: false },
  { name: "plum", bg: "#1A0F1F", surface: "#2A1830", ink: "#F8EEF5", soft: "#B79DB0", a1: "#E879F9", a2: "#F9A8D4", a3: "#FDE047", dark: true },
  { name: "sky", bg: "#EAF6FF", surface: "#FFFFFF", ink: "#0C2233", soft: "#587082", a1: "#0284C7", a2: "#F59E0B", a3: "#BAE6FD", dark: false },
];

/** One palette per library style, named by the style's slug, so a picked style resolves like any preset */
export const STYLE_PALETTES: Palette[] = LIBRARY_STYLES.map(({ slug, en, app_look: { type: _type, ...p } }) => {
  void _type;
  return { name: slug, style: en, ...p };
});

/** Every palette a look can name */
export const PALETTES: Palette[] = [...BASE_PALETTES, ...STYLE_PALETTES];

/* ---------- font pairings ---------- */

export type FontSpec = { file: string; wght?: number; wdth?: number; axes?: string };
type Indic = { display: FontSpec; body: FontSpec; accent?: FontSpec };
export type FontSet = {
  display: FontSpec; // big headlines
  bold: FontSpec; // labels, numbers
  body: FontSpec; // supporting lines
  accent: FontSpec; // the highlighted *words*
  spacing: number; // headline letter spacing
  highlight?: boolean; // accent words sit in a coloured box
  minimal?: boolean; // neat captions: lighter weight, no outline, the key word framed by a thin box
  accentScale?: number;
  indic: Record<"te" | "hi" | "ta", Indic>;
};

const inter = (wght: number): FontSpec => ({ file: "InterTight.ttf", wght });
const anek = (wght: number, wdth = 100) => ({
  te: { file: "AnekTelugu.ttf", wght, wdth },
  hi: { file: "AnekDevanagari.ttf", wght, wdth },
  ta: { file: "AnekTamil.ttf", wght, wdth },
});
const anekIndic = (wght: number, wdth = 100): FontSet["indic"] => {
  const d = anek(wght, wdth), b = anek(500, 100);
  return { te: { display: d.te, body: b.te }, hi: { display: d.hi, body: b.hi }, ta: { display: d.ta, body: b.ta } };
};

/** Telugu, Hindi and Tamil at a calm weight for the minimal pairings */
const calmIndic = (wght: number, wdth = 100, te?: FontSpec): FontSet["indic"] => {
  const a = anek(wght, wdth);
  return { te: { display: te ?? a.te, body: a.te }, hi: { display: a.hi, body: a.hi }, ta: { display: a.ta, body: a.ta } };
};

export const FONT_SETS: Record<string, { label: string; set: FontSet }> = {
  // Minimal: light, clean captions that sit quietly on the video
  clean: {
    label: "Clean",
    set: { display: inter(500), bold: inter(600), body: inter(400), accent: inter(600), spacing: -0.015, minimal: true, indic: calmIndic(500) },
  },
  light: {
    label: "Light",
    set: { display: inter(300), bold: inter(500), body: inter(300), accent: inter(500), spacing: -0.01, minimal: true, indic: calmIndic(400) },
  },
  studio: {
    label: "Studio",
    set: { display: { file: "SpaceGrotesk.ttf", wght: 400 }, bold: { file: "SpaceGrotesk.ttf", wght: 500 }, body: { file: "SpaceGrotesk.ttf", wght: 400 }, accent: { file: "SpaceGrotesk.ttf", wght: 500 }, spacing: -0.02, minimal: true, indic: calmIndic(450, 112) },
  },
  airy: {
    label: "Airy",
    set: { display: { file: "Unbounded.ttf", wght: 300 }, bold: { file: "Unbounded.ttf", wght: 400 }, body: inter(400), accent: { file: "Unbounded.ttf", wght: 400 }, spacing: -0.02, minimal: true, indic: calmIndic(400, 118) },
  },
  book: {
    label: "Book",
    set: {
      display: { file: "Fraunces.ttf", wght: 400, axes: "'opsz' 48" }, bold: { file: "Fraunces.ttf", wght: 500 }, body: inter(400), accent: { file: "InstrumentSerif-Italic.ttf" }, spacing: -0.01, minimal: true,
      indic: calmIndic(450, 100, { file: "Mandali.ttf" }),
    },
  },
  keynote: {
    label: "Keynote",
    set: { display: inter(800), bold: inter(700), body: inter(500), accent: { file: "InstrumentSerif-Italic.ttf" }, spacing: -0.045, indic: anekIndic(800) },
  },
  poster: {
    label: "Poster",
    set: {
      display: { file: "BebasNeue-Regular.ttf" }, bold: { file: "Anton-Regular.ttf" }, body: inter(500), accent: { file: "BebasNeue-Regular.ttf" }, spacing: 0.01,
      indic: {
        te: { display: { file: "Ramabhadra.ttf" }, body: anek(500).te },
        hi: { display: { file: "YatraOne.ttf" }, body: anek(500).hi },
        ta: { display: anek(800, 75).ta, body: anek(500).ta },
      },
    },
  },
  editorial: {
    label: "Editorial",
    set: {
      display: { file: "DMSerifDisplay-Regular.ttf" }, bold: inter(700), body: inter(500), accent: { file: "DMSerifDisplay-Italic.ttf" }, spacing: -0.02, highlight: true,
      indic: {
        te: { display: { file: "Suravaram.ttf" }, body: { file: "Mandali.ttf" } },
        hi: { display: { file: "RozhaOne.ttf" }, body: anek(500).hi },
        ta: { display: anek(700).ta, body: anek(500).ta },
      },
    },
  },
  script: {
    label: "Script",
    set: {
      display: inter(800), bold: inter(700), body: inter(500), accent: { file: "GreatVibes-Regular.ttf" }, spacing: -0.045, accentScale: 1.35,
      indic: {
        te: { display: anek(800).te, body: anek(500).te, accent: { file: "Gurajada.ttf" } },
        hi: { display: anek(800).hi, body: anek(500).hi, accent: { file: "Kalam.ttf" } },
        ta: { display: anek(800).ta, body: anek(500).ta, accent: { file: "BalooThambi2.ttf", wght: 600 } },
      },
    },
  },
  hud: {
    label: "HUD",
    set: { display: inter(800), bold: inter(700), body: { file: "SpaceMono-Bold.ttf" }, accent: { file: "SpaceMono-Bold.ttf" }, spacing: -0.03, highlight: true, indic: anekIndic(700, 112) },
  },
  grotesk: {
    label: "Grotesk",
    set: { display: { file: "Bricolage.ttf", wght: 800, axes: "'opsz' 96" }, bold: { file: "Bricolage.ttf", wght: 700 }, body: inter(500), accent: { file: "InstrumentSerif-Italic.ttf" }, spacing: -0.04, indic: anekIndic(800) },
  },
  wide: {
    label: "Wide",
    set: { display: { file: "Unbounded.ttf", wght: 800 }, bold: { file: "Unbounded.ttf", wght: 600 }, body: inter(500), accent: { file: "Syne.ttf", wght: 700 }, spacing: -0.03, indic: anekIndic(800, 125) },
  },
  condensed: {
    label: "Condensed",
    set: { display: { file: "Teko.ttf", wght: 600 }, bold: { file: "Teko.ttf", wght: 500 }, body: inter(500), accent: { file: "Caveat.ttf", wght: 700 }, spacing: 0.01, accentScale: 1.2, indic: anekIndic(750, 75) },
  },
  classic: {
    label: "Classic serif",
    set: {
      display: { file: "Playfair.ttf", wght: 800 }, bold: { file: "Playfair.ttf", wght: 700 }, body: inter(500), accent: { file: "PlayfairItalic.ttf", wght: 600 }, spacing: -0.02,
      indic: {
        te: { display: { file: "Suravaram.ttf" }, body: { file: "Mandali.ttf" } },
        hi: { display: { file: "RozhaOne.ttf" }, body: anek(500).hi },
        ta: { display: anek(650).ta, body: anek(500).ta },
      },
    },
  },
  soft: {
    label: "Soft serif",
    set: {
      display: { file: "Fraunces.ttf", wght: 800, axes: "'SOFT' 100, 'opsz' 144" }, bold: { file: "Fraunces.ttf", wght: 650, axes: "'SOFT' 100" }, body: inter(500), accent: { file: "Caveat.ttf", wght: 700 }, spacing: -0.03, accentScale: 1.2,
      indic: {
        te: { display: { file: "BalooTammudu2.ttf", wght: 700 }, body: anek(500).te },
        hi: { display: { file: "Baloo2.ttf", wght: 700 }, body: anek(500).hi },
        ta: { display: { file: "BalooThambi2.ttf", wght: 700 }, body: anek(500).ta },
      },
    },
  },
  rounded: {
    label: "Rounded",
    set: {
      display: { file: "Baloo2.ttf", wght: 800 }, bold: { file: "Baloo2.ttf", wght: 700 }, body: { file: "Baloo2.ttf", wght: 500 }, accent: { file: "Caveat.ttf", wght: 700 }, spacing: -0.01, accentScale: 1.2,
      indic: {
        te: { display: { file: "BalooTammudu2.ttf", wght: 800 }, body: { file: "BalooTammudu2.ttf", wght: 500 } },
        hi: { display: { file: "Baloo2.ttf", wght: 800 }, body: { file: "Baloo2.ttf", wght: 500 } },
        ta: { display: { file: "BalooThambi2.ttf", wght: 800 }, body: { file: "BalooThambi2.ttf", wght: 500 } },
      },
    },
  },
  art: {
    label: "Art",
    set: { display: { file: "Syne.ttf", wght: 800 }, bold: { file: "Syne.ttf", wght: 700 }, body: inter(500), accent: { file: "InstrumentSerif-Italic.ttf" }, spacing: -0.03, indic: anekIndic(800, 112) },
  },
  heavy: {
    label: "Heavy",
    set: {
      display: { file: "ArchivoBlack.ttf" }, bold: inter(800), body: inter(500), accent: { file: "Caveat.ttf", wght: 700 }, spacing: -0.03, accentScale: 1.2,
      indic: {
        te: { display: { file: "Ramabhadra.ttf" }, body: anek(500).te },
        hi: { display: { file: "YatraOne.ttf" }, body: anek(500).hi },
        ta: { display: anek(800).ta, body: anek(500).ta },
      },
    },
  },
  handwritten: {
    label: "Handwritten",
    set: {
      display: { file: "Caveat.ttf", wght: 700 }, bold: inter(700), body: inter(500), accent: { file: "Caveat.ttf", wght: 700 }, spacing: 0, accentScale: 1.15,
      indic: {
        te: { display: { file: "Gurajada.ttf" }, body: anek(500).te },
        hi: { display: { file: "Kalam.ttf" }, body: anek(500).hi },
        ta: { display: { file: "BalooThambi2.ttf", wght: 600 }, body: anek(500).ta },
      },
    },
  },
  tech: {
    label: "Tech",
    set: { display: { file: "SpaceGrotesk.ttf", wght: 700 }, bold: { file: "SpaceGrotesk.ttf", wght: 600 }, body: { file: "SpaceGrotesk.ttf", wght: 500 }, accent: { file: "SpaceMono-Bold.ttf" }, spacing: -0.03, highlight: true, indic: anekIndic(700) },
  },
};

export type TypeStyle = keyof typeof FONT_SETS;
export const TYPE_STYLES = Object.entries(FONT_SETS).map(([id, f]) => ({ id, label: f.label }));

// Pairings that suit each palette when left to chance (any pairing can be chosen by hand)
const TYPES: Record<string, string[]> = {
  ember: ["keynote", "poster", "grotesk"],
  olive: ["keynote", "editorial", "soft"],
  signal: ["poster", "keynote", "heavy"],
  sunbeam: ["keynote", "poster", "rounded"],
  slate: ["keynote", "editorial", "tech"],
  sage: ["editorial", "script", "classic"],
  crimson: ["poster", "script", "classic"],
  neon: ["poster", "keynote", "condensed"],
  midnight: ["hud", "keynote", "tech"],
  emerald: ["keynote", "script", "grotesk"],
  berry: ["editorial", "script", "rounded"],
  saffron: ["rounded", "heavy", "soft"],
  indigo: ["wide", "tech", "art"],
  lagoon: ["grotesk", "tech", "keynote"],
  peach: ["soft", "handwritten", "rounded"],
  mono: ["editorial", "classic", "grotesk"],
  noir: ["condensed", "poster", "wide"],
  lavender: ["rounded", "soft", "script"],
  forest: ["heavy", "grotesk", "condensed"],
  ocean: ["keynote", "tech", "classic"],
  dusk: ["art", "wide", "script"],
  mint: ["rounded", "grotesk", "handwritten"],
  rust: ["classic", "editorial", "soft"],
  cobalt: ["wide", "heavy", "keynote"],
  rose: ["soft", "script", "editorial"],
  gold: ["classic", "art", "condensed"],
  lime: ["heavy", "rounded", "art"],
  reef: ["handwritten", "rounded", "keynote"],
  matcha: ["soft", "classic", "handwritten"],
  electric: ["wide", "tech", "condensed"],
  clay: ["editorial", "classic", "soft"],
  plum: ["art", "script", "wide"],
  sky: ["rounded", "keynote", "grotesk"],
  // Library styles: the pairing named in each style's app_look
  ...Object.fromEntries(LIBRARY_STYLES.map((s) => [s.slug, [s.app_look.type]])),
};

/**
 * The look for one video: the chosen palette and font pairing, or a surprise.
 * Different every time when left to chance, consistent within the video.
 */
export function pickStyle(preset?: string | null, type?: string | null, language = "te") {
  const chosen = PALETTES.find((p) => p.name === preset);
  const palette = chosen ?? BASE_PALETTES[Math.floor(Math.random() * BASE_PALETTES.length)];
  const fits = TYPES[palette.name] ?? ["keynote"];
  const t = type && type in FONT_SETS ? type : fits[Math.floor(Math.random() * fits.length)];
  const set = FONT_SETS[t].set;
  const indic = set.indic[language as "te" | "hi" | "ta"] ?? null;
  const { indic: _all, ...fonts } = set;
  void _all;
  return { palette, type: t, fonts: { ...fonts, indic }, variants: pickVariants() };
}

/* ---------- per-video variants: chart, diagram and motion styles ---------- */

// How many styles the app can draw for each kind of illustration or motion
const VARIANT_COUNTS = { bars: 5, line: 4, donut: 4, org: 4, timeline: 4, hub: 3, transition: 15, camera: 4, ornament: 6, entry: 4, tempo: 3, ease: 3, illus: 4, illusStyle: 6 } as const;
type VariantKey = keyof typeof VARIANT_COUNTS;
const recentVariants: Partial<Record<VariantKey, number[]>> = {};

/** One style per kind for this video, avoiding the ones used in recent videos */
export function pickVariants() {
  const out = {} as Record<VariantKey, number>;
  for (const key of Object.keys(VARIANT_COUNTS) as VariantKey[]) {
    const count = VARIANT_COUNTS[key];
    const recent = recentVariants[key] ?? [];
    const fresh = Array.from({ length: count }, (_, i) => i).filter((i) => !recent.includes(i));
    const pool = fresh.length ? fresh : Array.from({ length: count }, (_, i) => i);
    const pick = pool[Math.floor(Math.random() * pool.length)];
    out[key] = pick;
    // Remember all but one of the options, so each new video gets one it hasn't had lately
    recentVariants[key] = [...recent, pick].slice(-(count - 1));
  }
  return out;
}
