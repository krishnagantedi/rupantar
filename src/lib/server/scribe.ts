import "server-only";
import { charge } from "@/lib/server/meter";

// ElevenLabs Scribe speech-to-text: the moment each word is said. Docs: https://elevenlabs.io/docs/api-reference/speech-to-text/convert
export type TimedWord = { text: string; startMs: number; endMs: number };

export function scribeReady() {
  return Boolean(process.env.ELEVENLABS_API_KEY);
}

export async function scribeWords(audio: Blob, language: string): Promise<TimedWord[]> {
  const form = new FormData();
  form.append("model_id", process.env.SCRIBE_MODEL || "scribe_v2");
  form.append("file", audio, /webm/.test(audio.type) ? "clip.webm" : /wav/.test(audio.type) ? "clip.wav" : "clip.m4a");
  form.append("language_code", language);
  form.append("timestamps_granularity", "word");
  form.append("tag_audio_events", "false");
  const res = await fetch("https://api.elevenlabs.io/v1/speech-to-text", {
    method: "POST",
    headers: { "xi-api-key": process.env.ELEVENLABS_API_KEY! },
    body: form,
    cache: "no-store",
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Scribe failed: ${res.status} ${body.slice(0, 400)}`);
  }
  const out = (await res.json()) as { words?: { text: string; start: number; end: number; type?: string }[] };
  // Scribe bills by audio length ($0.20 an hour); the last word's end is close enough
  const lastEnd = Math.max(0, ...(out.words ?? []).map((w) => w.end ?? 0));
  charge(((lastEnd + 0.5) / 3600) * 0.2, "captions");
  return (out.words ?? [])
    .filter((w) => (w.type ?? "word") === "word" && w.text.trim())
    .map((w) => ({ text: w.text.trim(), startMs: Math.round(w.start * 1000), endMs: Math.round(w.end * 1000) }));
}
