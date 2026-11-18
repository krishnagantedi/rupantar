import "server-only";
import type { LangId } from "@/lib/prefs";

const LANG: Record<LangId, string> = { te: "te-IN", hi: "hi-IN", ta: "ta-IN", en: "en-IN" };
// Bulbul v3 voices offered in the app
export const VOICES = { male: "shubh", female: "priya" } as const;
export type VoiceId = keyof typeof VOICES;

/** Reads a script aloud with Sarvam Bulbul. Returns mp3 as base64 and the cost in rupees. */
export async function speak(text: string, language: LangId, voice: VoiceId) {
  const res = await fetch("https://api.sarvam.ai/text-to-speech", {
    method: "POST",
    headers: { "api-subscription-key": process.env.SARVAM_API_KEY!, "Content-Type": "application/json" },
    body: JSON.stringify({
      text: text.slice(0, 2500),
      target_language_code: LANG[language],
      speaker: VOICES[voice],
      model: "bulbul:v3",
      pace: 1.1,
      output_audio_codec: "mp3",
    }),
  });
  if (!res.ok) throw new Error(`Sarvam TTS ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const body = (await res.json()) as { audios?: string[] };
  const audio = (body.audios ?? []).join("");
  if (!audio) throw new Error("Sarvam TTS returned no audio");
  return { audio, costInr: (text.length / 10000) * 30 };
}
