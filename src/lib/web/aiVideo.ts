"use client";

import { explainerFonts, explainerPainter, H, W, type ExplainerData, type XScene } from "@/lib/web/explainerPaint";
import { motionFonts, motionPainter, type MotionLine, type MotionStyle } from "@/lib/web/motionPaint";

/*
  AI videos made in the browser: the server writes the plan and records the voice (the same /voice call the
  app makes), pictures come from /scene, and the video is drawn and encoded here.
*/

export class AiVideoError extends Error {
  needsVoice?: boolean;
  needsPlan?: boolean;
}

type VoiceReply = ExplainerData & {
  videoId: string;
  mode?: string;
  audio: string;
  durationMs: number;
  hook: string;
  topic: string;
  world: string;
  scenes: { visual: string; labels: string[] }[];
  mood: ExplainerData["mood"] & { name: string };
  // motion graphics
  style?: MotionStyle;
  lines?: MotionLine[];
  illustrations?: { index: number; visual: string }[];
  voiceNote?: string;
  error?: string;
};

const b64ToBytes = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

async function sceneImage(projectId: string, r: VoiceReply, i: number, ref: string | null, signal?: AbortSignal): Promise<{ scene: XScene; ref?: string } | null> {
  const sc = r.scenes[i];
  const res = await fetch(`/api/projects/${projectId}/scene/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ visual: sc?.visual ?? "", labels: sc?.labels ?? [], world: r.world, topic: r.topic, mood: r.mood.name, video: r.videoId, ref: ref ? { data: ref, mime: "image/jpeg" } : undefined }),
    signal,
  });
  if (!res.ok) return null;
  const j = (await res.json()) as { image?: string; mime?: string; subject?: { x: number; y: number; w: number; h: number }; spots?: { label: string; x: number; y: number }[] };
  if (!j.image) return null;
  const blob = new Blob([b64ToBytes(j.image)], { type: j.mime || "image/png" });
  const image = await createImageBitmap(blob);
  const s = j.subject ?? { x: 0.2, y: 0.3, w: 0.6, h: 0.5 };
  const scene: XScene = { image, sx: s.x, sy: s.y, sw: s.w, sh: s.h, spots: (j.spots ?? []).filter((x) => x.label).slice(0, 3) };
  let small: string | undefined;
  if (i === 0) {
    // A half-size copy of the first picture keeps the others in the same world
    const c = new OffscreenCanvas(Math.round(image.width / 2), Math.round(image.height / 2));
    c.getContext("2d")!.drawImage(image, 0, 0, c.width, c.height);
    const jb = await c.convertToBlob({ type: "image/jpeg", quality: 0.82 });
    const bytes = new Uint8Array(await jb.arrayBuffer());
    let s2 = "";
    for (let k = 0; k < bytes.length; k += 0x8000) s2 += String.fromCharCode(...bytes.subarray(k, k + 0x8000));
    small = btoa(s2);
  }
  return { scene, ref: small };
}

/** Every picture: the first alone, the rest four at a time, one retry each, then the nearest picture borrowed */
async function allScenes(projectId: string, r: VoiceReply, onStep: (done: number) => void, signal?: AbortSignal): Promise<XScene[]> {
  const n = r.scenes.length;
  const out: (XScene | null)[] = new Array(n).fill(null);
  let ref: string | null = null;
  let done = 0;
  const one = async (i: number) => {
    const got = await sceneImage(projectId, r, i, ref, signal).catch(() => null);
    if (got) {
      out[i] = got.scene;
      if (got.ref) ref = got.ref;
    }
    onStep(++done);
  };
  if (n) await one(0);
  const rest = Array.from({ length: Math.max(0, n - 1) }, (_, k) => k + 1);
  while (rest.length) await Promise.all(rest.splice(0, 4).map(one));
  for (let i = 0; i < n; i++) if (!out[i]) await one(i);
  if (n && out.every((x) => !x)) throw new AiVideoError("Google's picture service is busy right now. Try again in a few minutes.");
  return out.map((s, i) => {
    if (s) return s;
    for (let d = 1; d < n; d++) {
      const near = out[i - d] ?? out[i + d];
      if (near) return { ...near, spots: [] };
    }
    return { image: null, sx: 0.2, sy: 0.3, sw: 0.6, sh: 0.5, spots: [] };
  });
}

/** The topic pictures of a motion-graphics video, four at a time; a scene whose picture fails keeps its normal layout */
async function illustrations(projectId: string, r: VoiceReply, onStep: (done: number) => void, signal?: AbortSignal) {
  const out = new Map<number, ImageBitmap>();
  const list = r.illustrations ?? [];
  let done = 0;
  const one = async (it: { index: number; visual: string }) => {
    try {
      const res = await fetch(`/api/projects/${projectId}/illustration/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ visual: it.visual, topic: r.topic, palette: r.style?.palette.name, style: r.style?.variants?.illusStyle ?? 0, video: r.videoId }),
        signal,
      });
      if (res.ok) out.set(it.index, await createImageBitmap(await res.blob()));
    } catch {
      /* the scene keeps its normal layout */
    }
    onStep(++done);
  };
  const queue = [...list];
  while (queue.length) await Promise.all(queue.splice(0, 4).map(one));
  return out;
}

/** Makes one Short's AI video (explainer, or motion graphics). Returns the MP4 and the reply's title and notes. */
export async function makeExplainer(o: { projectId: string; index: number; voice: string; mood: string; brief?: string; music?: boolean; sfx?: boolean; look?: "explainer" | "motion"; preset?: string; type?: string; onProgress: (p: number, label: string) => void; signal?: AbortSignal }) {
  o.onProgress(0.03, "Writing scenes and recording the voice");
  const res = await fetch(`/api/projects/${o.projectId}/voice/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ index: o.index, voice: o.voice, look: o.look ?? "explainer", mood: o.mood || null, brief: o.brief || null, music: o.music !== false, sfx: o.sfx !== false, preset: o.preset || null, type: o.type || null, presenter: false }),
    signal: o.signal,
  });
  const r = (await res.json().catch(() => ({}))) as VoiceReply & { needsVoice?: boolean; needsPlan?: boolean };
  if (!res.ok) {
    const e = new AiVideoError(r.error || "The AI video couldn't be started. Try again.");
    e.needsVoice = r.needsVoice;
    e.needsPlan = r.needsPlan;
    throw e;
  }
  o.onProgress(0.3, "Drawing the pictures");
  const motion = r.mode !== "explainer";
  let scenes: XScene[] = [];
  let pictures = new Map<number, ImageBitmap>();
  let painter: { duration: number; draw: (c: OffscreenCanvasRenderingContext2D, t: number) => void };
  if (!motion) {
    scenes = await allScenes(o.projectId, r, (d) => o.onProgress(0.3 + 0.35 * (d / Math.max(1, r.scenes.length)), "Drawing the pictures"), o.signal);
    painter = explainerPainter(r, scenes, await explainerFonts(r.language));
  } else {
    if (!r.style || !r.lines) throw new AiVideoError("The AI video came back incomplete. Try again.");
    pictures = await illustrations(o.projectId, r, (d) => o.onProgress(0.3 + 0.35 * (d / Math.max(1, r.illustrations?.length ?? 1)), "Drawing the pictures"), o.signal);
    await motionFonts(r.style);
    painter = motionPainter(r.lines, r.durationMs, r.style, pictures);
  }

  o.onProgress(0.66, "Animating");
  const { Output, BufferTarget, Mp4OutputFormat, CanvasSource, AudioBufferSource, QUALITY_HIGH, canEncodeAudio } = await import("mediabunny");
  const ac = new AudioContext();
  const voice = await ac.decodeAudioData(b64ToBytes(r.audio).buffer as ArrayBuffer).finally(() => ac.close());
  const total = Math.max(voice.duration, r.durationMs / 1000);
  const aac = await canEncodeAudio("aac", { numberOfChannels: 1, sampleRate: voice.sampleRate, bitrate: 128000 }).catch(() => false);

  const canvas = new OffscreenCanvas(W, H);
  const ctx = canvas.getContext("2d")!;
  const target = new BufferTarget();
  const output = new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target });
  const video = new CanvasSource(canvas, { codec: "avc", quality: QUALITY_HIGH, keyFrameInterval: 2 });
  output.addVideoTrack(video, { frameRate: 30 });
  const audio = new AudioBufferSource({ codec: aac ? "aac" : "opus", bitrate: 128000 });
  output.addAudioTrack(audio);
  await output.start();
  try {
    const frames = Math.ceil(total * 30);
    for (let n = 0; n < frames; n++) {
      if (o.signal?.aborted) throw new DOMException("Stopped", "AbortError");
      painter.draw(ctx, n / 30);
      await video.add(n / 30, 1 / 30);
      if (n % 15 === 0) o.onProgress(0.66 + 0.32 * (n / frames), "Animating");
    }
    video.close();
    await audio.add(voice);
    audio.close();
    await output.finalize();
  } catch (e) {
    await output.cancel().catch(() => undefined);
    throw e;
  } finally {
    for (const s of scenes) s.image?.close();
    for (const b of pictures.values()) b.close();
  }
  o.onProgress(1, "Done");
  return { blob: new Blob([target.buffer!], { type: "video/mp4" }), title: r.hook, durationMs: Math.round(total * 1000), note: r.voiceNote ?? "" };
}
