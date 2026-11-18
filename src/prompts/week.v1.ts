// Prompt version 1 for the week of content. Change the version string whenever the wording changes,
// so every saved generation records which prompt produced it.
import type { LangId, WritingStyle } from "@/lib/prefs";

export const PROMPT_VERSION = "week.v1";

const LANG_NAME: Record<LangId, string> = { te: "Telugu", hi: "Hindi", ta: "Tamil", en: "English" };
const MIX_NAME: Record<LangId, string> = { te: "Tenglish", hi: "Hinglish", ta: "Tanglish", en: "English" };

export function voiceRules(language: LangId, style: WritingStyle) {
  const lang = LANG_NAME[language];
  if (language === "en") {
    return "Write in natural Indian English, the way an Indian YouTube creator talks to their audience.";
  }
  if (style === "roman") {
    return `Write in ${lang} typed in Roman (English) letters, the way people type ${lang} on WhatsApp. Keep English words in English.`;
  }
  if (style === "native") {
    return `Write in ${lang} using the ${lang} script only. Write English words the creator used in ${lang} script too.`;
  }
  return `Write in ${MIX_NAME[language]}: ${lang} in ${lang} script, with the English words the creator actually uses (like "video", "subscribe", "app", numbers and brand names) kept in English letters, exactly as people speak. Never translate those common English words.`;
}

const SHARED = `You are a senior short-form content writer for Indian YouTube and podcast creators.
Rules you never break:
- Use only facts, numbers, names and claims that appear in the transcript. Never invent anything.
- Sound like the creator speaking to camera, not like a translation or an advertisement.
- No hashtags inside scripts or posts unless asked. No emojis in hooks.
- Reply with one JSON object only, matching the format given. No text before or after it.`;

export function shortsPrompt(language: LangId, style: WritingStyle, numberedTranscript: string, count = 10) {
  return {
    system: `${SHARED}\n${voiceRules(language, style)}`,
    user: `Here is the transcript of the creator's long video. Each line starts with its line number and timestamp.

<transcript>
${numberedTranscript}
</transcript>

Write ${count} short-video scripts (Shorts/Reels, 30 to 60 seconds each).
Each script must be ONE complete thought taken from ONE continuous stretch of the transcript: a hook, the point, and a payoff. Pick the ${count} strongest, most surprising or most useful moments, and don't repeat the same point twice.

For each script give:
- "hook": the first 3 seconds. One punchy line that makes a viewer stop scrolling.
- "body": 2 to 4 short spoken sentences that deliver the point.
- "cta": one closing line (follow, comment, watch the full video).
- "caption": on-screen text, under 8 words.
- "from_line" and "to_line": the first and last transcript line numbers the script is based on.

Format:
{"shorts":[{"hook":"","body":"","cta":"","caption":"","from_line":1,"to_line":4}]}`,
  };
}

export function postsPrompt(language: LangId, style: WritingStyle, transcript: string) {
  return {
    system: `${SHARED}\n${voiceRules(language, style)}`,
    user: `Here is the transcript of the creator's long video.

<transcript>
${transcript}
</transcript>

Write social posts from the video's best ideas:
- "linkedin": 3 LinkedIn posts, 60 to 120 words each, each built on a different idea, short paragraphs separated by a blank line.
- "x": 3 posts for X, each under 260 characters, each a different idea.
- "thread": one X thread of 5 to 8 posts. The first post is the hook; the rest each make one point.
- "hashtags": 10 sets of 4 to 6 hashtags each, as single strings like "#A #B #C #D". Mix the creator's language, topic and broad reach tags.

Format:
{"linkedin":["",""],"x":["",""],"thread":["",""],"hashtags":["#a #b #c #d"]}`,
  };
}

export function rewriteShortPrompt(language: LangId, style: WritingStyle, lines: string, previous: string) {
  return {
    system: `${SHARED}\n${voiceRules(language, style)}`,
    user: `Rewrite this short-video script with a fresh angle and a stronger hook. Use only this part of the transcript:

<transcript>
${lines}
</transcript>

<previous_script>
${previous}
</previous_script>

Format:
{"hook":"","body":"","cta":"","caption":""}`,
  };
}

export function rewritePostPrompt(language: LangId, style: WritingStyle, transcript: string, channel: "LinkedIn" | "X", previous: string) {
  return {
    system: `${SHARED}\n${voiceRules(language, style)}`,
    user: `Rewrite this ${channel} post about a different idea from the video, or the same idea with a sharper opening. ${channel === "X" ? "Keep it under 260 characters." : "60 to 120 words, short paragraphs."}

<transcript>
${transcript}
</transcript>

<previous_post>
${previous}
</previous_post>

Format:
{"text":""}`,
  };
}
