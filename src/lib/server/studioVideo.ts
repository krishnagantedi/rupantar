import "server-only";
import type { LangId } from "@/lib/prefs";
import { buildStudio, directStudio, type Direction, type StudioVideo, type TimedWord } from "@/lib/server/studio";
import { checkAudio, effectsFor, layEffects, macleod, mouth, tighten, type AudioCheck } from "@/lib/server/studioAudio";
import { CHANNEL_SPEED, elevenReady, elevenTake, performance } from "@/lib/server/eleven";
import { timeWords } from "@/lib/server/explainer";
import { normalizeWav } from "@/lib/server/loudness";
import { mixUnder, musicFor, within, type Track } from "@/lib/server/music";
import { scribeReady, scribeWords } from "@/lib/server/scribe";
import { getBuffer, putFile } from "@/lib/server/store";
import { speedUp } from "@/lib/server/tempo";
import { EXPRESSIVE, performLines, VOICES, type ExpressiveId, type VoiceId } from "@/lib/server/tts";
import { needsNotice } from "@/lib/studio/checks";
import { beatsOf, plain, wordsOf } from "@/lib/studio/words";

/* A Studio Short from its script: voice, scenes on the voice's clock, music, effects, and the audio check. */

const RATE = 24000;
const END_MS = 1800;

export type StudioVoice = "channel" | "mine" | VoiceId | ExpressiveId;
export type StudioAsk = { look: string; voice: StudioVoice; music: string; sfx: boolean; end: boolean; ask: string; language: LangId };
/** What's kept of a take, so its scenes, music or look can be changed without paying for the voice again */
type Take = { v: 1; kind: string; script: string; beats: string[]; words: TimedWord[][]; voice: string; note: string; characters: number };

export type StudioResult = { edit: StudioVideo["edit"]; wav: string; durationMs: number; lines: { say: string; startMs: number; endMs: number }[]; topic: string; check: AudioCheck; credit: string; music: string; note: string; plain: number; beats: number };

const wavFile = (pcm: Buffer) => {
  const h = Buffer.alloc(44);
  h.write("RIFF", 0); h.writeUInt32LE(36 + pcm.length, 4); h.write("WAVEfmt ", 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
  h.writeUInt32LE(RATE, 24); h.writeUInt32LE(RATE * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write("data", 36); h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
};
const pcmOf = (wavBase64: string) => { const b = Buffer.from(wavBase64, "base64"); return b.subarray(44, 44 + ((b.length - 44) & ~1)); };

/** The script as the voice reads it: acting tags and stray marks removed, every token a real word */
export function cleanScript(raw: string) {
  const out: string[] = [];
  for (const w of wordsOf(raw.replace(/\[[^\]]{2,20}\]/g, " ").replace(/[*_#`]/g, "").replace(/\s*[—–]\s*/g, ", ").replace(/ ,/g, ","))) {
    if (plain(w)) out.push(w);
    else if (out.length && /^[.…,!?]+$/.test(w)) out[out.length - 1] += w;
  }
  return out.join(" ").slice(0, 2600);
}

const seconds = (pcm: Buffer) => pcm.length / 2 / RATE;

async function makeTake(script: string, o: StudioAsk & { elevenVoice: string; clone: string | null }): Promise<Take> {
  const beats = beatsOf(script);
  // Read a sentence at a time; the beats are smaller pieces of the same words
  const lines = script.split(/(?<=[.!?।…]["”’)]?)\s+(?=\S)/).filter(Boolean);
  let pcm: Buffer, words: TimedWord[] | null = null, note = "", characters = 0;
  if (o.voice === "channel" && elevenReady() && o.elevenVoice) {
    const tagged = await performance(lines);
    const take = await elevenTake(lines, tagged, o.elevenVoice);
    pcm = take.pcm;
    characters = take.characters;
    words = take.words?.flat() ?? null;
  } else {
    if (o.voice === "channel") note = "The channel voice isn't set up, so the standard voice was used.";
    const kind = o.voice === "channel" ? "male" : o.voice;
    const speaker = kind === "mine" && o.clone ? { cloneId: o.clone } : kind in EXPRESSIVE ? { gemini: EXPRESSIVE[kind as ExpressiveId] } : { stock: (kind in VOICES ? kind : "male") as VoiceId };
    const spoken = lines.map((say, i) => ({ say, pace: i === 0 ? 1.08 : 1, pause: 260, style: "" }));
    const p = await performLines(spoken, o.language, speaker).catch((e) => {
      if (!("gemini" in speaker)) throw e;
      note = "The expressive voice didn't respond, so the standard voice was used.";
      return performLines(spoken, o.language, { stock: kind === "xfemale" ? "female" : "male" });
    });
    pcm = Buffer.from(pcmOf(p.wav));
    const heard = scribeReady() ? await scribeWords(new Blob([new Uint8Array(wavFile(pcm))], { type: "audio/wav" }), o.language).catch((e) => (console.warn("studio word timing failed", (e as Error).message), null)) : null;
    words = timeWords(lines.map((say) => ({ say })), p.timings, heard).flat();
  }
  if (!words) {
    // The voice's own timings didn't line up with the script: listen to it
    const heard = scribeReady() ? await scribeWords(new Blob([new Uint8Array(wavFile(pcm))], { type: "audio/wav" }), o.language).catch(() => null) : null;
    words = timeWords([{ say: script }], [{ startMs: 0, endMs: Math.round(seconds(pcm) * 1000) }], heard).flat();
  }
  if (o.voice === "channel" && characters) {
    pcm = speedUp(pcm, CHANNEL_SPEED);
    words = words.map((w) => ({ ...w, startMs: Math.round(w.startMs / CHANNEL_SPEED), endMs: Math.round(w.endMs / CHANNEL_SPEED) }));
  }
  // Each beat takes its own words, by count: both are cut from the same script
  const per: TimedWord[][] = [];
  let k = 0;
  for (const b of beats) { const n = wordsOf(b).length; per.push(words.slice(k, k + n)); k += n; }
  if (k !== words.length || per.some((p) => !p.length)) throw new Error(`studio words don't match beats: ${k} / ${words.length}`);
  const tight = tighten(pcm, per);
  if (tight.cutMs) console.log("studio silence cut", tight.cutMs, "ms");
  // The voice at a steady level before music goes under it
  const even = pcmOf(normalizeWav(wavFile(tight.pcm).toString("base64"), -16).wav);
  return { v: 1, kind: o.voice, script, beats, words: tight.words, voice: Buffer.from(even).toString("base64"), note, characters };
}

const takeKey = (user: string, id: string) => `studio/takes/${user}/${id}.json`;

/** Voice (or a kept take), scenes, music and effects. `from` is an earlier video whose voice is used again. */
export async function makeStudio(user: string, videoId: string, script: string, o: StudioAsk & { elevenVoice: string; clone: string | null; from?: string }): Promise<StudioResult> {
  const clean = cleanScript(script);
  if (wordsOf(clean).length < 12) throw new Error("The script is too short for a video.");
  let take: Take | null = null;
  if (o.from) {
    const kept = await getBuffer(takeKey(user, o.from)).catch(() => null);
    const t = kept ? (JSON.parse(kept.toString()) as Take) : null;
    // Only the same words in the same voice: anything else needs a new reading
    if (t?.script === clean && t.kind === o.voice) take = t;
  }
  const beats = beatsOf(clean);
  const directing = directStudio(o.look, beats, { notes: o.ask, language: o.language });
  const music: Promise<(Track & { title?: string }) | null> = o.music === "off" ? Promise.resolve(null) : within(macleod(o.music).catch((e) => (console.warn("macleod failed, using the library", (e as Error).message), musicFor(o.music === "calm" ? "calm" : o.music === "tech" ? "techy" : o.music === "upbeat" ? "energetic" : "cinematic"))), 60_000);
  const reused = Boolean(take);
  take ??= await makeTake(clean, o);
  const direction: Direction = await directing;
  const said = Buffer.from(take.voice, "base64");
  const voice = o.end ? Buffer.concat([said, Buffer.alloc(Math.round((RATE * END_MS) / 1000) * 2)]) : said;
  const totalMs = Math.round(seconds(voice) * 1000);
  const built = buildStudio(o.look, take.beats, direction, take.words, totalMs, mouth(said), clean, { notice: needsNotice(clean) ? "Not financial advice" : "", endMs: o.end ? END_MS : 0 });

  // Music under the voice, set so it can be heard but never fights the words
  const track = await music;
  const finish = (level: number) => {
    const bedded = track ? mixUnder(voice, track.pcm, level) : voice;
    let bed: Buffer | null = null;
    if (track) { bed = Buffer.alloc(voice.length); for (let i = 0; i + 1 < voice.length; i += 2) bed.writeInt16LE(Math.max(-32768, Math.min(32767, bedded.readInt16LE(i) - voice.readInt16LE(i))), i); }
    return { bedded, bed };
  };
  const cues = o.sfx ? built.cues : [];
  const fx = cues.length ? ((await within(effectsFor(cues), 45_000)) ?? {}) : {};
  let level = 1.5, wav = "", check: AudioCheck | null = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    const { bedded, bed } = finish(level);
    wav = normalizeWav(wavFile(layEffects(bedded, cues, fx)).toString("base64"), -14).wav;
    check = checkAudio(pcmOf(wav), voice, bed, o.end ? END_MS : 0);
    if (check.over !== null && check.over < 11) level *= 0.65;
    else if (check.over !== null && check.over > 24) level *= 1.6;
    else break;
  }
  await putFile(takeKey(user, videoId), JSON.stringify(take), "application/json").catch((e) => console.warn("studio take not kept", e));
  console.log("studio", videoId, o.look, `${take.beats.length} beats`, `${built.plain} plain`, reused ? "voice reused" : `voice ${o.voice}`, track ? (track.title ?? "library music") : "no music", `${cues.length} sounds`, JSON.stringify(check));
  return {
    edit: built.edit, wav, durationMs: totalMs, topic: direction.topic, check: check!, credit: track?.credit ?? "", music: track ? track.title || "A free library track" : "", note: take.note, plain: built.plain, beats: take.beats.length,
    lines: take.beats.map((say, i) => ({ say, startMs: take!.words[i][0].startMs, endMs: take!.words[i][take!.words[i].length - 1].endMs })),
  };
}
