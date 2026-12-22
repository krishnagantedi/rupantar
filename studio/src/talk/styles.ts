// Seven talking-head looks measured from projects/claude-vs-editors/style/1.mp4 .. 7.mp4.
// Sizes are for 1080x1920. Notes per style: ~/.claude/skills/reference-styles/references/<name>.md
import type { FontName } from "../types";

export type TalkName =
  | "studio-lime"
  | "spotlight-navy"
  | "spotlight-noir"
  | "paper-sun"
  | "warm-gold"
  | "promo-red"
  | "street-pop";

export type Role = "lead" | "hero" | "tail" | "script";
export type Face = { font: FontName; weight: number; size: number; italic?: boolean; tracking?: number; lower?: boolean; upper?: boolean };
export type Colors = { lead: string; hero: string; tail: string; script: string; shadow: string };
export type CutType = "whip" | "blur" | "zoom" | "pixel" | "flash" | "none";

export type TalkStyle = {
  faces: Record<Role, Face>;
  /** Text colours over real footage, and over the style's own backdrop. */
  onFootage: Colors;
  onBackdrop: Colors;
  /** Street look: hero lines cycle through these colours. */
  heroPalette?: string[];
  /** Colour a hero word's closing full stop with the accent. */
  heroDot?: boolean;
  /** true = every caption page gets a big word; false = only the words you mark. */
  autoHero: boolean;
  reveal: "blur" | "fill" | "pop" | "rise";
  /** Caption centre, 0..1. */
  y: number;
  accent: string;
  onAccent: string;
  card: { bg: string; ink: string; muted: string; border: string; radius: number };
  backdrop: { background: string; spot?: boolean; floor?: string; pattern?: string };
  /** Font of chips, rows and labels. */
  ui?: FontName;
  /** Darkening over footage so text reads. */
  shade: string;
  cut: CutType;
};

const f = (font: FontName, weight: number, size: number, more: Partial<Face> = {}): Face => ({ font, weight, size, ...more });
const colors = (lead: string, hero: string, tail = lead, script = hero, shadow = "none"): Colors => ({ lead, hero, tail, script, shadow });
const DROP = "0 4px 22px rgba(0,0,0,0.55)";

export const TALK: Record<TalkName, TalkStyle> = {
  "studio-lime": {
    faces: {
      lead: f("InstrumentSerif", 400, 56, { italic: true }),
      hero: f("InterTight", 900, 224, { tracking: -0.05 }),
      tail: f("InstrumentSerif", 400, 56, { italic: true }),
      script: f("InstrumentSerif", 400, 96, { italic: true }),
    },
    onFootage: colors("#FFFFFF", "#FFFFFF", "#FFFFFF", "#C8FF1A", DROP),
    onBackdrop: colors("#141416", "#0B0B0C"),
    autoHero: true,
    reveal: "blur",
    y: 0.72,
    accent: "#C8FF1A",
    onAccent: "#101204",
    card: { bg: "#FFFFFF", ink: "#121214", muted: "#6E6872", border: "rgba(20,16,24,0.08)", radius: 28 },
    backdrop: { background: "radial-gradient(ellipse 85% 60% at 50% 42%, #F4EFF5 0%, #EDE6EE 55%, #DDD4DF 100%)", floor: "rgba(60,40,70,0.16)" },
    shade: "linear-gradient(180deg, transparent 52%, rgba(0,0,0,0.45) 100%)",
    cut: "whip",
  },
  "spotlight-navy": {
    faces: {
      lead: f("InterTight", 500, 62, { tracking: -0.02 }),
      hero: f("InterTight", 800, 172, { tracking: -0.04 }),
      tail: f("InterTight", 500, 54),
      script: f("Italianno", 400, 124),
    },
    onFootage: colors("#FFFFFF", "#FFFFFF", "#FFFFFF", "#CFFF4A", DROP),
    onBackdrop: colors("#FFFFFF", "#FFFFFF", "#DDE8FF", "#CFFF4A"),
    autoHero: true,
    reveal: "blur",
    y: 0.7,
    accent: "#3C8CFF",
    onAccent: "#FFFFFF",
    card: { bg: "rgba(70,140,255,0.20)", ink: "#FFFFFF", muted: "#B9CBEA", border: "rgba(150,200,255,0.45)", radius: 56 },
    backdrop: { background: "radial-gradient(ellipse 75% 55% at 50% 34%, #123A72 0%, #0A2247 50%, #061327 100%)", floor: "rgba(0,0,0,0.5)" },
    shade: "linear-gradient(180deg, transparent 50%, rgba(3,12,30,0.65) 100%)",
    cut: "pixel",
  },
  "spotlight-noir": {
    faces: {
      lead: f("InterTight", 500, 62, { tracking: -0.02 }),
      hero: f("InterTight", 800, 196, { tracking: -0.05 }),
      tail: f("InterTight", 500, 54),
      script: f("Italianno", 400, 128),
    },
    onFootage: colors("#FFFFFF", "#FFFFFF", "#FFFFFF", "#E6FF3C", DROP),
    onBackdrop: colors("#FFFFFF", "#F7F8F2", "#FFFFFF", "#E6FF3C"),
    heroDot: true,
    autoHero: true,
    reveal: "blur",
    y: 0.7,
    accent: "#E6FF3C",
    onAccent: "#111300",
    card: { bg: "rgba(255,255,255,0.07)", ink: "#FFFFFF", muted: "#A9ABA4", border: "rgba(255,255,255,0.18)", radius: 56 },
    backdrop: { background: "#050605", spot: true },
    shade: "linear-gradient(180deg, transparent 48%, rgba(0,0,0,0.75) 100%)",
    cut: "blur",
  },
  "paper-sun": {
    faces: {
      lead: f("InterTight", 600, 60, { tracking: -0.03 }),
      hero: f("InterTight", 800, 136, { tracking: -0.045 }),
      tail: f("InterTight", 600, 60, { tracking: -0.03 }),
      script: f("InstrumentSerif", 400, 112, { italic: true }),
    },
    onFootage: colors("#FFFFFF", "#FFFF3D", "#FFFFFF", "#FFFF3D", DROP),
    onBackdrop: colors("#17170F", "#101010", "#17170F", "#D8121B"),
    autoHero: false,
    reveal: "fill",
    y: 0.68,
    accent: "#F8F818",
    onAccent: "#151500",
    card: { bg: "#FBFCF7", ink: "#141414", muted: "#9A9C94", border: "rgba(20,20,20,0.55)", radius: 26 },
    backdrop: { background: "#F0F2EA" },
    shade: "linear-gradient(180deg, rgba(0,0,0,0.35) 0%, transparent 28%, transparent 55%, rgba(0,0,0,0.5) 100%)",
    cut: "blur",
  },
  "warm-gold": {
    ui: "Montserrat",
    faces: {
      lead: f("Montserrat", 700, 50),
      hero: f("Anton", 400, 250, { upper: true }),
      tail: f("Montserrat", 700, 56),
      script: f("PlayfairDisplay", 800, 124, { italic: true }),
    },
    onFootage: colors("#FFD60A", "#FFD60A", "#FFFFFF", "#FFE516", "0 0 26px rgba(255,214,10,0.55), 0 4px 14px rgba(0,0,0,0.6)"),
    onBackdrop: colors("#B01124", "#B01124", "#8E1222", "#B01124"),
    autoHero: true,
    reveal: "rise",
    y: 0.7,
    accent: "#FFD60A",
    onAccent: "#2A1800",
    card: { bg: "#FFFFFF", ink: "#2A1620", muted: "#8C6D78", border: "rgba(176,17,36,0.16)", radius: 30 },
    backdrop: { background: "linear-gradient(180deg, #FFFFFF 0%, #FFF3C4 42%, #FFE38A 62%, #FFFFFF 100%)" },
    shade: "linear-gradient(180deg, transparent 55%, rgba(0,0,0,0.8) 100%)",
    cut: "pixel",
  },
  "promo-red": {
    ui: "Montserrat",
    faces: {
      lead: f("Montserrat", 700, 52, { upper: true }),
      hero: f("Anton", 400, 250, { upper: true }),
      tail: f("Montserrat", 500, 56),
      script: f("InstrumentSerif", 400, 112, { italic: true }),
    },
    onFootage: colors("#FFFFFF", "#FFFFFF", "#FFFFFF", "#FF3B47", DROP),
    onBackdrop: colors("#C70F20", "#DA1426", "#B30E1D", "#4338CA"),
    autoHero: true,
    reveal: "rise",
    y: 0.7,
    accent: "#E31328",
    onAccent: "#FFFFFF",
    card: { bg: "#FFFFFF", ink: "#1B1216", muted: "#8A7B80", border: "rgba(227,19,40,0.14)", radius: 24 },
    backdrop: { background: "#FCFCFD", pattern: "radial-gradient(circle, rgba(227,19,40,0.16) 3px, transparent 3.5px)" },
    shade: "linear-gradient(180deg, transparent 52%, rgba(0,0,0,0.6) 100%)",
    cut: "flash",
  },
  "street-pop": {
    ui: "Outfit",
    faces: {
      lead: f("Outfit", 500, 76, { tracking: -0.02 }),
      hero: f("Outfit", 800, 180, { tracking: -0.055, lower: true }),
      tail: f("Outfit", 700, 80, { tracking: -0.03 }),
      script: f("Outfit", 300, 66),
    },
    onFootage: colors("#FFFFFF", "#FFFFFF", "#FFFFFF", "#FFFFFF", "0 4px 18px rgba(0,0,0,0.5)"),
    onBackdrop: colors("#FFFFFF", "#FFFFFF"),
    heroPalette: ["#F5120B", "#12C4FF", "#FF7A0A"],
    autoHero: false,
    reveal: "pop",
    y: 0.64,
    accent: "#12C4FF",
    onAccent: "#001521",
    card: { bg: "#FFFFFF", ink: "#101418", muted: "#6B7280", border: "rgba(0,0,0,0.08)", radius: 28 },
    backdrop: { background: "linear-gradient(180deg, #17324A 0%, #0A141F 100%)" },
    shade: "linear-gradient(180deg, transparent 70%, rgba(0,0,0,0.25) 100%)",
    cut: "zoom",
  },
};

export const talkOf = (name?: string): TalkStyle | undefined => {
  if (!name) return undefined;
  const style = TALK[name as TalkName];
  if (!style) throw new Error(`Unknown talk style "${name}". Known: ${Object.keys(TALK).join(", ")}`);
  return style;
};

export const talkFonts = (style: TalkStyle): FontName[] => [...Object.values(style.faces).map((face) => face.font), style.ui ?? "InterTight"];
