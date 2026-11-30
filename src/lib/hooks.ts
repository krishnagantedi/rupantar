/*
  Hook formulas, a hook score and a title check, adapted from Jake Schincariol's youtube-agent-skill
  (MIT, https://github.com/Jakeschincariol/youtube-agent-skill): /yt-script's hooks.json and hookscore.py,
  /yt-package's title.py. Tuned here for Shorts (hooks under 14 words) and for scripts written from a transcript.
  Shapes only, no worked examples: copyable examples were echoed back word for word (see week.v2.ts, v2.2).
*/

export type HookFormula = { id: string; name: string; shape: string };

/** The formulas that work from a transcript (a few that need footage or a product demo are left out) */
export const HOOK_FORMULAS: HookFormula[] = [
  { id: "statistic", name: "The statistic", shape: "a number the viewer didn't know, said flat, then what it means for them" },
  { id: "someone-result", name: "Someone else's result", shape: "a named person's outcome, then how they got it" },
  { id: "mistake", name: "The mistake", shape: "name the error the viewer is probably making right now" },
  { id: "contrarian", name: "Contrarian flip", shape: "state the advice everyone gives, then reject it" },
  { id: "reveal", name: "The reveal", shape: "promise one specific thing will be shown, then show it" },
  { id: "superlative", name: "The superlative", shape: "the single best, worst or fastest of one category" },
  { id: "clock", name: "The clock", shape: "bound the payoff in time (in 30 seconds, in 3 months)" },
  { id: "tried-it", name: "I tried it", shape: "a first-person experiment with its cost stated" },
  { id: "question", name: "The question", shape: "the exact question the viewer would type into search" },
  { id: "before-after", name: "Before and after", shape: "two states with one change between them" },
  { id: "warning", name: "The warning", shape: "a cost the viewer is about to pay" },
  { id: "list", name: "The list", shape: "a counted set, with the count in the first line" },
  { id: "insider", name: "The insider", shape: "something only someone inside the system would know" },
  { id: "impossible", name: "The impossible", shape: "a claim that sounds untrue, which the script then proves" },
  { id: "comparison", name: "The comparison", shape: "two named options, one winner" },
  { id: "origin", name: "The origin", shape: "where a result actually came from" },
  { id: "deadline", name: "The deadline", shape: "something changes on a date" },
  { id: "direct-address", name: "Direct address", shape: "name the exact viewer in the first six words" },
];

export const HOOK_RULES = [
  "One idea per hook: a hook carrying two promises keeps neither.",
  "Specific beats big: an exact number, name or date from the transcript, never 'massive' or 'amazing'.",
  "Open a question the viewer can't close without watching; don't answer it in the hook.",
  "Never open with who the creator is, a greeting, or 'in this video'.",
];

/** The hook guide for the writing prompts */
export function hookGuide() {
  return `A hook is the first 3 seconds and must give the viewer a reason to keep watching. Build each one on one of these formulas, choosing the one that fits that moment, and use many different formulas across the scripts:
${HOOK_FORMULAS.map((f) => `- ${f.name}: ${f.shape}`).join("\n")}
Rules:
${HOOK_RULES.map((r) => `- ${r}`).join("\n")}
Write every hook fresh from this video's content, under 14 words, only with facts from the transcript. Never reuse wording from these instructions.`;
}

/* ---------- Hook score: five properties, 0 to 100, verdict = 60% the mean + 40% the weakest ---------- */

const FILLER = new Set(["basically", "actually", "literally", "just", "really", "very", "so", "kind", "sort", "like", "guys", "hey", "welcome", "today", "video", "subscribe", "channel"]);
const VAGUE = new Set(["amazing", "incredible", "insane", "crazy", "huge", "massive", "game", "changer", "secret", "powerful", "ultimate", "best", "revolutionary", "mind", "blowing", "unbelievable"]);
const CONCRETE = /(?:₹|\$|rs\.?\s?)?\d[\d,.]*\s?(?:%|k|lakh|lakhs|crore|cr|x|seconds?|minutes?|hours?|days?|weeks?|months?|years?)?/gi;
const YOU = /\b(you|your|you're|youre|yourself|meeru|meeku|mee|aap|aapka|aapko|tum|tumhara|neeku|nuvvu|ninnu)\b/gi;
const STAKE = /\b(lose|lost|losing|wasting|waste|quit|fail|failed|broke|cost|costs|risk|before|stop|never|mistake|wrong|dead|nashtam|galti|tappu)\b/gi;
const CURIOSITY = /\b(why|how|what|which|until|before|but|nobody|almost|except|reason|actually|secret|enduku|ela|kyun|kaise|kya)\b/gi;

const words = (t: string) => t.toLowerCase().match(/[a-z0-9'%$.]+/g) ?? [];
const clamp = (v: number) => Math.max(0, Math.min(100, Math.round(v)));

/** Whether a hook is written in English letters (the score only reads those; Telugu or Hindi script isn't scored) */
export function scorable(t: string) {
  const letters = t.replace(/[\s\d\p{P}\p{S}]/gu, "");
  if (!letters) return false;
  return (letters.match(/[a-z]/gi)?.length ?? 0) / letters.length > 0.8;
}

export function scoreHook(t: string) {
  const w = words(t);
  const nums = (t.match(CONCRETE) ?? []).filter((m) => /\d/.test(m)).length;
  const specificity = clamp(34 + nums * 22 - w.filter((x) => VAGUE.has(x)).length * 16 - w.filter((x) => FILLER.has(x)).length * 5 + Math.min(18, 6 * t.split(/\s+/).slice(1).filter((x) => /^[A-Z]/.test(x)).length));
  const address = clamp(26 + (t.match(YOU)?.length ?? 0) * 20 + (YOU.test(t.split(/\s+/).slice(0, 6).join(" ")) ? 30 : 0));
  YOU.lastIndex = 0;
  const stakes = clamp(22 + (t.match(STAKE)?.length ?? 0) * 26 + (nums ? 14 : 0));
  const curiosity = clamp(24 + (t.match(CURIOSITY)?.length ?? 0) * 17 + (t.trim().endsWith("?") ? 18 : 0) - (/\b(because|so that|which means)\b/i.test(t) ? 18 : 0));
  // Shorts: 6 to 14 spoken words lands inside the first 3 seconds
  const n = w.length;
  const brevity = n === 0 ? 0 : n >= 6 && n <= 14 ? 100 : n < 6 ? Math.max(30, 100 - (6 - n) * 14) : Math.max(10, 100 - (n - 14) * 8);
  const parts = { specificity, address, stakes, curiosity, brevity };
  const vals = Object.values(parts);
  const verdict = Math.round(0.6 * (vals.reduce((a, b) => a + b, 0) / vals.length) + 0.4 * Math.min(...vals));
  return { parts, verdict, band: verdict >= 72 ? "strong" : verdict >= 55 ? "workable" : "weak" } as const;
}

/** The stronger of two hooks; the first when they can't be scored (not in English letters) or tie */
export function betterHook(a: string, b?: string | null) {
  if (!b?.trim() || !scorable(a) || !scorable(b)) return a;
  return scoreHook(b).verdict > scoreHook(a).verdict ? b.trim() : a;
}

/* ---------- Title check, for posting to YouTube ---------- */

const TITLE_VAGUE = new Set(["amazing", "incredible", "insane", "crazy", "huge", "massive", "ultimate", "best", "powerful", "secret", "revolutionary", "mindblowing", "epic", "perfect", "complete", "everything"]);
const STOP = new Set(["the", "a", "an", "of", "for", "to", "in", "on", "and", "or", "is", "are", "with", "your", "you", "my", "i", "this", "that", "it", "how", "what", "why"]);

/** Short, plain tips on a YouTube title; empty when it looks fine */
export function titleTips(title: string): string[] {
  const t = title.trim();
  if (!t) return [];
  const tips: string[] = [];
  if (t.length > 60) tips.push(`${t.length} characters: search results cut titles near 60.`);
  if (t.length > 40) tips.push(`Phones show about "${t.slice(0, 40).replace(/\s+\S*$/, "")}…". Keep the main point in that part.`);
  if (t.split(/\s+/).filter((x) => x.length > 2 && /[A-Z]/.test(x) && x === x.toUpperCase()).length > 2) tips.push("More than two words in capitals reads as spam.");
  const vague = [...new Set(words(t).filter((x) => TITLE_VAGUE.has(x)))];
  if (vague.length) tips.push(`"${vague.join('", "')}" is vague: a number, a name or a date works better.`);
  if (scorable(t) && !/\d/.test(t)) tips.push("A number, date or name is the most reliable way to get more taps.");
  if (scorable(t) && !words(t).slice(0, 3).some((x) => !STOP.has(x))) tips.push("The first three words are filler: move the subject forward.");
  return tips;
}
