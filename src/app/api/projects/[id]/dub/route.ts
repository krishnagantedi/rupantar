import { NextResponse } from "next/server";
import { startMeter } from "@/lib/server/meter";
import { allowance, creditsMessage, CREDITS, record } from "@/lib/server/usage";
import { z } from "zod";
import type { WeekOutput } from "@/lib/server/generation";
import { complete, extractJson } from "@/lib/server/llm";
import { geminiAllowed } from "@/lib/server/spend";
import { EXPRESSIVE, performLines, type ExpressiveId, type VoiceId } from "@/lib/server/tts";
import { createAdmin, createClient } from "@/lib/supabase/server";
import type { LangId } from "@/lib/prefs";

export const maxDuration = 180;

const VOICES_PER_WRITE = 30; // shared with AI videos
const NAMES: Record<LangId, string> = { te: "Telugu", hi: "Hindi", ta: "Tamil", en: "English" };
const Lines = z.object({ lines: z.array(z.string().min(1).max(220)).min(1).max(16) });

/**
 * Dub: the clip's words translated into another language, spoken by an AI voice,
 * with captions timed to that voice. The app swaps the clip's sound for it.
 * body: { index, language, voice, text }
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: project } = await supabase.from("projects").select("id, status").eq("id", id).maybeSingle();
  if (!project || project.status !== "ready") return NextResponse.json({ error: "Video not found." }, { status: 404 });

  const body = (await request.json().catch(() => null)) as { index?: number; language?: string; voice?: string; text?: string } | null;
  const language = body?.language as LangId;
  const voice = body?.voice ?? "xfemale";
  const text = (body?.text ?? "").trim().slice(0, 4000);
  if (typeof body?.index !== "number" || !(language in NAMES) || text.length < 10) return NextResponse.json({ error: "Bad request" }, { status: 400 });

  const admin = createAdmin();
  const { data: gen } = await admin.from("generations").select("id, output").eq("project_id", id).order("created_at", { ascending: false }).limit(1).single();
  const output = gen?.output as (WeekOutput & { voices?: number }) | undefined;
  if (!gen || !output?.shorts[body.index]) return NextResponse.json({ error: "Short not found." }, { status: 404 });
  const { data: me } = await supabase.auth.getClaims();
  const userId = me?.claims?.sub as string;
  const allowed = await allowance(userId, me?.claims?.email as string | undefined);
  if (allowed.creditsLeft < CREDITS.dub) return NextResponse.json({ error: creditsMessage(allowed, CREDITS.dub), limitReached: true, needsPlan: true }, { status: 402 });
  const meter = startMeter();
  if ((output.voices ?? 0) >= VOICES_PER_WRITE) {
    return NextResponse.json({ error: "You've used all 30 AI voices for this week's Shorts. Write a new week to dub more.", limitReached: true }, { status: 429 });
  }

  let myVoice: string | null = null;
  if (voice === "mine") {
    const { data: prof } = await supabase.from("profiles").select("voice_id").single();
    myVoice = prof?.voice_id ?? null;
    if (!myVoice) return NextResponse.json({ error: "Record your voice once in Profile, My voice, then dub again.", needsVoice: true }, { status: 409 });
  }

  try {
    // 1. Translate for speaking, not for reading: short natural lines a native speaker would say
    const res = await complete({
      system: "You translate spoken video narration. Reply with JSON only.",
      user: `Translate what this speaker says into natural spoken ${NAMES[language]}, the way a creator from that region talks on a Short.
Keep the meaning, numbers and names. Keep common English tech and money words as they are if people say them that way.
${language === "en" ? "" : `Write in ${NAMES[language]} script.`}
Split it into short spoken lines of 6 to 14 words each, in order.

Speaker's words:
${text}

{"lines":["<line>", "..."]}`,
      maxTokens: 1400,
      task: "plan",
    });
    const lines = Lines.parse(extractJson(res.text)).lines;

    // 2. Voice it: expressive (Gemini) while today's limit allows, else the standard voice of the same kind
    const female = voice === "female" || voice === "xfemale";
    const speaker = myVoice
      ? { cloneId: myVoice }
      : voice in EXPRESSIVE && (await geminiAllowed())
        ? { gemini: EXPRESSIVE[voice as ExpressiveId] }
        : { stock: (female ? "female" : "male") as VoiceId };
    const performed = await performLines(
      lines.map((say) => ({ say, pace: 1.05, pause: 200 })),
      language,
      speaker,
    );

    // 3. Captions: each line in word groups, spread over that line's time
    const captions: { text: string; startMs: number; endMs: number }[] = [];
    lines.forEach((line, i) => {
      const t = performed.timings[i];
      if (!t) return;
      const words = line.split(/\s+/).filter(Boolean);
      const groups: string[] = [];
      for (let w = 0; w < words.length; w += 3) groups.push(words.slice(w, w + 3).join(" "));
      const total = groups.reduce((n, g) => n + g.length, 0) || 1;
      let at = t.startMs;
      for (const g of groups) {
        const d = ((t.endMs - t.startMs) * g.length) / total;
        captions.push({ text: g, startMs: Math.round(at), endMs: Math.round(at + d) });
        at += d;
      }
    });

    output.voices = (output.voices ?? 0) + 1;
    await admin.from("generations").update({ output }).eq("id", gen.id);
    console.log("dub", id, body.index, language, "gemini" in speaker ? "gemini-voice" : "sarvam-voice", `${lines.length} lines`);
    return NextResponse.json({
      audio: performed.wav,
      format: "wav",
      durationMs: performed.durationMs,
      captions,
      // Line timings: the phone times each word to the voice
      lines: lines.map((text, i) => ({ text, startMs: performed.timings[i]?.startMs ?? 0, endMs: performed.timings[i]?.endMs ?? 0 })),
    });
  } catch (e) {
    console.error("dub failed", e);
    if (/402|429|quota|credits/i.test(e instanceof Error ? e.message : String(e))) {
      return NextResponse.json({ error: "AI voices have reached today's limit. They're back after 5:30 AM.", limitReached: true }, { status: 503 });
    }
    await record({ userId, projectId: id, kind: "dub", credits: CREDITS.dub, usd: meter.usd, detail: { short: body.index, parts: meter.parts } });
    return NextResponse.json({ error: "The dub didn't work. Try again." }, { status: 502 });
  }
}
