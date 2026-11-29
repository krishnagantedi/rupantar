import "server-only";
import { speedUp } from "@/lib/server/tempo";
import { scribeReady, scribeWords } from "@/lib/server/scribe";
import type { LangId } from "@/lib/prefs";
import { addSpend } from "@/lib/server/spend";
import { charge } from "@/lib/server/meter";

const LANG: Record<LangId, string> = { te: "te-IN", hi: "hi-IN", ta: "ta-IN", en: "en-IN" };
// Bulbul v3 voices offered in the app
export const VOICES = { male: "shubh", female: "priya" } as const;
export type VoiceId = keyof typeof VOICES;
// Gemini TTS voices, steered line by line with a style ("excited", "curious"...)
export const EXPRESSIVE = { xmale: "Puck", xfemale: "Laomedeia" } as const;
export type ExpressiveId = keyof typeof EXPRESSIVE;
type Speaker = { stock?: VoiceId; cloneId?: string; gemini?: string };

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

/* ---------- line-by-line voice, for expressive delivery ---------- */

/** Pulls the 16-bit PCM samples and sample rate out of a WAV file */
function pcmOf(wav: Buffer): { rate: number; data: Buffer } {
  let rate = 24000;
  let off = 12;
  while (off + 8 <= wav.length) {
    const id = wav.toString("ascii", off, off + 4);
    const size = wav.readUInt32LE(off + 4);
    if (id === "fmt ") rate = wav.readUInt32LE(off + 12);
    if (id === "data") return { rate, data: wav.subarray(off + 8, Math.min(wav.length, off + 8 + size)) };
    off += 8 + size + (size % 2);
  }
  return { rate, data: wav.subarray(44) };
}

function wavFile(pcm: Buffer, rate: number) {
  const h = Buffer.alloc(44);
  h.write("RIFF", 0);
  h.writeUInt32LE(36 + pcm.length, 4);
  h.write("WAVEfmt ", 8);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20);
  h.writeUInt16LE(1, 22);
  h.writeUInt32LE(rate, 24);
  h.writeUInt32LE(rate * 2, 28);
  h.writeUInt16LE(2, 32);
  h.writeUInt16LE(16, 34);
  h.write("data", 36);
  h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}

const RATE = 24000;

/** One line as WAV, in a stock voice or the creator's cloned voice, at its own pace */
async function lineWav(text: string, language: LangId, pace: number, voice: Speaker, style = "") {
  if (voice.gemini) return geminiWav(text, voice.gemini, pace, style);
  if (voice.cloneId) {
    const form = new FormData();
    form.append("text", text.slice(0, 1000));
    form.append("voice_id", voice.cloneId);
    form.append("language_code", LANG[language]);
    form.append("output_audio_codec", "wav");
    form.append("speech_sample_rate", String(RATE));
    form.append("pace", String(pace));
    form.append("enable_text_normalization", "true");
    const res = await fetch("https://api.sarvam.ai/voices/clone", { method: "POST", headers: KEY(), body: form, signal: AbortSignal.timeout(30_000) });
    const body = await res.text();
    if (!res.ok) throw new VoiceError(res.status, body.slice(0, 300));
    charge((text.length / 10000) * 30 / 88, "voice");
    const j = JSON.parse(body) as { audio_b64?: string; audio?: string };
    return Buffer.from(j.audio_b64 ?? j.audio ?? "", "base64");
  }
  const res = await fetch("https://api.sarvam.ai/text-to-speech", {
    method: "POST",
    signal: AbortSignal.timeout(30_000),
    headers: { ...KEY(), "Content-Type": "application/json" },
    body: JSON.stringify({
      text: text.slice(0, 2500),
      target_language_code: LANG[language],
      speaker: VOICES[voice.stock ?? "male"],
      model: "bulbul:v3",
      pace,
      speech_sample_rate: RATE,
      output_audio_codec: "wav",
    }),
  });
  const body = await res.text();
  if (!res.ok) throw new VoiceError(res.status, body.slice(0, 300));
  charge((text.length / 10000) * 30 / 88, "voice"); // Bulbul v3: ₹30 per 10,000 characters
  return Buffer.from(((JSON.parse(body) as { audios?: string[] }).audios ?? [])[0] ?? "", "base64");
}

/** One line from Gemini TTS, told how to sound. Returns WAV (24 kHz mono 16-bit). */
async function geminiWav(text: string, voiceName: string, pace: number, style: string) {
  const model = process.env.GEMINI_TTS_MODEL || "gemini-3.8-flash-tts";
  const tempo = pace >= 1.15 ? "quick, punchy pace" : pace <= 1 ? "unhurried pace" : "brisk pace";
  // One steady voice for the whole take: the owner found per-line acting (high on some lines, low on others) unnatural
  const how = `${style || "warm, confident, natural"}; ${tempo}; like a confident Indian creator talking to camera in one continuous take: the same steady pitch, tone and energy from the first word to the last, no sudden rises, no shouting, no whispering, not reading`;
  const send = (body: object) =>
    fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "x-goog-api-key": process.env.GEMINI_API_KEY!, "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(60_000),
    });
  let res = await send({
    contents: [{ role: "user", parts: [{ text: text.slice(0, 3000), speech_metadata: { style: how } }] }],
    generationConfig: { responseModalities: ["AUDIO"], speechConfig: { voiceConfig: { voice: voiceName } } },
  });
  if (res.status === 400) {
    // Older request shape: style as a spoken-direction prefix, prebuilt voice config
    console.warn("Gemini TTS rejected new shape:", (await res.text()).slice(0, 300));
    res = await send({
      contents: [{ parts: [{ text: `Say this (${how}): ${text.slice(0, 3000)}` }] }],
      generationConfig: { responseModalities: ["AUDIO"], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName } } } },
    });
  }
  const body = await res.text();
  if (!res.ok) throw new VoiceError(res.status, `gemini ${body.slice(0, 1200)}`);
  const part = (JSON.parse(body) as { candidates?: { content?: { parts?: { inlineData?: { data?: string; mimeType?: string } }[] } }[] })
    .candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data)?.inlineData;
  if (!part?.data) throw new VoiceError(502, "gemini: no audio");
  const bytes = Buffer.from(part.data, "base64");
  // $9 per million audio tokens at 25 tokens a second (24 kHz 16-bit = 48,000 bytes a second), plus a little for text
  await addSpend(((bytes.length / 48000) * 25 * 9 + text.length * 0.5) / 1e6, "voice");
  if (bytes.toString("ascii", 0, 4) === "RIFF") return bytes;
  // Raw PCM (audio/L16;rate=24000): wrap it so it reads like the others
  const rate = Number((part.mimeType ?? "").match(/rate=(\d+)/)?.[1] ?? RATE);
  return wavFile(bytes, rate);
}

export type SpokenLine = { say: string; pace: number; pause: number; style?: string };

/**
 * Voices each line separately (its own pace), joins them with real pauses, and reports
 * exactly when each line starts and ends so the visuals can land on it.
 */
/**
 * Gemini reads the whole script in one go (natural flow, one request), then the line boundaries
 * are found from the pauses between lines so scenes stay in sync.
 */
async function performWhole(lines: SpokenLine[], voiceName: string, language?: LangId) {
  const script = lines.map((l) => l.say.trim()).join("\n");
  const moods = [...new Set(lines.map((l) => l.style).filter(Boolean))].slice(0, 3).join("; ");
  let wav: Buffer | null = null;
  for (let attempt = 0; attempt < 2 && !wav; attempt++) {
    try {
      wav = await geminiWav(script, voiceName, 1.12, `clear, upbeat short-video narration in ONE consistent tone for the whole script (overall feel: ${moods || "confident"}); do not change voice, pitch or energy between lines; a clear pause of about one second after each line, short natural pauses inside lines`);
    } catch (e) {
      // One retry after Google's suggested wait when we hit a per-minute limit
      const msg = e instanceof Error ? e.message : "";
      if (attempt === 0 && e instanceof VoiceError && e.status === 429 && !/per ?day|daily/i.test(msg)) {
        const wait = Number(msg.match(/retry(?:Delay)?\D{0,6}(\d+)/i)?.[1] ?? 8);
        await new Promise((r) => setTimeout(r, Math.min(15, wait) * 1000));
        continue;
      }
      throw e;
    }
  }
  if (!wav) throw new VoiceError(502, "gemini: no audio");
  const { data, rate } = pcmOf(wav);
  const pcm = rate === RATE ? data : resample(data, rate, RATE);
  const n = Math.floor(pcm.length / 2);

  // Loudness in 20 ms frames, then runs of quiet frames = pauses
  const frame = Math.round(RATE * 0.02);
  const levels: number[] = [];
  for (let i = 0; i + frame <= n; i += frame) {
    let sum = 0;
    for (let j = 0; j < frame; j++) {
      const v = pcm.readInt16LE((i + j) * 2);
      sum += v * v;
    }
    levels.push(Math.sqrt(sum / frame));
  }
  const loud = [...levels].sort((a, b) => a - b)[Math.floor(levels.length * 0.9)] || 1;
  const quiet = levels.map((v) => v < loud * 0.06);
  const gaps: { mid: number; len: number }[] = [];
  for (let i = 0; i < quiet.length; ) {
    if (!quiet[i]) { i++; continue; }
    let j = i;
    while (j < quiet.length && quiet[j]) j++;
    if (j - i >= 6 && i > 0 && j < quiet.length) gaps.push({ mid: Math.round((i + j) / 2) * frame, len: j - i });
    i = j;
  }
  // Choose all line breaks together: each break should sit on a long pause near where the text says it
  // should be. Picking them one by one let a single wrong pick (a comma) push every later scene off.
  const chars = lines.map((l) => Math.max(1, l.say.length));
  const total = chars.reduce((a, b) => a + b, 0);
  const expect: number[] = [];
  let acc = 0;
  for (let k = 0; k < lines.length - 1; k++) {
    acc += chars[k];
    expect.push((acc / total) * n);
  }
  const avgLine = n / lines.length;
  type Cand = { mid: number; len: number; only?: number };
  // Real pauses, plus a fallback point at each expected position (used only if no pause fits)
  const cands: Cand[] = [...gaps, ...expect.map((e, k) => ({ mid: Math.round(e), len: 0, only: k }))].sort((a, b) => a.mid - b.mid);
  const score = (c: Cand, k: number) => {
    if (c.only !== undefined) return c.only === k ? 2 : -1e9;
    const off = Math.abs(c.mid - expect[k]) / avgLine; // 1 = a whole line's length away
    if (off > 0.9) return -1e9;
    return c.len - off * 30; // a long pause wins, but not if it's far from where the line should end
  };
  const K = expect.length, C = cands.length;
  const best: number[][] = Array.from({ length: K }, () => new Array(C).fill(-Infinity));
  const from: number[][] = Array.from({ length: K }, () => new Array(C).fill(-1));
  for (let j = 0; j < C; j++) best[0][j] = score(cands[j], 0);
  for (let k = 1; k < K; k++)
    for (let j = 0; j < C; j++) {
      const sc = score(cands[j], k);
      if (sc <= -1e8) continue;
      for (let i = 0; i < j; i++) {
        if (cands[i].mid >= cands[j].mid || best[k - 1][i] === -Infinity) continue;
        const v = best[k - 1][i] + sc;
        if (v > best[k][j]) {
          best[k][j] = v;
          from[k][j] = i;
        }
      }
    }
  let cuts: number[] = expect.map((e) => Math.round(e));
  if (K > 0) {
    let j = best[K - 1].reduce((bi, v, i, arr) => (v > arr[bi] ? i : bi), 0);
    if (best[K - 1][j] > -1e8) {
      const picked: number[] = [];
      for (let k = K - 1; k >= 0 && j >= 0; k--) {
        picked.unshift(cands[j].mid);
        j = from[k][j];
      }
      if (picked.length === K) cuts = picked;
    }
  }
  // Better still: listen to the voice and cut where each line's last word ends and the next one's first word starts
  const heardCuts = language ? await cutsByHearing(lines, pcm, language).catch((e) => {
    console.warn("line timing by hearing failed, using pauses", e);
    return null;
  }) : null;
  if (heardCuts) cuts = heardCuts;
  console.log("expressive line timing", heardCuts ? "heard" : "pauses");
  const lead = Math.round(RATE * 0.08);
  const edges = [0, ...cuts, n];
  const timings = lines.map((_, k) => ({ startMs: Math.round(((edges[k] + lead) / RATE) * 1000), endMs: Math.round(((edges[k + 1] + lead) / RATE) * 1000) }));
  const out = Buffer.concat([Buffer.alloc(lead * 2), pcm.subarray(0, n * 2), Buffer.alloc(Math.round(RATE * 0.3) * 2)]);
  return { wav: wavFile(out, RATE).toString("base64"), timings, durationMs: Math.round((out.length / 2 / RATE) * 1000) };
}

export async function performLines(lines: SpokenLine[], language: LangId, voice: Speaker) {
  if (voice.gemini) return performWhole(lines, voice.gemini, language);
  const wavs: Buffer[] = new Array(lines.length);
  // A few lines at a time keeps it quick without tripping rate limits
  for (let i = 0; i < lines.length; i += 4) {
    await Promise.all(
      lines.slice(i, i + 4).map(async (l, j) => {
        // A touch quicker than the director asked: Shorts need energy
        const pace = Math.min(1.3, Math.max(0.95, (l.pace || 1) * 1.08));
        wavs[i + j] = await lineWav(l.say, language, pace, voice, l.style);
      }),
    );
  }
  const parts: Buffer[] = [];
  const timings: { startMs: number; endMs: number }[] = [];
  let samples = Math.round(RATE * 0.08); // a breath before the first line
  parts.push(Buffer.alloc(samples * 2));
  wavs.forEach((w, i) => {
    const { data, rate } = pcmOf(w);
    const n = Math.floor(data.length / 2);
    const start = samples;
    // Different rates shouldn't happen (we ask for 24 kHz), but keep timing right if they do
    const scaled = rate === RATE ? data : resample(data, rate, RATE);
    parts.push(scaled);
    samples += rate === RATE ? n : Math.floor(scaled.length / 2);
    timings.push({ startMs: Math.round((start / RATE) * 1000), endMs: Math.round((samples / RATE) * 1000) });
    const pause = Math.round(RATE * (Math.min(500, Math.max(60, (lines[i].pause || 250) * 0.6)) / 1000));
    parts.push(Buffer.alloc(pause * 2));
    samples += pause;
  });
  const pcm = Buffer.concat(parts);
  return { wav: wavFile(pcm, RATE).toString("base64"), timings, durationMs: Math.round((samples / RATE) * 1000) };
}

/**
 * Line breaks (in samples) from the words Scribe hears in one long take. The script says how many words each
 * line has; near each expected word count we cut at the longest gap between two heard words, so a comma pause
 * inside a line can't pull a scene early. Null when the hearing doesn't match the script well enough.
 */
async function cutsByHearing(lines: SpokenLine[], pcm: Buffer, language: LangId): Promise<number[] | null> {
  if (!scribeReady() || lines.length < 2) return null;
  const heard = await scribeWords(new Blob([new Uint8Array(wavFile(pcm, RATE))], { type: "audio/wav" }), language);
  const counts = lines.map((l) => Math.max(1, l.say.trim().split(/\s+/).filter(Boolean).length));
  const total = counts.reduce((a, b) => a + b, 0);
  const N = heard.length;
  // Scribe may split or join words a little, but not by half
  if (N < lines.length * 2 || N < total * 0.5 || N > total * 1.8) return null;
  const cuts: number[] = [];
  let acc = 0, prev = 0;
  for (let k = 0; k < lines.length - 1; k++) {
    acc += counts[k];
    const expect = Math.round((acc / total) * N);
    const reach = Math.max(2, Math.round(N / total * 2));
    let best = -1, bestScore = -Infinity;
    for (let j = Math.max(prev + 1, expect - reach); j <= Math.min(N - 1, expect + reach); j++) {
      const gap = heard[j].startMs - heard[j - 1].endMs;
      const score = gap - Math.abs(j - expect) * 60;
      if (score > bestScore) {
        bestScore = score;
        best = j;
      }
    }
    if (best < 0) return null;
    prev = best;
    // Cut just before the next line's first word (the pause belongs to the line that ends)
    const atMs = Math.max(heard[best - 1].endMs + 20, heard[best].startMs - 90);
    cuts.push(Math.round((atMs / 1000) * RATE));
  }
  return cuts;
}

/** Simple linear resampling of 16-bit mono PCM */
function resample(data: Buffer, from: number, to: number) {
  const n = Math.floor(data.length / 2);
  const m = Math.floor((n * to) / from);
  const out = Buffer.alloc(m * 2);
  for (let i = 0; i < m; i++) {
    const x = (i * from) / to;
    const a = Math.min(n - 1, Math.floor(x));
    const b = Math.min(n - 1, a + 1);
    const f = x - a;
    out.writeInt16LE(Math.round(data.readInt16LE(a * 2) * (1 - f) + data.readInt16LE(b * 2) * f), i * 2);
  }
  return out;
}

/** The finished voice made quicker (pitch kept), with every line's timing moved to match */
export function faster<T extends { wav: string; timings: { startMs: number; endMs: number }[]; durationMs: number }>(v: T, factor: number): T {
  if (!(factor > 1.01)) return v;
  const { rate, data } = pcmOf(Buffer.from(v.wav, "base64"));
  const sped = speedUp(data, factor);
  return {
    ...v,
    wav: wavFile(sped, rate).toString("base64"),
    timings: v.timings.map((t) => ({ startMs: Math.round(t.startMs / factor), endMs: Math.round(t.endMs / factor) })),
    durationMs: Math.round(v.durationMs / factor),
  };
}
