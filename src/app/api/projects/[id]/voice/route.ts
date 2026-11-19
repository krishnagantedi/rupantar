import { NextResponse } from "next/server";
import type { WeekOutput } from "@/lib/server/generation";
import { speak, speakAs, VOICES, type VoiceId } from "@/lib/server/tts";
import { createAdmin, createClient } from "@/lib/supabase/server";
import type { LangId } from "@/lib/prefs";

export const maxDuration = 60;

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

  const script = [short.hook, short.body, short.cta].filter(Boolean).join(" ");
  try {
    const language = project.content_language as LangId;
    const { audio } = myVoice ? await speakAs(script, myVoice, language) : await speak(script, language, voice as VoiceId);
    const costInr = (script.length / 10000) * 30;
    output.voices = (output.voices ?? 0) + 1;
    await admin.from("generations").update({ output }).eq("id", gen.id);
    console.log("voice", id, body.index, voice, `₹${costInr.toFixed(2)}`);
    // Caption chunks of about four words, in the order they're spoken
    const words = script.split(/\s+/).filter(Boolean);
    const chunks: string[] = [];
    for (let i = 0; i < words.length; i += 4) chunks.push(words.slice(i, i + 4).join(" "));
    return NextResponse.json({ audio, chunks, scenes: storyboard(short.hook, short.body, short.cta), hook: short.hook });
  } catch (e) {
    console.error("voice failed", e);
    return NextResponse.json({ error: "The AI voice didn't work. Try again." }, { status: 502 });
  }
}

type Scene = { type: "title" | "number" | "keywords" | "cta"; text: string; number?: string; words?: string[] };

const NUMBER = /(?:[$₹€]\s?)?\d[\d,]*(?:\.\d+)?\s?(?:%|k|K|lakh|lakhs|crore|cr|L)?/;
const STOP = new Set(["that", "this", "with", "from", "have", "your", "they", "will", "what", "when", "just", "only", "into", "like", "then", "also", "more", "very"]);

/** Picks an animation for each sentence: the hook as a title, numbers as a counter, English key terms as pills, the CTA last */
function storyboard(hook: string, body: string, cta: string): Scene[] {
  const scenes: Scene[] = [{ type: "title", text: hook }];
  const sentences = body.split(/(?<=[.!?।])\s+/).map((x) => x.trim()).filter(Boolean);
  for (const s of sentences) {
    const n = s.match(NUMBER);
    if (n && /[$₹%,]|\d{3,}|lakh|crore/i.test(n[0])) {
      scenes.push({ type: "number", text: s, number: n[0].trim() });
      continue;
    }
    // English terms inside Tenglish are usually the key ideas
    const words = [...new Set((s.match(/[A-Za-z][A-Za-z'-]{3,}(?:\s+[A-Za-z][A-Za-z'-]{2,})?/g) ?? []).filter((w) => !STOP.has(w.toLowerCase())))].slice(0, 3);
    scenes.push(words.length ? { type: "keywords", text: s, words } : { type: "title", text: s });
  }
  if (cta) scenes.push({ type: "cta", text: cta });
  return scenes;
}
