"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { IconCheck, IconChevron, IconGlobe, IconLink, IconSpark, IconUpload } from "@/components/icons";
import { ScreenHeader } from "@/components/ui";
import { LookPicker } from "@/components/LookPicker";
import type { Summary } from "@/lib/data";
import { DEFAULT_MAKE, type Look, type MakeSettings, SHORT_COUNTS, SHORT_LENGTHS, type ShortLength, saveDefaults, savedLook, savedMake } from "@/lib/make";
import { languageOf, usePrefs } from "@/lib/prefs";
import { uploadFile } from "@/lib/upload";
import { isApp } from "@/lib/native";
import { YouTubePicker } from "@/components/YouTubePicker";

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

export function NewView({ summary }: { summary: Summary }) {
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
  const [choice, setSource] = useState<"link" | "upload" | "idea" | null>(null);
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

  // Written from a description: Claude turns the idea into a direction plan, which then writes the week
  const [idea, setIdea] = useState("");
  const [plan, setPlan] = useState("");
  const [planning, setPlanning] = useState(false);

  async function writePlan() {
    if (idea.trim().length < 10) {
      setError("Say a little more about the video: a sentence or two.");
      return;
    }
    setError(null);
    setPlanning(true);
    const res = await fetch("/api/projects/idea/brief/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ description: idea }) });
    const body = await res.json().catch(() => ({}));
    setPlanning(false);
    if (!res.ok) return setError(body.error ?? "Couldn't write the plan. Try again.");
    setPlan(body.prompt);
    setTitle(body.title ?? "");
  }

  async function startFromIdea() {
    setError(null);
    setLimitHit(false);
    setStage("starting");
    const res = await fetch("/api/projects/idea/", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idea, prompt: plan, title, make }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(body.error ?? "Something went wrong. Try again.");
      setLimitHit(!!body.limit);
      setStage("idle");
      return;
    }
    router.push(`/project/${body.projectId}/`);
  }

  // What to make, remembered on this phone; the writer reads it when the transcript is checked
  const [make, setMake] = useState<MakeSettings>(DEFAULT_MAKE);
  const [look, setLook] = useState<Look>({ preset: "", type: "" });
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read once from this phone's storage
    setMake(savedMake());
    setLook(savedLook());
    setLoaded(true);
  }, []);
  useEffect(() => {
    if (loaded) saveDefaults(make, look);
  }, [make, look, loaded]);

  const videosLeft = Math.max(0, summary.videosLimit + summary.rolledOver - summary.videosUsed);
  const minutesLeft = Math.max(0, summary.minutesLimit - summary.minutesUsed);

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
      await uploadFile(file.file, {
        kind: "source",
        path: uploadPath,
        projectId,
        blobHandler: "/api/blob-upload/",
        contentType: file.file.type || "application/octet-stream",
        onProgress: setProgress,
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
  const fileMin = file?.durationSec ? Math.ceil(file.durationSec / 60) : null;
  const tooLong = fileMin !== null && fileMin > minutesLeft;
  const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.round(sec % 60)).padStart(2, "0")}`;

  return (
    <main className="pb-44 pt-4">
      <ScreenHeader title="New video" action={<span className="w-10" />} />
      <form id="new-video" onSubmit={start} noValidate>
        {/* Source */}
        <div className="flex gap-1 rounded-full border border-edge bg-surface p-1" role="group" aria-label="Source">
          {(
            [
              ["upload", "Upload", IconUpload],
              ["link", "My YouTube", IconLink],
              ["idea", "Describe it", IconSpark],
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
              className={`flex flex-1 items-center justify-center gap-2 rounded-full py-2.5 text-[13px] font-medium transition-colors ${source === id ? "bg-ink text-bg" : "text-ink-soft"}`}
            >
              <Icon size={16} /> {label}
            </button>
          ))}
        </div>

        {source === "idea" ? (
          <div className="mt-4 space-y-3">
            <Link href="/studio/" className="flex items-center gap-3 rounded-[18px] border border-edge bg-surface p-4">
              <span className="flex-1"><span className="block text-[14px] font-semibold">Just one Short? Use Studio</span><span className="block text-[12.5px] text-ink-soft">Your channel voice, your looks, a live preview</span></span>
              <span className="text-ink-faint"><IconChevron size={16} /></span>
            </Link>
            <label className="block">
              <span className="label">WHAT&rsquo;S THE VIDEO ABOUT?</span>
              <textarea
                className="field mt-2 min-h-28 resize-y leading-relaxed"
                value={idea}
                maxLength={2000}
                disabled={busy || planning}
                onChange={(e) => setIdea(e.target.value)}
                placeholder="e.g. 5 money habits for people in their first job, simple and practical, for Telugu viewers"
              />
            </label>
            <button type="button" className={`btn w-full ${plan ? "btn-ghost" : "btn-teal"}`} disabled={busy || planning || idea.trim().length < 10} onClick={writePlan}>
              <IconSpark size={16} /> {planning ? "Writing the plan…" : plan ? "Write the plan again" : "Write the direction plan"}
            </button>
            {plan && (
              <>
                <label className="block">
                  <span className="label">DIRECTION PLAN</span>
                  <textarea className="field mt-2 min-h-64 resize-y text-[13.5px] leading-relaxed" value={plan} maxLength={6000} disabled={busy} onChange={(e) => setPlan(e.target.value)} />
                  <span className="mt-1.5 block text-[12px] text-ink-faint">Edit anything. Your week&rsquo;s Shorts and posts are written from this plan.</span>
                </label>
                <label className="block">
                  <span className="label">TITLE</span>
                  <input className="field mt-2" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} disabled={busy} />
                </label>
              </>
            )}
          </div>
        ) : source === "link" ? (
          <YouTubePicker onUploadInstead={() => setSource("upload")} />
        ) : (
          <>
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
              className={`mt-4 flex w-full items-center gap-4 rounded-[20px] border p-4 text-left transition-colors ${
                file ? "border-edge bg-surface" : "border-dashed border-edge-strong bg-surface/60 hover:border-teal"
              }`}
            >
              <span className={`flex h-[72px] w-[54px] shrink-0 items-center justify-center rounded-[12px] ${file ? "bg-raised text-teal" : "bg-teal text-on-accent"}`}>
                {file ? <IconCheck size={22} /> : <IconUpload size={22} />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-semibold tracking-[-0.01em]">{file ? file.name : "Choose a video or audio file"}</span>
                <span className="mt-1 block font-mono text-[11.5px] text-ink-faint">
                  {file ? `${file.durationSec ? clock(file.durationSec) + " · " : ""}${sizeMb.toFixed(0)} MB · tap to change` : "mp4, mp3, m4a or wav · up to 2 hours"}
                </span>
              </span>
            </button>
            <input
              ref={fileInput}
              type="file"
              accept=".mp3,.m4a,.wav,.mp4,.aac,.ogg,.opus,.webm,audio/*,video/mp4"
              className="sr-only"
              onChange={async (e) => {
                const f = e.target.files?.[0] ?? null;
                setFile(f ? { name: f.name, size: f.size, durationSec: null, file: f } : null);
                setError(null);
                if (f && !title) setTitle(f.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").slice(0, 120));
                if (f) {
                  const d = await readDuration(f);
                  setFile((cur) => (cur?.file === f ? { ...cur, durationSec: d } : cur));
                }
              }}
            />
            {file && (
              <label className="mt-3 block">
                <span className="label">TITLE</span>
                <input className="field mt-2" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} disabled={busy} />
              </label>
            )}
          </>
        )}

        {/* What to write */}
        <section className="mt-8" aria-labelledby="what">
          <h2 id="what" className="text-[19px] font-semibold tracking-[-0.025em]">What to write</h2>
          <p className="mt-1 text-[13px] text-ink-soft">Every week also gets LinkedIn and X posts, a thread and hashtags.</p>

          <div className="mt-4 flex items-center justify-between rounded-[18px] border border-edge bg-surface p-2 pl-4">
            <span className="text-[14px] font-medium">Shorts</span>
            <div className="flex gap-1" role="radiogroup" aria-label="Number of Shorts">
              {SHORT_COUNTS.map((n) => (
                <button
                  key={n}
                  type="button"
                  role="radio"
                  aria-checked={make.count === n}
                  onClick={() => setMake({ ...make, count: n })}
                  className={`h-10 w-12 rounded-[12px] font-mono text-[14px] transition-colors ${make.count === n ? "bg-teal text-on-accent" : "text-ink-soft hover:bg-raised"}`}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-2.5 grid grid-cols-3 gap-2" role="radiogroup" aria-label="Length of each Short">
            {(Object.entries(SHORT_LENGTHS) as [ShortLength, (typeof SHORT_LENGTHS)[ShortLength]][]).map(([id, l], i) => {
              const on = make.length === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => setMake({ ...make, length: id })}
                  className={`flex flex-col gap-2.5 rounded-[18px] border p-3 text-left transition-colors ${on ? "border-teal bg-teal-tint" : "border-edge bg-surface"}`}
                >
                  <span className="flex h-5 items-end gap-[3px]" aria-hidden="true">
                    {[0, 1, 2].map((b) => (
                      <span key={b} className={`w-[5px] rounded-full ${b <= i ? (on ? "bg-teal" : "bg-ink-soft") : "bg-edge"}`} style={{ height: `${8 + b * 6}px` }} />
                    ))}
                  </span>
                  <span>
                    <span className="block text-[13.5px] font-semibold">{l.label}</span>
                    <span className="block font-mono text-[11px] text-ink-faint">{l.range}</span>
                  </span>
                </button>
              );
            })}
          </div>

          <Link href="/language/" className="mt-2.5 flex items-center gap-3 rounded-[18px] border border-edge bg-surface p-4">
            <span className="text-ink-soft"><IconGlobe size={18} /></span>
            <span className="flex-1 text-[14px] font-medium">Language</span>
            <span className="text-[13px] text-ink-soft">{lang.name}{language === "en" ? "" : `, ${STYLE_LABEL[style]}`}</span>
            <span className="text-ink-faint"><IconChevron size={16} /></span>
          </Link>
        </section>

        {/* Look of AI videos */}
        <section className="mt-9" aria-labelledby="look">
          <h2 id="look" className="text-[19px] font-semibold tracking-[-0.025em]">Video look</h2>
          <p className="mb-4 mt-1 text-[13px] text-ink-soft">For AI videos made from these Shorts. You can change it per video later.</p>
          <LookPicker look={look} onChange={setLook} />
        </section>

        <p className="mt-6 text-center text-[12px] text-ink-faint">Saved on this phone for your next video.</p>
      </form>

      {source === "idea" && (
        <div className="fixed inset-x-0 bottom-0 z-30 mx-auto max-w-[460px] px-4 lg:left-[240px] lg:max-w-[720px] pb-[max(14px,env(safe-area-inset-bottom))]">
          <div className="frost rounded-[24px] p-3">
            {error && (
              <div role="alert" className="mb-2.5 rounded-[14px] bg-coral-tint px-3.5 py-2.5 text-[12.5px] font-medium text-danger">
                {error}
                {limitHit && <Link href="/plan/" className="ml-1 underline">See plans</Link>}
              </div>
            )}
            <div className="flex items-center justify-between px-1.5 pb-2.5 text-[12px]">
              <span className="text-ink-soft">
                Uses <span className="font-medium text-ink">1</span> of {videosLeft} videos left
              </span>
              <span className="text-ink-faint">AI videos only</span>
            </div>
            {videosLeft === 0 ? (
              <Link href="/plan/" className="btn btn-teal w-full">Get more videos</Link>
            ) : (
              <button type="button" disabled={!plan || busy || planning} onClick={startFromIdea} className="btn btn-teal w-full">
                {busy ? "Starting…" : "Write my week"}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Bottom bar: what it costs, then go */}
      {source === "upload" && (
        <div className="fixed inset-x-0 bottom-0 z-30 mx-auto max-w-[460px] px-4 lg:left-[240px] lg:max-w-[720px] pb-[max(14px,env(safe-area-inset-bottom))]">
          <div className="frost rounded-[24px] p-3">
            {error && (
              <div role="alert" className="mb-2.5 rounded-[14px] bg-coral-tint px-3.5 py-2.5 text-[12.5px] font-medium text-danger">
                {error}
                {limitHit && <Link href="/plan/" className="ml-1 underline">See plans</Link>}
              </div>
            )}
            {busy ? (
              <div className="px-1 py-1" role="status" aria-live="polite">
                <div className="flex items-baseline justify-between text-[13px]">
                  <span className="font-medium">
                    {stage === "preparing" && "Getting ready…"}
                    {stage === "uploading" && "Uploading video…"}
                    {stage === "starting" && "Sending to transcription…"}
                  </span>
                  {stage === "uploading" && file && (
                    <span className="font-mono text-[12px] text-ink-soft">{Math.round(progress * sizeMb)} / {Math.round(sizeMb)} MB</span>
                  )}
                </div>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-raised" aria-hidden="true">
                  <div className="h-full rounded-full bg-teal transition-[width]" style={{ width: `${stage === "uploading" ? progress * 100 : stage === "starting" ? 100 : 6}%` }} />
                </div>
                <p className="mt-2 text-[11.5px] text-ink-faint">{app ? "Uploads in the background. You can leave this screen." : "Keep this tab open until the upload finishes."}</p>
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between px-1.5 pb-2.5 text-[12px]">
                  <span className="text-ink-soft">
                    Uses <span className="font-medium text-ink">1</span> of {videosLeft} videos left
                  </span>
                  <span className={`font-mono ${tooLong ? "text-danger" : "text-ink-faint"}`}>
                    {fileMin !== null ? `${fileMin} of ${minutesLeft} min` : `${minutesLeft} min left`}
                  </span>
                </div>
                {tooLong ? (
                  <Link href="/plan/" className="btn btn-ghost w-full">Video is longer than your minutes. See plans</Link>
                ) : videosLeft === 0 ? (
                  <Link href="/plan/" className="btn btn-teal w-full">Get more videos</Link>
                ) : (
                  <button type="submit" form="new-video" disabled={!file} className="btn btn-teal w-full">
                    Transcribe this video
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </main>
  );
}
