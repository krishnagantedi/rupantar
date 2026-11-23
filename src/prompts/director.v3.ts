import type { LangId, WritingStyle } from "@/lib/prefs";
import { voiceRules } from "./week.v1";
import { ICONS } from "./director.v1";

export const DIRECTOR_VERSION = "director.v3.2";

// What each line is about. The app picks the layout for each kind, so the model only describes content.
export const KINDS = ["hook", "number", "percent", "compare", "trend", "list", "process", "hierarchy", "idea", "question", "code", "cta"] as const;

export function directorPrompt(language: LangId, style: WritingStyle, script: { hook: string; body: string; cta: string }) {
  return `You prepare a 25-40 second vertical motion-graphics Short.

THE SCRIPT
Hook: ${script.hook}
Body: ${script.body}
Closing line: ${script.cta}

1. Rewrite it as 6 to 10 SPOKEN lines a great creator would say. Keep every fact and number; add nothing new. Short phrases (4-14 words), natural rhythm, "?", "!", "..." and commas where a speaker would pause. First line is the hook, last line is the closing line.
   "pace": 0.9 for weighty lines, 1.0 normal, 1.12 for quick setups. "pause": ms of silence after (150, 350, or 600 before a reveal).

2. For each line describe what is ON SCREEN, in SHORT ENGLISH (max 5 words per field), even if the line is in another language:
   "kind": one of ${KINDS.join(", ")}
     number = one key figure; percent = a share or %; compare = 2-4 things with numbers; trend = values over time;
     list = 2-5 parallel points; process = ordered steps; hierarchy = a top item and items under it;
     idea = a single claim or feeling; question = a rhetorical question; hook = the first line; cta = the last line.
     code = the line is about code, a command or a tech change. Set "label" to "editor" (show code), "terminal" (run commands) or "change" (old code becomes new code), "kicker" to a file name or shell ("app.py", "zsh"), and give 2-6 items whose "label" is ONE real, short code line (max 30 characters, exact syntax). For terminal, item "sub" is that command's output; for change, item "label" is the old line and "sub" the new one.
   "main": the headline (max 4 words). Wrap the ONE key word in *stars*.
   "kicker": a tiny label above it (2-3 words). "sub": a short supporting line (max 6 words).
   "number": the figure exactly as said ("$9,000", "70%", "2 weeks"). "label": what the number is ("every month").
   "icon": one of ${ICONS.join(", ")}
   "items": for list, process, hierarchy, compare, trend: 2-6 of {"icon","label","sub","number"}. Give numbers for compare and trend.
   "visual": a concrete picture that would illustrate this line, in English, max 14 words: specific objects, places or actions from THIS topic (coding video: laptop with code editor, terminal, bug; geography: map, mountains, river delta; cooking: pan, spices). Never text or logos.
   Make lines DIFFERENT kinds where the content allows; lists and numbers make the best visuals, so pull them out of the script.

3. "topic": what the whole video is about, in English, 3-8 words (e.g. "learning Python for data jobs", "monsoon and Indian farming").

Return ONLY JSON, no other text:
{"topic":"","lines":[{"say":"","pace":1.0,"pause":350,"kind":"","icon":"","kicker":"","main":"","sub":"","number":"","label":"","visual":"","items":[{"icon":"","label":"","sub":"","number":""}]}]}

LANGUAGE of "say" (most important): ${voiceRules(language, style)}`;
}
