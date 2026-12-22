import "server-only";
import { listFiles, putFile } from "@/lib/server/store";
import { notPcm } from "@/lib/server/music";

// Free background music from Openverse (openly licensed audio from Jamendo, Freesound, Wikimedia Commons).
// Only CC0 music is taken: free for commercial use with no credit needed. Each track is decoded once and kept
// in the music library next to a note of where it came from, so videos never call Openverse.
// API: https://api.openverse.org/v1/

const RATE = 24000;
const SEARCHES: Record<string, string[]> = {
  calm: ["calm piano", "lofi chill", "relaxing ambient", "soft acoustic"],
  energetic: ["upbeat", "energetic electronic", "happy pop instrumental", "motivational"],
  cinematic: ["cinematic ambient", "cinematic piano", "atmospheric", "emotional strings"],
  premium: ["corporate", "smooth jazz", "elegant piano", "chill electronic"],
  playful: ["ukulele", "playful", "quirky happy", "whistle happy"],
  techy: ["synth", "electronic minimal", "technology", "synthwave"],
};
// Songs with singing would fight the voiceover
const VOCAL = /\b(vocals?|voices?|sing|singing|singer|song with|lyrics|rap|choir|spoken|speech|podcast|remix|cover)\b/i;
// Field recordings and effects, not music
const NOISE = /\b(rain|river|stream|water|waves?|birds?|wind|forest|ocean|beach|field.?recording|nature|crowd|traffic|sfx|fx|drone|noise|horror|scary)\b/i;

type Hit = { id: string; title: string; creator: string; url: string; license: string; source: string; seconds: number; landing: string };

/** What Openverse returns for one search, trimmed, to see why results are filtered out */
export async function rawSearch(query: string) {
  const p = new URLSearchParams(query);
  p.set("page_size", "10");
  const res = await fetch(`https://api.openverse.org/v1/audio/?${p}`, { headers: { "User-Agent": "Rupantar/1.0 (rupantar.vercel.app)" }, cache: "no-store" });
  const body = (await res.json().catch(() => ({}))) as { result_count?: number; results?: Record<string, unknown>[]; detail?: unknown };
  return { status: res.status, count: body.result_count, detail: body.detail, results: (body.results ?? []).map((r) => ({ title: r.title, tags: ((r.tags as { name: string }[] | undefined) ?? []).slice(0, 6).map((t) => t.name), license: r.license, filetype: r.filetype, duration: r.duration, source: r.source, category: r.category, url: String(r.url).slice(0, 80) })) };
}

export async function findFree(mood: string): Promise<Hit[]> {
  const seen = new Set<string>();
  const out: Hit[] = [];
  // Instrumental songs from Jamendo (CC BY: free for commercial use with a credit), then CC0 pieces (no credit)
  const passes = (SEARCHES[mood] ?? SEARCHES.calm).flatMap((q) => [
    { q: `${q} instrumental`, license: "by", category: "music", min: 60 },
    { q, license: "cc0", min: 60 },
  ]);
  for (const pass of passes) {
    const p = new URLSearchParams({ q: pass.q, license: pass.license, page_size: "20", mature: "false", ...(pass.category ? { category: pass.category } : {}) });
    const res = await fetch(`https://api.openverse.org/v1/audio/?${p}`, { headers: { "User-Agent": "Rupantar/1.0 (rupantar.vercel.app)" }, cache: "no-store" });
    if (!res.ok) {
      console.warn("openverse search failed", res.status, pass.q);
      continue;
    }
    const body = (await res.json()) as { results?: Record<string, unknown>[] };
    for (const r of body.results ?? []) {
      const id = String(r.id ?? "");
      const seconds = Number(r.duration ?? 0) / 1000;
      const tags = ((r.tags as { name: string }[] | undefined) ?? []).map((t) => t.name).join(" ");
      const ext = String(r.filetype ?? "");
      const license = String(r.license ?? "");
      if (!id || seen.has(id) || (license !== "cc0" && license !== "by")) continue;
      if (seconds < pass.min || seconds > 420 || (ext && !/^mp3/.test(ext))) continue;
      if (VOCAL.test(`${r.title} ${tags}`) || NOISE.test(`${r.title} ${tags}`)) continue;
      // Jamendo marks instrumentals; anything without the tag may have singing
      if (license === "by" && !/instrumental/i.test(tags)) continue;
      seen.add(id);
      const version = String(r.license_version ?? "4.0");
      out.push({ id, title: String(r.title ?? "").replace(/\.(wav|mp3|flac|ogg)$/i, ""), creator: String(r.creator ?? ""), url: String(r.url ?? ""), license: license === "by" ? `CC BY ${version}` : "CC0", source: String(r.source ?? ""), seconds: Math.round(seconds), landing: String(r.foreign_landing_url ?? "") });
    }
  }
  return out;
}

/** The line to put in a video's description for this track, or "" when no credit is needed */
export function creditLine(h: { title: string; creator: string; license: string; landing: string }) {
  if (h.license === "CC0") return "";
  const deed = /4\.0/.test(h.license) ? "https://creativecommons.org/licenses/by/4.0/" : /3\.0/.test(h.license) ? "https://creativecommons.org/licenses/by/3.0/" : "https://creativecommons.org/licenses/";
  return `Music: "${h.title}" by ${h.creator} (${h.landing}), licensed under ${h.license} (${deed})`;
}

/** Adds up to n free tracks for a mood to the library; returns what was added */
export async function importFree(mood: string, n: number) {
  const have = new Set((await listFiles(`music/${mood}/`)).map((f) => f.pathname));
  const hits = (await findFree(mood)).filter((h) => !have.has(`music/${mood}/ov-${h.id}.pcm`));
  const added: Hit[] = [];
  const skipped: string[] = [];
  for (const h of hits) {
    if (added.length >= n) break;
    try {
      const pcm = await fetchPcm(h.url);
      const why = notPcm(pcm);
      if (why) throw new Error(why);
      await putFile(`music/${mood}/ov-${h.id}.pcm`, pcm, "application/octet-stream");
      await putFile(`music/${mood}/ov-${h.id}.json`, JSON.stringify({ ...h, credit: creditLine(h), addedAt: new Date().toISOString() }), "application/json");
      added.push(h);
    } catch (e) {
      skipped.push(`${h.title}: ${(e as Error).message.slice(0, 80)}`);
    }
  }
  return { added, skipped, found: hits.length };
}

/** An MP3 from the web as 24 kHz mono 16-bit PCM, at most 3 minutes. `firstBytes` asks for the start of a long file only. */
export async function fetchPcm(url: string, o: { firstBytes?: number; ms?: number } = {}): Promise<Buffer> {
  const res = await fetch(url, { redirect: "follow", cache: "no-store", ...(o.firstBytes ? { headers: { Range: `bytes=0-${o.firstBytes - 1}` } } : {}), ...(o.ms ? { signal: AbortSignal.timeout(o.ms) } : {}) });
  if (!res.ok) throw new Error(`download ${res.status}`);
  const mp3 = new Uint8Array(await res.arrayBuffer());
  if (mp3.length > 30 * 1024 * 1024) throw new Error("too big");
  const { MPEGDecoder } = await import("mpg123-decoder");
  const dec = new MPEGDecoder();
  await dec.ready;
  try {
    const r = dec.decode(mp3);
    if (!r.samplesDecoded) throw new Error("not decodable");
    const ch = r.channelData;
    const step = r.sampleRate / RATE;
    const len = Math.min(Math.floor(r.samplesDecoded / step), RATE * 180);
    const out = Buffer.alloc(len * 2);
    for (let i = 0; i < len; i++) {
      const x = i * step, a = Math.floor(x), f = x - a;
      let v = 0;
      for (const c of ch) v += (c[a] ?? 0) * (1 - f) + (c[a + 1] ?? c[a] ?? 0) * f;
      v /= ch.length;
      out.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 32767), i * 2);
    }
    return out;
  } finally {
    dec.free();
  }
}
