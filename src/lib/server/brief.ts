import "server-only";
import { complete, extractJson } from "@/lib/server/llm";
import { BRIEF_DEFAULTS, cleanBrief, type Brief } from "@/lib/brief";
import type { LangId } from "@/lib/prefs";

/*
  The creator's video template, filled in by the AI (Gemini, then Sarvam) for each AI video to suit it: style, hook,
  graphics, spellings, captions and call to action. The fixed rules of the template (1.1x voice, -14 LUFS, few sound
  effects, still frame, tight pauses, later take wins) always apply.
*/

const TEMPLATE = `FORMAT:   YouTube Short 9:16 ~45s
STYLE:    my-style, or a reference + what to copy: captions / pacing / colour
CUT:      raw-cut rules: tight pauses, later take wins, 1.1x
HOOK:     "the first line said"
GRAPHICS: when the script says "X" → show Y; numbers → big animated text
CAPTIONS: 3-4 words per line, highlight key words
TELUGU:   yes → captions are the Telugu script text exactly
AUDIO:    clean voice, -14 LUFS, music under the voice, few SFX
SPELLINGS: brand / tool / people names
CTA:      "Follow for more" / "Comment AI" / ...
PROCESS:  plan first → 3 style frames → preview + QA sheet → final`;

type Short = { hook: string; body: string; cta: string };

/** The template filled in for this video; the fixed rules if the AI can't be reached */
export async function videoBrief(short: Short, language: LangId, context = ""): Promise<Brief> {
  try {
    const res = await complete({
      system: "You are a YouTube Shorts producer. You fill in a production brief for one video. Reply with one JSON object only.",
      user: `Fill in this production brief for the video below, so the editor and motion designer know exactly what to make.

THE BRIEF TEMPLATE:
${TEMPLATE}

THE VIDEO (language: ${language}):
Hook: ${short.hook}
Script: ${short.body}
Closing: ${short.cta}
${context ? `Creator's notes: ${context}\n` : ""}
Reply with JSON:
{
  "style": "one line: the look and pacing that suits THIS topic (colours, caption feel, energy)",
  "hook": "the first line to say: the strongest, most curiosity-making line from the script, in the video's language",
  "graphics": [{"when": "a short exact phrase from the script (2-5 words)", "show": "what appears on screen then, concrete"}],
  "numbersBig": true,
  "wordsPerCaption": 3 or 4,
  "highlightKeyWords": true,
  "teluguCaptions": true only if the video is in Telugu,
  "spellings": ["every brand, tool, product and person named in the script, spelled correctly"],
  "cta": "a short call to action that fits this video, e.g. Follow for more / Comment AI"
}
Rules: 3-6 graphics rules, each "when" copied exactly from the script; no invented facts.`,
      maxTokens: 1500,
    });
    const raw = extractJson(res.text) as Record<string, unknown>;
    // The AI fills the per-video fields; the template's fixed rules stay as they are
    const filled = cleanBrief({ ...BRIEF_DEFAULTS, ...raw });
    const b: Brief = {
      ...BRIEF_DEFAULTS,
      style: filled.style || BRIEF_DEFAULTS.style,
      graphics: filled.graphics,
      numbersBig: filled.numbersBig,
      wordsPerCaption: filled.wordsPerCaption,
      highlightKeyWords: filled.highlightKeyWords,
      teluguCaptions: language === "te",
      spellings: filled.spellings,
      cta: filled.cta || BRIEF_DEFAULTS.cta,
      hook: filled.hook,
    };
    console.log("video brief", JSON.stringify({ style: b.style, hook: b.hook, graphics: b.graphics.length, spellings: b.spellings, cta: b.cta }));
    return b;
  } catch (e) {
    console.warn("video brief couldn't be written, using the fixed rules", e);
    return { ...BRIEF_DEFAULTS };
  }
}
