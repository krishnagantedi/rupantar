/*
 * Formulas: a saved set of edits, applied in one tap to one Short or a whole week of them.
 * A formula makes either a clip (cut from the creator's own video) or an AI video (made from the script).
 * Every step can be switched on or off, and some have options. Rupantar ships a few; creators save their own.
 */

export type CaptionStyle = "styled" | "pop" | "box" | "clean" | "marker";
export type ClipLength = 15 | 30 | 45 | 60 | 0; // 0 = the whole part the Short was written from
export type DubLanguage = "hi" | "te" | "ta" | "en";
export type FormulaVoice = "mine" | "xfemale" | "xmale" | "female" | "male";

export type ClipSteps = {
  framing: "smart" | "track" | "fit";
  trimPauses: boolean;
  punchIn: boolean;
  captions: boolean;
  captionStyle: CaptionStyle;
  /** Styled captions: a font pairing and colour set from the look library ("" = matched per clip) */
  captionFont: string;
  captionPalette: string;
  /** Where styled captions sit: moving around the face, or always at the bottom */
  captionPlace: "smart" | "bottom";
  /** The word being said lights up */
  captionAnimate: boolean;
  /** Two or three font pairings taking turns by sentence, in one colour set */
  captionMix: boolean;
  /** When the video already has captions burned in: add none, or put ours near the top */
  ifCaptioned: "skip" | "top";
  hook: boolean;
  progressBar: boolean;
  evenVolume: boolean;
  pictures: boolean;
  /** Scene builder: motion graphics cut in on the words they show, and brand or icon badges over the face */
  scenes?: boolean;
  dub: boolean;
  dubLanguage: DubLanguage;
  dubVoice: FormulaVoice;
  length: ClipLength;
};

export type AiSteps = {
  voice: FormulaVoice;
  preset: string; // colour set name, "" = matched per video
  type: string; // font pairing, "" = matched per video
  pictures: boolean;
  cameraMotion: boolean;
  transitions: "lively" | "simple";
};

export type Formula =
  | { id: string; name: string; blurb: string; kind: "clip"; steps: ClipSteps; builtIn?: boolean; art: Art }
  | { id: string; name: string; blurb: string; kind: "ai"; steps: AiSteps; builtIn?: boolean; art: Art };

/** Colours for a formula's card, so a library of them is easy to scan */
export type Art = { bg: string; ink: string; accent: string };

export const CAPTION_STYLES: Record<CaptionStyle, { label: string; hint: string }> = {
  styled: { label: "Styled", hint: "Your font pairing: the key word in a second font and colour, the word being said lights up" },
  pop: { label: "Pop", hint: "Big outlined words, the key word in yellow" },
  box: { label: "Box", hint: "White words on a dark rounded box" },
  clean: { label: "Clean", hint: "Small white words with a soft shadow" },
  marker: { label: "Marker", hint: "Dark words on a lime highlight" },
};

export const DUB_LANGUAGES: Record<DubLanguage, string> = {
  hi: "Hindi",
  te: "Telugu",
  ta: "Tamil",
  en: "English",
};

export const VOICE_LABEL: Record<FormulaVoice, string> = {
  mine: "My voice",
  xfemale: "Expressive female",
  xmale: "Expressive male",
  female: "Standard female",
  male: "Standard male",
};

/* What each step does, shown in the editor. "ai" steps use paid AI and count toward daily limits. */
export const CLIP_STEP_INFO = {
  framing: { label: "Reframe to vertical", hint: "How the wide video fits a vertical frame", cost: "free" },
  trimPauses: { label: "Cut pauses", hint: "Removes silences longer than half a second", cost: "free" },
  punchIn: { label: "Punch-in zooms", hint: "Alternates a slight zoom at each cut, so jumps feel deliberate", cost: "free" },
  captions: { label: "Captions", hint: "Timed to the speech, in the style you pick", cost: "free" },
  hook: { label: "Hook headline", hint: "The Short's hook on screen for the first 3 seconds", cost: "free" },
  progressBar: { label: "Progress bar", hint: "A thin bar along the top that fills as it plays", cost: "free" },
  evenVolume: { label: "Even out volume", hint: "Lifts quiet speech so every clip sounds as loud", cost: "free" },
  pictures: { label: "AI pictures", hint: "Two pictures that match what's said, popped in at the right moments", cost: "ai" },
  scenes: { label: "Scene graphics", hint: "Motion graphics cut in on what you're saying (numbers, lists, A to B), plus app logos when you name them", cost: "ai" },
  dub: { label: "Dub in another language", hint: "Translates and reads it in an AI voice; captions follow", cost: "ai" },
} as const;

export const AI_STEP_INFO = {
  voice: { label: "Voice", hint: "Who reads the script", cost: "ai" },
  look: { label: "Look", hint: "Fonts and colours for every scene", cost: "free" },
  pictures: { label: "AI pictures", hint: "Up to three scenes drawn to match the topic", cost: "ai" },
  cameraMotion: { label: "Camera motion", hint: "A slow zoom or drift; off keeps every frame still", cost: "free" },
  transitions: { label: "Scene changes", hint: "Lively slides and zooms, or simple fades", cost: "free" },
} as const;

const CLIP_BASE: ClipSteps = {
  framing: "smart",
  trimPauses: true,
  punchIn: true,
  captions: true,
  captionStyle: "styled",
  captionFont: "",
  captionPalette: "",
  captionPlace: "smart",
  captionAnimate: true,
  ifCaptioned: "skip",
  captionMix: false,
  hook: true,
  progressBar: true,
  evenVolume: true,
  pictures: false,
  dub: false,
  dubLanguage: "hi",
  dubVoice: "female",
  length: 0,
};

const AI_BASE: AiSteps = { voice: "female", preset: "", type: "", pictures: true, cameraMotion: true, transitions: "lively" };

export const BUILT_IN: Formula[] = [
  {
    id: "talking-head",
    name: "Talking head",
    blurb: "Everything a face-to-camera Short needs: tight framing, no dead air, bold captions.",
    kind: "clip",
    builtIn: true,
    steps: { ...CLIP_BASE, framing: "track" },
    art: { bg: "#1d2a14", ink: "#f5f5f7", accent: "#c8f560" },
  },
  {
    id: "podcast",
    name: "Podcast cut",
    blurb: "For wide shots with two or more people: the whole frame, a headline above, captions below.",
    kind: "clip",
    builtIn: true,
    steps: { ...CLIP_BASE, framing: "fit", punchIn: false, captionPlace: "bottom" },
    art: { bg: "#241a33", ink: "#f5f5f7", accent: "#9b8cff" },
  },
  {
    id: "captions-only",
    name: "Just captions",
    blurb: "Your clip as it is, with clean captions. Nothing else changes.",
    kind: "clip",
    builtIn: true,
    steps: { ...CLIP_BASE, framing: "fit", trimPauses: false, punchIn: false, captionStyle: "clean", hook: false, progressBar: false, evenVolume: false },
    art: { bg: "#1b1b22", ink: "#f5f5f7", accent: "#f5f5f7" },
  },
  {
    id: "with-pictures",
    name: "Story with pictures",
    blurb: "Talking head plus two AI pictures that show what you're describing.",
    kind: "clip",
    builtIn: true,
    steps: { ...CLIP_BASE, pictures: true },
    art: { bg: "#33200f", ink: "#f5f5f7", accent: "#ffc857" },
  },
  {
    id: "scene-builder",
    name: "Explained on screen",
    blurb: "Talking head with motion graphics that cut in on what you say: counters, lists, flows and app logos.",
    kind: "clip",
    builtIn: true,
    steps: { ...CLIP_BASE, framing: "track", scenes: true },
    art: { bg: "#101418", ink: "#f5f5f7", accent: "#ff4d4d" },
  },
  {
    id: "dub",
    name: "Dub it",
    blurb: "Your clip in Hindi, Telugu, Tamil or English: translated, read by an AI voice, captioned to match.",
    kind: "clip",
    builtIn: true,
    steps: { ...CLIP_BASE, dub: true, trimPauses: false, punchIn: false, evenVolume: false },
    art: { bg: "#0f2a2a", ink: "#f5f5f7", accent: "#5fe0c8" },
  },
  {
    id: "explainer",
    name: "Explainer",
    blurb: "An AI video from your script: expressive voice, animated scenes and topic pictures.",
    kind: "ai",
    builtIn: true,
    steps: { ...AI_BASE },
    art: { bg: "#331616", ink: "#f5f5f7", accent: "#ff9f6b" },
  },
  {
    id: "calm-explainer",
    name: "Calm explainer",
    blurb: "A steadier AI video: standard voice, still frames, simple fades, no pictures.",
    kind: "ai",
    builtIn: true,
    steps: { ...AI_BASE, voice: "female", pictures: false, cameraMotion: false, transitions: "simple" },
    art: { bg: "#14212e", ink: "#f5f5f7", accent: "#7cc4ff" },
  },
];

/** A one-line summary of what's switched on, for cards and the confirm bar */
export function summary(f: Formula): string[] {
  if (f.kind === "ai") {
    const s = f.steps;
    return [VOICE_LABEL[s.voice], s.pictures ? "AI pictures" : "", s.cameraMotion ? "Camera motion" : "Still frames", s.transitions === "lively" ? "Lively scenes" : "Simple fades"].filter(Boolean);
  }
  const s = f.steps;
  return [
    s.framing === "track" ? "Tracks face" : s.framing === "smart" ? "Follows speaker" : "Full frame",
    s.trimPauses ? "Cuts pauses" : "",
    s.punchIn ? "Punch-ins" : "",
    s.captions ? `${CAPTION_STYLES[s.captionStyle].label} captions` : "",
    s.hook ? "Hook" : "",
    s.progressBar ? "Progress bar" : "",
    s.evenVolume ? "Even volume" : "",
    s.pictures ? "AI pictures" : "",
    s.dub ? `Dubbed in ${DUB_LANGUAGES[s.dubLanguage]}` : "",
  ].filter(Boolean);
}

/** Whether a formula uses paid AI (voices, pictures): shown so creators know what counts toward limits */
export function usesAi(f: Formula) {
  return f.kind === "ai" || f.steps.pictures || f.steps.dub;
}

/** Cleans a formula from storage or a request, filling anything missing from the defaults */
export function cleanFormula(v: unknown): Formula | null {
  const o = (v ?? {}) as Record<string, unknown>;
  const name = typeof o.name === "string" ? o.name.trim().slice(0, 40) : "";
  if (!name) return null;
  const blurb = typeof o.blurb === "string" ? o.blurb.trim().slice(0, 140) : "";
  const id = typeof o.id === "string" ? o.id.slice(0, 64) : "";
  const art = { ...BUILT_IN[0].art, ...((o.art as Art) ?? {}) };
  const steps = (o.steps ?? {}) as Record<string, unknown>;
  const pick = <T extends object>(base: T): T => {
    const out = { ...base } as Record<string, unknown>;
    for (const k of Object.keys(base)) if (k in steps && typeof steps[k] === typeof (base as Record<string, unknown>)[k]) out[k] = steps[k];
    return out as T;
  };
  if (o.kind === "ai") {
    const s = pick(AI_BASE);
    if (!(s.voice in VOICE_LABEL)) s.voice = AI_BASE.voice;
    if (s.transitions !== "simple") s.transitions = "lively";
    return { id, name, blurb, kind: "ai", steps: s, art };
  }
  const s = pick(CLIP_BASE);
  if (!(s.captionStyle in CAPTION_STYLES)) s.captionStyle = "pop";
  if (s.framing !== "fit" && s.framing !== "track") s.framing = "smart";
  if (s.captionPlace !== "bottom") s.captionPlace = "smart";
  if (s.ifCaptioned !== "top") s.ifCaptioned = "skip";
  if (!(s.dubLanguage in DUB_LANGUAGES)) s.dubLanguage = "hi";
  if (!(s.dubVoice in VOICE_LABEL)) s.dubVoice = "female";
  if (![15, 30, 45, 60, 0].includes(s.length)) s.length = 0;
  return { id, name, blurb, kind: "clip", steps: s, art };
}

export const ART_CHOICES: Art[] = BUILT_IN.map((f) => f.art);
