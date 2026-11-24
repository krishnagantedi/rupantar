import "server-only";
import { get, list, put } from "@vercel/blob";
import { charge } from "@/lib/server/meter";
import { notPcm, soft } from "@/lib/server/music";

// Subtle sound effects on scene changes, made once with ElevenLabs Sound Effects and reused.
// Docs: https://elevenlabs.io/docs/api-reference/text-to-sound-effects/convert

const RATE = 24000;
const PER_KIND = 2;

const KINDS = {
  open: { text: "A very soft, warm, muffled low swell, gentle and smooth, quiet, no sharp attack", seconds: 1.2 },
  whoosh: { text: "A very soft, short, airy whoosh transition, gentle and subtle, clean, quick fade out", seconds: 0.8 },
  pop: { text: "A soft, gentle UI pop, subtle bubbly click, clean and quiet", seconds: 0.5 },
  close: { text: "A soft, gentle bright chime, single warm note, subtle and clean, short fade out", seconds: 1.4 },
} as const;
type Kind = keyof typeof KINDS;

async function one(kind: Kind): Promise<Int16Array | null> {
  const { blobs } = await list({ prefix: `sfx/${kind}/` }).catch(() => ({ blobs: [] as { pathname: string }[] }));
  const stored = blobs.filter((b) => b.pathname.endsWith(".pcm"));
  if (stored.length < PER_KIND) {
    const canStore = await put(`sfx/${kind}/.probe`, "ok", { access: "private", contentType: "text/plain", addRandomSuffix: false, allowOverwrite: true }).then(() => true, () => false);
    const made = !canStore ? null : await make(kind).catch((e) => {
      console.warn("sound effect failed", kind, e);
      return null;
    });
    if (made) {
      await put(`sfx/${kind}/${Date.now().toString(36)}.pcm`, made, { access: "private", contentType: "application/octet-stream", addRandomSuffix: false }).catch(() => {});
      return pcm16(made);
    }
  }
  if (!stored.length) return null;
  const file = await get(stored[Math.floor(Math.random() * stored.length)].pathname, { access: "private", useCache: false });
  if (!file || file.statusCode !== 200 || !file.stream) return null;
  const buf = Buffer.from(await new Response(file.stream).arrayBuffer());
  return notPcm(buf) ? null : pcm16(buf);
}

function pcm16(b: Buffer) {
  return new Int16Array(b.buffer.slice(b.byteOffset, b.byteOffset + (b.length & ~1)));
}

async function make(kind: Kind): Promise<Buffer> {
  const k = KINDS[kind];
  const res = await fetch(`https://api.elevenlabs.io/v1/sound-generation?output_format=pcm_${RATE}`, {
    method: "POST",
    headers: { "xi-api-key": process.env.ELEVENLABS_API_KEY!, "Content-Type": "application/json" },
    body: JSON.stringify({ text: k.text, duration_seconds: k.seconds, prompt_influence: 0.6 }),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`sfx ${res.status} ${(await res.text().catch(() => "")).slice(0, 300)}`);
  const pcm = Buffer.from(await res.arrayBuffer());
  if (pcm.length < RATE * 0.2) throw new Error("sfx too short");
  const why = notPcm(pcm);
  if (why) throw new Error(`sfx is not plain audio: ${why}`);
  // About 40 credits a second (estimate; set SFX_USD_PER_SEC to the real rate)
  charge(k.seconds * Number(process.env.SFX_USD_PER_SEC || 0.006), "sfx");
  return pcm;
}

/** The effects this video needs, by kind; missing ones are skipped */
export async function sfxSet(): Promise<Partial<Record<Kind, Int16Array>>> {
  if (!process.env.ELEVENLABS_API_KEY || !process.env.BLOB_READ_WRITE_TOKEN) return {};
  const kinds = Object.keys(KINDS) as Kind[];
  const got = await Promise.all(kinds.map((k) => one(k).catch(() => null)));
  return Object.fromEntries(kinds.flatMap((k, i) => (got[i] ? [[k, got[i]]] : [])));
}

/**
 * Lays effects into a 24 kHz mono WAV (base64) at the scene changes: a low hit as the video opens, a soft whoosh
 * (or pop on list scenes) just before each new line, a chime on the last line. Kept about 20 dB below the voice.
 */
export function addSfx(wavBase64: string, starts: number[], set: Partial<Record<Kind, Int16Array>>, pops: boolean[] = []): string {
  if (!Object.keys(set).length || !starts.length) return wavBase64;
  const wav = Buffer.from(wavBase64, "base64");
  if (wav.readUInt32LE(24) !== RATE) return wavBase64;
  const n = Math.floor((wav.length - 44) / 2);
  const mix = new Float32Array(n);
  for (let i = 0; i < n; i++) mix[i] = wav.readInt16LE(44 + i * 2) / 32768;
  const place = (fx: Int16Array | undefined, atMs: number, level: number) => {
    if (!fx) return;
    let peak = 1;
    for (let i = 0; i < fx.length; i++) peak = Math.max(peak, Math.abs(fx[i]));
    const g = level / peak, at = Math.round((Math.max(0, atMs) / 1000) * RATE);
    const fade = Math.min(fx.length, RATE * 0.08);
    for (let i = 0; i < fx.length && at + i < n; i++) {
      const tail = Math.min(1, (fx.length - i) / fade);
      mix[at + i] += fx[i] * g * tail;
    }
  };
  starts.forEach((ms, i) => {
    if (i === 0) place(set.open, 0, 0.12);
    else if (i === starts.length - 1 && set.close) place(set.close, ms - 120, 0.08);
    else place(pops[i] && set.pop ? set.pop : set.whoosh, ms - 260, 0.07);
  });
  const out = Buffer.from(wav);
  for (let i = 0; i < n; i++) out.writeInt16LE(Math.round(soft(mix[i]) * 32767), 44 + i * 2);
  return out.toString("base64");
}
