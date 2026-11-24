import { registerPlugin, type PluginListenerHandle } from "@capacitor/core";

type Caption = { text: string; startMs: number; endMs: number };

export type VideoJob = {
  id: string;
  kind: "clip" | "ai";
  title: string;
  projectId: string;
  projectTitle: string;
  shortIndex: number;
  stage: "preparing" | "queued" | "framing" | "rendering" | "ready" | "failed";
  percent: number;
  path?: string;
  thumb?: string;
  error?: string;
  note?: string;
  createdAt: number;
  durationMs?: number;
  savedToGallery?: boolean;
  ytState?: "" | "uploading" | "posted" | "failed";
  ytPercent?: number;
  ytId?: string;
  ytError?: string;
  /** Set when the post is scheduled: YouTube publishes it at this time (ISO) */
  ytPublishAt?: string | null;
};

type JobInfo = { projectId: string; projectTitle: string; shortIndex: number; title: string };

export interface ClipsPlugin {
  pickVideo(o?: { allowAudio?: boolean }): Promise<{ uri: string; durationMs: number; name: string; size: number; mimeType?: string; hasVideo: boolean }>;
  check(o: { uri: string }): Promise<{ ok: boolean; durationMs?: number }>;
  make(o: JobInfo & {
    framing?: "fit" | "smart";
    uri: string;
    startMs: number;
    endMs: number;
    title?: string;
    captions?: Caption[];
    chunks?: string[];
    audioBase64?: string;
  }): Promise<VideoJob>;
  /** A clip made with a formula's edits (app builds from 22 Nov 2026) */
  makeFormula(o: JobInfo & {
    uri: string;
    startMs: number;
    endMs: number;
    title: string;
    captions: Caption[];
    speech: string;
    baseUrl: string;
    steps: Record<string, unknown>;
    captionLook?: unknown;
    phrases?: { text: string; startMs: number; endMs: number }[];
    captionDoc?: unknown;
    scenePlan?: unknown;
  }): Promise<VideoJob>;
  /** Captions timed to the voice, for the caption editor (not rendered) */
  prepareCaptions(o: { uri: string; startMs: number; endMs: number; baseUrl?: string; projectId?: string; phrases: { text: string; startMs: number; endMs: number }[] }): Promise<{
    caps: { text: string; startMs: number; endMs: number; words: string[]; wordMs: number[]; sentence: boolean }[];
    existing: number;
  }>;
  /** The whole AI video on the phone, so it survives the screen turning off (app builds from Nov 2026) */
  makeAiFromServer(o: JobInfo & { baseUrl: string; body: Record<string, unknown> }): Promise<VideoJob>;
  makeAi(o: JobInfo & { presenterUrl?: string; audioBase64: string; format?: "wav" | "mp3"; durationMs?: number; hook: string; theme: "dark" | "light"; style?: unknown; lines: unknown[] }): Promise<VideoJob>;
  listJobs(): Promise<{ jobs: VideoJob[] }>;
  deleteJob(o: { id: string }): Promise<void>;
  /** Stops a video being made or waiting, and removes it (newer app builds) */
  cancelJob(o: { id: string }): Promise<void>;
  play(o: { path: string }): Promise<void>;
  lastCrash(): Promise<{ report?: string }>;
  cancel(): Promise<void>;
  share(o: { path: string; text?: string }): Promise<void>;
  postYouTube(o: { id: string; accessToken: string; title: string; description: string; tags: string[]; privacy: "public" | "unlisted" | "private"; synthetic: boolean; publishAt?: string }): Promise<void>;
  addListener(event: "progress", fn: (p: { percent: number; stage?: string }) => void): Promise<PluginListenerHandle>;
  addListener(event: "jobs", fn: (p: { jobs: VideoJob[] }) => void): Promise<PluginListenerHandle>;
}

export const Clips = registerPlugin<ClipsPlugin>("Clips");

/* The original video for each project, remembered on this phone */
const key = (projectId: string) => `rupantar.video.${projectId}`;
export function savedVideo(projectId: string): string | null {
  try {
    return localStorage.getItem(key(projectId));
  } catch {
    return null;
  }
}
export function rememberVideo(projectId: string, uri: string) {
  try {
    localStorage.setItem(key(projectId), uri);
  } catch {
    /* storage can be unavailable; the video is asked for again next time */
  }
}
export function forgetVideo(projectId: string) {
  try {
    localStorage.removeItem(key(projectId));
  } catch {
    /* nothing to forget */
  }
}

/** Splits transcript lines into short caption chunks timed across each line */
export function captionsFor(segments: { start: number; end: number; text: string }[], clipStartSec: number): Caption[] {
  const out: Caption[] = [];
  for (const seg of segments) {
    const words = seg.text.split(/\s+/).filter(Boolean);
    const chunks: string[] = [];
    for (let i = 0; i < words.length; i += 4) chunks.push(words.slice(i, i + 4).join(" "));
    const total = chunks.reduce((n, c) => n + c.length, 0) || 1;
    let t = (seg.start - clipStartSec) * 1000;
    const span = Math.max(0, (seg.end - seg.start) * 1000);
    for (const c of chunks) {
      const d = (span * c.length) / total;
      out.push({ text: c, startMs: Math.max(0, Math.round(t)), endMs: Math.max(0, Math.round(t + d)) });
      t += d;
    }
  }
  return out;
}

type AiRequest = JobInfo & { baseUrl: string; body: Record<string, unknown> };
const KEPT = "rupantar.aiRequests";

function keptRequests(): Record<string, AiRequest> {
  try {
    return JSON.parse(localStorage.getItem(KEPT) || "{}");
  } catch {
    return {};
  }
}

/** Starts an AI video on the phone and keeps its request, so a failed one can be tried again */
export async function startAi(o: AiRequest): Promise<VideoJob> {
  const job = await Clips.makeAiFromServer(o);
  try {
    const all = keptRequests();
    all[job.id] = o;
    const ids = Object.keys(all);
    for (const id of ids.slice(0, Math.max(0, ids.length - 40))) delete all[id];
    localStorage.setItem(KEPT, JSON.stringify(all));
  } catch {}
  return job;
}

/** Makes a failed AI video again with the same settings; false when this phone doesn't have its settings */
export async function retryAi(job: VideoJob): Promise<boolean> {
  const req = keptRequests()[job.id];
  if (!req) return false;
  await startAi({ ...req, baseUrl: window.location.origin });
  await Clips.deleteJob({ id: job.id }).catch(() => {});
  try {
    const all = keptRequests();
    delete all[job.id];
    localStorage.setItem(KEPT, JSON.stringify(all));
  } catch {}
  return true;
}

/** A failure message a person can act on */
export function plainError(message: string | undefined) {
  const m = message ?? "";
  if (/connection reset|timed? ?out|unable to resolve host|failed to connect|network|socket|eof|broken pipe|connection abort/i.test(m))
    return "The internet connection dropped while it was being made. Try again.";
  return m;
}
