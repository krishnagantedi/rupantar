"use client";

/* Videos made on the website, kept in this browser (IndexedDB) so the Videos page can list them */

export type WebVideo = { id: string; kind: "clip" | "ai"; title: string; projectId: string; projectTitle: string; shortIndex: number; createdAt: number; durationMs: number; thumb: string; blob: Blob };

const DB = "rupantar-videos";
const STORE = "videos";
const ASSETS = "assets";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(DB, 2);
    r.onupgradeneeded = () => {
      if (!r.result.objectStoreNames.contains(STORE)) r.result.createObjectStore(STORE, { keyPath: "id" });
      if (!r.result.objectStoreNames.contains(ASSETS)) r.result.createObjectStore(ASSETS, { keyPath: "id" });
    };
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>, store = STORE): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const req = fn(db.transaction(store, mode).objectStore(store));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveVideo(v: WebVideo) {
  await run("readwrite", (s) => s.put(v));
  window.dispatchEvent(new Event("rupantar-videos"));
}

export async function listVideos(): Promise<WebVideo[]> {
  const all = await run<WebVideo[]>("readonly", (s) => s.getAll() as IDBRequest<WebVideo[]>).catch(() => []);
  return all.sort((a, b) => b.createdAt - a.createdAt);
}

export async function deleteVideo(id: string) {
  await run("readwrite", (s) => s.delete(id));
  window.dispatchEvent(new Event("rupantar-videos"));
}

/** A small poster frame from the finished video, as a data URL */
export async function posterOf(blob: Blob): Promise<string> {
  const url = URL.createObjectURL(blob);
  try {
    const v = document.createElement("video");
    v.muted = true;
    v.playsInline = true;
    v.src = url;
    await new Promise<void>((res, rej) => {
      v.onloadeddata = () => res();
      v.onerror = () => rej(new Error("poster"));
    });
    v.currentTime = Math.min(1, (v.duration || 2) / 3);
    await new Promise<void>((res) => (v.onseeked = () => res()));
    const c = document.createElement("canvas");
    c.width = 270;
    c.height = 480;
    c.getContext("2d")!.drawImage(v, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", 0.75);
  } catch {
    return "";
  } finally {
    URL.revokeObjectURL(url);
  }
}

/* ---------- pictures, videos and music added in the editor, kept in this browser ---------- */

export type Asset = { id: string; name: string; type: string; blob: Blob };

export async function putAsset(file: File): Promise<Asset> {
  const a: Asset = { id: `a${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, name: file.name, type: file.type, blob: file };
  await run("readwrite", (s) => s.put(a), ASSETS);
  return a;
}

export async function getAsset(id: string): Promise<Asset | null> {
  return (await run<Asset | undefined>("readonly", (s) => s.get(id) as IDBRequest<Asset | undefined>, ASSETS).catch(() => undefined)) ?? null;
}
