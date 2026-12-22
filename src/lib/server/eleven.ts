import "server-only";
import { complete, extractJson } from "@/lib/server/llm";
import { charge } from "@/lib/server/meter";
import { plain, wordsOf } from "@/lib/studio/words";
import type { TimedWord } from "@/lib/server/studio";

/*
  The channel voice: the owner's ElevenLabs voice read with eleven_v3 and acting tags, as in his video editor
  (its "expressive" recipe: a tag per line, CAPS on the stressed word, then 1.12x with the pitch kept).
  Docs: https://elevenlabs.io/docs/api-reference/text-to-speech/convert-with-timestamps
*/

const API = "https://api.elevenlabs.io";
const KEY = () => ({ "xi-api-key": process.env.ELEVENLABS_API_KEY! });
export const elevenReady = () => Boolean(process.env.ELEVENLABS_API_KEY);
export const CHANNEL_SPEED = 1.12;

export type ElevenVoice = { id: string; name: string; mine: boolean };

/** Why ElevenLabs refused, in words the owner can act on */
export class ElevenError extends Error {
  constructor(readonly status: number, detail: string) {
    // A limited key is refused with the same 401 as a wrong one: the reason tells them apart
    const lacks = /missing the permission (\w+)/.exec(detail)?.[1];
    super(
      lacks ? `Rupantar's ElevenLabs key isn't allowed to ${lacks === "text_to_speech" ? "make speech" : `use "${lacks}"`}. In ElevenLabs, turn on Text to Speech, Speech to Text, Sound Effects, Voices (read) and User (read) for that key, or make a new key with them and put it in Vercel as ELEVENLABS_API_KEY.`
      : status === 401 ? "ElevenLabs didn't accept the key. In Vercel, replace ELEVENLABS_API_KEY with the key of your new ElevenLabs account."
      : /voice_not_found|voice.*not.*found/i.test(detail) || status === 404 ? "That voice isn't in this ElevenLabs account. The key in Vercel may belong to your old account."
      : /quota|credits/i.test(detail) ? "Your ElevenLabs credits have run out."
      : `ElevenLabs answered with an error (${status}).`,
    );
    console.warn("elevenlabs", status, detail.slice(0, 300));
  }
}

/** The voices in this account (your own first) and the characters left this month. `limited`: the key may not list voices. */
export async function elevenAccount(): Promise<{ voices: ElevenVoice[]; left: number | null; resets: number | null; limited: boolean }> {
  const [v, s] = await Promise.all([
    fetch(`${API}/v1/voices`, { headers: KEY(), cache: "no-store", signal: AbortSignal.timeout(15_000) }),
    fetch(`${API}/v1/user/subscription`, { headers: KEY(), cache: "no-store", signal: AbortSignal.timeout(15_000) }),
  ]);
  const refused = v.ok ? "" : await v.text().catch(() => "");
  const limited = /missing the permission voices_read/.test(refused);
  if (!v.ok && !limited) throw new ElevenError(v.status, refused);
  const voices = limited ? [] : ((await v.json()) as { voices?: { voice_id: string; name: string; category?: string }[] }).voices ?? [];
  // A key may be limited to speech: then the balance simply isn't shown
  const sub = s.ok ? ((await s.json()) as { character_count?: number; character_limit?: number; next_character_count_reset_unix?: number }) : null;
  return {
    voices: voices.map((x) => ({ id: x.voice_id, name: x.name, mine: x.category !== "premade" })).sort((a, b) => Number(b.mine) - Number(a.mine) || a.name.localeCompare(b.name)),
    left: sub?.character_limit !== undefined ? Math.max(0, sub.character_limit - (sub.character_count ?? 0)) : null,
    resets: sub?.next_character_count_reset_unix ?? null,
    limited,
  };
}

const TAGS = ["curious", "excited", "serious", "whispers", "sarcastic", "deadpan", "surprised", "incredulous", "thoughtful", "dramatic", "mischievously", "warmly", "laughs", "sighs"];
const TAG = new RegExp(`\\[(?:${TAGS.join("|")}|pause)\\]`, "gi");
/** The words of a tagged script, without its acting marks */
const said = (t: string) => wordsOf(t.replace(TAG, " ").replace(/\.\.\.|…/g, " ")).map(plain).filter(Boolean);

/** Used when the AI's performance changes a word: hook curious, the turn serious, the close warm */
function plainPerformance(lines: string[]) {
  const n = lines.length;
  return lines.map((l, i) => `[${i === 0 ? "curious" : i === n - 1 ? "warmly" : /\?$/.test(l) ? "curious" : i === Math.floor(n * 0.6) ? "whispers" : i % 3 === 1 ? "serious" : "excited"}] ${l}`);
}

/** Adds the acting: one tag a line, one word in capitals, "..." before a reveal. The words never change. */
export async function performance(lines: string[]): Promise<string[]> {
  try {
    const res = await complete({
      system: "You direct a voice actor. You add acting marks to a script and never change, add or remove a word. Reply with one JSON object only.",
      user: `Mark up these narration lines for an expressive AI voice.
${lines.map((l, i) => `${i + 1}. ${l}`).join("\n")}

- Start every line with ONE tag from: ${TAGS.map((t) => `[${t}]`).join(" ")}. A long line may take a second tag where its mood turns.
- Vary them: the opening rises ([curious] or [excited]), a reveal drops ([whispers] or [serious]), a joke is [deadpan] or [sarcastic], the "send this" line is [warmly], the last question is [curious] or [mischievously]. Never the same tag on more than two lines in a row.
- Put the ONE most important word of each line in CAPITALS.
- Use "..." for a held pause just before a reveal, at most once in every three lines.
- Keep every word exactly as written, in the same order.
{"lines":["[curious] ...", ...]}`,
      maxTokens: 3000,
      task: "plan",
    });
    const got = ((extractJson(res.text) as { lines?: unknown[] }).lines ?? []).map((x) => String(x));
    const backup = plainPerformance(lines);
    if (got.length !== lines.length) throw new Error(`${got.length} lines for ${lines.length}`);
    return got.map((g, i) => {
      // Unknown tags would be read out loud
      const clean = g.replace(/\[([^\]]*)\]/g, (m) => (new RegExp(TAG.source, "i").test(m) ? m : " ")).replace(/\s+/g, " ").trim();
      const a = said(clean), b = said(lines[i]);
      return a.length === b.length && a.every((w, k) => w === b[k]) ? clean : backup[i];
    });
  } catch (e) {
    console.warn("performance marks failed, using simple ones", (e as Error).message);
    return plainPerformance(lines);
  }
}

type Alignment = { characters: string[]; character_start_times_seconds: number[]; character_end_times_seconds: number[] };

/** Words with their times from ElevenLabs' letter timings, acting tags skipped */
function wordsFrom(a: Alignment): { w: string; start: number; end: number }[] {
  const out: { w: string; start: number; end: number }[] = [];
  let depth = 0, cur = "", start = 0, end = 0;
  const flush = () => { if (plain(cur)) out.push({ w: cur, start, end }); cur = ""; };
  a.characters.forEach((c, i) => {
    if (c === "[") { flush(); depth++; return; }
    if (c === "]") { depth = Math.max(0, depth - 1); return; }
    if (depth) return;
    if (/\s/.test(c)) return flush();
    if (!cur) start = a.character_start_times_seconds[i] ?? end;
    cur += c;
    end = a.character_end_times_seconds[i] ?? start;
  });
  flush();
  return out;
}

const RATE = 24000;

export type Take = { pcm: Buffer; words: TimedWord[][] | null; characters: number };

/** Reads the lines in the chosen voice. `words` holds each line's words with their times, or null if they don't line up. */
export async function elevenTake(lines: string[], tagged: string[], voiceId: string): Promise<Take> {
  // v3 drifts on long requests: pieces of up to about 1,200 characters, cut between lines
  const pieces: number[][] = [[]];
  let size = 0;
  tagged.forEach((t, i) => {
    if (size + t.length > 1200 && pieces[pieces.length - 1].length) { pieces.push([]); size = 0; }
    pieces[pieces.length - 1].push(i);
    size += t.length + 1;
  });
  const parts: Buffer[] = [];
  const heard: { w: string; start: number; end: number }[] = [];
  let at = 0, characters = 0;
  for (const piece of pieces) {
    const text = piece.map((i) => tagged[i]).join("\n");
    const res = await fetch(`${API}/v1/text-to-speech/${encodeURIComponent(voiceId)}/with-timestamps?output_format=pcm_${RATE}`, {
      method: "POST",
      headers: { ...KEY(), "Content-Type": "application/json" },
      body: JSON.stringify({ text, model_id: process.env.ELEVEN_MODEL || "eleven_v3", voice_settings: { stability: 0, similarity_boost: 1, use_speaker_boost: true } }),
      cache: "no-store",
      signal: AbortSignal.timeout(120_000),
    });
    if (!res.ok) throw new ElevenError(res.status, await res.text().catch(() => ""));
    const body = (await res.json()) as { audio_base64?: string; alignment?: Alignment | null };
    const pcm = Buffer.from(body.audio_base64 ?? "", "base64");
    if (pcm.length < RATE) throw new ElevenError(502, "no audio");
    if (body.alignment?.characters?.length) heard.push(...wordsFrom(body.alignment).map((w) => ({ ...w, start: w.start + at, end: w.end + at })));
    parts.push(pcm);
    at += pcm.length / 2 / RATE;
    characters += text.length;
    charge(text.length * Number(process.env.ELEVEN_USD_PER_CHAR || 0.00022), "voice");
  }
  // The script's own words on the times heard: they must be the same words in the same order
  const mine = lines.map((l) => wordsOf(l));
  const flat = mine.flat().filter((w) => plain(w));
  let words: TimedWord[][] | null = null;
  if (heard.length === flat.length && flat.every((w, i) => plain(w) === plain(heard[i].w))) {
    let k = 0;
    words = mine.map((ws) => {
      const line: TimedWord[] = [];
      for (const w of ws) {
        if (!plain(w)) { if (line.length) line[line.length - 1].text += ` ${w}`; continue; }
        const h = heard[k++];
        line.push({ text: w, startMs: Math.round(h.start * 1000), endMs: Math.round(h.end * 1000) });
      }
      return line;
    });
  } else console.warn("elevenlabs timings don't match the script", heard.length, flat.length);
  return { pcm: Buffer.concat(parts), words, characters };
}
