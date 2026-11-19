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

/* ---------- the creator's own voice (Sarvam Instant Voice Cloning, beta) ---------- */

const KEY = () => ({ "api-subscription-key": process.env.SARVAM_API_KEY! });

/** Creates a cloned voice from a recorded sample (10-20 s, one speaker). Returns the Sarvam voice id. */
export async function createVoice(sample: Blob, name: string, language: LangId) {
  const form = new FormData();
  form.append("file", sample, "sample.wav");
  form.append("name", name.slice(0, 100) || "Creator voice");
  form.append("language", LANG[language]);
  form.append("remove_background_noise", "true");
  const res = await fetch("https://api.sarvam.ai/voices/create", { method: "POST", headers: KEY(), body: form });
  const text = await res.text();
  if (!res.ok) throw new VoiceError(res.status, text.slice(0, 400));
  const id = (JSON.parse(text) as { data?: { voice_id?: string } }).data?.voice_id;
  if (!id) throw new VoiceError(502, "no voice id");
  return id;
}

export async function deleteVoice(voiceId: string) {
  await fetch(`https://api.sarvam.ai/voices/${encodeURIComponent(voiceId)}`, { method: "DELETE", headers: KEY() }).catch(() => undefined);
}

export class VoiceError extends Error {
  constructor(public status: number, detail: string) {
    super(`Sarvam voice ${status}: ${detail}`);
  }
}

/** Splits text into pieces under the clone API's 1000-character limit, at sentence ends */
function pieces(text: string, max = 950) {
  const out: string[] = [];
  let cur = "";
  for (const s of text.split(/(?<=[.!?।])\s+/)) {
    if ((cur + " " + s).trim().length > max && cur) {
      out.push(cur.trim());
      cur = s;
    } else cur = `${cur} ${s}`;
  }
  if (cur.trim()) out.push(cur.trim());
  return out.map((p) => p.slice(0, 1000));
}

/** Reads a script in the creator's cloned voice. Returns mp3 as base64. */
export async function speakAs(text: string, voiceId: string, language: LangId) {
  const parts: Buffer[] = [];
  for (const piece of pieces(text)) {
    const form = new FormData();
    form.append("text", piece);
    form.append("voice_id", voiceId);
    form.append("language_code", LANG[language]);
    form.append("output_audio_codec", "mp3");
    form.append("speech_sample_rate", "44100");
    form.append("enable_text_normalization", "true");
    const res = await fetch("https://api.sarvam.ai/voices/clone", { method: "POST", headers: KEY(), body: form });
    const body = await res.text();
    if (!res.ok) throw new VoiceError(res.status, body.slice(0, 400));
    const b64 = (JSON.parse(body) as { audio_b64?: string; audio?: string }).audio_b64 ?? (JSON.parse(body) as { audio?: string }).audio;
    if (!b64) throw new VoiceError(502, "no audio");
    parts.push(Buffer.from(b64, "base64"));
  }
  return { audio: Buffer.concat(parts).toString("base64") };
}
