"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { IconPlay, IconScript, IconUpload } from "@/components/icons";
import { isApp } from "@/lib/native";
import type { VideoJob } from "@/lib/native/clips";
import { WebVideos } from "./WebVideos";
import { CloudList } from "./CloudList";

const noop = () => () => {};

const STAGE: Record<VideoJob["stage"], string> = {
  preparing: "Writing scenes and recording the voice",
  queued: "Waiting its turn",
  framing: "Finding the best framing",
  rendering: "Rendering",
  ready: "Ready",
  failed: "Didn't finish",
};

function ago(ms: number) {
  const m = Math.round((Date.now() - ms) / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  return new Date(ms).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

/** Every clip and AI video made on this phone, with live progress */
export default function VideosPage() {
  const app = useSyncExternalStore(noop, isApp, () => false);
  const [jobs, setJobs] = useState<VideoJob[] | null>(null);
  const [filter, setFilter] = useState<"all" | "clip" | "ai">("all");
  const [note, setNote] = useState<string | null>(null);
  const [posting, setPosting] = useState<VideoJob | null>(null);
  const [viewing, setViewing] = useState<string | null>(null);

  useEffect(() => {
    if (!isApp()) return;
    let handle: { remove: () => void } | undefined;
    (async () => {
      const { Clips } = await import("@/lib/native/clips");
      setJobs((await Clips.listJobs()).jobs);
      handle = await Clips.addListener("jobs", ({ jobs }) => setJobs(jobs));
    })();
    return () => handle?.remove();
  }, []);

  async function act(job: VideoJob, what: "play" | "share" | "delete") {
    const { Clips } = await import("@/lib/native/clips");
    try {
      if (what === "play" && job.path) await Clips.play({ path: job.path });
      if (what === "share" && job.path) await Clips.share({ path: job.path, text: job.title });
      if (what === "delete") {
        await Clips.deleteJob({ id: job.id });
        const { deleteCloud } = await import("@/lib/sync");
        await deleteCloud(`app-${job.id}`);
      }
    } catch (e) {
      setNote((e as Error).message);
    }
  }

  if (!app) return <WebVideos />;

  const shown = (jobs ?? []).filter((j) => filter === "all" || j.kind === filter);
  const active = (jobs ?? []).filter((j) => j.stage !== "ready" && j.stage !== "failed").length;
  const open = (jobs ?? []).find((j) => j.id === viewing) ?? null;

  return (
    <main>
      <header className="flex items-end justify-between pt-2">
        <h1 className="h-large">Videos</h1>
        {active > 0 && <span className="mb-1.5 font-mono text-[12px] text-teal">{active} rendering</span>}
      </header>

      <div className="mt-4 grid grid-cols-3 gap-1 rounded-full border border-edge bg-surface p-1" role="group" aria-label="Show">
        {(
          [
            ["all", "All"],
            ["clip", "Clips"],
            ["ai", "AI videos"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            aria-pressed={filter === id}
            onClick={() => setFilter(id)}
            className={`rounded-full py-2 text-[13px] font-medium transition-colors ${filter === id ? "bg-ink text-bg" : "text-ink-soft"}`}
          >
            {label}
          </button>
        ))}
      </div>

      {note && (
        <p role="alert" className="mt-3 rounded-[14px] bg-coral-tint px-4 py-2.5 text-[13px] font-medium text-danger">
          {note}
        </p>
      )}

      {jobs !== null && shown.length === 0 && (
        <section className="mt-6 rounded-[22px] border border-dashed border-edge-strong p-6 text-center">
          <p className="text-[15px] font-semibold">No videos yet</p>
          <p className="mt-1 text-[13px] text-ink-soft">Open a project&rsquo;s Shorts and tap Make clip or AI video.</p>
          <Link href="/projects/" className="btn btn-teal btn-sm mt-4 inline-flex">Go to Projects</Link>
        </section>
      )}

      <ul className="mt-4 grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 lg:grid-cols-5 lg:gap-x-5">
        {shown.map((j, i) => {
          const working = j.stage === "preparing" || j.stage === "queued" || j.stage === "framing" || j.stage === "rendering";
          return (
            <li key={j.id} className="rise" style={{ animationDelay: `${Math.min(i, 8) * 40}ms` }}>
              <button type="button" onClick={() => setViewing(j.id)} className="group block w-full text-left" aria-label={`Open ${j.title}`}>
                <div className="relative aspect-[9/16] overflow-hidden rounded-[18px] border border-edge bg-raised transition-transform group-active:scale-[0.97]">
                  {j.thumb && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={j.thumb} alt="" className={`h-full w-full object-cover ${working ? "opacity-40" : ""}`} />
                  )}
                  <span className={`absolute left-2 top-2 rounded-full px-2 py-0.5 text-[10.5px] font-medium ${j.kind === "ai" ? "bg-plum text-on-accent" : "bg-teal text-on-accent"}`}>
                    {j.kind === "ai" ? "AI video" : "Clip"}
                  </span>
                  {j.ytState === "posted" && (
                    <span className="absolute right-2 top-2 rounded-full bg-[#ff0033] px-2 py-0.5 text-[10.5px] font-medium text-white">Posted</span>
                  )}
                  {working && (
                    <span className="absolute inset-x-3 bottom-3" role="status">
                      <span className="block font-mono text-[11px] text-ink">{j.stage === "queued" ? "Queued" : `${j.percent}%`}</span>
                      <span className="mt-1.5 block h-1 overflow-hidden rounded-full bg-ink/15">
                        <span className="block h-full rounded-full bg-teal transition-[width]" style={{ width: `${j.stage === "queued" ? 3 : Math.max(4, j.percent)}%` }} />
                      </span>
                    </span>
                  )}
                  {j.stage === "ready" && (
                    <span className="absolute bottom-3 right-3 flex h-9 w-9 items-center justify-center rounded-full bg-bg/70 text-ink backdrop-blur">
                      <IconPlay size={15} />
                    </span>
                  )}
                  {j.stage === "failed" && <span className="absolute inset-x-3 bottom-3 text-[11.5px] font-medium text-danger">Didn&rsquo;t finish</span>}
                </div>
                <p className="mt-2 line-clamp-2 text-[13.5px] font-semibold leading-snug tracking-[-0.01em]">{j.title}</p>
                <p className="mt-0.5 truncate text-[12px] text-ink-faint">{working ? STAGE[j.stage] : ago(j.createdAt)}</p>
              </button>
            </li>
          );
        })}
      </ul>

      <CloudList hereIds={(jobs ?? []).map((j) => j.id)} />

      {open && (
        <Viewer
          job={open}
          onClose={() => setViewing(null)}
          onAct={(what) => act(open, what)}
          onPost={() => setPosting(open)}
        />
      )}
      {posting && <PostSheet job={posting} onClose={() => setPosting(null)} />}
    </main>
  );
}

/** One video, full screen, with everything you can do with it */
function Viewer({ job, onClose, onAct, onPost }: { job: VideoJob; onClose: () => void; onAct: (w: "play" | "share" | "delete") => void; onPost: () => void }) {
  const working = job.stage === "preparing" || job.stage === "queued" || job.stage === "framing" || job.stage === "rendering";
  const ready = job.stage === "ready";
  // Plays right here; another app is only offered if this phone's web view can't play the file
  const [src, setSrc] = useState<string | null>(null);
  const [inline, setInline] = useState(false);
  useEffect(() => {
    if (!ready || !job.path) return;
    const path = job.path;
    import("@capacitor/core").then(({ Capacitor }) => setSrc(Capacitor.convertFileSrc(path.startsWith("/") ? `file://${path}` : path))).catch(() => setSrc(null));
  }, [ready, job.path]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const pill = "flex h-12 min-w-12 items-center justify-center gap-2 rounded-full px-4 text-[13px] font-medium transition-colors active:bg-raised disabled:opacity-40";
  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-bg animate-[fade_.2s_ease]" role="dialog" aria-modal="true" aria-label={job.title}>
      <div className="mx-auto flex w-full max-w-[460px] flex-1 flex-col px-4 pb-[max(16px,env(safe-area-inset-bottom))] pt-[max(12px,env(safe-area-inset-top))]">
        <div className="flex items-center justify-between">
          <span className={`rounded-full px-2.5 py-1 text-[11.5px] font-medium ${job.kind === "ai" ? "bg-plum-tint text-plum" : "bg-teal-tint text-teal"}`}>
            {job.kind === "ai" ? "AI video" : "Clip"} · {ago(job.createdAt)}
          </span>
          <button type="button" onClick={onClose} aria-label="Close" className="flex h-10 w-10 items-center justify-center rounded-full bg-surface text-[20px] leading-none">×</button>
        </div>

        {inline && src ? (
          <div className="relative mx-auto mt-4 flex min-h-0 w-full flex-1 items-center justify-center">
            <video
              src={src}
              controls
              autoPlay
              playsInline
              poster={job.thumb ?? undefined}
              onError={() => {
                setInline(false);
                onAct("play");
              }}
              className="aspect-[9/16] h-full max-h-full max-w-full rounded-[22px] border border-edge bg-black"
            />
          </div>
        ) : (
        <button
          type="button"
          disabled={!ready}
          onClick={() => (src ? setInline(true) : onAct("play"))}
          aria-label={ready ? "Play" : undefined}
          className="relative mx-auto mt-4 flex min-h-0 w-full flex-1 items-center justify-center"
        >
          <span className="relative aspect-[9/16] h-full max-h-full max-w-full overflow-hidden rounded-[22px] border border-edge bg-raised">
            {job.thumb && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={job.thumb} alt="" className="h-full w-full object-cover" />
            )}
            {ready && (
              <span className="absolute left-1/2 top-1/2 flex h-16 w-16 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-bg/70 text-ink backdrop-blur">
                <IconPlay size={24} />
              </span>
            )}
            {working && (
              <span className="absolute inset-x-5 bottom-5 text-left" role="status">
                <span className="block text-[13px] font-medium">{STAGE[job.stage]}{job.stage !== "queued" ? `… ${job.percent}%` : ""}</span>
                <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-ink/15">
                  <span className="block h-full rounded-full bg-teal transition-[width]" style={{ width: `${job.stage === "queued" ? 3 : Math.max(4, job.percent)}%` }} />
                </span>
              </span>
            )}
          </span>
        </button>
        )}

        <p className="mt-4 line-clamp-2 text-[17px] font-semibold leading-snug tracking-[-0.02em]">{job.title}</p>
        {job.projectTitle && <p className="mt-0.5 truncate text-[12.5px] text-ink-faint">From {job.projectTitle}</p>}
        {job.note && <p className="mt-2 text-[12.5px] text-ink-soft">{job.note}</p>}
        {job.stage === "failed" && <p className="mt-2 text-[12.5px] font-medium text-danger">{job.error || STAGE.failed}</p>}
        {job.ytState === "uploading" && <p className="mt-2 text-[12.5px] text-teal" role="status">Posting to YouTube… {job.ytPercent ?? 0}%</p>}
        {job.ytState === "posted" && <p className="mt-2 text-[12.5px] text-ink-soft">On YouTube as private until Google approves the app. Make it public in YouTube Studio.</p>}
        {job.ytState === "failed" && <p className="mt-2 text-[12.5px] font-medium text-danger">{job.ytError || "Couldn't post to YouTube."}</p>}

        {job.projectId && job.kind === "clip" && !working && (
          <Link href={`/project/${job.projectId}/?clip=${job.shortIndex}`} className="btn btn-ghost mt-4 w-full">
            Edit captions and make again
          </Link>
        )}
        <div className="mt-3 flex items-center justify-between gap-2">
          <div className="flex rounded-full border border-edge bg-surface">
            <button type="button" className={pill} disabled={!ready} onClick={() => onAct("share")} aria-label="Share">
              <IconUpload size={18} />
            </button>
            {job.projectId && (
              <Link href={`/project/${job.projectId}/`} className={pill} aria-label="Open the Short's script">
                <IconScript size={18} />
              </Link>
            )}
            {!working && (
              <button type="button" className={`${pill} text-ink-faint`} onClick={() => { onAct("delete"); onClose(); }} aria-label="Delete">
                Delete
              </button>
            )}
          </div>
          {job.ytState === "posted" && job.ytId ? (
            <a href={`https://youtube.com/shorts/${job.ytId}`} target="_blank" rel="noreferrer" className={`${pill} border border-edge bg-surface`}>
              Watch on YouTube
            </a>
          ) : (
            <button type="button" disabled={!ready || job.ytState === "uploading"} onClick={onPost} className={`${pill} bg-[#ff0033] text-white`}>
              <IconPlay size={14} /> Post to YouTube
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/** Title, description and visibility for a YouTube post, prefilled from the Short */
function PostSheet({ job, onClose }: { job: VideoJob; onClose: () => void }) {
  const [state, setState] = useState<"loading" | "ready" | "sending" | "connect" | "error">("loading");
  const [error, setError] = useState("");
  const [token, setToken] = useState("");
  const [channel, setChannel] = useState("");
  const [title, setTitle] = useState(job.title);
  const [description, setDescription] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [privacy, setPrivacy] = useState<"public" | "unlisted" | "private">("public");

  useEffect(() => {
    (async () => {
      const res = await fetch("/api/youtube/token/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectId: job.projectId, shortIndex: job.shortIndex }),
      });
      const body = await res.json().catch(() => ({}));
      if (res.status === 409 || res.status === 503) return setState("connect");
      if (!res.ok) {
        setError(body.error ?? "Couldn't reach YouTube.");
        return setState("error");
      }
      setToken(body.accessToken);
      setChannel(body.channel ?? "");
      setTitle(body.title || job.title);
      setDescription(body.description ?? "");
      setTags(body.tags ?? []);
      setState("ready");
    })();
  }, [job]);

  async function post() {
    setState("sending");
    try {
      const { Clips } = await import("@/lib/native/clips");
      await Clips.postYouTube({ id: job.id, accessToken: token, title: title.trim() || job.title, description, tags, privacy, synthetic: job.kind === "ai" });
      onClose();
    } catch (e) {
      setError((e as Error).message);
      setState("error");
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end bg-black/65" role="dialog" aria-modal="true" aria-label="Post to YouTube" onClick={onClose}>
      <div className="glass w-full rounded-b-none p-5 pb-8" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-[17px] font-semibold">Post to YouTube</h2>
        {state === "loading" && <p className="mt-3 text-[13px] text-ink-soft">Getting your channel ready…</p>}
        {state === "connect" && (
          <div className="mt-3">
            <p className="text-[13px] text-ink-soft">Connect your YouTube channel once, then post any video with one tap.</p>
            <Link href="/profile/" className="btn btn-teal btn-sm mt-3">Connect YouTube</Link>
          </div>
        )}
        {state === "error" && <p className="mt-3 text-[13px] font-semibold text-danger">{error}</p>}
        {(state === "ready" || state === "sending") && (
          <div className="mt-3 space-y-3">
            {channel && <p className="text-[12px] text-ink-soft">To <span className="font-semibold text-ink">{channel}</span></p>}
            <label className="block text-[12px] font-semibold">
              Title
              <input className="mt-1 w-full rounded-xl border border-edge bg-raised px-3 py-2 text-[14px] font-normal" maxLength={100} value={title} onChange={(e) => setTitle(e.target.value)} />
            </label>
            <label className="block text-[12px] font-semibold">
              Description
              <textarea className="mt-1 h-24 w-full rounded-xl border border-edge bg-raised px-3 py-2 text-[13px] font-normal" value={description} onChange={(e) => setDescription(e.target.value)} />
            </label>
            <div className="flex gap-1.5" role="radiogroup" aria-label="Who can watch">
              {(["public", "unlisted", "private"] as const).map((p) => (
                <button key={p} type="button" role="radio" aria-checked={privacy === p} onClick={() => setPrivacy(p)}
                  className={`rounded-full px-3 py-1.5 text-[12px] font-semibold capitalize ${privacy === p ? "bg-ink text-bg" : "bg-ink/5 text-ink-soft"}`}>
                  {p}
                </button>
              ))}
            </div>
            {job.kind === "ai" && <p className="text-[11.5px] text-ink-faint">Marked as AI-made, as YouTube requires.</p>}
            <button type="button" className="btn btn-teal w-full" disabled={state === "sending"} onClick={post}>
              {state === "sending" ? "Starting…" : "Post"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
