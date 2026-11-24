// Uploads one file to storage from the browser or app: a signed link to R2 when it's set up, otherwise Vercel Blob

type Opts = { kind: "source" | "video"; path: string; projectId?: string; contentType: string; onProgress?: (p: number) => void; blobHandler: string };

export async function uploadFile(file: Blob, o: Opts) {
  const res = await fetch("/api/storage/upload-url/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind: o.kind, path: o.path, projectId: o.projectId, contentType: o.contentType }) });
  const d = (await res.json().catch(() => ({}))) as { url?: string; contentType?: string; blob?: boolean; error?: string };
  if (!res.ok) throw new Error(d.error || "Couldn't start the upload.");
  if (d.blob) {
    const { upload } = await import("@vercel/blob/client");
    await upload(o.path, file, {
      access: "private",
      handleUploadUrl: o.blobHandler,
      clientPayload: o.projectId,
      contentType: o.contentType,
      multipart: file.size > 50 * 1024 * 1024,
      onUploadProgress: (e) => o.onProgress?.(e.percentage / 100),
    });
    return;
  }
  await new Promise<void>((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open("PUT", d.url!);
    x.setRequestHeader("Content-Type", d.contentType || o.contentType);
    x.upload.onprogress = (e) => e.lengthComputable && o.onProgress?.(e.loaded / e.total);
    x.onload = () => (x.status >= 200 && x.status < 300 ? resolve() : reject(new Error(`Upload failed (${x.status})`)));
    x.onerror = () => reject(new Error("The upload was interrupted."));
    x.send(file);
  });
}
