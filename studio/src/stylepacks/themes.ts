// The three saved looks. Measured from projects/claude-vs-editors/style; notes in styles/<pack>/STYLE.md.
import type { FontName } from "../types";

export type PackName = "sage-editorial" | "midnight-violet" | "paper-yellow";

export type Tone = {
  bg: string;
  ink: string;
  muted: string;
  /** Large type, fills, strokes and the wipe panel. */
  accent: string;
  /** Accent for SMALL text: darker or lighter than `accent` where that would be hard to read. */
  accentText: string;
  accent2: string;
  /** Text on top of an accent fill. */
  onAccent: string;
  surface: string;
  border: string;
  shadow: string;
  pattern: string;
  glow: string;
};

export type Theme = {
  headingFont: FontName;
  bodyFont: FontName;
  captionFont: FontName;
  headingWeight: number;
  headingSize: number;
  headingTracking: number;
  captionWeight: number;
  captionSize: number;
  radius: number;
  kicker: "pill" | "outline" | "dark";
  pattern: "dots" | "grid";
  main: Tone;
  /** Optional contrast tone for one or two scenes (the hook, a "problem" beat). */
  alt?: Tone;
};

export const THEMES: Record<PackName, Theme> = {
  "sage-editorial": {
    headingFont: "Gloock",
    bodyFont: "Inter",
    captionFont: "Roboto",
    headingWeight: 700,
    headingSize: 104,
    headingTracking: -0.01,
    captionWeight: 700,
    captionSize: 76,
    radius: 24,
    kicker: "pill",
    pattern: "dots",
    main: {
      bg: "#EEF3E3",
      ink: "#1F2E19",
      muted: "#5F6E55",
      accent: "#5B7F2B",
      accentText: "#4C6C22",
      accent2: "#AD882D",
      onAccent: "#FFFFFF",
      surface: "#FAFCF4",
      border: "rgba(31,46,25,0.10)",
      shadow: "0 20px 48px rgba(31,46,25,0.16)",
      pattern: "rgba(31,46,25,0.14)",
      glow: "rgba(91,127,43,0.12)",
    },
    alt: {
      bg: "#0E0F12",
      ink: "#F5F2EC",
      muted: "#A2A2A8",
      accent: "#F77013",
      accentText: "#FF8A3D",
      accent2: "#E8A93A",
      onAccent: "#150A02",
      surface: "#181C21",
      border: "rgba(247,112,19,0.28)",
      shadow: "0 20px 48px rgba(0,0,0,0.45)",
      pattern: "rgba(255,255,255,0.07)",
      glow: "rgba(247,112,19,0.14)",
    },
  },
  "midnight-violet": {
    headingFont: "SpaceGrotesk",
    bodyFont: "SpaceGrotesk",
    captionFont: "SpaceGrotesk",
    headingWeight: 700,
    headingSize: 98,
    headingTracking: -0.02,
    captionWeight: 700,
    captionSize: 74,
    radius: 24,
    kicker: "outline",
    pattern: "dots",
    main: {
      bg: "#0F0E29",
      ink: "#F0EFFD",
      muted: "#A3A0C8",
      accent: "#7C6AFD",
      accentText: "#A99CFF",
      accent2: "#35D3A0",
      onAccent: "#FFFFFF",
      surface: "#1D1946",
      border: "rgba(124,106,253,0.30)",
      shadow: "0 20px 48px rgba(0,0,0,0.38)",
      pattern: "rgba(164,150,255,0.17)",
      glow: "rgba(124,106,253,0.18)",
    },
  },
  "paper-yellow": {
    headingFont: "InterTight",
    bodyFont: "InterTight",
    captionFont: "InterTight",
    headingWeight: 900,
    headingSize: 112,
    headingTracking: -0.03,
    captionWeight: 800,
    captionSize: 78,
    radius: 22,
    kicker: "dark",
    pattern: "grid",
    main: {
      bg: "#F2F3EE",
      ink: "#1A1A19",
      muted: "#66665F",
      accent: "#F5C502",
      accentText: "#8A6D00",
      accent2: "#D6404E",
      onAccent: "#1A1A19",
      surface: "#FFFFFF",
      border: "rgba(26,26,25,0.07)",
      shadow: "0 22px 46px rgba(26,26,25,0.17)",
      pattern: "rgba(26,26,25,0.055)",
      glow: "rgba(245,197,2,0.13)",
    },
    alt: {
      bg: "#0E1014",
      ink: "#F4F4FA",
      muted: "#9C9CB2",
      accent: "#01D3C4",
      accentText: "#35E4D6",
      accent2: "#C768F0",
      onAccent: "#04201E",
      surface: "#191D2A",
      border: "rgba(124,90,220,0.30)",
      shadow: "0 22px 46px rgba(0,0,0,0.45)",
      pattern: "rgba(255,255,255,0.045)",
      glow: "rgba(110,55,200,0.26)",
    },
  },
};

export const themeOf = (name?: string): Theme | undefined => {
  if (!name) return undefined;
  const theme = THEMES[name as PackName];
  if (!theme) throw new Error(`Unknown style pack "${name}". Known: ${Object.keys(THEMES).join(", ")}`);
  return theme;
};
