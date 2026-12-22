import { registerPlugin, type PluginListenerHandle } from "@capacitor/core";

type Caption = { text: string; startMs: number; endMs: number };

export type VideoJob = {
  id: string;
  kind: "clip" | "ai";
  title: string;
  projectId: string;
  projectTitle: string;
  shortIndex: number;
  stage: "preparing" | "queued" | "framing" | "rendering" | "approve" | "ready" | "failed";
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
  /** The server's id for this video's plan (AI video, or a clip's scene graphics): it can be changed by typing */
  videoId?: string | null;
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
  makeAiFromServer(o: JobInfo & { baseUrl: string; body?: Record<string, unknown>; replay?: string }): Promise<VideoJob>;
  /** A premium version of a finished AI video: AI-designed HyperFrames scenes, drawn on the phone (app builds from Nov 25 2026) */
  /** PUTs a file on this phone to a signed storage link (app builds from Nov 29 2026) */
  uploadFile(o: { path: string; url: string; contentType: string }): Promise<{ size: number }>;
  makePremium(o: JobInfo & { baseUrl: string; videoId: string }): Promise<VideoJob>;
  makeAi(o: JobInfo & { presenterUrl?: string; audioBase64: string; format?: "wav" | "mp3"; durationMs?: number; hook: string; theme: "dark" | "light"; style?: unknown; lines: unknown[] }): Promise<VideoJob>;
  listJobs(): Promise<{ jobs: VideoJob[] }>;
  deleteJob(o: { id: string }): Promise<void>;
  /** Stops a video being made or waiting, and removes it (newer app builds) */
  cancelJob(o: { id: string }): Promise<void>;
  /** The creator OK'd an AI video's style frames: draw the full video (app builds from Nov 30 2026) */
  approveJob(o: { id: string }): Promise<void>;
  play(o: { path: string }): Promise<void>;
  /** Films one moment of a page and keeps it as a picture in the gallery: a Studio cover (app builds from Dec 22 2026) */
  savePicture(o: { baseUrl: string; html: string; name: string }): Promise<void>;
  lastCrash(): Promise<{ report?: string }>;
  cancel(): Promise<void>;
  /** With app: opens that app directly (apps from Nov 29 2026; older ones show the share sheet) */
  share(o: { path: string; text?: string; subject?: string; app?: string }): Promise<{ opened?: string } | void>;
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
export function captionsFor(segments: { start: number; end: number; text: string }[], clipStartSec: number, perLine = 4): Caption[] {
  const out: Caption[] = [];
  for (const seg of segments) {
    const words = seg.text.split(/\s+/).filter(Boolean);
    const chunks: string[] = [];
    for (let i = 0; i < words.length; i += perLine) chunks.push(words.slice(i, i + perLine).join(" "));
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

type AiRequest = JobInfo & { baseUrl: string; body?: Record<string, unknown>; replay?: string };
const KEPT = "rupantar.aiRequests";

function keptRequests(): Record<string, AiRequest> {
  try {
    return JSON.parse(localStorage.getItem(KEPT) || "{}");
  } catch {
    return {};
  }
}

/** Keeps how an AI video was asked for, so a failed one is made again the same way */
function keepAi(jobId: string, o: AiRequest, drop?: string) {
  try {
    const all = keptRequests();
    if (drop) delete all[drop];
    all[jobId] = o;
    const ids = Object.keys(all);
    for (const id of ids.slice(0, Math.max(0, ids.length - 40))) delete all[id];
    localStorage.setItem(KEPT, JSON.stringify(all));
  } catch {}
}

/** Starts an AI video on the phone and keeps its request, so a failed one can be tried again */
export async function startAi(o: AiRequest): Promise<VideoJob> {
  const job = await Clips.makeAiFromServer(o);
  keepAi(job.id, o);
  return job;
}

/** The AI video settings last chosen on this phone (the same ones the Make AI video screen opens with) */
function savedAiBody(index: number): Record<string, unknown> {
  const read = (k: string) => {
    try {
      return JSON.parse(localStorage.getItem(k) || "null");
    } catch {
      return null;
    }
  };
  const voice = localStorage.getItem("rupantar.voice.v2") || "female";
  const look = (read("rupantar.look") ?? {}) as { preset?: string; type?: string };
  const st = (read("rupantar.aiStyle") ?? {}) as { look?: string; mood?: string; feel?: string[]; note?: string; music?: boolean; sfx?: boolean };
  const feel = Array.isArray(st.feel) ? st.feel.filter((f) => typeof f === "string") : [];
  const brief = [feel.length ? `Feel: ${feel.join(", ")}.` : "", (st.note ?? "").trim()].filter(Boolean).join(" ");
  return {
    index,
    voice,
    preset: look.preset || null,
    type: look.type || null,
    presenter: false,
    look: st.look === "motion" ? "motion" : "explainer",
    mood: st.mood || null,
    brief: brief || null,
    music: st.music !== false,
    sfx: st.sfx !== false,
  };
}

/**
 * Makes a failed AI video again exactly as it was asked for, without asking for the style again:
 * its kept request; else its saved plan on the server (same script and voice); else this phone's last AI settings.
 * The new one shows on Videos straight away and the failed one is taken off. Returns the new video.
 */
export async function retryAi(job: VideoJob): Promise<VideoJob> {
  const info = { projectId: job.projectId, projectTitle: job.projectTitle, shortIndex: job.shortIndex, title: job.title };
  const kept = keptRequests()[job.id];
  const req: AiRequest = kept
    ? { ...kept, ...info, baseUrl: window.location.origin }
    : job.videoId
      ? { ...info, baseUrl: window.location.origin, replay: job.videoId }
      : { ...info, baseUrl: window.location.origin, body: savedAiBody(job.shortIndex) };
  const next = await Clips.makeAiFromServer(req);
  keepAi(next.id, req, job.id);
  await Clips.deleteJob({ id: job.id }).catch(() => {});
  return next;
}

/** Makes a failed clip again with exactly how it was made (video, captions, look); null when this phone doesn't have that */
export async function retryClip(job: VideoJob): Promise<VideoJob | null> {
  let args: Record<string, unknown> | undefined;
  try {
    args = (JSON.parse(localStorage.getItem(CLIPS_KEPT) || "{}") as Record<string, Record<string, unknown>>)[job.id];
  } catch {}
  if (!args) return null;
  const next = await Clips.makeFormula({ ...(args as Parameters<ClipsPlugin["makeFormula"]>[0]), baseUrl: window.location.origin });
  keepClip(next.id, args);
  await Clips.deleteJob({ id: job.id }).catch(() => {});
  return next;
}

/** Whether a failed clip can be made again on this phone without choosing anything */
export function canRetryClip(job: VideoJob) {
  try {
    return !!(JSON.parse(localStorage.getItem(CLIPS_KEPT) || "{}") as Record<string, unknown>)[job.id];
  } catch {
    return false;
  }
}

/** A failure message a person can act on */
export function plainError(message: string | undefined) {
  const m = message ?? "";
  if (/connection reset|timed? ?out|unable to resolve host|failed to connect|network|socket|eof|broken pipe|connection abort/i.test(m))
    return "The internet connection dropped while it was being made. Try again.";
  return m;
}

/* ---------- changing a finished video by typing ---------- */

const CLIPS_KEPT = "rupantar.clipRequests";

/** Keeps how a clip was made (its captions, look and steps), so it can be made again with changed scenes */
export function keepClip(jobId: string, args: unknown) {
  try {
    const all = JSON.parse(localStorage.getItem(CLIPS_KEPT) || "{}") as Record<string, unknown>;
    all[jobId] = args;
    const ids = Object.keys(all);
    for (const id of ids.slice(0, Math.max(0, ids.length - 12))) delete all[id];
    localStorage.setItem(CLIPS_KEPT, JSON.stringify(all));
  } catch {}
}

/** A Studio Short: changed in Studio, where its script and scenes are */
export const isStudio = (job: VideoJob) => Boolean(job.videoId?.startsWith("st-"));

/** Whether this video can be changed by typing on this phone */
export function canEdit(job: VideoJob) {
  if (!job.videoId || job.stage !== "ready" || isStudio(job)) return false;
  if (job.kind === "ai") return true;
  try {
    return !!(JSON.parse(localStorage.getItem(CLIPS_KEPT) || "{}") as Record<string, unknown>)[job.id];
  } catch {
    return false;
  }
}

/**
 * Changes a finished video as asked ("change 200 to 999", "make it gold") and starts making the new version;
 * the original stays. Returns what was changed, and the new video when there is one.
 */
export async function editVideo(job: VideoJob, request: string): Promise<{ reply: string; job?: VideoJob }> {
  const res = await fetch("/api/edit/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ videoId: job.videoId, request }) });
  const d = (await res.json().catch(() => ({}))) as { reply?: string; replay?: string | null; plan?: unknown; error?: string };
  if (!res.ok) throw new Error(d.error || "Couldn't make that change.");
  if (!d.replay) return { reply: d.reply || "Nothing to change there." };
  const info = { projectId: job.projectId, projectTitle: job.projectTitle, shortIndex: job.shortIndex, title: job.title };
  if (job.kind === "ai") {
    const next = await startAi({ ...info, baseUrl: window.location.origin, replay: d.replay });
    return { reply: d.reply || "Done.", job: next };
  }
  const args = (JSON.parse(localStorage.getItem(CLIPS_KEPT) || "{}") as Record<string, Record<string, unknown>>)[job.id];
  if (!args) throw new Error("This phone doesn't have how the clip was made. Make it again from its Short.");
  const next = await Clips.makeFormula({ ...(args as Parameters<ClipsPlugin["makeFormula"]>[0]), baseUrl: window.location.origin, scenePlan: d.plan });
  keepClip(next.id, { ...args, scenePlan: d.plan });
  return { reply: d.reply || "Done.", job: next };
}

/** Starts the premium version of a finished AI video */
export async function makePremium(job: VideoJob): Promise<VideoJob> {
  if (!job.videoId) throw new Error("This video can't be made premium. Make it again from its Short.");
  try {
    return await Clips.makePremium({ projectId: job.projectId, projectTitle: job.projectTitle, shortIndex: job.shortIndex, title: job.title, baseUrl: window.location.origin, videoId: job.videoId });
  } catch (e) {
    const m = (e as Error).message || "";
    if (/not implemented|unimplemented/i.test(m)) throw new Error("Install the latest Rupantar app to make premium videos.");
    throw e;
  }
}
