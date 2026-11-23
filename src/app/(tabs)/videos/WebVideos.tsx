"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { IconDownload, IconPlay } from "@/components/icons";
import { deleteVideo, listVideos, type WebVideo } from "@/lib/web/library";
import { saveFile } from "@/lib/web/media";

const when = (ms: number) => new Date(ms).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const len = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.round((ms % 60000) / 1000)).padStart(2, "0")}`;

/** Videos made on the website, kept in this browser */
export function WebVideos() {
  const [videos, setVideos] = useState<WebVideo[] | null>(null);
  const [open, setOpen] = useState<WebVideo | null>(null);
  const [filter, setFilter] = useState<"all" | "clip" | "ai">("all");

  useEffect(() => {
    const load = () => listVideos().then(setVideos);
    load();
    window.addEventListener("rupantar-videos", load);
    return () => window.removeEventListener("rupantar-videos", load);
  }, []);
  const url = useObjectUrl(open?.blob ?? null);
  const shown = (videos ?? []).filter((v) => filter === "all" || v.kind === filter);

  return (
    <main>
      <header className="flex flex-wrap items-end justify-between gap-3 pt-2">
        <div>
          <h1 className="h-large">Videos</h1>
          <p className="mt-1 text-[13px] text-ink-soft">Clips and AI videos you made in this browser. They stay on this computer.</p>
        </div>
        <div className="flex gap-1 rounded-full border border-edge bg-surface p-1" role="group" aria-label="Show">
          {([["all", "All"], ["clip", "Clips"], ["ai", "AI videos"]] as const).map(([id, label]) => (
            <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)} className={`rounded-full px-4 py-1.5 text-[13px] font-medium ${filter === id ? "bg-ink text-bg" : "text-ink-soft"}`}>
              {label}
            </button>
          ))}
        </div>
      </header>

      {videos !== null && shown.length === 0 && (
        <section className="mt-6 rounded-[22px] border border-dashed border-edge-strong p-8 text-center">
          <p className="text-[15px] font-semibold">No videos yet</p>
          <p className="mt-1 text-[13px] text-ink-soft">Open a project&rsquo;s Shorts and choose Make clip. Videos made in the Android app are listed in the app.</p>
          <Link href="/projects/" className="btn btn-teal btn-sm mt-4 inline-flex">Go to Projects</Link>
        </section>
      )}

      <ul className="mt-6 grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 lg:grid-cols-5 lg:gap-x-5">
        {shown.map((v) => (
          <li key={v.id}>
            <button type="button" onClick={() => setOpen(v)} className="group block w-full text-left">
              <div className="relative aspect-[9/16] overflow-hidden rounded-[18px] border border-edge bg-raised transition-transform group-hover:border-edge-strong">
                {v.thumb && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={v.thumb} alt="" className="h-full w-full object-cover" />
                )}
                <span className={`absolute left-2 top-2 rounded-full px-2 py-0.5 text-[10.5px] font-medium text-on-accent ${v.kind === "ai" ? "bg-plum" : "bg-teal"}`}>{v.kind === "ai" ? "AI video" : "Clip"}</span>
                <span className="absolute bottom-2 right-2 rounded-full bg-bg/75 px-2 py-0.5 font-mono text-[10.5px]">{len(v.durationMs)}</span>
              </div>
              <p className="mt-2 line-clamp-2 text-[13.5px] font-semibold leading-snug">{v.title}</p>
              <p className="mt-0.5 truncate text-[12px] text-ink-faint">{v.projectTitle} · {when(v.createdAt)}</p>
            </button>
          </li>
        ))}
      </ul>

      {open && url && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-bg/90 p-4 backdrop-blur" role="dialog" aria-modal="true" aria-label={open.title} onClick={() => setOpen(null)}>
          <div className="flex max-h-full w-full max-w-[860px] flex-col gap-5 md:flex-row md:items-center" onClick={(e) => e.stopPropagation()}>
            <video src={url} controls autoPlay playsInline className="mx-auto aspect-[9/16] max-h-[78vh] rounded-[18px] bg-black" />
            <div className="flex-1">
              <p className="text-[18px] font-semibold leading-snug">{open.title}</p>
              <p className="mt-1 text-[13px] text-ink-faint">{open.projectTitle} · {when(open.createdAt)} · {len(open.durationMs)}</p>
              <div className="mt-5 flex flex-wrap gap-2">
                <button type="button" className="btn btn-teal btn-sm" onClick={() => saveFile(open.blob, `${open.title.slice(0, 60)}.mp4`)}><IconDownload size={16} /> Download</button>
                {open.projectId && <Link href={`/project/${open.projectId}/`} className="btn btn-ghost btn-sm"><IconPlay size={14} /> Open project</Link>}
                <button type="button" className="btn btn-ghost btn-sm text-ink-faint" onClick={() => { deleteVideo(open.id); setOpen(null); }}>Delete</button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setOpen(null)}>Close</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

function useObjectUrl(blob: Blob | null) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!blob) return;
    const u = URL.createObjectURL(blob);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- a URL for the chosen video
    setUrl(u);
    return () => {
      URL.revokeObjectURL(u);
      setUrl(null);
    };
  }, [blob]);
  return url;
}
