import type { LangId, WritingStyle } from "@/lib/prefs";
import { voiceRules } from "./week.v1";

export const DIRECTOR_VERSION = "director.v2";

// The animated scene types the phone can draw. Keep in sync with KeynoteRenderer.java.
export const TEMPLATES = {
  statement: "kicker (2-4 small words) + main (1-2 HUGE words) + sub (short line). For a core idea. e.g. kicker 'not price, not revenue', main 'retention', sub 'is the real business'",
  big_number: "kicker + number (exactly as said, e.g. '$9,000', '₹7.5 lakh', '70%') + label (e.g. 'every month'). Optional notify: a short phone notification text (e.g. 'Payment received: $9.00') shown on a phone mockup",
  gauge: "number + label + value (0 to 1, how far the needle goes) + up to 2 items {icon,label}. For prices, levels, 'in the sweet spot'",
  steps: "main (title) + 3-5 items {icon,label} filled left to right in order + sub (small line under). For processes, modules, stages",
  checklist: "main (title) + kicker (small) + 2-4 items {icon,label} as questions or checks",
  rules: "kicker + main + 2-4 items {icon,label} shown as cards being crossed out. For 'don't do X' lists",
  journey: "main (title) + 4-8 items {icon,label} as connected nodes, lit up one by one. For user flows, sequences",
  calendar: "main (question/title) + label (what is tracked) + value (0 to 1: how often, 0.1 = rarely, 1 = every day) + good (true if frequent is good). For 'once vs every month' ideas",
  bucket: "kicker + main + sub; a leaking bucket losing water. For churn, losses, leaks",
  dots: "number + label + kicker; a field of dots lights up. For counts of people/users/customers",
  bars: "main + 2-4 items {label, number} as rising bars. For comparisons and growth",
  tiles: "kicker + main + count (2 to 20) numbered tiles flipping in. For days, weeks, steps counted",
  quote: "main (one short punchy line, max 8 words) + sub. For a strong claim or the hook",
  cta: "main (the ask, max 7 words) + sub. Always the last scene",
  bento: "main + 3-5 items {label, sub, number} as coloured tiles with big numbers. For shares, percentages, breakdowns",
  numbered: "kicker + main + 2-4 items {icon, label, sub} as 01-04 step cards. For tips, steps, rules to follow",
  radial: "main (centre title, max 4 words) + 3-6 items {icon, label} fanned around it. For parts of a strategy or framework",
  hub: "main (centre title) + 2-4 items {icon, label, sub} joined to numbered nodes. For pillars or components",
  timeline: "kicker + main + 3-5 items {icon, label} on a curved timeline. For phases, history, roadmap",
  line_chart: "kicker + main + 4-8 items {label, number} drawn as a smooth line. For trends over time",
  area_chart: "kicker + main + 4-8 items {label, number} drawn as a filled curve. For growth and volume",
  donut: "kicker + main + 1-3 items {label, number as a percent} as rings. For percentages and parts of a whole",
  org: "kicker + main + 3-5 items {icon, label}: first is the top, the rest below it. For teams, structures, who does what",
  kinetic: "main (2-4 words; the last word is stretched, e.g. 'we are so', 'this is huge') + kicker. For emotion, emphasis",
  glow: "kicker (small line) + main (1-2 words, glowing). For a dramatic single idea",
  frame: "main (2-3 words, a title) + sub (short tagline). A bold title card",
  poster: "main (first word huge and outlined, then 1-2 words) + kicker + sub. For a slogan or rallying line",
  stack: "main (2-4 short heavy words stacked) + kicker. For punchy declarations",
  editorial: "main (a short sentence, one *key* word) + kicker (a handle-like tag) + sub (a 2-3 word button). For a thoughtful point",
} as const;
export type TemplateName = keyof typeof TEMPLATES;

export const ICONS = [
  "card", "chat", "search", "key", "sparkle", "download", "coffee", "food", "users", "phone", "rupee", "dollar", "chart",
  "check", "cross", "calendar", "link", "plus", "grid", "doc", "copy", "upload", "clock", "rocket", "globe", "lock",
  "mic", "video", "bulb", "target", "heart", "star", "bell", "code", "gift", "home",
] as const;

export function directorPrompt(language: LangId, style: WritingStyle, script: { hook: string; body: string; cta: string }) {
  const templates = Object.entries(TEMPLATES).map(([k, v]) => `- ${k}: ${v}`).join("\n");
  return `You direct a 25-40 second vertical motion-graphics Short, in the style of a polished tech keynote: tight bold sans-serif type, one idea per scene, big numbers, clean icon tiles, calm confident motion.

THE SCRIPT
Hook: ${script.hook}
Body: ${script.body}
Closing line: ${script.cta}

STEP 1. Rewrite it as SPOKEN lines a great creator would say on camera, 6 to 10 lines:
- Keep every fact, number and claim. Add nothing new.
- Short spoken phrases, 4 to 14 words each. Natural rhythm: a question, then the answer. Use "...", "?", "!" and commas where a speaker would pause or lift the voice.
- Open with the hook line, end with the closing line.
- Per line set "pace" (0.9 slow and weighty for key lines, 1.0 normal, 1.12 quick and energetic for setups) and "pause" (milliseconds of silence after the line: 150 quick, 350 normal, 600 before a reveal).

STEP 2. For EACH line pick ONE scene template and fill its fields. On-screen text is SHORT ENGLISH (max 5 words per field; "main" max 4 words), even when the line is in another language. Vary templates; never the same template twice in a row. Use numbers exactly as spoken.
In "main" (and sometimes "sub" or an item label), wrap the ONE most important word in *stars*, e.g. "the *real* business", "*retention* wins". It is drawn in an elegant italic serif in an accent colour. One starred word per field, never the whole field.
Templates:
${templates}
Every scene has an "icon" that pictures the line (it is drawn large for statement and quote scenes); for statement and quote also give 2-3 related items {icon} to orbit around it.
Use at least 5 DIFFERENT templates in one video and never the same template twice in a row. Prefer data and diagram templates (big_number, bento, donut, line_chart, area_chart, bars, gauge, dots) for numbers; numbered, steps, checklist, timeline, journey, hub, radial, org for lists and processes; kinetic, glow, frame, poster, stack, editorial for ideas and emotion. Use statement or quote at most once each.
Icons (use only these names): ${ICONS.join(", ")}

Also pick "theme": "dark" (black, white type, green glow) or "light" (warm off-white, near-black type). Pick what suits the topic.

Return ONLY JSON:
{"theme":"dark","lines":[{"say":"<spoken line>","pace":1.0,"pause":350,"scene":{"template":"<name>","icon":"<icon>","kicker":"","main":"","sub":"","number":"","label":"","value":0.5,"good":true,"count":0,"notify":"","items":[{"icon":"<icon>","label":"","sub":"","number":""}]}}]}
Leave fields a template doesn't use empty.

LANGUAGE of "say" (most important): ${voiceRules(language, style)}`;
}
