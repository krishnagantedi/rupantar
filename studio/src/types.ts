// Shape of projects/<name>/work/edit.json AFTER tools/render.py has resolved it:
// file paths are rewritten to names inside the public folder, and words/face JSON files are inlined.
// All times are in SECONDS on the OUTPUT timeline unless stated otherwise.

import type { PackData } from "./stylepacks/PackScene";
import type { PackName } from "./stylepacks/themes";
import type { Moment } from "./talk/Moments";
import type { CutType, TalkName } from "./talk/styles";

export type Format = "9:16" | "16:9";

export type Segment = {
  /** Video or image file. Omit for a plain colour background. */
  src?: string;
  type?: "video" | "image";
  /** In/out points in the SOURCE file (seconds). */
  in?: number;
  out?: number;
  /** Used for images and colour backgrounds, which have no in/out. */
  duration?: number;
  speed?: number;
  volume?: number;
  color?: string;
  /** Name of a code-drawn scene from src/scenes (use with "duration", without "src"). */
  scene?: string;
  /** Talk style for this segment only, so one video can mix styles. Falls back to theme.talk. */
  talk?: TalkName;
  /** Style pack for this segment only; falls back to theme.pack. */
  pack?: PackName;
  /** Caption centre for this segment only, 0..1. */
  captionY?: number;
  /** Content of a style-pack scene ("scene": "pack"); see src/stylepacks/PackScene.tsx. */
  data?: PackData;
  /** Talk styles: draw the style's backdrop; "src" is then a transparent person cut-out (or omitted). */
  backdrop?: boolean;
  /** Talk styles: place the person on the backdrop. scale is uniform; x and y shift by frame fractions. */
  person?: { scale?: number; x?: number; y?: number };
  /** Talk styles: effect on the cut INTO this segment (default comes from the style). */
  cut?: CutType;
  fit?: "cover" | "contain";
  /** Source pixel size; filled in by render.py. */
  srcWidth?: number;
  srcHeight?: number;
  /** False for silent clips; filled in by render.py. */
  hasAudio?: boolean;
  /** 0..1 crop position. Defaults to centring on the tracked face. */
  focus?: { x: number; y: number };
  /** Transition INTO this segment. Does not change the timeline length. */
  transition?: { type: "fade" | "slide" | "wipe"; duration?: number };
};

export type Zoom = {
  start: number;
  end: number;
  scale: number;
  /** Zoom centre as a fraction of the frame. Defaults to the face. */
  x?: number;
  y?: number;
  /** "cut" jumps in, "smooth" eases in and out. */
  ease?: "cut" | "smooth";
};

/** line_end comes from align-script: the user's own script line stops after this word. */
export type Word = { text: string; start: number; end: number; highlight?: boolean; line_end?: boolean };

export type CaptionStyle = {
  /** "phrase" = the style-pack look: short page fades in, one keyword in the accent colour. */
  /** "stack" = talk styles: small lead line, big keyword, small tail. */
  mode?: "highlight" | "reveal" | "single" | "phrase" | "stack";
  font?: FontName;
  fontSize?: number;
  color?: string;
  activeColor?: string;
  highlightColor?: string;
  strokeColor?: string;
  maxWords?: number;
  maxChars?: number;
  uppercase?: boolean;
  /** Preferred vertical centre, 0..1. Moved automatically if it would cover the face. */
  y?: number;
};

export type Captions = {
  words: Word[];
  style?: CaptionStyle;
  /** Words (case-insensitive, punctuation ignored) to colour with highlightColor. */
  highlight?: string[];
  /** Time ranges with captions hidden, e.g. while a title is on screen. */
  hide?: { start: number; end: number }[];
};

export type Timed = { start: number; end: number };
export type Positioned = Timed & { y?: number };

export type Title = Positioned & { text: string; subtitle?: string; color?: string };
export type Highlight = Positioned & { text: string; color?: string; textColor?: string };
export type LowerThird = Positioned & { name: string; role?: string; color?: string };
export type Card = Positioned & { title: string; body?: string; badge?: string; color?: string };
export type Screenshot = Positioned & {
  src: string;
  /** Width as a fraction of the frame. */
  width?: number;
  /** Height / width of the image; filled in by render.py. */
  aspect?: number;
  x?: number;
  rotate?: number;
  frame?: boolean;
};
export type Split = Timed & {
  media: { src: string; type?: "video" | "image"; in?: number; fit?: "cover" | "contain" };
  /** Where the speaker goes. 9:16 splits top/bottom, 16:9 splits left/right. */
  speaker?: "first" | "second";
};
export type BehindText = Timed & {
  text: string;
  /** Transparent person video made by tools/cutout.py for the same time range. */
  cutout: string;
  cutoutIn?: number;
  y?: number;
  color?: string;
};

/** `at` = where the file starts (may be negative). edit.json may give `hit` instead; render.py converts it. */
export type Sfx = { at: number; src: string; volume?: number };

export type Music = {
  src: string;
  /** Gain while the voice is speaking (dB, relative to a -14 LUFS track). */
  volumeDb?: number;
  /** Gain in pauses (dB). */
  gapDb?: number;
  startAt?: number;
  fadeIn?: number;
  fadeOut?: number;
  /** Seconds where the music drops to nothing (a deliberate silence), with 0.12 s fades either side. */
  silence?: { start: number; end: number }[];
};

export type Grade = {
  brightness?: number;
  contrast?: number;
  saturation?: number;
  /** -1 (cool) .. 1 (warm) */
  warmth?: number;
  vignette?: number;
};

export type FaceData = {
  /** Source file the boxes belong to (same string as Segment.src). */
  source: string;
  width: number;
  height: number;
  /** box = [x, y, w, h] as fractions of the source frame, or null when no face. */
  samples: { t: number; box: [number, number, number, number] | null }[];
};

export type FontName =
  | "Montserrat"
  | "Poppins"
  | "Inter"
  | "Anton"
  | "BebasNeue"
  | "Gloock"
  | "Roboto"
  | "SpaceGrotesk"
  | "InterTight"
  | "InstrumentSerif"
  | "Italianno"
  | "Outfit"
  | "PlayfairDisplay"
  | "PixelifySans"
  | "ArchivoBlack"
  | "SpaceMono"
  | "Rubik"
  | "Orbitron"
  | "ShareTechMono"
  | "Oswald"
  | "Archivo"
  | "Caveat"
  | "Anton-Regular"
  | "BebasNeue-Regular"
  | "SpaceMono-Bold";

export type EditProps = {
  format: Format;
  fps: number;
  /**
   * "all" = finished video. For DaVinci Resolve: "graphics" = transparent overlay layer,
   * "audio-extras" = music and sound effects only.
   */
  layer?: "all" | "graphics" | "audio-extras";
  /** Draw safe zones and the face box (QA stills only). */
  debug?: boolean;
  /** pack = a saved look from src/stylepacks/themes.ts. */
  theme?: {
    font?: FontName;
    accent?: string;
    pack?: PackName;
    /** "minimal" = quiet highlight pills (small, dark, accent bar) for personal-brand edits. */
    look?: "minimal";
    talk?: TalkName;
  };
  /** Timed graphics of the talk styles; see src/talk/Moments.tsx. */
  moments?: Moment[];
  /** Small box shown for the first seconds, e.g. "Not financial advice". */
  notice?: string;
  segments: Segment[];
  zooms?: Zoom[];
  captions?: Captions;
  titles?: Title[];
  highlights?: Highlight[];
  lowerThirds?: LowerThird[];
  cards?: Card[];
  screenshots?: Screenshot[];
  splits?: Split[];
  behindText?: BehindText[];
  sfx?: Sfx[];
  music?: Music;
  grade?: Grade;
  faces?: FaceData[];
};
