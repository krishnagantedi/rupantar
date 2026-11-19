import { registerPlugin, type PluginListenerHandle } from "@capacitor/core";

export type UploadState = { projectId: string | null; state: "idle" | "uploading" | "done" | "failed"; percent: number; error: string | null };

export interface UploadsPlugin {
  start(o: { uri: string; url: string; contentType: string; startUrl: string; projectId: string; title: string }): Promise<void>;
  status(): Promise<UploadState>;
  addListener(event: "upload", fn: (s: UploadState) => void): Promise<PluginListenerHandle>;
}

/** Background upload in the Android app (keeps going with the app closed) */
export const Uploads = registerPlugin<UploadsPlugin>("Uploads");
