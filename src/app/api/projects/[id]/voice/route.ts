import { NextResponse } from "next/server";
import type { WeekOutput } from "@/lib/server/generation";
import { z } from "zod";
import { DIRECTOR_VERSION, directorPrompt, TEMPLATES } from "@/prompts/director.v1";
import { complete, extractJson } from "@/lib/server/llm";
import { performLines, VOICES, type VoiceId } from "@/lib/server/tts";
import { createAdmin, createClient } from "@/lib/supabase/server";
import type { LangId, WritingStyle } from "@/lib/prefs";

export const maxDuration = 180;

// AI voices per written week (each about ₹1.5)
const VOICES_PER_WRITE = 30;

/** Reads one Short's script aloud for an AI video. The phone puts it over the clip with captions. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: project } = await supabase.from("projects").select("id, status, content_language").eq("id", id).maybeSingle();
  if (!project || project.status !== "ready") return NextResponse.json({ error: "Video not found." }, { status: 404 });

  const body = (await request.json().catch(() => null)) as { index?: number; voice?: string } | null;
  const voice = (body?.voice ?? "male") as VoiceId | "mine";
  if (typeof body?.index !== "number" || !(voice === "mine" || voice in VOICES)) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  let myVoice: string | null = null;
  if (voice === "mine") {
    const { data: profile } = await supabase.from("profiles").select("voice_id").single();
    myVoice = profile?.voice_id ?? null;
    if (!myVoice) return NextResponse.json({ error: "Set up your voice first.", needsVoice: true }, { status: 409 });
  }

  const admin = createAdmin();
  const { data: gen } = await admin
    .from("generations")
    .select("id, output")
    .eq("project_id", id)
    .order("created_at", { ascending: false })
    .limit(1)
    .single();
  const output = gen?.output as (WeekOutput & { voices?: number }) | undefined;
  const short = output?.shorts[body.index];
  if (!gen || !output || !short) return NextResponse.json({ error: "Short not found." }, { status: 404 });
  if ((output.voices ?? 0) >= VOICES_PER_WRITE) {
    return NextResponse.json({ error: "That's the most AI voices for this week. Tap Write again for a fresh set." }, { status: 429 });
  }

  const language = project.content_language as LangId;
  const { data: prefs } = await supabase.from("profiles").select("writing_style").single();
  try {
    // 1. The director turns the script into spoken lines, each with its own animated scene
    const plan = await direct(language, (prefs?.writing_style ?? "mixed") as WritingStyle, short);
    // 2. Each line is voiced separately with its own pace, then joined with real pauses
    const performed = await performLines(plan.lines, language, myVoice ? { cloneId: myVoice } : { stock: voice as VoiceId });
    output.voices = (output.voices ?? 0) + 1;
    await admin.from("generations").update({ output }).eq("id", gen.id);
    const chars = plan.lines.reduce((n, l) => n + l.say.length, 0);
    console.log("ai video", id, body.index, voice, plan.source, `${plan.lines.length} lines`, `₹${((chars / 10000) * 30).toFixed(2)}`);
    return NextResponse.json({
      audio: performed.wav,
      format: "wav",
      theme: plan.theme,
      durationMs: performed.durationMs,
      hook: short.hook,
      lines: plan.lines.map((l, i) => ({ say: l.say, ...performed.timings[i], scene: l.scene })),
    });
  } catch (e) {
    console.error("ai video failed", e);
    return NextResponse.json({ error: "The AI voice didn't work. Try again." }, { status: 502 });
  }
}

/* ---------- the director ---------- */

const SceneSchema = z.object({
  template: z.string(),
  icon: z.string().optional().default(""),
  kicker: z.string().optional().default(""),
  main: z.string().optional().default(""),
  sub: z.string().optional().default(""),
  number: z.coerce.string().optional().default(""),
  label: z.string().optional().default(""),
  value: z.coerce.number().optional().default(0.5),
  good: z.boolean().optional().default(true),
  count: z.coerce.number().optional().default(0),
  notify: z.string().optional().default(""),
  items: z
    .array(z.object({ icon: z.string().optional().default(""), label: z.string().optional().default(""), number: z.coerce.string().optional().default("") }))
    .optional()
    .default([]),
});
const PlanSchema = z.object({
  theme: z.enum(["dark", "light"]).catch("dark"),
  lines: z
    .array(z.object({ say: z.string().min(2), pace: z.coerce.number().catch(1), pause: z.coerce.number().catch(300), scene: SceneSchema }))
    .min(3)
    .max(14),
});
type Plan = z.infer<typeof PlanSchema> & { source: string };

async function direct(language: LangId, style: WritingStyle, short: { hook: string; body: string; cta: string }): Promise<Plan> {
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const res = await complete({
        system: "You are a motion-graphics director and script editor for Indian creators. Reply with JSON only.",
        user: directorPrompt(language, style, short),
        maxTokens: 6000,
      });
      const plan = PlanSchema.parse(extractJson(res.text));
      for (const l of plan.lines) if (!(l.scene.template in TEMPLATES)) l.scene.template = "quote";
      return { ...plan, source: DIRECTOR_VERSION };
    } catch (e) {
      console.error(`director attempt ${attempt} failed`, e);
    }
  }
  // Fallback: one line per sentence with simple scenes
  const sentences = [short.hook, ...short.body.split(/(?<=[.!?।])\s+/), short.cta].map((x) => x.trim()).filter(Boolean);
  return {
    theme: "dark",
    source: "fallback",
    lines: sentences.map((say, i) => {
      const n = say.match(NUMBER)?.[0]?.trim() ?? "";
      const english = (say.match(/[A-Za-z][A-Za-z'-]{3,}/g) ?? []).filter((w) => !STOP.has(w.toLowerCase()));
      const template = i === 0 ? "quote" : i === sentences.length - 1 ? "cta" : n && /[$₹%,]|\d{3,}/.test(n) ? "big_number" : "statement";
      return {
        say,
        pace: i === 0 ? 1.08 : 1,
        pause: 320,
        scene: SceneSchema.parse({ template, main: template === "statement" ? english[0] ?? "" : template === "quote" ? english.slice(0, 4).join(" ") : "", kicker: english.slice(1, 3).join(" "), number: n }),
      };
    }),
  };
}

const NUMBER = /(?:[$₹€]\s?)?\d[\d,]*(?:\.\d+)?\s?(?:%|k|K|lakh|lakhs|crore|cr|L)?/;
const STOP = new Set(["that", "this", "with", "from", "have", "your", "they", "will", "what", "when", "just", "only", "into", "like", "then", "also", "more", "very"]);

