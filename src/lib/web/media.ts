"use client";

import type { VideoSample } from "mediabunny";
import { joinsOf, keptOf, throughCuts, type CapDoc, type CapEdit, type Music } from "@/lib/captionDoc";
import { composer } from "@/lib/web/compose";
import { getAsset } from "@/lib/web/library";
import { faceTrack } from "@/lib/web/faces";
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

/**
 * crop: a fixed 9:16 window at x (0..1 across the frame); track: the window glides with the face;
 * smart (Follow speaker): on the face when there is one, the whole frame when there isn't (slides, screens); fit: the whole frame
 */
export type Framing = { mode: "crop" | "track" | "smart" | "fit"; x: number };

/**
 * Makes the finished clip: the kept parts of startMs..endMs back to back, framed 9:16, with zooms, transitions,
 * B-roll, text and captions drawn, the voice (and any music) mixed, encoded as an MP4.
 */
export async function makeClip(o: {
  file: File;
  startMs: number;
  endMs: number;
  doc: CapDoc;
  language: string;
  framing: Framing;
  /** smart: captions move around the face; bottom: always the lower third */
  captionPlace?: "smart" | "bottom";
  /** more font pairings that take turns by sentence */
  mix?: string[];
  onProgress?: (p: number, label?: string) => void;
  signal?: AbortSignal;
}): Promise<Blob> {
  const { Input, Output, BlobSource, BufferTarget, Mp4OutputFormat, ALL_FORMATS, VideoSampleSink, AudioSampleSink, CanvasSource, AudioBufferSource, QUALITY_HIGH, canEncodeAudio } = await mb();
  const edited = throughCuts(o.doc);
  await loadFonts(edited, o.language, o.mix);
  const keepMs = keptOf(o.doc);
  // Where the face is, when the framing or the captions need it
  const needFaces = o.framing.mode === "track" || o.framing.mode === "smart" || o.captionPlace !== "bottom";
  const faces = needFaces
    ? await faceTrack(o.file, o.startMs, o.endMs, (p) => o.onProgress?.(p * 0.12, "Finding the speaker"), o.signal).catch(() => null)
    : null;
  const srcOf = (outMs: number) => {
    let acc = 0;
    for (const [a, b] of keepMs) {
      if (outMs <= acc + (b - a)) return o.startMs + a + (outMs - acc);
      acc += b - a;
    }
    return o.startMs + keepMs[keepMs.length - 1][1];
  };
  const joins = joinsOf(o.doc);
  const comp = await composer(edited, o.language, joins);
  const keep = keptOf(o.doc).map(([a, b]) => [(o.startMs + a) / 1000, (o.startMs + b) / 1000] as [number, number]);
  const total = keep.reduce((n, [a, b]) => n + b - a, 0);
  const stop = () => {
    if (o.signal?.aborted) throw new DOMException("Stopped", "AbortError");
  };

  const input = new Input({ source: new BlobSource(o.file), formats: ALL_FORMATS });
  const vTrack = await input.getPrimaryVideoTrack();
  if (!vTrack || !(await vTrack.canDecode())) throw new Error("This browser can't read that video. Try Chrome or Edge, or export the video as MP4 (H.264) first.");
  const aTrack = await input.getPrimaryAudioTrack();
  const hasAudio = !!aTrack && (await aTrack.canDecode());
  const aac = await canEncodeAudio("aac", { numberOfChannels: 2, sampleRate: 48000, bitrate: 160000 }).catch(() => false);

  const vw0 = vTrack.displayWidth, vh0 = vTrack.displayHeight;
  // The 9:16 window for a moment: null for the whole frame. The centre glides toward the face.
  let glide = o.framing.x;
  const windowAt = (srcMs: number, step: boolean) => {
    if (o.framing.mode === "fit") return null;
    const face = faces?.at(srcMs) ?? null;
    if (o.framing.mode === "smart" && faces?.any && !face) return null;
    const target = (o.framing.mode === "track" || o.framing.mode === "smart") && face ? face.x : o.framing.x;
    if (step) glide += (target - glide) * 0.12;
    const cw = Math.min(vw0, (vh0 * 9) / 16), ch = (cw * 16) / 9;
    const cx = step ? glide : target;
    return { sx: Math.max(0, Math.min(vw0 - cw, cx * vw0 - cw / 2)), sy: (vh0 - ch) / 2, cw, ch };
  };
  // The face on the finished frame, so captions keep off it
  const faceOut = (outMs: number) => {
    const src = srcOf(outMs);
    const f = faces?.at(src);
    if (!f) return null;
    const w = windowAt(src, false);
    if (!w) {
      const fh = (vh0 * W) / vw0;
      return { x: f.x, y: ((H - fh) / 2 + f.y * fh) / H, h: (f.h * fh) / H };
    }
    return { x: (f.x * vw0 - w.sx) / w.cw, y: (f.y * vh0 - w.sy) / w.ch, h: (f.h * vh0) / w.ch };
  };
  const painter = captionPainter(edited, o.language, { faceAt: o.captionPlace === "bottom" ? undefined : faceOut, bottom: o.captionPlace === "bottom", mix: o.mix });

  const canvas = new OffscreenCanvas(W, H);
  const ctx = canvas.getContext("2d")!;
  const bg = new OffscreenCanvas(90, 160);
  const bgx = bg.getContext("2d")!;

  const target = new BufferTarget();
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target });
  const video = new CanvasSource(canvas, { codec: "avc", quality: QUALITY_HIGH, keyFrameInterval: 2 });
  output.addVideoTrack(video, { frameRate: FPS });
  // AAC where the browser has it (Windows, Mac); Opus otherwise, which YouTube and most players accept
  const audio = hasAudio || o.doc.music ? new AudioBufferSource({ codec: aac ? "aac" : "opus", bitrate: 160000 }) : null;
  if (audio) output.addAudioTrack(audio);
  await output.start();

  const frame = (s0: VideoSample, outSec: number) => {
    const vw = s0.displayWidth, vh = s0.displayHeight;
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, W, H);
    ctx.save();
    // Key-word zooms and zoom transitions: enlarge around the speaker's head height
    const z = comp.zoomAt(outSec * 1000);
    if (z !== 1) {
      ctx.translate(W / 2, H * 0.4);
      ctx.scale(z, z);
      ctx.translate(-W / 2, -H * 0.4);
    }
    const win = windowAt(srcOf(outSec * 1000), true);
    if (!win) {
      // The whole frame, centred, over a blurred copy of itself (drawn small, then stretched)
      const s = Math.max(bg.width / vw, bg.height / vh);
      s0.draw(bgx, (bg.width - vw * s) / 2, (bg.height - vh * s) / 2, vw * s, vh * s);
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(bg, -40, -70, W + 80, H + 140);
      ctx.fillStyle = "rgba(0,0,0,.45)";
      ctx.fillRect(0, 0, W, H);
      const f = W / vw;
      s0.draw(ctx, 0, (H - vh * f) / 2, W, vh * f);
    } else s0.draw(ctx, win.sx * (vw / vw0), win.sy * (vh / vh0), win.cw * (vw / vw0), win.ch * (vh / vh0), 0, 0, W, H);
    ctx.restore();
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
        stop();
        const src = a + (n - first) / FPS;
        while (!next.done && next.value.timestamp <= src + 1e-4) {
          cur.value.close();
          cur = next;
          next = await it.next();
        }
        frame(cur.value, n / FPS);
        await comp.over(ctx, (n / FPS) * 1000);
        painter.draw(ctx, (n / FPS) * 1000);
        await video.add(n / FPS, 1 / FPS);
        n++;
        o.onProgress?.((needFaces ? 0.12 : 0) + (n / FPS / total) * (audio ? 0.8 : 0.88), "Making the clip");
      }
      if (!cur.done) cur.value.close();
      if (!next.done) next.value.close();
      await it.return?.(undefined);
      // A part that ran out of frames early still takes its full length
      n = first + frames;
    }
    video.close();

    if (audio) {
      await audio.add(await mixAudio({ track: hasAudio ? aTrack! : null, keep, total, music: o.doc.music, AudioSampleSink, stop }));
      audio.close();
    }
    await output.finalize();
  } catch (e) {
    await output.cancel().catch(() => undefined);
    throw e;
  } finally {
    comp.close();
  }
  o.onProgress?.(1);
  return new Blob([target.buffer!], { type: "video/mp4" });
}

/**
 * The finished clip's sound: the voice from each kept part placed back to back, with background music under it
 * (looped, faded out at the end, and turned down while someone speaks when duck is on).
 */
async function mixAudio(o: {
  track: import("mediabunny").InputAudioTrack | null;
  keep: [number, number][];
  total: number;
  music?: Music;
  AudioSampleSink: typeof import("mediabunny").AudioSampleSink;
  stop: () => void;
}): Promise<AudioBuffer> {
  const rate = 48000;
  const ac = new OfflineAudioContext(2, Math.max(1, Math.ceil(o.total * rate)), rate);
  // Loudness of the voice every 100 ms, for ducking
  const env = new Float32Array(Math.ceil(o.total * 10) + 1);
  if (o.track) {
    const sink = new o.AudioSampleSink(o.track);
    let acc = 0;
    for (const [a, b] of o.keep) {
      for await (const sample of sink.samples(a, b)) {
        o.stop();
        const buf = sample.toAudioBuffer();
        const start = sample.timestamp;
        sample.close();
        // Only the part of this sample inside [a, b]
        const from = Math.max(0, a - start), to = Math.min(buf.duration, b - start);
        if (to <= from) continue;
        const node = ac.createBufferSource();
        node.buffer = buf;
        node.connect(ac.destination);
        const when = acc + Math.max(0, start - a);
        node.start(when, from, to - from);
        const d = buf.getChannelData(0);
        for (let i = Math.floor(from * buf.sampleRate); i < Math.floor(to * buf.sampleRate); i += 64) {
          const slot = Math.floor((when + i / buf.sampleRate - from) * 10);
          if (slot >= 0 && slot < env.length) env[slot] = Math.max(env[slot], Math.abs(d[i]));
        }
      }
      acc += b - a;
    }
  }
  if (o.music) {
    const a = await getAsset(o.music.asset);
    if (a) {
      const music = await ac.decodeAudioData(await a.blob.arrayBuffer());
      const src = ac.createBufferSource();
      src.buffer = music;
      src.loop = true;
      const gain = ac.createGain();
      const vol = Math.max(0, Math.min(1, o.music.volume));
      gain.gain.setValueAtTime(vol, 0);
      if (o.music.duck && o.track) {
        // Down to a third while the voice is speaking, back up in the gaps
        let talking = false;
        for (let i = 0; i < env.length; i++) {
          const now = env[i] > 0.04 || (i > 0 && env[i - 1] > 0.04);
          if (now !== talking) {
            gain.gain.setTargetAtTime(now ? vol * 0.3 : vol, i / 10, 0.08);
            talking = now;
          }
        }
      }
      // Fade out over the last second
      gain.gain.setTargetAtTime(0, Math.max(0, o.total - 1), 0.25);
      src.connect(gain).connect(ac.destination);
      src.start(0);
    }
  }
  return ac.startRendering();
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
