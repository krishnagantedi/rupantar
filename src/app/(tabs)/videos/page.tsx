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
        {active > 0 && <span className="mb-1 text-[12px] font-bold text-teal">{active} in progress</span>}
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
            className={`flex-1 rounded-full py-2 text-[13px] font-bold ${filter === id ? "bg-teal text-white" : "text-ink-soft"}`}
          >
            {label}
          </button>
        ))}
      </div>

      {note && (
        <p role="alert" className="mt-3 rounded-[14px] bg-coral-tint px-4 py-2.5 text-[13px] font-semibold text-[#b5503b]">
          {note}
        </p>
      )}

      {jobs !== null && shown.length === 0 && (
        <section className="glass mt-4 p-5 text-center">
          <p className="text-[14px] font-bold">No videos yet</p>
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
                    <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-ink"><IconPlay size={16} /></span>
                  </span>
                )}
              </button>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className={`rounded-full px-2 py-0.5 text-[10.5px] font-bold ${j.kind === "ai" ? "bg-plum-tint text-plum" : "bg-teal-tint text-teal-deep"}`}>
                    {j.kind === "ai" ? "AI video" : "Clip"}
                  </span>
                  <span className="text-[11px] text-ink-faint">{ago(j.createdAt)}</span>
                </div>
                <p className="mt-1 line-clamp-2 text-[14px] font-bold leading-snug">{j.title}</p>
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
                {j.stage === "failed" && <p className="mt-2 text-[12px] font-semibold text-[#b4462f]">{j.error || STAGE.failed}</p>}

                <div className="mt-2 flex flex-wrap gap-2">
                  {j.stage === "ready" && (
                    <button type="button" className="btn btn-teal btn-sm" onClick={() => act(j, "share")}>
                      <IconUpload size={15} /> Share
                    </button>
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
    </main>
  );
}
