/*
  Which service does each step of a video, with what it roughly costs. Shared by the settings screen and the
  server. Costs are approximate, in rupees at ₹88 a dollar, from the rates Rupantar is billed (see each service's
  rate in src/lib/server). "A typical AI video" = a 40-second Short with about 8 lines.
*/

export type Step = "engine" | "writing" | "planning" | "premium" | "pictures" | "music" | "sfx" | "transcribe" | "voice";
export type Option = { id: string; label: string; cost: string; note?: string };
export type StepInfo = { step: Step; title: string; what: string; options: Option[]; fixed?: boolean };

export const STEPS: StepInfo[] = [
  {
    step: "engine", title: "How AI videos are drawn", what: "Pick one, make a video, compare. You can switch any time.",
    options: [
      { id: "rupantar", label: "Rupantar scenes", cost: "₹0 extra", note: "The built-in scenes: titles, counters, lists, charts, pictures. Draws fastest." },
      { id: "hyperframes", label: "HyperFrames", cost: "About ₹2–5 per video with Gemini Flash", note: "Every line is designed as its own animated scene, starting from the closest Scene library design. No AI pictures. Takes a few minutes longer to draw." },
      { id: "both", label: "Both in sync", cost: "About half the HyperFrames cost", note: "Lines that match a Scene library design use HyperFrames; the rest use Rupantar scenes, in one video." },
    ],
  },
  {
    step: "writing", title: "Writing scripts", what: "Turns a transcript into Shorts, titles, hashtags and AI video scripts.",
    options: [
      { id: "auto", label: "Automatic (Gemini Flash, then free models, then Sarvam)", cost: "About ₹0.5–2 per AI video" },
      { id: "gemini-flash", label: "Gemini Flash", cost: "About ₹0.5–2 per AI video", note: "Cheap; sometimes busy" },
      { id: "sarvam", label: "Sarvam 105B", cost: "About ₹0.3–1 per AI video", note: "Indian languages; weaker at long scripts" },
      { id: "freellmapi", label: "FreeLLMAPI (free models)", cost: "₹0", note: "Your own server pooling free tiers (Groq, Mistral, Cerebras…). Needs setting up first; falls back to Sarvam" },
    ],
  },
  {
    step: "planning", title: "Planning scenes", what: "Decides what appears on screen for each line: counters, lists, charts, on-person graphics.",
    options: [
      { id: "auto", label: "Automatic (Gemini Flash, then free models, then Sarvam)", cost: "About ₹0.5–2 per AI video" },
      { id: "gemini-flash", label: "Gemini Flash", cost: "About ₹0.5–2 per AI video" },
      { id: "sarvam", label: "Sarvam 105B", cost: "About ₹0.3–1 per AI video", note: "Plainest scenes" },
      { id: "freellmapi", label: "FreeLLMAPI (free models)", cost: "₹0", note: "Your own server pooling free tiers (Groq, Mistral, Cerebras…). Needs setting up first; falls back to Sarvam" },
    ],
  },
  {
    step: "premium", title: "HyperFrames scene designer", what: "The AI that designs HyperFrames scenes (when HyperFrames or Both is picked above).",
    options: [
      { id: "gemini-flash", label: "Gemini Flash", cost: "About ₹2–5 per video" },
      { id: "sarvam", label: "Sarvam 105B", cost: "About ₹1–3 per video", note: "Often can't write scene code; plain scenes likely" },
      { id: "freellmapi", label: "FreeLLMAPI (free models)", cost: "₹0", note: "Your own server pooling free tiers (Groq, Mistral, Cerebras…). Needs setting up first; falls back to Sarvam" },
    ],
  },
  {
    step: "pictures", title: "Pictures in AI videos", what: "AI-drawn illustrations shown during AI videos. Explainer videos always draw theirs.",
    options: [
      { id: "on", label: "On (Gemini image)", cost: "About ₹3 per picture, 3–5 per video" },
      { id: "off", label: "Off", cost: "₹0", note: "Motion graphics only" },
    ],
  },
  {
    step: "music", title: "Background music", what: "Music under the voice.",
    options: [
      { id: "library", label: "Free library (Openverse, with credit)", cost: "₹0", note: "Paid tracks are made only if a mood has none" },
      { id: "off", label: "Off", cost: "₹0" },
    ],
  },
  {
    step: "sfx", title: "Sound effects", what: "Whooshes and pops on scene changes.",
    options: [
      { id: "on", label: "On (ElevenLabs, kept and reused)", cost: "About ₹0–1 per video once the set exists" },
      { id: "off", label: "Off", cost: "₹0" },
    ],
  },
  {
    step: "transcribe", title: "Speech to text", what: "Transcribing your uploaded videos, and word timings for captions.", fixed: true,
    options: [{ id: "sarvam", label: "Sarvam Saaras (transcripts) + ElevenLabs Scribe (word timings)", cost: "About ₹30 an hour of video, plus ₹0.3 per AI video", note: "More choices, such as Whisper, come with the integrations work" }],
  },
  {
    step: "voice", title: "AI voice", what: "The voice reading AI video scripts.", fixed: true,
    options: [{ id: "sarvam", label: "Sarvam Bulbul v3", cost: "About ₹1–2 per AI video (₹30 per 10,000 characters)", note: "Your cloned voice costs the same" }],
  },
];

export type Choices = Record<Step, string>;
export const DEFAULTS: Choices = { engine: "rupantar", writing: "auto", planning: "auto", premium: "gemini-flash", pictures: "on", music: "library", sfx: "on", transcribe: "sarvam", voice: "sarvam" };

/** Keeps only known steps and options */
export function cleanChoices(raw: unknown): Choices {
  const c: Choices = { ...DEFAULTS };
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  for (const s of STEPS) if (typeof r[s.step] === "string" && s.options.some((o) => o.id === r[s.step])) c[s.step] = r[s.step] as string;
  return c;
}
