// What to make from a video, chosen on the New video screen and kept on this phone as the default.

export const SHORT_COUNTS = [6, 9, 12] as const;
export type ShortCount = (typeof SHORT_COUNTS)[number];

export const SHORT_LENGTHS = {
  quick: { label: "Quick", range: "20–30s", words: "40 to 65 words", sentences: "2 to 3", spoken: "20 to 30 seconds" },
  standard: { label: "Standard", range: "30–60s", words: "70 to 110 words", sentences: "4 to 6", spoken: "30 to 60 seconds" },
  deep: { label: "Deep dive", range: "60–90s", words: "130 to 180 words", sentences: "6 to 9", spoken: "60 to 90 seconds" },
} as const;
export type ShortLength = keyof typeof SHORT_LENGTHS;

export type MakeSettings = { count: ShortCount; length: ShortLength };
export const DEFAULT_MAKE: MakeSettings = { count: 12, length: "standard" };

export const MAKE_KEY = "rupantar.make";
export const LOOK_KEY = "rupantar.look";
export type Look = { preset: string; type: string };

export function cleanMake(v: unknown): MakeSettings {
  const o = (v ?? {}) as Partial<MakeSettings>;
  return {
    count: SHORT_COUNTS.includes(o.count as ShortCount) ? (o.count as ShortCount) : DEFAULT_MAKE.count,
    length: o.length && o.length in SHORT_LENGTHS ? o.length : DEFAULT_MAKE.length,
  };
}

function read<T>(key: string, fallback: T): T {
  try {
    return { ...fallback, ...JSON.parse(localStorage.getItem(key) ?? "{}") };
  } catch {
    return fallback;
  }
}

export const savedMake = () => cleanMake(read(MAKE_KEY, DEFAULT_MAKE));
export const savedLook = (): Look => read(LOOK_KEY, { preset: "", type: "" });
export function saveDefaults(make: MakeSettings, look: Look) {
  try {
    localStorage.setItem(MAKE_KEY, JSON.stringify(make));
    localStorage.setItem(LOOK_KEY, JSON.stringify(look));
  } catch {}
}

/** Body for the generate request, from this phone's defaults */
export const makeBody = () => JSON.stringify(savedMake());
