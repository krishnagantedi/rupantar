import { NextResponse } from "next/server";
import type { WeekOutput } from "@/lib/server/generation";
import { speak, VOICES, type VoiceId } from "@/lib/server/tts";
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
  const voice = (body?.voice ?? "male") as VoiceId;
  if (typeof body?.index !== "number" || !(voice in VOICES)) return NextResponse.json({ error: "Bad request" }, { status: 400 });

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
    const { audio, costInr } = await speak(script, project.content_language as LangId, voice);
    output.voices = (output.voices ?? 0) + 1;
    await admin.from("generations").update({ output }).eq("id", gen.id);
    console.log("voice", id, body.index, voice, `₹${costInr.toFixed(2)}`);
    // Caption chunks of about four words, in the order they're spoken
    const words = script.split(/\s+/).filter(Boolean);
    const chunks: string[] = [];
    for (let i = 0; i < words.length; i += 4) chunks.push(words.slice(i, i + 4).join(" "));
    // Scenes: the hook, each sentence of the body, then the closing line
    const sentences = short.body.split(/(?<=[.!?।])\s+/).map((x) => x.trim()).filter(Boolean);
    const scenes = [short.hook, ...sentences, short.cta].filter(Boolean);
    return NextResponse.json({ audio, chunks, scenes, hook: short.hook });
  } catch (e) {
    console.error("voice failed", e);
    return NextResponse.json({ error: "The AI voice didn't work. Try again." }, { status: 502 });
  }
}
