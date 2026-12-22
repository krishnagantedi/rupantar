// Every font the looks use, served from this site (public/studio/fonts, all SIL Open Font License).
import type { FontName } from "./types";

type File = { file: string; weight: string; style?: "italic" };
const one = (file: string, weight = "400", style?: "italic"): File[] => [{ file, weight, style }];
const FONTS: Record<FontName, File[]> = {
  ArchivoBlack: one("archivo-black"),
  Archivo: one("archivo", "100 900"),
  Anton: one("anton"),
  "Anton-Regular": one("anton"),
  BebasNeue: one("bebas-neue"),
  "BebasNeue-Regular": one("bebas-neue"),
  Caveat: one("caveat", "400 700"),
  Gloock: one("gloock"),
  Inter: one("inter", "100 900"),
  InterTight: one("inter-tight", "100 900"),
  InstrumentSerif: one("instrument-serif-italic", "400", "italic"),
  Italianno: one("italianno"),
  Montserrat: one("montserrat", "100 900"),
  Orbitron: one("orbitron", "400 900"),
  Oswald: one("oswald", "200 700"),
  Outfit: one("outfit", "100 900"),
  PixelifySans: one("pixelify-sans", "400 700"),
  PlayfairDisplay: one("playfair-display-italic", "400 900", "italic"),
  Poppins: [{ file: "poppins-500", weight: "500" }, { file: "poppins-700", weight: "700" }, { file: "poppins-900", weight: "900" }],
  Roboto: one("roboto", "100 900"),
  Rubik: one("rubik", "300 900"),
  ShareTechMono: one("share-tech-mono"),
  SpaceGrotesk: one("space-grotesk", "300 700"),
  SpaceMono: [{ file: "space-mono-400", weight: "400" }, { file: "space-mono-700", weight: "700" }],
  "SpaceMono-Bold": one("space-mono-700", "700"),
};
const NO_EXT = new Set(["orbitron", "share-tech-mono"]);
const LATIN = "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD";
const EXT = "U+0100-02BA,U+02BD-02C5,U+1E00-1E9F,U+1EF2-1EFF,U+20A0-20AB,U+20AD-20C0,U+2C60-2C7F,U+A720-A7FF";
const base = () => (window as unknown as { __STUDIO_FONTS?: string }).__STUDIO_FONTS ?? "/studio/fonts/";

let ext = false;
const add = (family: string, file: string, weight: string, style: string, range: string) =>
  document.fonts.add(new FontFace(family, `url("${base()}${file}.woff2") format("woff2")`, { weight, style, unicodeRange: range }));

/** The rupee sign, accents and Indian scripts live in extra files: loaded only when the video's words need them. */
export const needScripts = (text: string) => {
  ext = /[\u0100-\u02ff\u1e00-\u1eff\u20a0-\u20ab\u20ad-\u20c0]/.test(text);
  if (/[\u0c00-\u0c7f]/.test(text)) add("Studio Indic", "telugu-700", "100 900", "normal", "U+0951-0952,U+0964-0965,U+0C00-0C7F,U+200C-200D,U+25CC");
  if (/[\u0900-\u097f]/.test(text)) add("Studio Indic", "devanagari-700", "100 900", "normal", "U+0900-097F,U+1CD0-1CF9,U+200C-200D,U+20A8,U+20B9,U+20F0,U+25CC,U+A830-A839,U+A8E0-A8FF");
  if (/[\u0b80-\u0bff]/.test(text)) add("Studio Indic", "tamil-700", "100 900", "normal", "U+0964-0965,U+0B82-0BFA,U+200C-200D,U+20B9,U+25CC");
};

const seen = new Set<FontName>();
/** The CSS name of a font; the first ask for it also starts loading it. */
export const fontFamily = (name: FontName = "Montserrat"): string => {
  if (!seen.has(name)) {
    seen.add(name);
    for (const f of FONTS[name] ?? FONTS.Montserrat) {
      add(`S ${name}`, f.file, f.weight, f.style ?? "normal", LATIN);
      if (ext && !NO_EXT.has(f.file)) add(`S ${name}`, `${f.file}-ext`, f.weight, f.style ?? "normal", EXT);
    }
  }
  return `"S ${name}", "Studio Indic", sans-serif`;
};
