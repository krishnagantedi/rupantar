"use client";

import type { VideoSample } from "mediabunny";
import { keptOf, throughCuts, type CapDoc, type CapEdit } from "@/lib/captionDoc";
import { captionPainter, H, loadFonts, W } from "@/lib/web/paint";

/*
  Making clips in the browser (Chrome, Edge; Safari 17+ partly): cut, frame 9:16, draw captions and encode,
  with WebCodecs through Mediabunny. Nothing is uploaded; the finished MP4 is saved on the computer.
*/

export function browserCanMake() {
  return typeof window !== "undefined" && "VideoEncoder" in window && "AudioEncoder" in window && "OffscreenCanvas" in window;
}

async function mb() {
  return import("mediabunny");
}

/** Length of a video file, in ms */
export async function durationOf(file: File) {
  const { Input, BlobSource, ALL_FORMATS } = await mb();
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  return Math.round((await input.computeDuration()) * 1000);
}

/* ---------- caption timing ---------- */

type Word = { text: string; startMs: number; endMs: number };

/** The clip's audio (with a margin), small enough to send for word timing */
async function audioPiece(file: File, fromMs: number, toMs: number): Promise<{ blob: Blob; type: string } | null> {
  const { Input, Output, BlobSource, BufferTarget, Mp4OutputFormat, WebMOutputFormat, ALL_FORMATS, Conversion, canEncodeAudio } = await mb();
  const aac = await canEncodeAudio("aac", { numberOfChannels: 1, sampleRate: 24000, bitrate: 32000 }).catch(() => false);
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  const target = new BufferTarget();
  const output = new Output({ format: aac ? new Mp4OutputFormat() : new WebMOutputFormat(), target });
  const conv = await Conversion.init({
    input,
    output,
    trim: { start: fromMs / 1000, end: toMs / 1000 },
    video: { discard: true },
    audio: { codec: aac ? "aac" : "opus", numberOfChannels: 1, sampleRate: aac ? 24000 : 48000, bitrate: 32000, forceTranscode: true },
    showWarnings: false,
  });
  if (!conv.isValid) return null;
  await conv.execute();
  const buf = target.buffer;
  if (!buf || buf.byteLength > 4_100_000) return null;
  const type = aac ? "audio/mp4" : "audio/webm";
  return { blob: new Blob([buf], { type }), type };
}

function syllables(w: string) {
  let latin = 0, other = 0, digits = 0, inVowel = false;
  for (const ch of w) {
    if (/\d/.test(ch)) {
      digits++;
      continue;
    }
    if (/[A-Za-z]/.test(ch)) {
      const v = /[aeiouyAEIOUY]/.test(ch);
      if (v && !inVowel) latin++;
      inVowel = v;
    } else if (/\p{L}/u.test(ch)) other++;
  }
  return Math.max(1, latin + other / 2 + digits * 0.9);
}

/** Lays words over stretches of speech in proportion to their length */
function spread(words: Word[], speech: [number, number][]) {
  const weight = words.map((w) => syllables(w.text));
  const total = weight.reduce((a, b) => a + b, 0);
  const talk = speech.reduce((a, s) => a + Math.max(1, s[1] - s[0]), 0);
  const at = (into: number) => {
    for (const s of speech) {
      const d = Math.max(1, s[1] - s[0]);
      if (into <= d) return s[0] + into;
      into -= d;
    }
    return speech[speech.length - 1][1];
  };
  let before = 0;
  words.forEach((w, k) => {
    w.startMs = at((talk * before) / total);
    before += weight[k];
    w.endMs = at((talk * before) / total);
  });
}

/** The transcript's words, timed by what was heard (same rules as the phone) */
function onto(phrases: { text: string; startMs: number; endMs: number }[], heard: Word[]) {
  const byPhrase: Word[][] = phrases.map(() => []);
  for (const h of heard) {
    const mid = (h.startMs + h.endMs) / 2;
    let best = -1, bestGap = Infinity;
    phrases.forEach((p, i) => {
      const gap = mid < p.startMs ? p.startMs - mid : mid > p.endMs ? mid - p.endMs : 0;
      if (gap < bestGap) {
        bestGap = gap;
        best = i;
      }
    });
    if (best >= 0 && bestGap < 3000) byPhrase[best].push(h);
  }
  const out: Word[] = [];
  phrases.forEach((p, i) => {
    const words = p.text.trim().split(/\s+/).filter(Boolean).map((text) => ({ text, startMs: 0, endMs: 0 }));
    if (!words.length) return;
    const said = byPhrase[i];
    if (!said.length) spread(words, [[p.startMs, p.endMs]]);
    else if (said.length === words.length) words.forEach((w, k) => Object.assign(w, { startMs: said[k].startMs, endMs: said[k].endMs }));
    else spread(words, said.map((s) => [s.startMs, s.endMs]));
    out.push(...words);
  });
  let last = -Infinity;
  for (const w of out) {
    if (w.startMs < last + 60) w.startMs = last + 60;
    if (w.endMs < w.startMs + 60) w.endMs = w.startMs + 60;
    last = w.startMs;
  }
  return out;
}

/** Groups timed words into readable captions: 2-4 words, breaking at punctuation and pauses */
function chunks(words: Word[]): CapEdit[] {
  type C = { words: Word[]; sentence: boolean };
  const out: C[] = [];
  let cur: C | null = null;
  let sentenceNext = true;
  const text = (c: C) => c.words.map((w) => w.text).join(" ");
  words.forEach((w, i) => {
    const prev = i > 0 ? words[i - 1] : null;
    const gap = prev ? w.startMs - prev.endMs : 0;
    const full = !cur || cur.words.length >= 4 || text(cur).length + 1 + w.text.length > 22 || gap > 450 || (!!prev && /[,.!?;:।॥]$/.test(prev.text) && cur.words.length >= 2);
    if (full) {
      cur = { words: [], sentence: sentenceNext || gap > 700 };
      sentenceNext = false;
      out.push(cur);
    }
    cur!.words.push(w);
    if (/[.!?।॥]$/.test(w.text)) sentenceNext = true;
  });
  for (let i = out.length - 1; i > 0; i--) {
    const c = out[i], p = out[i - 1];
    if (c.words.length === 1 && p.words.length < 4 && text(p).length + 1 + text(c).length <= 24 && !c.sentence) {
      p.words.push(...c.words);
      out.splice(i, 1);
    }
  }
  return out.map((c, i) => {
    const startMs = c.words[0].startMs;
    const lastEnd = c.words[c.words.length - 1].endMs;
    const next = i + 1 < out.length ? out[i + 1].words[0].startMs : Infinity;
    let endMs = next - lastEnd < 700 ? next : lastEnd + 500;
    endMs = Math.max(endMs, Math.min(next, startMs + 700));
    return { text: text(c), startMs, endMs, words: c.words.map((w) => w.text), wordMs: c.words.map((w) => w.startMs), sentence: c.sentence };
  });
}

/**
 * Captions for the editor, timed to the voice: Scribe listens to the clip's audio when it can,
 * otherwise words are spread over each phrase. Times are ms from the clip start.
 */
export async function timeCaptions(o: { file: File; projectId: string; startMs: number; endMs: number; phrases: { text: string; startMs: number; endMs: number }[] }) {
  const lenMs = o.endMs - o.startMs;
  const phrases = o.phrases.filter((p) => p.endMs - p.startMs >= 150);
  const wideFrom = Math.max(-o.startMs, Math.min(0, ...phrases.map((p) => p.startMs)));
  const wideTo = Math.max(lenMs, ...phrases.map((p) => p.endMs));
  let words: Word[] | null = null;
  try {
    // The whole of the phrases around the clip, or just the clip if that's too much audio
    let offset = wideFrom;
    let piece = await audioPiece(o.file, o.startMs + wideFrom, o.startMs + wideTo);
    if (!piece) {
      offset = -Math.min(1500, o.startMs);
      piece = await audioPiece(o.file, o.startMs + offset, o.endMs + 1500);
    }
    
    if (piece) {
      const res = await fetch(`/api/projects/${o.projectId}/words/`, { method: "POST", headers: { "Content-Type": piece.type }, body: piece.blob });
      if (res.ok) {
        const j = (await res.json()) as { words: Word[]; textOk: boolean };
        const heard = j.words.map((w) => ({ ...w, startMs: w.startMs + offset, endMs: w.endMs + offset }));
        if (heard.length) words = j.textOk || !phrases.length ? heard : onto(phrases, heard);
      }
    }
  } catch {
    /* timed from the transcript below */
  }
  if (!words) words = onto(phrases, []);
  const inside = words.filter((w) => w.startMs >= -50 && w.startMs <= lenMs - 150).map((w) => ({ ...w, endMs: Math.min(w.endMs, lenMs) }));
  return chunks(inside).map((c) => ({ ...c, startMs: Math.max(0, Math.round(c.startMs)), wordMs: c.wordMs.map((m) => Math.max(0, Math.round(m))), endMs: Math.round(Math.min(lenMs, c.endMs)) }));
}

/* ---------- the finished clip ---------- */

const FPS = 30;

export type Framing = { mode: "crop" | "fit"; x: number }; // x: centre of the 9:16 window, 0..1 across the frame

/**
 * Makes the finished clip: the kept parts of startMs..endMs back to back, framed 9:16, captions drawn,
 * encoded as an MP4. Frames are read and drawn one by one, so cuts land exactly where they were made.
 */
export async function makeClip(o: {
  file: File;
  startMs: number;
  endMs: number;
  doc: CapDoc;
  language: string;
  framing: Framing;
  onProgress?: (p: number) => void;
  signal?: AbortSignal;
}): Promise<Blob> {
  const { Input, Output, BlobSource, BufferTarget, Mp4OutputFormat, ALL_FORMATS, VideoSampleSink, AudioSampleSink, CanvasSource, AudioSampleSource, QUALITY_HIGH, canEncodeAudio } = await mb();
  const edited = throughCuts(o.doc);
  await loadFonts(edited, o.language);
  const painter = captionPainter(edited, o.language);
  const keep = keptOf(o.doc).map(([a, b]) => [(o.startMs + a) / 1000, (o.startMs + b) / 1000] as [number, number]);
  const total = keep.reduce((n, [a, b]) => n + b - a, 0);

  const input = new Input({ source: new BlobSource(o.file), formats: ALL_FORMATS });
  const vTrack = await input.getPrimaryVideoTrack();
  if (!vTrack || !(await vTrack.canDecode())) throw new Error("This browser can't read that video. Try Chrome or Edge, or export the video as MP4 (H.264) first.");
  const aTrack = await input.getPrimaryAudioTrack();
  const hasAudio = !!aTrack && (await aTrack.canDecode());
  const aac = await canEncodeAudio("aac", { numberOfChannels: 2, sampleRate: 48000, bitrate: 160000 }).catch(() => false);

  const canvas = new OffscreenCanvas(W, H);
  const ctx = canvas.getContext("2d")!;
  const bg = new OffscreenCanvas(90, 160);
  const bgx = bg.getContext("2d")!;

  const target = new BufferTarget();
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target });
  const video = new CanvasSource(canvas, { codec: "avc", quality: QUALITY_HIGH, keyFrameInterval: 2 });
  output.addVideoTrack(video, { frameRate: FPS });
  // AAC where the browser has it (Windows, Mac); Opus otherwise, which YouTube and most players accept
  const audio = hasAudio ? new AudioSampleSource({ codec: aac ? "aac" : "opus", bitrate: 160000 }) : null;
  if (audio) output.addAudioTrack(audio);
  await output.start();

  const frame = (s0: VideoSample, outSec: number) => {
    const vw = s0.displayWidth, vh = s0.displayHeight;
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, W, H);
    if (o.framing.mode === "fit") {
      // The whole frame, centred, over a blurred copy of itself (drawn small, then stretched)
      const s = Math.max(bg.width / vw, bg.height / vh);
      s0.draw(bgx, (bg.width - vw * s) / 2, (bg.height - vh * s) / 2, vw * s, vh * s);
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(bg, -40, -70, W + 80, H + 140);
      ctx.fillStyle = "rgba(0,0,0,.45)";
      ctx.fillRect(0, 0, W, H);
      const f = W / vw;
      s0.draw(ctx, 0, (H - vh * f) / 2, W, vh * f);
    } else {
      // A 9:16 window of the frame, as wide as the height allows
      const cw = Math.min(vw, (vh * 9) / 16), ch = (cw * 16) / 9;
      const sx = Math.max(0, Math.min(vw - cw, o.framing.x * vw - cw / 2));
      s0.draw(ctx, sx, (vh - ch) / 2, cw, ch, 0, 0, W, H);
    }
    painter.draw(ctx, outSec * 1000);
  };

  try {
    // Video: for each kept part, one frame every 1/30 s from the source frame showing at that moment
    const vSink = new VideoSampleSink(vTrack);
    let n = 0; // frames written
    for (const [a, b] of keep) {
      const first = n;
      const frames = Math.round((b - a) * FPS);
      const it = vSink.samples(a, b + 0.1)[Symbol.asyncIterator]();
      let cur = await it.next();
      let next = await it.next();
      while (n - first < frames && !cur.done) {
        if (o.signal?.aborted) throw new DOMException("Stopped", "AbortError");
        const src = a + (n - first) / FPS;
        while (!next.done && next.value.timestamp <= src + 1e-4) {
          cur.value.close();
          cur = next;
          next = await it.next();
        }
        frame(cur.value, n / FPS);
        await video.add(n / FPS, 1 / FPS);
        n++;
        o.onProgress?.((n / FPS / total) * (audio ? 0.9 : 1));
      }
      if (!cur.done) cur.value.close();
      if (!next.done) next.value.close();
      await it.return?.(undefined);
      // A part that ran out of frames early still takes its full length
      n = first + frames;
    }
    video.close();

    // Sound: the same parts, moved up to sit under their pictures
    if (audio && aTrack) {
      const aSink = new AudioSampleSink(aTrack);
      let acc = 0, lastEnd = 0;
      for (const [a, b] of keep) {
        for await (const sample of aSink.samples(a, b)) {
          if (o.signal?.aborted) throw new DOMException("Stopped", "AbortError");
          const ts = acc + Math.max(0, sample.timestamp - a);
          if (sample.timestamp + sample.duration <= a || ts + sample.duration <= lastEnd + 1e-3) {
            sample.close();
            continue;
          }
          sample.setTimestamp(Math.max(ts, lastEnd));
          lastEnd = sample.timestamp + sample.duration;
          await audio.add(sample);
          sample.close();
        }
        acc += b - a;
        lastEnd = Math.max(lastEnd, acc - 0.03);
      }
      audio.close();
    }
    await output.finalize();
  } catch (e) {
    await output.cancel().catch(() => undefined);
    throw e;
  }
  o.onProgress?.(1);
  return new Blob([target.buffer!], { type: "video/mp4" });
}

export function saveFile(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
