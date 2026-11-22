import { NextResponse } from "next/server";
import { scribeReady, scribeWords } from "@/lib/server/scribe";
import { createClient } from "@/lib/supabase/server";

export const maxDuration = 60;

const MAX_BYTES = 4_200_000; // under Vercel's 4.5 MB request limit
const LANG: Record<string, string> = { te: "te", hi: "hi", ta: "ta", en: "en" };

/**
 * When each word is said in a piece of the video's audio (the phone sends the audio, m4a).
 * Returns { words: [{text, startMs, endMs}] } from the start of the audio sent, and
 * textOk: whether Scribe's own spelling matches how this creator writes (native script or English).
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!scribeReady()) return NextResponse.json({ error: "Word timing isn't set up." }, { status: 503 });
  const { id } = await params;
  const supabase = await createClient();
  const { data: project } = await supabase.from("projects").select("id, content_language, writing_style").eq("id", id).maybeSingle();
  if (!project) return NextResponse.json({ error: "Video not found." }, { status: 404 });

  const audio = await request.blob();
  if (audio.size < 1000 || audio.size > MAX_BYTES) return NextResponse.json({ error: "Audio too large." }, { status: 413 });
  const language = project.content_language ?? "en";
  try {
    const words = await scribeWords(new Blob([audio], { type: "audio/mp4" }), LANG[language] ?? "en");
    return NextResponse.json({ words, textOk: language === "en" || project.writing_style === "native" });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Word timing failed." }, { status: 502 });
  }
}
