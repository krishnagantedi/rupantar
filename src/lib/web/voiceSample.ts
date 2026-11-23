"use client";

/*
  A voice sample from a file the creator already has (any audio or video): the sound is read in the browser,
  the best stretch of clear speech is found, and up to 20 seconds of it become a 16-bit mono WAV,
  the same kind of sample the recorder makes.
*/

const RATE = 24000;
export const SAMPLE_SEC = 20;

async function track(file: File) {
  const { Input, BlobSource, ALL_FORMATS, AudioSampleSink } = await import("mediabunny");
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  const t = await input.getPrimaryAudioTrack();
  if (!t) throw new Error("That file has no sound in it.");
  if (!(await t.canDecode())) throw new Error("This browser can't read the sound in that file. Try an MP3, M4A, WAV or MP4.");
  return { sink: new AudioSampleSink(t), duration: await input.computeDuration() };
}

/** Mono samples at 24 kHz from fromSec for up to lenSec */
async function mono(file: File, fromSec: number, lenSec: number): Promise<Float32Array> {
  const { sink } = await track(file);
  const out = new Float32Array(Math.ceil(lenSec * RATE));
  for await (const s of sink.samples(fromSec, fromSec + lenSec)) {
    const buf = s.toAudioBuffer();
    const start = s.timestamp;
    s.close();
    const chans = Array.from({ length: buf.numberOfChannels }, (_, c) => buf.getChannelData(c));
    const step = buf.sampleRate / RATE;
    for (let i = 0; i < buf.length / step; i++) {
      const at = Math.round((start - fromSec) * RATE) + i;
      if (at < 0 || at >= out.length) continue;
      const k = Math.floor(i * step);
      let v = 0;
      for (const ch of chans) v += ch[k];
      out[at] = v / chans.length;
    }
  }
  return out;
}

/** Length of the file's sound, in seconds */
export async function lengthOf(file: File) {
  return (await track(file)).duration;
}

/**
 * Where the clearest 20 seconds of speech start: the stretch with the most steady, voiced half-seconds,
 * looked for in the first five minutes
 */
export async function bestStart(file: File): Promise<number> {
  const { sink, duration } = await track(file);
  const scan = Math.min(duration, 300);
  if (scan <= SAMPLE_SEC + 1) return 0;
  const slot = 0.5;
  const energy = new Float32Array(Math.ceil(scan / slot));
  for await (const s of sink.samples(0, scan)) {
    const buf = s.toAudioBuffer();
    const t = s.timestamp;
    s.close();
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i += 32) {
      const k = Math.floor((t + i / buf.sampleRate) / slot);
      if (k >= 0 && k < energy.length) energy[k] += d[i] * d[i];
    }
  }
  const sorted = [...energy].sort((a, b) => a - b);
  const quiet = sorted[Math.floor(sorted.length * 0.2)], loud = sorted[Math.floor(sorted.length * 0.95)];
  const voiced = (e: number) => e > quiet * 4 && e < loud * 1.5;
  const win = Math.round(SAMPLE_SEC / slot);
  let best = 0, bestScore = -1, score = 0;
  for (let i = 0; i < energy.length; i++) {
    score += voiced(energy[i]) ? 1 : 0;
    if (i >= win) score -= voiced(energy[i - win]) ? 1 : 0;
    if (i >= win - 1 && score > bestScore) {
      bestScore = score;
      best = i - win + 1;
    }
  }
  return best * slot;
}

/** Up to 20 seconds from fromSec, levelled, as a WAV */
export async function sampleFrom(file: File, fromSec: number): Promise<{ blob: Blob; seconds: number }> {
  const duration = await lengthOf(file);
  const len = Math.max(0, Math.min(SAMPLE_SEC, duration - fromSec));
  const pcm = await mono(file, fromSec, len);
  let peak = 0;
  for (const v of pcm) peak = Math.max(peak, Math.abs(v));
  const gain = peak > 0.01 ? Math.min(4, 0.9 / peak) : 1;
  const view = new DataView(new ArrayBuffer(44 + pcm.length * 2));
  const w = (o: number, s: string) => [...s].forEach((ch, i) => view.setUint8(o + i, ch.charCodeAt(0)));
  w(0, "RIFF");
  view.setUint32(4, 36 + pcm.length * 2, true);
  w(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, RATE, true);
  view.setUint32(28, RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  w(36, "data");
  view.setUint32(40, pcm.length * 2, true);
  pcm.forEach((v, i) => view.setInt16(44 + i * 2, Math.max(-1, Math.min(1, v * gain)) * 0x7fff, true));
  return { blob: new Blob([view.buffer], { type: "audio/wav" }), seconds: len };
}
