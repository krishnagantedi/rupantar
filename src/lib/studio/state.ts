/* A Studio Short as it is kept in its project (generations.output.studio); shared by the screen and the server. */
export type StudioKit = { titles: { text: string; score: number; issues: string[] }[]; covers: string[]; description: string; hashtags: string[]; tags: string[]; pinned: string; instagram: string; x: string };
export type StudioState = {
  topic: string;
  script: string;
  lens: string;
  hooks: { text: string; score: number }[];
  textHooks: string[];
  notes: string;
  sources: { title: string; url: string }[];
  /** Written by the AI without web pages behind it: the facts still need checking */
  unchecked?: boolean;
  look: string;
  voice: string;
  music: string;
  sfx: boolean;
  end: boolean;
  /** The video last built: its plan is kept under this name, ready for the phone */
  videoId?: string;
  builtScript?: string;
  /** What that video was built with, to know when something was changed since */
  built?: { look: string; voice: string; music: string; sfx: boolean; end: boolean };
  durationMs?: number;
  check?: { ok: boolean; notes: string[]; lufs: number; over: number | null };
  credit?: string;
  musicTitle?: string;
  note?: string;
  kit?: StudioKit;
  /** Which kit title goes on the video */
  title?: string;
};
export const EMPTY_STUDIO: StudioState = { topic: "", script: "", lens: "", hooks: [], textHooks: [], notes: "", sources: [], look: "mythkit", voice: "channel", music: "suspense", sfx: true, end: true };
export const STUDIO_MOODS = [
  { id: "suspense", label: "Suspense" }, { id: "tech", label: "Tech" }, { id: "upbeat", label: "Upbeat" }, { id: "calm", label: "Calm" }, { id: "epic", label: "Epic" }, { id: "off", label: "No music" },
];
