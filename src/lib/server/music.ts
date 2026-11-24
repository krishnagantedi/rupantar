import "server-only";
import { getBuffer, listFiles, putFile } from "@/lib/server/store";

export type Track = { pcm: Buffer; credit: string };
import { charge } from "@/lib/server/meter";

// Quiet background music for AI videos. A small library per mood is made once with ElevenLabs Music
// (trained on licensed music, cleared for commercial use) and reused; each video picks one track and
// mixes it far under the voice, ducking further while someone is talking.
// Docs: https://elevenlabs.io/docs/api-reference/music/compose

const RATE = 24000;
const TRACK_MS = 50_000;
const PER_MOOD = 1;

const STYLE = "Instrumental background music for a short narrated video. No vocals, no lyrics. Subtle and steady, never busy: it sits under a voice. Clean mix, soft transients, no sudden drops or big builds, no long silence, constant energy from start to end so it can loop.";

const MOODS: Record<string, string> = {
  calm: "Soft, warm lo-fi: gentle felt piano, mellow pads, light brushed beat, about 80 BPM.",
  energetic: "Light upbeat electronic pop: soft kick, muted plucks, airy synth chords, about 112 BPM, positive.",
  cinematic: "Subtle cinematic ambient: soft string pads, slow pulsing low synth, gentle piano notes, about 90 BPM.",
  premium: "Minimal, elegant: soft electric piano, warm bass, sparse percussion, polished and calm, about 92 BPM.",
  playful: "Light and playful: marimba, plucked ukulele, soft claps, cheerful, about 105 BPM.",
  techy: "Minimal modern electronic: soft arpeggiated synth, clean sub bass, light hi-hats, focused, about 100 BPM.",
};

// The director's moods map onto the music moods
const FROM: Record<string, string> = { calm: "calm", editorial: "calm", data: "techy", techy: "techy", bold: "energetic", energetic: "energetic", playful: "playful", premium: "premium", cinematic: "cinematic" };

export const MUSIC_MOODS = Object.keys(MOODS);

export function musicMood(moods: string[]) {
  for (const m of moods) if (FROM[m]) return FROM[m];
  return "calm";
}

export function musicReady() {
  return Boolean(process.env.ELEVENLABS_API_KEY && (process.env.R2_BUCKET || process.env.BLOB_READ_WRITE_TOKEN));
}

/** One track for this mood, as 24 kHz mono 16-bit PCM: a stored one, or a new one while the library is still small */
export async function musicFor(mood: string): Promise<Track | null> {
  if (!musicReady()) return null;
  const m = MOODS[mood] ? mood : "calm";
  const blobs = await listFiles(`music/${m}/`).catch(() => [] as { pathname: string }[]);
  const stored = blobs.filter((b) => b.pathname.endsWith(".pcm"));
  // Grow the library to a few tracks per mood, then only reuse; a stored track is always the fallback
  if (stored.length < PER_MOOD) {
    // Store first with a placeholder check so a track is only paid for when it can be kept and reused
    const canStore = await putFile(`music/${m}/.probe`, "ok", "text/plain").then(() => true, (e) => {
      console.warn("music library can't be saved, not making new music", e);
      return false;
    });
    const made = canStore ? await compose(m).catch((e) => {
      console.warn("music generation failed", e);
      return null;
    }) : null;
    if (made) {
      await putFile(`music/${m}/${Date.now().toString(36)}.pcm`, made, "application/octet-stream").catch((e) => console.warn("music store failed", e));
      return { pcm: made, credit: "" };
    }
  }
  if (!stored.length) return null;
  const pick = stored[Math.floor(Math.random() * stored.length)];
  const [whole, note] = await Promise.all([
    getBuffer(pick.pathname).catch(() => null),
    pick.pathname.includes("/ov-") ? getBuffer(pick.pathname.replace(/\.pcm$/, ".json")).catch(() => null) : null,
  ]);
  if (!whole) return null;
  // Long tracks start at a random point, so videos sharing a track don't all open the same way
  const room = whole.length / 2 - RATE * 70;
  const buf = room > 0 ? whole.subarray(Math.floor(Math.random() * room) * 2) : whole;
  if (notPcm(buf)) return null;
  // Free tracks that need a credit carry it to the video's description
  let credit = "";
  try {
    credit = note ? String(JSON.parse(note.toString()).credit ?? "") : "";
  } catch {}
  return { pcm: buf, credit };
}

async function compose(mood: string): Promise<Buffer> {
  // ElevenLabs sometimes answers "busy" (429) or fails briefly; two more tries a few seconds apart
  for (let attempt = 1; ; attempt++) {
    try {
      return await composeOnce(mood);
    } catch (e) {
      const busy = /music (429|5\d\d)/.test(String(e));
      if (!busy || attempt >= 3) throw e;
      console.warn("music busy, trying again", attempt);
      await new Promise((r) => setTimeout(r, 4000 * attempt));
    }
  }
}

async function composeOnce(mood: string): Promise<Buffer> {
  const res = await fetch(`https://api.elevenlabs.io/v1/music?output_format=pcm_${RATE}`, {
    method: "POST",
    headers: { "xi-api-key": process.env.ELEVENLABS_API_KEY!, "Content-Type": "application/json" },
    body: JSON.stringify({ prompt: `${MOODS[mood]} ${STYLE}`, music_length_ms: TRACK_MS, model_id: process.env.MUSIC_MODEL || "music_v1", force_instrumental: true }),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`music ${res.status} ${(await res.text().catch(() => "")).slice(0, 300)}`);
  if (/mpeg|mp3/.test(res.headers.get("content-type") ?? "")) throw new Error("music came back as MP3, not PCM");
  const pcm = Buffer.from(await res.arrayBuffer());
  if (pcm.length < RATE * 2 * 5) throw new Error("music too short");
  const why = notPcm(pcm);
  if (why) throw new Error(`music is not plain audio: ${why}`);
  // Pay-as-you-go music is about $0.80 a minute (estimate; set MUSIC_USD_PER_MIN to the real rate)
  charge((TRACK_MS / 60000) * Number(process.env.MUSIC_USD_PER_MIN || 0.8), "music");
  return pcm;
}

/**
 * The voice with music underneath: music loops to the voice's length with a crossfade, sits at about -24 dB
 * while the voice speaks and rises to about -17 dB in pauses, fades in at the start and out at the end.
 * Both are 24 kHz mono 16-bit PCM; returns the mixed PCM.
 */
export function mixUnder(voice: Buffer, music: Buffer, level = 1): Buffer {
  const n = Math.floor(voice.length / 2), m = Math.floor(music.length / 2);
  if (!m) return voice;
  // The voice's loudness in 20 ms frames, smoothed so the music glides rather than pumps
  const frame = Math.round(RATE * 0.02);
  const frames = Math.ceil(n / frame);
  const talk = new Float32Array(frames);
  let peak = 1;
  for (let f = 0; f < frames; f++) {
    let sum = 0;
    const end = Math.min(n, (f + 1) * frame);
    for (let i = f * frame; i < end; i++) {
      const v = voice.readInt16LE(i * 2);
      sum += v * v;
    }
    talk[f] = Math.sqrt(sum / Math.max(1, end - f * frame));
    peak = Math.max(peak, talk[f]);
  }
  // Talking or not, held a little after speech stops (release) and anticipated just before it starts (attack)
  const on = new Float32Array(frames);
  for (let f = 0; f < frames; f++) on[f] = talk[f] > peak * 0.08 ? 1 : 0;
  const duck = new Float32Array(frames);
  let d = 0;
  for (let f = frames - 1; f >= 0; f--) {
    d = on[f] ? 1 : Math.max(0, d - 1 / 4); // starts lowering ~80 ms before a word
    duck[f] = d;
  }
  let r = 0;
  for (let f = 0; f < frames; f++) {
    r = on[f] ? 1 : Math.max(0, r - 1 / 20); // rises back over ~400 ms after a word
    duck[f] = Math.max(duck[f], r);
  }
  const low = 0.16 * level, high = 0.28 * level; // music evened to about -18 dB, then about -32 dB under speech and -28 dB in pauses: under a voice that peaks near -3 dB
  const fadeIn = RATE * 0.6, fadeOut = RATE * 1.2, xfade = Math.round(RATE * 0.8);
  // Even loudness: a track can open loud and settle down, so each half second is brought to the same level
  const block = RATE / 2, blocks = Math.ceil(m / block);
  const even = new Float32Array(blocks);
  for (let k = 0; k < blocks; k++) {
    let sum = 0;
    const end = Math.min(m, (k + 1) * block);
    for (let i = k * block; i < end; i++) sum += (music.readInt16LE(i * 2) / 32768) ** 2;
    const rms = Math.sqrt(sum / Math.max(1, end - k * block));
    even[k] = rms > 0.005 ? Math.min(3, Math.max(0.15, 0.12 / rms)) : 1;
  }
  for (let k = 1; k < blocks; k++) even[k] = even[k - 1] * 0.3 + even[k] * 0.7; // glides, no jumps
  const raw = (p: number) => (music.readInt16LE(p * 2) / 32768) * even[Math.floor(p / block)];
  // Music with a seamless loop: the end of each pass crossfades into the start of the next
  const loopLen = Math.max(1, m - xfade);
  const musicAt = (i: number) => {
    const p = i % loopLen;
    const a = raw(p);
    if (i >= loopLen && p < xfade && p + loopLen < m) {
      const k = p / xfade;
      return a * k + raw(p + loopLen) * (1 - k);
    }
    return a;
  };
  const out = Buffer.alloc(n * 2);
  let g = high;
  for (let i = 0; i < n; i++) {
    const f = Math.min(frames - 1, Math.floor(i / frame));
    const target = high + (low - high) * duck[f];
    g += (target - g) * 0.0015; // per-sample smoothing
    const env = Math.min(1, i / fadeIn) * Math.min(1, (n - i) / fadeOut);
    const v = voice.readInt16LE(i * 2) / 32768 + musicAt(i) * g * env;
    out.writeInt16LE(Math.round(soft(v) * 32767), i * 2);
  }
  return out;
}

/** The same, for a whole WAV (as made by tts.ts: 24 kHz mono 16-bit, 44-byte header) in base64 */
export function mixWav(wavBase64: string, music: Buffer, level = 1): string {
  const wav = Buffer.from(wavBase64, "base64");
  if (wav.readUInt32LE(24) !== RATE || wav.readUInt16LE(22) !== 1) return wavBase64;
  const mixed = mixUnder(wav.subarray(44), music, level);
  const head = Buffer.from(wav.subarray(0, 44));
  head.writeUInt32LE(36 + mixed.length, 4);
  head.writeUInt32LE(mixed.length, 40);
  return Buffer.concat([head, mixed]).toString("base64");
}

/** Waits for a promise, but not longer than ms; null when it takes too long or fails */
export function within<T>(p: Promise<T>, ms: number): Promise<T | null> {
  return Promise.race([p.catch(() => null), new Promise<null>((r) => setTimeout(() => r(null), ms))]);
}

/** Gentle limiter: untouched below 0.8, rounds off smoothly above so peaks never crackle */
export function soft(v: number) {
  const a = Math.abs(v);
  return a <= 0.8 ? v : Math.sign(v) * (0.8 + 0.19 * Math.tanh((a - 0.8) / 0.19));
}

/**
 * Why a buffer isn't raw 16-bit PCM (an MP3 or WAV file, or noise), or "" when it looks like real audio.
 * Encoded bytes read as samples sound like loud static, so this guards against that.
 */
export function notPcm(b: Buffer): string {
  const head = b.subarray(0, 4).toString("latin1");
  // (an MP3 without a tag is caught by the static test: its first bytes alone can look like ordinary samples)
  if (head.startsWith("ID3")) return "mp3";
  if (head === "RIFF" || head === "OggS" || head === "fLaC") return head;
  // Real audio moves smoothly from sample to sample; static jumps all over
  let diff = 0, level = 0;
  const n = Math.min(Math.floor(b.length / 2) - 1, RATE * 20);
  for (let i = 0; i < n; i++) {
    const x = b.readInt16LE(i * 2), y = b.readInt16LE(i * 2 + 2);
    diff += Math.abs(y - x);
    level += Math.abs(x);
  }
  return level > 0 && diff / level > 1.2 ? "sounds like static" : "";
}
