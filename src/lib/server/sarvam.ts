import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import type { LangId, WritingStyle } from "@/lib/prefs";

// Sarvam AI batch speech-to-text (saaras:v3). Docs: https://docs.sarvam.ai
const BASE = "https://api.sarvam.ai";

function key() {
  const k = process.env.SARVAM_API_KEY;
  if (!k) throw new Error("SARVAM_API_KEY is not set");
  return k;
}

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${BASE}/${path}`, {
    ...init,
    headers: { "api-subscription-key": key(), "Content-Type": "application/json", ...(init.headers ?? {}) },
    cache: "no-store",
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Sarvam ${path} failed: ${res.status} ${body.slice(0, 1200)}`);
  }
  return res.json() as Promise<T>;
}

// Rupantar's writing styles map onto Sarvam's output modes
const MODE: Record<WritingStyle, string> = { mixed: "codemix", native: "transcribe", roman: "translit" };
const LANG: Record<LangId, string> = { te: "te-IN", hi: "hi-IN", ta: "ta-IN", en: "en-IN" };

// The callback token is derived from the API key, so no extra secret has to be stored
export function callbackToken(projectId: string) {
  return createHmac("sha256", key()).update(`rupantar-callback:${projectId}`).digest("hex");
}

export function verifyCallbackToken(projectId: string, token: string | null) {
  if (!token) return false;
  const want = Buffer.from(callbackToken(projectId));
  const got = Buffer.from(token);
  return want.length === got.length && timingSafeEqual(want, got);
}

type JobState = "Accepted" | "Pending" | "Running" | "Completed" | "Failed";
export type JobStatus = {
  job_id: string;
  job_state: JobState;
  error_message?: string;
  job_details?: { outputs?: { file_name: string }[]; state?: string; error_message?: string }[];
};

export async function createJob(opts: { language: LangId; style: WritingStyle; callbackUrl: string; callbackToken: string }) {
  // English has no code-mixing to preserve, so it always uses plain transcription
  const mode = opts.language === "en" ? "transcribe" : MODE[opts.style];
  const res = await call<{ job_id: string }>("speech-to-text/job/v1", {
    method: "POST",
    body: JSON.stringify({
      job_parameters: { model: "saaras:v3", mode, language_code: LANG[opts.language], with_timestamps: true },
      callback: { url: opts.callbackUrl, auth_token: opts.callbackToken },
    }),
  });
  return res.job_id;
}

export async function uploadUrl(jobId: string, fileName: string) {
  const res = await call<{ upload_urls: Record<string, { file_url: string }> }>("speech-to-text/job/v1/upload-files", {
    method: "POST",
    body: JSON.stringify({ job_id: jobId, files: [fileName] }),
  });
  return res.upload_urls[fileName].file_url;
}

export async function startJob(jobId: string) {
  return call<JobStatus>(`speech-to-text/job/v1/${encodeURIComponent(jobId)}/start`, { method: "POST", body: "{}" });
}

export async function jobStatus(jobId: string) {
  return call<JobStatus>(`speech-to-text/job/v1/${encodeURIComponent(jobId)}/status`);
}

type Output = {
  transcript?: string;
  // Sarvam's batch output names the timed text "words" (each entry is a phrase); older docs say "chunks"
  timestamps?: { words?: string[]; chunks?: string[]; start_time_seconds?: number[]; end_time_seconds?: number[] } | null;
};

export type Segment = { at: string; start: number; end: number; text: string };

function clock(sec: number) {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(r).padStart(2, "0");
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

export async function downloadSegments(jobId: string, outputFile: string): Promise<Segment[]> {
  const links = await call<{ download_urls: Record<string, { file_url: string }> }>("speech-to-text/job/v1/download-files", {
    method: "POST",
    body: JSON.stringify({ job_id: jobId, files: [outputFile] }),
  });
  const url = links.download_urls[outputFile]?.file_url;
  if (!url) throw new Error("Sarvam returned no download link");
  const out = (await (await fetch(url, { cache: "no-store" })).json()) as Output;

  const t = out.timestamps;
  const pieces = t?.words?.length ? t.words : t?.chunks;
  if (t && pieces?.length) {
    return pieces.map((text, i) => {
      const start = t.start_time_seconds?.[i] ?? 0;
      return { at: clock(start), start, end: t.end_time_seconds?.[i] ?? start, text: text.trim() };
    }).filter((s) => s.text);
  }
  // No timestamps: fall back to one block of text
  return out.transcript ? [{ at: "00:00", start: 0, end: 0, text: out.transcript.trim() }] : [];
}

// Content types Sarvam accepts, chosen by file extension (a phone may label an mp4 as video/mp4)
const AUDIO_TYPES: Record<string, string> = {
  mp3: "audio/mpeg",
  m4a: "audio/mp4",
  mp4: "audio/mp4",
  wav: "audio/wav",
  aac: "audio/aac",
  ogg: "audio/ogg",
  opus: "audio/ogg",
  webm: "audio/webm",
  flac: "audio/flac",
};

export function audioContentType(fileName: string) {
  return AUDIO_TYPES[fileName.split(".").pop()!.toLowerCase()] ?? "application/octet-stream";
}
