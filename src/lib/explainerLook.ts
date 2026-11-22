/** Moods for explainer videos: the world's light, its accent, and the caption's selection colour */
export type Mood = { name: string; label: string; bg: string; accent: string; select: string; light: string };

export const MOODS: Mood[] = [
  { name: "amber", label: "Amber night", bg: "#0F1114", accent: "#E9A23B", select: "#3D7BFF", light: "dark charcoal-navy surroundings lit by warm amber accent lights and thin glowing amber light trails" },
  { name: "cyan", label: "Blue lab", bg: "#0B1220", accent: "#38C6F4", select: "#FF5A8A", light: "deep midnight-blue surroundings lit by cool cyan accent lights and fine glowing cyan lines" },
  { name: "ember", label: "Ember", bg: "#140E0C", accent: "#FF6A3D", select: "#3D7BFF", light: "dark warm-brown surroundings lit by glowing orange-red ember light and soft haze" },
  { name: "mint", label: "Mint studio", bg: "#0D1412", accent: "#3DDC97", select: "#7A6CFF", light: "dark green-black studio surroundings lit by soft mint-green accent lights and subtle reflections" },
];
