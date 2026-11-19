"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, useSyncExternalStore } from "react";
import { IconGlobe, IconLink, IconUpload } from "@/components/icons";
import { ScreenHeader } from "@/components/ui";
import { languageOf, usePrefs } from "@/lib/prefs";
import { upload } from "@vercel/blob/client";
import { isApp } from "@/lib/native";

/* A file chosen on the website (File) or in the Android app (a content uri the app can read later) */
type Picked = { name: string; size: number; durationSec: number | null; file?: File; uri?: string; hasVideo?: boolean };
const EXT_BY_TYPE: Record<string, string> = { "video/mp4": "mp4", "audio/mp4": "m4a", "audio/mpeg": "mp3", "audio/wav": "wav", "audio/x-wav": "wav", "audio/aac": "aac", "audio/ogg": "ogg", "video/webm": "webm", "audio/webm": "webm" };
const noop = () => () => {};

const STYLE_LABEL = { mixed: "as you speak", native: "in its own script", roman: "in Roman letters" };
const MAX_BYTES = 1536 * 1024 * 1024; // 1.5 GB, matches /api/blob-upload

type Stage = "idle" | "preparing" | "uploading" | "starting";

/* Reads the length of an audio or video file on the phone, without uploading it */
function readDuration(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    const el = document.createElement(file.type.startsWith("video") ? "video" : "audio");
    const url = URL.createObjectURL(file);
    const done = (v: number | null) => {
      URL.revokeObjectURL(url);
      resolve(v);
    };
    const timer = window.setTimeout(() => done(null), 6000);
    el.preload = "metadata";
    el.onloadedmetadata = () => {
      window.clearTimeout(timer);
      done(Number.isFinite(el.duration) ? el.duration : null);
    };
    el.onerror = () => {
      window.clearTimeout(timer);
      done(null);
    };
    el.src = url;
  });
}

export default function NewVideo() {
  const router = useRouter();
  const { language, style } = usePrefs();
  const lang = languageOf(language);
  const hashIsLink = useSyncExternalStore(
    (cb) => {
      window.addEventListener("hashchange", cb);
      return () => window.removeEventListener("hashchange", cb);
    },
    () => window.location.hash === "#link",
    () => false,
  );
  const [choice, setSource] = useState<"link" | "upload" | null>(null);
  const source = choice ?? (hashIsLink ? "link" : "upload");
  const [file, setFile] = useState<Picked | null>(null);
  const app = useSyncExternalStore(noop, isApp, () => false);
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [limitHit, setLimitHit] = useState(false);
  const [stage, setStage] = useState<Stage>("idle");
  const [progress, setProgress] = useState(0);
  const fileInput = useRef<HTMLInputElement>(null);
  const busy = stage !== "idle";

  async function start(e: React.FormEvent) {
    e.preventDefault();
    if (!file) {
      setError("Choose an audio or video file to upload.");
      return;
    }
    if (file.size > MAX_BYTES) {
      setError("This file is over 1.5 GB. Export a smaller version, or upload just the audio (mp3 or m4a).");
      return;
    }
    setError(null);
    setLimitHit(false);
    setStage("preparing");

    const durationSec = file.durationSec ?? (file.file ? await readDuration(file.file) : null);
    const res = await fetch("/api/projects/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fileName: file.name, title, durationSec }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(body.error ?? "Something went wrong. Try again.");
      setLimitHit(!!body.limit);
      setStage("idle");
      return;
    }
    const { projectId, uploadPath } = body as { projectId: string; uploadPath: string };

    if (file.uri) {
      // Android app: the phone uploads in the background with a notification, then starts transcription
      const direct = await fetch(`/api/projects/${projectId}/direct-upload/`, { method: "POST" });
      const d = await direct.json().catch(() => ({}));
      if (!direct.ok) {
        setError(d.error ?? "Couldn't start the upload. Try again.");
        setStage("idle");
        return;
      }
      try {
        const { Uploads } = await import("@/lib/native/uploads");
        await Uploads.start({ uri: file.uri, url: d.url, contentType: d.contentType, startUrl: d.startUrl, projectId, title: title || file.name });
        if (file.hasVideo) {
          const { rememberVideo } = await import("@/lib/native/clips");
          rememberVideo(projectId, file.uri);
        }
      } catch (e) {
        setError((e as Error).message || "Couldn't start the upload. Try again.");
        setStage("idle");
        return;
      }
      router.push(`/project/${projectId}/`);
      return;
    }
    if (!file.file) return;

    setStage("uploading");
    setProgress(0);
    try {
      await upload(uploadPath, file.file, {
        access: "private",
        handleUploadUrl: "/api/blob-upload/",
        clientPayload: projectId,
        contentType: file.file.type || "application/octet-stream",
        multipart: file.size > 50 * 1024 * 1024,
        onUploadProgress: (e) => setProgress(e.percentage / 100),
      });
    } catch {
      setError("The upload was interrupted. Check your connection and try again.");
      setStage("idle");
      return;
    }

    setStage("starting");
    const ok = await fetch(`/api/projects/${projectId}/relay/`, { method: "POST" });
    if (!ok.ok) {
      const b = await ok.json().catch(() => ({}));
      setError(b.error ?? "Couldn't start transcription. Try again.");
      setStage("idle");
      return;
    }
    router.push(`/project/${projectId}/`);
  }

  const sizeMb = file ? file.size / 1024 / 1024 : 0;

  return (
    <main className="pb-10 pt-4">
      <ScreenHeader title="New video" />
      <form onSubmit={start} noValidate>
        <div className="glass flex gap-1 p-1 !rounded-full" role="group" aria-label="Source">
          {(
            [
              ["upload", "Upload file", IconUpload],
              ["link", "YouTube link", IconLink],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              aria-pressed={source === id}
              disabled={busy}
              onClick={() => {
                setSource(id);
                setError(null);
              }}
              className={`flex flex-1 items-center justify-center gap-2 rounded-full py-2.5 text-[13px] font-bold ${source === id ? "bg-teal text-white" : "text-ink-soft"}`}
            >
              <Icon size={17} /> {label}
            </button>
          ))}
        </div>

        {source === "link" ? (
          <div className="glass mt-5 p-5">
            <p className="text-[14px] font-bold">Connect your YouTube channel: coming in the next update</p>
            <p className="mt-1 text-[13px] text-ink-soft">
              You&rsquo;ll pick from your own uploaded videos, with no link to paste. For now, upload the video or its audio from your phone.
            </p>
            <button type="button" onClick={() => setSource("upload")} className="btn btn-ghost btn-sm mt-4">
              Upload a file instead
            </button>
          </div>
        ) : (
          <>
            <div className="mt-5">
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  if (!app) return fileInput.current?.click();
                  // Android app: the phone's own picker, so the file can upload in the background and be reused for clips
                  try {
                    const { Clips } = await import("@/lib/native/clips");
                    const p = await Clips.pickVideo({ allowAudio: true });
                    const ext = /\.[a-z0-9]+$/i.test(p.name) ? "" : `.${EXT_BY_TYPE[p.mimeType ?? ""] ?? "mp4"}`;
                    setFile({ name: p.name + ext, size: p.size, durationSec: p.durationMs / 1000, uri: p.uri, hasVideo: p.hasVideo });
                    setError(null);
                    if (!title) setTitle(p.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").slice(0, 120));
                  } catch (e) {
                    if ((e as { code?: string }).code !== "CANCELLED") setError((e as Error).message);
                  }
                }}
                className="glass flex w-full flex-col items-center gap-2 border-2 !border-dashed !border-teal/40 px-6 py-8 text-center hover:bg-white/80"
              >
                <span className="flex h-12 w-12 items-center justify-center rounded-full bg-teal-tint text-teal-deep">
                  <IconUpload size={22} />
                </span>
                <span className="max-w-full truncate text-[14px] font-bold">{file ? file.name : "Choose a video or audio file"}</span>
                <span className="text-[12px] text-ink-faint">
                  {file ? `${sizeMb.toFixed(1)} MB` : "mp4, mp3, m4a or wav, up to 2 hours"}
                </span>
              </button>
              <input
                ref={fileInput}
                type="file"
                accept=".mp3,.m4a,.wav,.mp4,.aac,.ogg,.opus,.webm,audio/*,video/mp4"
                className="sr-only"
                onChange={(e) => {
                  const f = e.target.files?.[0] ?? null;
                  setFile(f ? { name: f.name, size: f.size, durationSec: null, file: f } : null);
                  setError(null);
                  if (f && !title) setTitle(f.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").slice(0, 120));
                }}
              />
            </div>

            {file && (
              <label className="mt-4 block">
                <span className="text-[13px] font-bold">Title</span>
                <input className="field mt-2" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} disabled={busy} />
              </label>
            )}
          </>
        )}

        <div className="glass mt-5 flex items-center gap-3 p-4">
          <span className="flex h-10 w-10 items-center justify-center rounded-[14px] bg-plum-tint text-plum"><IconGlobe size={19} /></span>
          <p className="flex-1 text-[13px]">
            <span className="block font-bold">Transcribing in {lang.name}</span>
            <span className="text-ink-faint">{language === "en" ? "Indian English" : STYLE_LABEL[style]}</span>
          </p>
          <Link href="/language/" className="text-[12px] font-bold text-teal">Change</Link>
        </div>

        {error && (
          <div role="alert" className="mt-5 rounded-[16px] bg-coral-tint px-4 py-3 text-[13px] font-semibold text-[#b5503b]">
            {error}
            {limitHit && (
              <Link href="/plan/" className="mt-2 block font-bold text-[#8f3a2b] underline">See plans</Link>
            )}
          </div>
        )}

        {busy && (
          <div className="glass mt-5 p-4" role="status" aria-live="polite">
            <p className="text-[13px] font-bold">
              {stage === "preparing" && "Getting ready…"}
              {stage === "uploading" && `Uploading… ${Math.round(progress * 100)}%`}
              {stage === "starting" && "Sending to transcription…"}
            </p>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-teal-tint" aria-hidden="true">
              <div className="h-full rounded-full bg-teal transition-[width]" style={{ width: `${stage === "uploading" ? progress * 100 : stage === "starting" ? 100 : 6}%` }} />
            </div>
            <p className="mt-2 text-[12px] text-ink-faint">Keep this screen open until the upload finishes. The Android app uploads in the background.</p>
          </div>
        )}

        {source === "upload" && (
          <>
            <button type="submit" disabled={busy} className="btn btn-teal mt-6 w-full">
              {busy ? "Working…" : "Transcribe this video"}
            </button>
            <p className="mt-3 text-center text-[12px] text-ink-faint">You&rsquo;ll check the transcript before anything is written.</p>
          </>
        )}
      </form>
    </main>
  );
}
