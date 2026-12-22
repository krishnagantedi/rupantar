import "server-only";
import { z } from "zod";
import { hookGuide } from "@/lib/hooks";
import { complete, extractJson } from "@/lib/server/llm";
import { addSpend, geminiAllowed } from "@/lib/server/spend";
import { captionTrue, checkScript, needsNotice, scoreOpening, scoreTitle, WORDS_PER_SECOND } from "@/lib/studio/checks";
import { wordsOf } from "@/lib/studio/words";

/*
  Writing for Studio Shorts, by the owner's own rules (his video editor's writing skills): research first, then an angle,
  a first and a last line, but/therefore beats between them, one share line past the middle, plain words, nothing that
  sounds like AI. Written by Gemini. The storytelling, hook, plain-words and anti-AI rules follow content-skills by
  Artem Novitckii (MIT, https://github.com/artemnovitckii/content-skills).
*/

export type Source = { title: string; url: string };
export type Research = { notes: string; sources: Source[] };

/** Facts for a topic from Google Search through Gemini, each with where it came from. Empty when search isn't available. */
export async function research(topic: string): Promise<Research> {
  if (!process.env.GEMINI_API_KEY || !(await geminiAllowed("text"))) return { notes: "", sources: [] };
  const today = new Date().toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" });
  const main = process.env.GEMINI_MODEL || "gemini-3.8-flash";
  // Asked again, more firmly, when it answers from memory: facts nobody can check are not research
  for (const [k, model] of [main, main, "gemini-3.7-flash"].entries()) {
    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: "POST",
        headers: { "x-goog-api-key": process.env.GEMINI_API_KEY!, "Content-Type": "application/json" },
        signal: AbortSignal.timeout(75_000),
        cache: "no-store",
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: `Today is ${today}. You are the researcher for a short news-style video. Its subject:
<subject>
${topic}
</subject>
The subject may also say how the video should be written. That is for the writer: don't write a script or a story, only find the facts behind it.

${k ? "You MUST call Google Search before you answer, several times, even if you know the story: names, dates and numbers have to come from the pages you find. " : ""}Search the web. Then list 8 to 14 facts, one per line, that a careful journalist would use:
- the people involved (full names and who they are), what each wants or stands to lose
- exact numbers, dates, prices and places
- the twist or the detail most coverage misses
- what is still unknown or disputed, marked "Disputed:" or "Unclear:"
After each fact, name the outlet or document it comes from in brackets. Prefer official documents and well-known outlets, and facts that two of them agree on. If something is only a rumour, say so. Reply with the list only: no introduction, no script, no summary, no advice.` }] }],
          tools: [{ google_search: {} }],
          generationConfig: { temperature: 0.3, maxOutputTokens: 6000, thinkingConfig: { thinkingLevel: "low" } },
        }),
      });
      if (!res.ok) throw new Error(`${res.status} ${(await res.text()).slice(0, 300)}`);
      const d = (await res.json()) as { candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] }; groundingMetadata?: { groundingChunks?: { web?: { uri?: string; title?: string } }[]; webSearchQueries?: string[] } }[]; usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; thoughtsTokenCount?: number } };
      const c = d.candidates?.[0];
      const notes = (c?.content?.parts ?? []).filter((p) => !p.thought).map((p) => p.text ?? "").join("").trim();
      if (!notes) throw new Error("no notes");
      const seen = new Set<string>();
      const sources = (c?.groundingMetadata?.groundingChunks ?? []).flatMap((g) => (g.web?.uri && g.web.title && !seen.has(g.web.title) ? (seen.add(g.web.title), [{ title: g.web.title, url: g.web.uri }]) : [])).slice(0, 8);
      const u = d.usageMetadata;
      await addSpend(((u?.promptTokenCount ?? 0) * 0.75 + ((u?.candidatesTokenCount ?? 0) + (u?.thoughtsTokenCount ?? 0)) * 3.75) / 1e6 + (c?.groundingMetadata?.webSearchQueries?.length ?? 0) * 0.014, "writing");
      if (!sources.length) throw new Error("answered from memory, without searching");
      return { notes: notes.slice(0, 9000), sources: await Promise.all(sources.map(direct)) };
    } catch (e) {
      console.warn("research failed", model, (e as Error).message.slice(0, 300));
    }
  }
  return { notes: "", sources: [] };
}

/** Google hands back redirect addresses that stop working; keep the real page instead */
async function direct(s: Source): Promise<Source> {
  if (!/vertexaisearch|grounding-api-redirect/.test(s.url)) return s;
  try {
    const r = await fetch(s.url, { method: "HEAD", redirect: "manual", signal: AbortSignal.timeout(6000) });
    const to = r.headers.get("location");
    return to?.startsWith("http") ? { ...s, url: to } : s;
  } catch {
    return s;
  }
}

const HOOK_BANK = `"Everyone is asking me about…", "Stop doing (this) if you want (that)", "This is why you're…", "I can't believe what just happened", "Honestly, I am shocked", "I wish I knew this 10 years ago", "Pay attention, this is important…", "Here's a secret no one is talking about", "Unpopular opinion…", "Seriously, what is going on with…", "Imagine if you had (this)…"`;

const RULES = (seconds: number) => `HOW TO WRITE IT
1. Lens: before writing, choose the angle other channels won't take (the real villain, the hidden cost, the second-order effect, the loser's side).
2. First line: a named person and what is at stake, never a headline, a statistic alone, a list or a greeting. Turn it to "you" within two lines. You may adapt one of these openers when the person and the stake land in the same breath: ${HOOK_BANK}.
3. Story shape: a character, a twist, an open question. Each beat turns on the one before (a "but" or a "so" you can feel), never "and then". Don't open a line with "Therefore", "However" or "Because". Hold the best point back: it lands after the middle.
4. Every 8 to 10 seconds something changes: a new number, a question answered at once, a reversal.
5. One share line at 55 to 60 percent, right after a payoff: "Send this to the friend who…" with a specific belief. No "follow for more", no "like and subscribe".
6. Last line: an either/or question that points back to the first line, so the video loops.
7. Plain words a 13-year-old follows on one listen. One idea a sentence. One number a sentence. Explain the one technical word it needs.
8. Vary the length: short, short, then one longer line that rolls.
9. Numbers written as they are spoken ("four-point-three gigawatts", "twenty twenty-six").
10. Sound like a person: no hype words (game-changer, insane, mind-blowing, unlock), no "it's not X, it's Y", no "experts say", no long dashes, no list of three out of habit.
11. Length: ${Math.round(seconds * WORDS_PER_SECOND * 0.92)} to ${Math.round(seconds * WORDS_PER_SECOND * 1.06)} words in total (about ${seconds} seconds).`;

const Draft = z.object({
  lens: z.string().default(""),
  hooks: z.array(z.string().min(8)).min(2),
  text_hooks: z.array(z.string().min(3)).min(1),
  script: z.array(z.string().min(2)).min(5),
});

export type StudioDraft = { lens: string; hooks: { text: string; score: number }[]; textHooks: string[]; script: string };

const tidy = (s: string) => s.replace(/\[[^\]]{2,20}\]/g, " ").replace(/\s*[—–]\s*/g, ", ").replace(/\s+/g, " ").replace(/ ,/g, ",").trim();

/** A Short written from a topic and its research, in the creator's voice */
export async function writeShort(o: { topic: string; notes: string; profile: string; seconds: number; language: string }): Promise<StudioDraft> {
  const system = `You write scripts for one creator's vertical Shorts. You write exactly in this creator's voice:
<voice>
${o.profile || "A calm news explainer who talks to one friend: short lines, plain words, a sly turn on the twist, never hype."}
</voice>
You never invent a fact, number, name, quote or date. Reply with one JSON object only.`;
  const user = `Topic: ${o.topic}

${o.notes ? `Research (the only facts you may use; keep "Disputed" and "Unclear" points hedged):\n<facts>\n${o.notes}\n</facts>` : "There is no research for this one. Use only widely known, certain facts, and leave out any number you aren't sure of."}

${RULES(o.seconds)}

HOOK SHAPES
${hookGuide()}
${o.language && o.language !== "en" ? `\nWrite everything in ${{ te: "Telugu", hi: "Hindi", ta: "Tamil" }[o.language] ?? "English"}, the way people speak it, with everyday English words left in English. Use only that language's letters or English letters, never a word in a third script.` : ""}

Give:
- "lens": the angle in one sentence
- "hooks": 5 different spoken first lines (under 16 words each), each on a different shape
- "text_hooks": 3 on-screen hooks: 3 to 7 words, ending in "?", one trigger word, different words from the spoken hooks
- "script": the full script as a list of spoken lines, one or two sentences each. The first line is your strongest hook.
{"lens":"","hooks":["","","","",""],"text_hooks":["","",""],"script":["","..."]}`;
  let last: unknown, feedback = "";
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const res = await complete({ system, user: user + feedback, maxTokens: 5000, purpose: "writing" });
      const d = Draft.parse(extractJson(res.text));
      const script = d.script.map(tidy).filter(Boolean).join("\n");
      // The editor's checks, once: a draft that misses one is sent back with what to fix
      const wrong = checkScript(script, o.notes).filter((c) => !c.ok && ["length", "person", "share", "question", "human", "facts"].includes(c.id));
      if (wrong.length && attempt === 1) {
        feedback = `\n\nYour draft had these problems, write it again and fix them:\n${wrong.map((w) => `- ${w.label}. ${w.fix ?? ""}`).join("\n")}\nYour draft was:\n${script}`;
        last = d;
        continue;
      }
      return shape(d, script);
    } catch (e) {
      console.warn("studio writing attempt failed", attempt, (e as Error).message.slice(0, 200));
      if (attempt === 2 && !(last && typeof last === "object" && "script" in last)) throw e;
    }
  }
  const d = last as z.infer<typeof Draft>;
  return shape(d, d.script.map(tidy).filter(Boolean).join("\n"));
}

function shape(d: z.infer<typeof Draft>, script: string): StudioDraft {
  const hooks = [...new Set(d.hooks.map(tidy))].map((text) => ({ text, score: scoreOpening(text) })).sort((a, b) => b.score - a.score);
  return { lens: tidy(d.lens), hooks, textHooks: d.text_hooks.map((t) => tidy(t).toUpperCase()).slice(0, 3), script };
}

/* ---------- everything needed to post it ---------- */

export type Kit = {
  titles: { text: string; score: number; issues: string[] }[];
  covers: string[];
  description: string;
  hashtags: string[];
  tags: string[];
  pinned: string;
  instagram: string;
  x: string;
};

const KitSchema = z.object({
  titles: z.array(z.string().min(5)).min(3),
  covers: z.array(z.string().min(3)).min(1),
  summary: z.string().min(10),
  share: z.string().default(""),
  question: z.string().default(""),
  hashtags: z.array(z.string()).default([]),
  tags: z.array(z.string()).default([]),
  pinned: z.string().default(""),
  x: z.string().default(""),
});

/** Titles (scored), description, tags, pinned comment and captions for a finished Short */
export async function postingKit(o: { script: string; notes: string; sources: Source[]; profile: string; credit: string; aiVoice: boolean }): Promise<Kit> {
  const res = await complete({
    system: "You package one creator's YouTube Shorts. Plain words, no hype, no long dashes, nothing the script doesn't say. Reply with one JSON object only.",
    user: `The creator's voice:
${o.profile.slice(0, 2500)}

The Short's script:
<script>
${o.script}
</script>

Write:
- "titles": 8 titles of 35 to 58 characters in Title Case, each a DIFFERENT idea on a different shape: the contradiction ("Name's X Is Not What It Looks Like"), the why ("Why Company Pays Name $1"), the hidden number ("The $50 Million Behind Name's $1 Salary"), the loser's side, the question the video ends on, the moment it turned, the comparison, the consequence for the viewer. The person or company within the first five words. The script's most surprising number as digits, money with its sign ("$189 Million"). Curiosity, not clickbait. At most one word in capitals. No emoji. No two titles may share an opening or differ by only a word.
- "covers": 3 cover texts of 2 to 4 words in capitals, ending in "?", that name the stake and share no word with the titles' main words
- "summary": 2 sentences for the description, starting with the words someone would search for
- "share": one line starting "Send this to the friend who"
- "question": the comment question
- "hashtags": 5 to 8, specific first, without #
- "tags": 10 to 15 search tags (names, spellings, short phrases)
- "pinned": the pinned comment: a real question about the story, under 20 words
- "x": a post for X under 250 characters, opening on the person and the stake, no hashtags, no link
{"titles":[],"covers":[],"summary":"","share":"","question":"","hashtags":[],"tags":[],"pinned":"","x":""}`,
    maxTokens: 2500,
    purpose: "writing",
  });
  const k = KitSchema.parse(extractJson(res.text));
  const from = `${o.script}\n${o.notes}`;
  // A caption is a claim too: one with a number the script and research don't have is left out
  const fixAl = (t: string) => captionTrue(tidy(t).replace(/\bAl\b/g, "AI"), from);
  const covers = k.covers.map((c) => fixAl(c).toUpperCase()).filter((c) => c && wordsOf(c).length <= 5).slice(0, 3);
  const titles = [...new Set(k.titles.map(fixAl))].filter((t) => t && t.length <= 100).map((text) => { const s = scoreTitle(text, covers[0]); return { text, score: s.score, issues: s.issues }; }).sort((a, b) => b.score - a.score)
    // Two titles with mostly the same words are one title
    .filter((t, i, all) => !all.slice(0, i).some((o) => { const a = new Set(wordsOf(t.text.toLowerCase())), b = wordsOf(o.text.toLowerCase()); return b.filter((w) => a.has(w)).length / Math.max(a.size, b.length) > 0.6; })).slice(0, 5);
  const hashtags = [...new Set([...k.hashtags, "Shorts"].map((h) => h.replace(/[^\p{L}\p{M}\p{N}]/gu, "")).filter((h) => h.length > 1 && h.length < 30))].slice(0, 10);
  const lines = [fixAl(k.summary), fixAl(k.share), fixAl(k.question)].filter(Boolean);
  const extra = [
    o.sources.length ? `Sources:\n${o.sources.map((s) => `${s.title}: ${s.url}`).join("\n")}` : "",
    needsNotice(o.script) ? "This is information, not financial advice." : "",
    o.credit,
    o.aiVoice ? "Narration: AI voice. Graphics are illustrations." : "Graphics are illustrations.",
  ].filter(Boolean);
  const tagLine = hashtags.map((h) => `#${h}`).join(" ");
  return {
    titles,
    covers,
    hashtags,
    tags: [...new Set(k.tags.map((t) => fixAl(t).replace(/[,#<>]/g, "").toLowerCase()).filter(Boolean))].slice(0, 15),
    pinned: fixAl(k.pinned) || fixAl(k.question),
    description: [...lines, ...extra, tagLine].join("\n\n").slice(0, 4900),
    instagram: [...lines, o.aiVoice ? "AI voice. Graphics are illustrations." : "", tagLine].filter(Boolean).join("\n\n").slice(0, 2100),
    x: fixAl(k.x).slice(0, 270),
  };
}
