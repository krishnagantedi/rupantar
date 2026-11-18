import "server-only";
import { z } from "zod";
import type { Segment } from "@/lib/data";
import type { LangId, WritingStyle } from "@/lib/prefs";
import { createAdmin } from "@/lib/supabase/server";
import { PROMPT_VERSION, postsPrompt, rewritePostPrompt, rewriteShortPrompt, shortsPrompt } from "@/prompts/week.v2";
import { complete, extractJson, type LlmResult } from "./llm";

const MAX_TRANSCRIPT_CHARS = 60000; // keeps long videos inside the model's context

// A real piece of writing: not empty, not "...", not a leftover <placeholder>
const Written = z
  .string()
  .trim()
  .min(3)
  .refine((v) => !/^[.\s…]*$/.test(v) && !/<[^>]{2,40}>/.test(v), "placeholder text");

// One Short. Line numbers are optional here: a missing or garbled one is repaired from the text.
const ShortItem = z.object({
  hook: Written,
  body: Written,
  cta: z.string().default(""),
  caption: z.string().default(""),
  from_line: z.unknown().optional(),
  to_line: z.unknown().optional(),
});
type ShortItem = z.infer<typeof ShortItem>;

// Keeps every valid Short and drops broken ones, as long as at least 6 survive
const ShortsSchema = z
  .object({ shorts: z.array(z.unknown()).min(1) })
  .transform((v, ctx) => {
    const ok = v.shorts.map((x) => ShortItem.safeParse(x)).filter((r) => r.success).map((r) => r.data as ShortItem);
    if (ok.length < 6) ctx.addIssue({ code: "custom", message: `only ${ok.length} usable scripts` });
    return { shorts: ok };
  });

function lineNumber(v: unknown): number | null {
  const n = typeof v === "number" ? v : Number(String(v ?? "").replace(/[^0-9]/g, ""));
  return Number.isFinite(n) && n >= 1 ? Math.round(n) : null;
}

/* Finds the 3-line stretch of the transcript that shares the most words with a script */
function bestSpan(segments: Segment[], text: string): [number, number] {
  const words = new Set(text.toLowerCase().split(/[\s,.!?।]+/).filter((w) => w.length > 2));
  let best = 1;
  let bestScore = -1;
  for (let i = 0; i < segments.length; i++) {
    const window = segments.slice(i, i + 3).map((x) => x.text).join(" ").toLowerCase().split(/[\s,.!?।]+/);
    const score = window.filter((w) => words.has(w)).length;
    if (score > bestScore) {
      bestScore = score;
      best = i + 1;
    }
  }
  return [best, Math.min(best + 2, segments.length)];
}

// Keeps the good items in a list and drops empty or placeholder ones
const goodItems = (min: number) =>
  z
    .array(z.unknown())
    .transform((items, ctx) => {
      const ok = items.map((x) => Written.safeParse(x)).filter((r) => r.success).map((r) => r.data as string);
      if (ok.length < min) ctx.addIssue({ code: "custom", message: `needs at least ${min} items` });
      return ok;
    });

const PostsSchema = z.object({
  linkedin: goodItems(1),
  x: goodItems(1),
  thread: goodItems(3),
  hashtags: goodItems(3),
});

export type WeekOutput = {
  shorts: { hook: string; body: string; cta: string; caption: string; from: string; seconds: number; fromLine: number; toLine: number }[];
  posts: { channel: "LinkedIn" | "X"; text: string }[];
  thread: string[];
  hashtags: string[];
};

type Usage = { model: string; tokensIn: number; tokensOut: number; costUsd: number };

const SCRIPT: Partial<Record<LangId, RegExp>> = { te: /[\u0C00-\u0C7F]/, hi: /[\u0900-\u097F]/, ta: /[\u0B80-\u0BFF]/ };

/* Texts written in the wrong script (e.g. English when Telugu was asked for) */
function scriptProblems(language: LangId, style: WritingStyle, texts: string[]) {
  const re = SCRIPT[language];
  if (!re || style === "roman") return [];
  const wrong = texts.filter((t) => t.trim().length > 12 && !re.test(t));
  return wrong.length ? [`${wrong.length} piece(s) are not in the required script, for example: "${wrong[0].slice(0, 60)}"`] : [];
}

/* Numbers above 10 that do not appear in the transcript are treated as invented */
function numberSet(text: string) {
  return new Set((text.match(/\d[\d,]*(?:\.\d+)?/g) ?? []).map((n) => n.replace(/,/g, "")));
}
function numberProblems(transcript: string, texts: string[]) {
  const known = numberSet(transcript);
  const bad = new Set<string>();
  for (const t of texts) {
    for (const n of numberSet(t.replace(/^\s*\d+\s*\//, ""))) {
      if (Number(n) > 10 && !known.has(n)) bad.add(n);
    }
  }
  return bad.size ? [`these numbers are not in the transcript: ${[...bad].join(", ")}`] : [];
}

/* Calls the model and validates its JSON. Retries once, telling the model what was wrong. */
async function ask<T>(
  prompt: { system: string; user: string },
  schema: z.ZodType<T>,
  maxTokens: number,
  usage: Usage[],
  check: (v: T) => string[] = () => [],
): Promise<T> {
  let lastError: unknown;
  let feedback = "";
  for (let attempt = 1; attempt <= 2; attempt++) {
    const res: LlmResult = await complete({ ...prompt, user: prompt.user + feedback, maxTokens });
    usage.push(res);
    try {
      const value = schema.parse(extractJson(res.text));
      const problems = check(value);
      if (problems.length && attempt === 1) {
        console.warn("model reply had problems, retrying:", problems.join("; "));
        feedback = `\n\nYour previous reply had problems: ${problems.join("; ")}. Write it again and fix them.`;
        lastError = new Error(problems.join("; "));
        continue;
      }
      if (problems.length) console.warn("accepting reply with problems after retry:", problems.join("; "));
      return value;
    } catch (e) {
      lastError = e;
      console.error(`model reply rejected (attempt ${attempt})`, (e as Error).message.slice(0, 300), res.text.slice(0, 400));
    }
  }
  throw lastError;
}

function numbered(segments: Segment[]) {
  const out: string[] = [];
  let size = 0;
  for (let i = 0; i < segments.length; i++) {
    const line = `${i + 1} [${segments[i].at}] ${segments[i].text}`;
    size += line.length;
    if (size > MAX_TRANSCRIPT_CHARS) break;
    out.push(line);
  }
  return out.join("\n");
}

function plain(segments: Segment[]) {
  return segments.map((s) => s.text).join("\n").slice(0, MAX_TRANSCRIPT_CHARS);
}

/* About 2.5 spoken words a second, kept to the 30 to 60 second Shorts range */
function speakingSeconds(text: string) {
  const words = text.trim().split(/\s+/).length;
  return Math.max(20, Math.min(60, Math.round(words / 2.5)));
}

async function loadProject(projectId: string) {
  const admin = createAdmin();
  const { data: project } = await admin
    .from("projects")
    .select("id, user_id, status, content_language, writing_style")
    .eq("id", projectId)
    .single();
  const { data: tr } = await admin.from("transcripts").select("segments, edited_segments").eq("project_id", projectId).single();
  const segments = ((tr?.edited_segments ?? tr?.segments) as Segment[] | null) ?? [];
  return { admin, project: project!, segments, language: project!.content_language as LangId, style: project!.writing_style as WritingStyle };
}

/** Writes the whole week of content for a project in "generating" state, then marks it ready. */
export async function generateWeek(projectId: string) {
  const { admin, project, segments, language, style } = await loadProject(projectId);
  if (project.status !== "generating") return;
  const usage: Usage[] = [];

  try {
    if (segments.length === 0) throw new Error("The transcript is empty.");
    const transcriptText = plain(segments);
    const [shortsRes, postsRes] = await Promise.all([
      ask(shortsPrompt(language, style, numbered(segments)), ShortsSchema, 12000, usage, (v) => {
        const texts = v.shorts.flatMap((x) => [x.hook, x.body]);
        return [...scriptProblems(language, style, texts), ...numberProblems(transcriptText, [...texts, ...v.shorts.map((x) => x.caption)])];
      }),
      ask(postsPrompt(language, style, transcriptText), PostsSchema, 9000, usage, (v) => {
        const texts = [...v.linkedin, ...v.x, ...v.thread];
        return [...scriptProblems(language, style, texts), ...numberProblems(transcriptText, texts)];
      }),
    ]);

    const clampLine = (n: number) => Math.min(Math.max(1, n), segments.length);
    const clock = (sec: number) => {
      const t = Math.max(0, Math.floor(sec));
      const h = Math.floor(t / 3600);
      const mm = String(Math.floor((t % 3600) / 60)).padStart(2, "0");
      const ss = String(t % 60).padStart(2, "0");
      return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
    };
    const output: WeekOutput = {
      shorts: shortsRes.shorts.slice(0, 10).map((s) => {
        let from = lineNumber(s.from_line);
        let to = lineNumber(s.to_line);
        if (from === null && to === null) [from, to] = bestSpan(segments, `${s.hook} ${s.body}`);
        from ??= to!;
        to ??= from;
        let a = clampLine(Math.min(from, to));
        let b = clampLine(Math.max(from, to));
        // A complete thought needs context: widen spans shorter than 3 lines
        while (b - a < 2 && (a > 1 || b < segments.length)) {
          if (b < segments.length) b++;
          else a--;
        }
        return {
          hook: s.hook.trim(),
          body: s.body.trim(),
          cta: s.cta.trim(),
          caption: s.caption.trim(),
          from: `${segments[a - 1].at}–${clock(segments[b - 1].end || segments[b - 1].start)}`,
          seconds: speakingSeconds(`${s.hook} ${s.body} ${s.cta}`),
          fromLine: a,
          toLine: b,
        };
      }),
      posts: [
        ...postsRes.linkedin.slice(0, 3).map((text) => ({ channel: "LinkedIn" as const, text: text.trim() })),
        ...postsRes.x.slice(0, 3).map((text) => ({ channel: "X" as const, text: text.trim() })),
      ],
      thread: postsRes.thread.slice(0, 8).map((t) => t.replace(/^(hook|point\s*\d+|cta)\s*:\s*/i, "").trim()),
      hashtags: postsRes.hashtags.slice(0, 10).map((h) => h.trim()),
    };

    await admin.from("generations").insert({
      project_id: projectId,
      user_id: project.user_id,
      model: usage[0]?.model ?? "unknown",
      prompt_version: PROMPT_VERSION,
      output,
      tokens_in: usage.reduce((n, u) => n + u.tokensIn, 0),
      tokens_out: usage.reduce((n, u) => n + u.tokensOut, 0),
      cost_usd: Math.round(usage.reduce((n, u) => n + u.costUsd, 0) * 10000) / 10000,
    });
    await admin.from("projects").update({ status: "ready", error: null }).eq("id", projectId).eq("status", "generating");
  } catch (e) {
    console.error("generation failed", e);
    // Back to the transcript screen, with a message, so the creator can try again
    await admin
      .from("projects")
      .update({ status: "review", error: "Writing didn't finish. Tap Write my week to try again." })
      .eq("id", projectId)
      .eq("status", "generating");
  }
}

/** Rewrites one Short or one post in place on the latest generation. */
export async function rewriteItem(projectId: string, kind: "short" | "post", index: number) {
  const { admin, segments, language, style } = await loadProject(projectId);
  const { data: gen } = await admin
    .from("generations")
    .select("id, output, tokens_in, tokens_out, cost_usd")
    .eq("project_id", projectId)
    .order("created_at", { ascending: false })
    .limit(1)
    .single();
  if (!gen) throw new Error("Nothing to rewrite yet");
  const output = gen.output as WeekOutput;
  const usage: Usage[] = [];

  if (kind === "short") {
    const s = output.shorts[index];
    if (!s) throw new Error("No such script");
    const lines = numbered(segments.slice(s.fromLine - 1, s.toLine));
    const res = await ask(
      rewriteShortPrompt(language, style, lines, `${s.hook}\n${s.body}\n${s.cta}`),
      z.object({ hook: Written, body: Written, cta: z.string().default(""), caption: z.string().default("") }),
      2500,
      usage,
    );
    output.shorts[index] = { ...s, ...res, seconds: speakingSeconds(`${res.hook} ${res.body} ${res.cta}`) };
  } else {
    const p = output.posts[index];
    if (!p) throw new Error("No such post");
    const res = await ask(rewritePostPrompt(language, style, plain(segments), p.channel, p.text), z.object({ text: Written }), 2500, usage);
    output.posts[index] = { ...p, text: res.text.trim() };
  }

  await admin
    .from("generations")
    .update({
      output,
      tokens_in: (gen.tokens_in ?? 0) + usage.reduce((n, u) => n + u.tokensIn, 0),
      tokens_out: (gen.tokens_out ?? 0) + usage.reduce((n, u) => n + u.tokensOut, 0),
      cost_usd: Math.round((Number(gen.cost_usd ?? 0) + usage.reduce((n, u) => n + u.costUsd, 0)) * 10000) / 10000,
    })
    .eq("id", gen.id);
  return kind === "short" ? output.shorts[index] : output.posts[index];
}
