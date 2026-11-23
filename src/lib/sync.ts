"use client";

/*
  Finished videos are kept in cloud storage too, so the same account sees them on every device:
  made on the website, they show in the app; made in the app, they show on the website.
*/

export type CloudVideo = {
  id: string;
  local_id: string;
  project_id: string | null;
  project_title: string;
  short_index: number;
  kind: "clip" | "ai";
  title: string;
  thumb: string;
  duration_ms: number;
  made_on: "web" | "app";
  created_at: string;
  url: string;
};

export type SyncMeta = { localId: string; kind: "clip" | "ai"; title: string; projectId: string | null; projectTitle: string; shortIndex: number; durationMs: number; thumb: string; madeOn: "web" | "app" };

const KEY = "rupantar.synced";
function synced(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(KEY) ?? "[]") as string[]);
  } catch {
    return new Set();
  }
}
export const isSynced = (localId: string) => synced().has(localId);
function markSynced(localId: string) {
  const s = synced();
  s.add(localId);
  try {
    localStorage.setItem(KEY, JSON.stringify([...s].slice(-500)));
  } catch {
    /* uploads again next time, which is harmless */
  }
}

const inFlight = new Set<string>();

/** Uploads a finished video and records it; safe to call more than once */
export async function uploadVideo(blob: Blob, meta: SyncMeta, onProgress?: (p: number) => void) {
  if (isSynced(meta.localId) || inFlight.has(meta.localId)) return;
  inFlight.add(meta.localId);
  try {
    const me = await fetch("/api/me/").then((r) => (r.ok ? r.json() : null)).catch(() => null);
    if (!me?.id) return;
    const { upload } = await import("@vercel/blob/client");
    const path = `videos/${me.id}/${meta.localId.replace(/[^\w-]/g, "_")}.mp4`;
    await upload(path, blob, {
      access: "private",
      handleUploadUrl: "/api/videos/upload/",
      contentType: "video/mp4",
      multipart: blob.size > 50 * 1024 * 1024,
      onUploadProgress: (e) => onProgress?.(e.percentage / 100),
    });
    const res = await fetch("/api/videos/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...meta, path, sizeBytes: blob.size }) });
    if (res.ok) {
      markSynced(meta.localId);
      window.dispatchEvent(new Event("rupantar-cloud"));
    }
  } finally {
    inFlight.delete(meta.localId);
  }
}

export async function cloudVideos(): Promise<CloudVideo[]> {
  const r = await fetch("/api/videos/", { cache: "no-store" }).catch(() => null);
  if (!r?.ok) return [];
  return ((await r.json()) as { videos: CloudVideo[] }).videos;
}

export async function deleteCloud(idOrLocal: string) {
  await fetch(`/api/videos/${encodeURIComponent(idOrLocal)}/`, { method: "DELETE" }).catch(() => undefined);
  window.dispatchEvent(new Event("rupantar-cloud"));
}
