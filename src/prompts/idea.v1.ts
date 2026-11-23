// Prompts for a week written from the creator's description (no video). Bump the version when the wording changes.
import type { LangId, WritingStyle } from "@/lib/prefs";
import { voiceRules } from "@/prompts/week.v2";

export const IDEA_VERSION = "idea.v1";

/** The creator's few words, turned into a full writing prompt they can read and edit */
export function briefPrompt(description: string) {
  return {
    system: `You are a content director. You turn a creator's rough idea into a clear, detailed direction plan for a long-form talking video by that creator, for an Indian YouTube audience. A writer will follow your plan exactly.
Reply with one JSON object only. No text before or after it.`,
    user: `The creator's idea:
<idea>
${description}
</idea>

Write the direction plan in plain English, 150 to 260 words, as instructions to the writer. Cover:
- the topic and the one big promise of the video
- who it is for
- the angle that makes it worth watching
- 8 to 12 specific points to cover, in a good order, each with a concrete example or everyday Indian situation
- the tone
- what to avoid (invented statistics, made-up quotes or names, anything unsafe or misleading)
Keep everything the creator asked for. Don't add facts you aren't sure are true.

Also give a short video title (under 60 characters) in English.

Format:
{"title":"","prompt":""}`,
  };
}

/** The creator's long talk, written from the prompt: it becomes the "transcript" the week is written from */
export function talkPrompt(prompt: string, language: LangId, style: WritingStyle) {
  return {
    system: `You write what a creator says in a long talking video, speaking straight to camera for an Indian audience.
${voiceRules(language, style)}
Rules you never break:
- Only well-established, widely known facts. No invented statistics, studies, quotes, names or prices. If you aren't sure of a number, say it without one.
- Nothing unsafe, medical or financial advice stated as certain, or misleading.
- Reply with one JSON object only. No text before or after it.`,
    user: `Write the talk for this video:
<prompt>
${prompt}
</prompt>

Write 40 to 50 lines. Each line is what the creator says in about 10 to 15 seconds: one to three short spoken sentences.
Make every few lines a complete, quotable idea with its own example, so strong short clips can be cut from it. Open with a hook, end with a summary and a call to follow.

Format:
{"lines":["",""]}`,
  };
}
