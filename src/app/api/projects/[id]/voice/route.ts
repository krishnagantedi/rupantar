import { NextResponse } from "next/server";
import type { WeekOutput } from "@/lib/server/generation";
import { z } from "zod";
import { DIRECTOR_VERSION, directorPrompt, TEMPLATES } from "@/prompts/director.v1";
import { jsonrepair } from "jsonrepair";
import { complete, extractJson } from "@/lib/server/llm";
import { pickStyle } from "@/lib/styles";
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

  const body = (await request.json().catch(() => null)) as { index?: number; voice?: string; preset?: string; type?: string } | null;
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
      style: pickStyle(body.preset, body.type),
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
  // The model sometimes gives items as plain strings; accept both
  items: z
    .array(
      z.preprocess(
        (v) => (typeof v === "string" ? { label: v } : v),
        z.object({ icon: z.string().optional().default(""), label: z.coerce.string().optional().default(""), sub: z.coerce.string().optional().default(""), number: z.coerce.string().optional().default("") }),
      ),
    )
    .catch([])
    .optional()
    .default([]),
});
const LineSchema = z.object({ say: z.string().min(2), pace: z.coerce.number().catch(1), pause: z.coerce.number().catch(300), scene: SceneSchema });
// Bad lines are dropped rather than failing the whole plan
const PlanSchema = z.object({
  theme: z.enum(["dark", "light"]).catch("dark"),
  lines: z
    .array(z.unknown())
    .transform((ls) => ls.map((l) => LineSchema.safeParse(l)).filter((r) => r.success).map((r) => r.data as z.infer<typeof LineSchema>))
    .refine((ls) => ls.length >= 2, "too few usable lines"),
});
type Plan = z.infer<typeof PlanSchema> & { source: string };

async function direct(language: LangId, style: WritingStyle, short: { hook: string; body: string; cta: string }): Promise<Plan> {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await complete({
        system: "You are a motion-graphics director and script editor for Indian creators. Reply with JSON only.",
        user: directorPrompt(language, style, short),
        maxTokens: 6000,
      });
      const plan = PlanSchema.parse(parseLoose(res.text));
      // A plan that drops most of the script isn't usable
      const said = plan.lines.reduce((n, l) => n + l.say.length, 0);
      const script = short.hook.length + short.body.length + short.cta.length;
      if (said < script * 0.5) throw new Error(`plan covers only ${said}/${script} characters`);
      for (const l of plan.lines) if (!(l.scene.template in TEMPLATES)) l.scene.template = "quote";
      return { ...plan, source: DIRECTOR_VERSION };
    } catch (e) {
      console.error(`director attempt ${attempt} failed`, e);
    }
  }
  return fallbackPlan(short);
}

/** Reads JSON, repairing small mistakes (trailing commas, missing brackets, cut-off endings) */
function parseLoose(text: string): unknown {
  try {
    return extractJson(text);
  } catch {
    const body = text.replace(/<think>[\s\S]*?<\/think>/g, "").replace(/```(?:json)?/g, "");
    const start = body.indexOf("{");
    return JSON.parse(jsonrepair(start >= 0 ? body.slice(start) : body));
  }
}

// Words that suggest an icon, for the backup plan
const ICON_WORDS: [RegExp, string][] = [
  [/\$|dollar|revenue|money|earn|income|profit|paid|pay/i, "dollar"],
  [/₹|rupee|lakh|crore/i, "rupee"],
  [/user|customer|people|audience|creator|follower/i, "users"],
  [/app|phone|mobile/i, "phone"],
  [/time|week|day|month|hour|minute/i, "calendar"],
  [/price|cost|plan|subscription|card|stripe|payment/i, "card"],
  [/ai|model|llm|gpt|claude/i, "sparkle"],
  [/build|code|deploy|develop/i, "code"],
  [/design|ui|colou?r|icon|font/i, "grid"],
  [/search|seo|google|find/i, "search"],
  [/video|youtube|reel|short|podcast/i, "video"],
  [/idea|think|learn/i, "bulb"],
  [/growth|scale|grow|chart|data/i, "chart"],
  [/launch|start|first/i, "rocket"],
  [/comment|reply|chat|message|dm/i, "chat"],
  [/save|keep|bookmark/i, "download"],
  [/goal|target|focus/i, "target"],
];
const IDEAS = ["kinetic", "frame", "stack", "glow", "statement", "editorial", "poster"];
const iconFor = (s: string) => ICON_WORDS.find(([re]) => re.test(s))?.[1] ?? "bulb";

/** Backup plan when the director's reply can't be used: varied scenes picked from the words */
function fallbackPlan(short: { hook: string; body: string; cta: string }): Plan {
  const sentences = [short.hook, ...short.body.split(/(?<=[.!?।])\s+/), short.cta].map((x) => x.trim()).filter(Boolean);
  const used = new Set<string>();
  let last = "";
  const lines = sentences.map((say, i) => {
    const english = [...new Set((say.match(/[A-Za-z$₹][A-Za-z0-9$₹,.%'-]*(?:\s+[A-Za-z][A-Za-z'-]+)?/g) ?? []).map((w) => w.replace(/[-.,]+$/, "")).filter((w) => w.length > 2 && !STOP.has(w.toLowerCase())))];
    const fresh = english.filter((w) => !used.has(w.toLowerCase()));
    fresh.slice(0, 3).forEach((w) => used.add(w.toLowerCase()));
    const n = say.match(NUMBER)?.[0]?.trim() ?? "";
    const icon = iconFor(say);
    let template = "quote";
    if (i === sentences.length - 1) template = "cta";
    else if (n && /[$₹%,]|\d{3,}|lakh|crore/i.test(n)) template = last === "big_number" ? "dots" : "big_number";
    else if (n && /%/.test(n)) template = "donut";
    else if (fresh.length >= 3) template = ["checklist", "numbered", "timeline", "steps"].find((t) => t !== last) ?? "checklist";
    else if (i > 0) template = IDEAS[(i + sentences.length) % IDEAS.length] === last ? IDEAS[(i + 1) % IDEAS.length] : IDEAS[(i + sentences.length) % IDEAS.length];
    last = template;
    const main = fresh[0] ? (fresh[0].split(" ").length === 1 ? `*${fresh[0]}*` : fresh[0]) : "";
    return {
      say,
      pace: i === 0 ? 1.08 : 1,
      pause: 300,
      scene: SceneSchema.parse({
        template,
        icon,
        main:
          template === "cta"
            ? /comment/i.test(say) ? "Comment *below*" : /save/i.test(say) ? "*Save* this" : "Follow for *more*"
            : ["quote", "kinetic", "frame", "stack", "glow", "poster", "editorial"].includes(template)
              ? fresh.slice(0, template === "glow" ? 1 : 3).join(" ") || main
              : main,
        kicker: template === "statement" || template === "big_number" ? fresh.slice(1, 3).join(" · ") : "",
        number: n,
        label: template === "big_number" || template === "dots" ? fresh[0] ?? "" : "",
        items: (template === "donut" ? [{ icon: icon, label: fresh[0] ?? "", number: n }] : fresh.slice(["checklist", "steps", "numbered", "timeline"].includes(template) ? 0 : 1, 4).map((w) => ({ icon: iconFor(w), label: w }))),
      }),
    };
  });
  return { theme: "dark", source: "fallback", lines };
}

const NUMBER = /(?:[$₹€]\s?)?\d[\d,]*(?:\.\d+)?\s?(?:%|k|K|lakh|lakhs|crore|cr|L)?/;
const STOP = new Set(["that", "this", "with", "from", "have", "your", "they", "will", "what", "when", "just", "only", "into", "like", "then", "also", "more", "very"]);

