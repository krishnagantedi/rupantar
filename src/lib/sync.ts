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
    const { uploadFile } = await import("@/lib/upload");
    const path = `videos/${me.id}/${meta.localId.replace(/[^\w-]/g, "_")}.mp4`;
    await uploadFile(blob, { kind: "video", path, contentType: "video/mp4", blobHandler: "/api/videos/upload/", onProgress });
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

/** In the app: uploads a finished video from the phone's own storage, then records it */
export async function uploadFromPhone(path: string, meta: SyncMeta) {
  if (isSynced(meta.localId) || inFlight.has(meta.localId)) return;
  inFlight.add(meta.localId);
  try {
    const me = await fetch("/api/me/").then((r) => (r.ok ? r.json() : null)).catch(() => null);
    if (!me?.id) return;
    const key = `videos/${me.id}/${meta.localId.replace(/[^\w-]/g, "_")}.mp4`;
    const res = await fetch("/api/storage/upload-url/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind: "video", path: key, contentType: "video/mp4" }) });
    const d = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
    if (!res.ok || !d.url) throw new Error(d.error || "No upload link");
    const { Clips } = await import("@/lib/native/clips");
    const { size } = await Clips.uploadFile({ path, url: d.url, contentType: "video/mp4" });
    const saved = await fetch("/api/videos/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...meta, path: key, sizeBytes: size }) });
    if (!saved.ok) throw new Error(`record ${saved.status}: ${(await saved.text()).slice(0, 200)}`);
    markSynced(meta.localId);
    window.dispatchEvent(new Event("rupantar-cloud"));
  } finally {
    inFlight.delete(meta.localId);
  }
}
