"use client";

import Link from "next/link";
import { useEffect, useState, useSyncExternalStore } from "react";
import { IconPlay, IconUpload } from "@/components/icons";
import { isApp } from "@/lib/native";
import type { VideoJob } from "@/lib/native/clips";

const noop = () => () => {};

const STAGE: Record<VideoJob["stage"], string> = {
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
      if (what === "delete") await Clips.deleteJob({ id: job.id });
    } catch (e) {
      setNote((e as Error).message);
    }
  }

  if (!app) {
    return (
      <main>
        <h1 className="h-screen-title pt-1">Videos</h1>
        <section className="glass mt-4 p-5 text-[13px] text-ink-soft">
          Clips and AI videos are made on your phone in the Rupantar Android app. They&rsquo;ll be listed here, with their progress.
        </section>
      </main>
    );
  }

  const shown = (jobs ?? []).filter((j) => filter === "all" || j.kind === filter);
  const active = (jobs ?? []).filter((j) => j.stage !== "ready" && j.stage !== "failed").length;

  return (
    <main>
      <header className="flex items-end justify-between pt-1">
        <h1 className="h-screen-title">Videos</h1>
        {active > 0 && <span className="mb-1 text-[12px] font-semibold text-teal">{active} in progress</span>}
      </header>

      <div className="glass mt-4 flex gap-1 p-1 !rounded-full" role="group" aria-label="Show">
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
            className={`flex-1 rounded-full py-2 text-[13px] font-semibold ${filter === id ? "bg-teal text-on-accent" : "text-ink-soft"}`}
          >
            {label}
          </button>
        ))}
      </div>

      {note && (
        <p role="alert" className="mt-3 rounded-[14px] bg-coral-tint px-4 py-2.5 text-[13px] font-semibold text-danger">
          {note}
        </p>
      )}

      {jobs !== null && shown.length === 0 && (
        <section className="glass mt-4 p-5 text-center">
          <p className="text-[14px] font-semibold">No videos yet</p>
          <p className="mt-1 text-[13px] text-ink-soft">Open a video&rsquo;s Shorts and tap Make clip or AI video.</p>
          <Link href="/projects/" className="btn btn-teal btn-sm mt-4 inline-flex">Go to Projects</Link>
        </section>
      )}

      <ul className="mt-4 space-y-3">
        {shown.map((j) => {
          const working = j.stage === "queued" || j.stage === "framing" || j.stage === "rendering";
          return (
            <li key={j.id} className="glass flex gap-3 p-3">
              <button
                type="button"
                disabled={j.stage !== "ready"}
                onClick={() => act(j, "play")}
                aria-label={`Play ${j.title}`}
                className="relative h-[124px] w-[70px] shrink-0 overflow-hidden rounded-[14px] bg-ink/90"
              >
                {j.thumb && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={j.thumb} alt="" className="h-full w-full object-cover" />
                )}
                {j.stage === "ready" && (
                  <span className="absolute inset-0 flex items-center justify-center">
                    <span className="flex h-9 w-9 items-center justify-center rounded-full bg-raised text-ink"><IconPlay size={16} /></span>
                  </span>
                )}
              </button>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className={`rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${j.kind === "ai" ? "bg-plum-tint text-plum" : "bg-teal-tint text-teal-deep"}`}>
                    {j.kind === "ai" ? "AI video" : "Clip"}
                  </span>
                  <span className="text-[11px] text-ink-faint">{ago(j.createdAt)}</span>
                </div>
                <p className="mt-1 line-clamp-2 text-[14px] font-semibold leading-snug">{j.title}</p>
                {j.projectTitle && <p className="mt-0.5 truncate text-[11.5px] text-ink-faint">{j.projectTitle}</p>}

                {working && (
                  <div className="mt-2" role="status">
                    <p className="text-[12px] font-semibold text-teal">
                      {STAGE[j.stage]}
                      {j.stage !== "queued" ? `… ${j.percent}%` : ""}
                    </p>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-ink/10">
                      <div className="h-full rounded-full bg-teal transition-[width]" style={{ width: `${j.stage === "queued" ? 3 : Math.max(4, j.percent)}%` }} />
                    </div>
                  </div>
                )}
                {j.stage === "failed" && <p className="mt-2 text-[12px] font-semibold text-danger">{j.error || STAGE.failed}</p>}
                {j.ytState === "uploading" && (
                  <p className="mt-2 text-[12px] font-semibold text-teal" role="status">Posting to YouTube… {j.ytPercent ?? 0}%</p>
                )}
                {j.ytState === "posted" && (
                  <p className="mt-2 text-[12px] font-semibold text-teal-deep">Posted to YouTube. New apps post as private until Google approves them; make it public in YouTube Studio.</p>
                )}
                {j.ytState === "failed" && <p className="mt-2 text-[12px] font-semibold text-danger">{j.ytError || "Couldn't post to YouTube."}</p>}

                <div className="mt-2 flex flex-wrap gap-2">
                  {j.stage === "ready" && (
                    <button type="button" className="btn btn-teal btn-sm" onClick={() => act(j, "share")}>
                      <IconUpload size={15} /> Share
                    </button>
                  )}
                  {j.stage === "ready" && j.ytState !== "uploading" && j.ytState !== "posted" && (
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPosting(j)}>
                      Post to YouTube
                    </button>
                  )}
                  {j.ytState === "posted" && j.ytId && (
                    <a href={`https://youtube.com/shorts/${j.ytId}`} target="_blank" rel="noreferrer" className="btn btn-ghost btn-sm">
                      On YouTube
                    </a>
                  )}
                  {j.projectId && (
                    <Link href={`/project/${j.projectId}/`} className="btn btn-ghost btn-sm">Open Short</Link>
                  )}
                  {!working && (
                    <button type="button" className="btn btn-sm text-ink-faint" onClick={() => act(j, "delete")}>Delete</button>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      {posting && <PostSheet job={posting} onClose={() => setPosting(null)} />}
    </main>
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
