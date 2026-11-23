import { NextResponse } from "next/server";
import { scribeReady, scribeWords } from "@/lib/server/scribe";
import { createClient } from "@/lib/supabase/server";
import { startMeter } from "@/lib/server/meter";
import { allowance, record } from "@/lib/server/usage";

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

  const { data: me } = await supabase.auth.getClaims();
  const userId = me?.claims?.sub as string;
  const left = await allowance(userId, me?.claims?.email as string | undefined);
  // Out of exact-timing minutes: the phone falls back to its own timing
  if (left.secondsLeft <= 0) return NextResponse.json({ error: "Caption timing minutes are used up for this month." }, { status: 402 });
  const audio = await request.blob();
  if (audio.size < 1000 || audio.size > MAX_BYTES) return NextResponse.json({ error: "Audio too large." }, { status: 413 });
  const language = project.content_language ?? "en";
  try {
    const meter = startMeter();
    const words = await scribeWords(new Blob([audio], { type: /webm|wav/.test(audio.type) ? audio.type : "audio/mp4" }), LANG[language] ?? "en");
    const seconds = words.length ? Math.ceil(words[words.length - 1].endMs / 1000) : 0;
    await record({ userId, projectId: id, kind: "captions", seconds, usd: meter.usd });
    return NextResponse.json({ words, textOk: language === "en" || project.writing_style === "native" });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Word timing failed." }, { status: 502 });
  }
}
