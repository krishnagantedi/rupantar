// Prompt version 2. Changes from v1 (first real test on an 11-minute Telugu video):
// - hooks were copied straight from the transcript: now rewritten hooks, with patterns and examples
// - scripts drew on 1-2 lines (20 s): now 3-6 consecutive lines and 60-110 spoken words
// - identical CTAs: now varied, tied to the script
// - thread had "Hook:" / "Point 1:" labels: now plain posts
import { SHORT_LENGTHS, type ShortLength } from "@/lib/make";
import type { LangId, WritingStyle } from "@/lib/prefs";
import { voiceRules } from "./week.v1";
import { hookGuide } from "@/lib/hooks";

export const PROMPT_VERSION = "week.v2.4";
// v2.4: hooks built on 18 named formulas with rules; each script also gives a second hook on a different
// formula, and the server keeps the stronger one (hook score, for hooks in English letters).
// v2.3: first passing run (about 7 of 9 usable). Fixes: 12 scripts asked so 10 survive checks, no repeated
// points, English words kept in English letters, CTAs must ask the viewer to act, hashtag rules.
// v2.2: Shorts came back in English and copied the example hooks verbatim; a thread invented a number.
// Hook guide now describes patterns without copyable examples, the language rule is repeated at the end
// of every request, and the server checks script and numbers (see generation.ts).
// v2.1: the empty JSON templates ("" placeholders) were echoed back by Sarvam 105B, so the
// format is now shown with descriptive placeholders the model has to replace.
export { voiceRules };

const SHARED = `You are the head writer for India's best short-form creators. You turn long videos into scripts that stop the scroll.
Rules you never break:
- Use only facts, numbers, names and claims that appear in the transcript. Never invent anything.
- Sound like the creator talking to camera: direct, warm, confident. Not a translation, not an ad, not a summary.
- Never copy a transcript sentence as the hook. Hooks are newly written.
- Never write labels like "Hook:", "Point 1:", "CTA:" inside the text.
- Reply with one JSON object only, matching the format given. No text before or after it.`;

// Hook formulas and rules from youtube-agent-skill (MIT), see src/lib/hooks.ts
const HOOK_GUIDE = hookGuide();

function englishRule(language: LangId, style: WritingStyle) {
  if (language === "en" || style !== "mixed") return "";
  return ` Every English word stays in English letters, including small ones: write "or", "to", "and", "but", "same", "per", "build", "lakh" in English letters, never spelled out in the local script.`;
}

function finalRule(language: LangId, style: WritingStyle) {
  return `\n\nLANGUAGE (most important): ${voiceRules(language, style)}${englishRule(language, style)} This applies to every hook, body, cta, caption and post. Numbers, amounts and names must be exactly as they appear in the transcript.`;
}

export function shortsPrompt(language: LangId, style: WritingStyle, numberedTranscript: string, count = 10, length: ShortLength = "standard") {
  const L = SHORT_LENGTHS[length];
  const lines = length === "deep" ? [5, 7, "4 to 6", 3, 5] : length === "quick" ? [2, 3, "2 to 3", 1, 2] : [3, 6, "3 to 5", 2, 4];
  return {
    system: `${SHARED}\n${voiceRules(language, style)}`,
    user: `Transcript of the creator's long video. Each line starts with its line number and timestamp; each line is about 10 to 15 seconds of speech.

<transcript>
${numberedTranscript}
</transcript>

Write ${count} Shorts/Reels scripts, ${L.spoken} each when spoken.

How to choose: find the ${count} strongest moments: a surprising number, a strong opinion, a useful step, a mistake to avoid, a story. Each script covers ONE idea from ONE continuous stretch of ${lines[0]} to ${lines[1]} consecutive lines. Different scripts cover different ideas and different stretches: no two scripts may make the same point or repeat the same key numbers, and their line ranges must not overlap.

${HOOK_GUIDE}

For each script:
- "hook": newly written, following the guide above.
- "hook_alt": a second hook for the same script, on a DIFFERENT formula from the guide.
- "body": ${L.sentences} short spoken sentences, ${L.words} in total, that deliver the idea with its specific numbers or steps from the transcript, ending on a payoff line.
- "cta": one closing line that asks the viewer to DO something, tied to THIS script: answer a specific question in the comments, save it, share it with a named kind of person, follow for part 2, or watch the full video. Never a wish or a hope ("I hope this helps" is not a CTA). No two scripts may share a CTA.
- "caption": on-screen text, under 7 words, different from the hook.
- "from_line" and "to_line": first and last line numbers used: ${lines[2]} lines, so to_line is from_line + ${lines[3]} to from_line + ${lines[4]}.

Reply with this JSON shape, replacing every <...> with your writing, and include all ${count} scripts:
{"shorts":[{"hook":"<new hook>","hook_alt":"<second hook, other formula>","body":"<${L.sentences} spoken sentences>","cta":"<closing line>","caption":"<on-screen text>","from_line":<first line number>,"to_line":<last line number>}]}${finalRule(language, style)}`,
  };
}

export function postsPrompt(language: LangId, style: WritingStyle, transcript: string) {
  return {
    system: `${SHARED}\n${voiceRules(language, style)}`,
    user: `Transcript of the creator's long video:

<transcript>
${transcript}
</transcript>

Write social posts from the video's best ideas. Each piece opens with a strong first line (a number, a claim or a question), never with the video's first sentence.
- "linkedin": 3 LinkedIn posts, 80 to 140 words each, each built on a different idea. Short paragraphs separated by a blank line. End with a question to the reader.
- "x": 3 posts for X, each under 260 characters, each a different idea, punchy.
- "thread": one X thread of 6 to 8 posts. Post 1 is a hook that makes people open the thread; each following post makes one concrete point with its specifics; the last post sums up and invites a follow. Number them like "1/", "2/". No labels like "Hook:" or "Point:".
- "hashtags": 10 different sets of 4 to 6 hashtags each, as single strings like "#A #B #C #D". Each set fits one idea from the video: specific topic tags people actually search (for this kind of video: things like #saas #indiehacker #appbusiness), plus one regional tag such as #telugutech where it fits. Never use the creator's or channel's name, language names (#Telugu, #English, #Tenglish), or empty tags like #subscribe #follow #viral #shorts #challenge #tips #success.

Reply with this JSON shape, replacing every <...> with your writing. Every string must be a finished post, never empty:
{"linkedin":["<LinkedIn post 1>","<LinkedIn post 2>","<LinkedIn post 3>"],"x":["<X post 1>","<X post 2>","<X post 3>"],"thread":["1/ <hook post>","2/ <point>","3/ <point>","4/ <point>","5/ <point>","6/ <wrap-up and follow>"],"hashtags":["<set 1>","<set 2>","<set 3>","<set 4>","<set 5>","<set 6>","<set 7>","<set 8>","<set 9>","<set 10>"]}${finalRule(language, style)}`,
  };
}

export function rewriteShortPrompt(language: LangId, style: WritingStyle, lines: string, previous: string) {
  return {
    system: `${SHARED}\n${voiceRules(language, style)}`,
    user: `Rewrite this Shorts script with a different hook pattern and a sharper body. Use only this part of the transcript:

<transcript>
${lines}
</transcript>

<previous_script>
${previous}
</previous_script>

${HOOK_GUIDE}

Body: 4 to 6 short spoken sentences, 70 to 110 words. CTA: one line that fits this script. Caption: under 7 words.

Also give "hook_alt": a second hook on another formula from the guide.

Reply with this JSON shape, replacing every <...>:
{"hook":"<new hook>","hook_alt":"<second hook, other formula>","body":"<4 to 6 spoken sentences>","cta":"<closing line>","caption":"<on-screen text>"}${finalRule(language, style)}`,
  };
}

export function rewritePostPrompt(language: LangId, style: WritingStyle, transcript: string, channel: "LinkedIn" | "X", previous: string) {
  return {
    system: `${SHARED}\n${voiceRules(language, style)}`,
    user: `Rewrite this ${channel} post with a sharper opening line, about a different idea from the video if the previous one was weak. ${channel === "X" ? "Under 260 characters." : "80 to 140 words, short paragraphs, end with a question."}

<transcript>
${transcript}
</transcript>

<previous_post>
${previous}
</previous_post>

Reply with this JSON shape, replacing <...>:
{"text":"<the rewritten post>"}${finalRule(language, style)}`,
  };
}
