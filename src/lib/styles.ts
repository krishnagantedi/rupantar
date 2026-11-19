
// Palettes taken from the creator's reference designs. One per video, used throughout it.
export type Palette = { name: string; bg: string; surface: string; ink: string; soft: string; a1: string; a2: string; a3: string; dark: boolean; hud?: boolean };
export type TypeStyle = "keynote" | "poster" | "editorial" | "script" | "hud";

export const PALETTES: Palette[] = [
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
];

// Type styles that suit each palette
const TYPES: Record<string, TypeStyle[]> = {
  ember: ["keynote", "poster"],
  olive: ["keynote", "editorial"],
  signal: ["poster", "keynote"],
  sunbeam: ["keynote", "poster"],
  slate: ["keynote", "editorial"],
  sage: ["editorial", "script", "keynote"],
  crimson: ["poster", "script"],
  neon: ["poster", "keynote"],
  midnight: ["hud", "keynote"],
  emerald: ["keynote", "script"],
  berry: ["editorial", "script", "keynote"],
};

export const TYPE_STYLES: { id: TypeStyle; label: string }[] = [
  { id: "keynote", label: "Keynote" },
  { id: "poster", label: "Poster" },
  { id: "editorial", label: "Editorial" },
  { id: "script", label: "Script" },
  { id: "hud", label: "HUD" },
];

/**
 * The look for one video: the chosen preset and font style, or a surprise.
 * Different every time when left to chance, consistent within the video.
 */
export function pickStyle(preset?: string | null, type?: string | null) {
  const chosen = PALETTES.find((p) => p.name === preset);
  const palette = chosen ?? PALETTES[Math.floor(Math.random() * PALETTES.length)];
  const fits = TYPES[palette.name] ?? ["keynote"];
  const t = TYPE_STYLES.some((x) => x.id === type) ? (type as TypeStyle) : fits[Math.floor(Math.random() * fits.length)];
  return { palette, type: t };
}
