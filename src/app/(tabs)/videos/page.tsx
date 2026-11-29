"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { IconPlay, IconScript, IconUpload } from "@/components/icons";
import { isApp } from "@/lib/native";
import { useBackClose } from "@/lib/useBackClose";
import { canEdit, canRetryClip, plainError, type VideoJob } from "@/lib/native/clips";
import { WebVideos } from "./WebVideos";
import { CloudList } from "./CloudList";
import { YouTubePosts } from "./YouTubePosts";
import { RestoreKept } from "./RestoreKept";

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

/** "Tue 24 Nov, 6:00 pm" */
function when(iso: string) {
  return new Date(iso).toLocaleString("en-IN", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
}

/** A date for an <input type="datetime-local">, in the phone's time zone */
function localInput(d: Date) {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** Tomorrow at 6 pm, a good default slot for Shorts */
function nextSlot() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(18, 0, 0, 0);
  return localInput(d);
}

/** YouTube needs a little lead time for a scheduled post */
const tooSoon = (d: Date) => d.getTime() < Date.now() + 15 * 60_000;

const scheduled = (j: VideoJob) => j.ytState === "posted" && !!j.ytPublishAt && Date.parse(j.ytPublishAt) > Date.now();
const canPost = (j: VideoJob) => j.stage === "ready" && !!j.path && j.ytState !== "posted" && j.ytState !== "uploading";

/** Every clip and AI video made on this phone, with live progress */
export default function VideosPage() {
  const app = useSyncExternalStore(noop, isApp, () => false);
  const router = useRouter();
  const [jobs, setJobs] = useState<VideoJob[] | null>(null);
  const [filter, setFilter] = useState<"all" | "clip" | "ai">("all");
  const [note, setNote] = useState<string | null>(null);
  const [posting, setPosting] = useState<VideoJob | null>(null);
  const [viewing, setViewing] = useState<string | null>(null);
  // Picking several videos to schedule on YouTube
  const [showPosts, setShowPosts] = useState(false);
  const [picking, setPicking] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [planning, setPlanning] = useState(false);
  useBackClose(() => {
    setPicking(false);
    setPicked([]);
  }, picking);

  useEffect(() => {
    if (!isApp()) return;
    let handle: { remove: () => void } | undefined;
    (async () => {
      const { Clips } = await import("@/lib/native/clips");
      setJobs((await Clips.listJobs()).jobs);
      handle = await Clips.addListener("jobs", ({ jobs }) => setJobs(jobs));
      // "?open=<id>": a video just started elsewhere opens here with its progress
      const id = new URLSearchParams(window.location.search).get("open");
      if (id) setViewing(id);
    })();
    return () => handle?.remove();
  }, []);

  async function act(job: VideoJob, what: "play" | "share" | "delete" | "retry") {
    const { Clips, retryAi, retryClip } = await import("@/lib/native/clips");
    try {
      if (what === "retry") {
        // Made again with the same settings as before; nothing to choose
        const next = job.kind === "ai" ? await retryAi(job) : await retryClip(job);
        if (!next) {
          router.push(`/project/${job.projectId}/?clip=${job.shortIndex}`);
          return;
        }
        setFilter("all");
        setJobs((await Clips.listJobs()).jobs);
        // The new one opens right away, so its progress is in front of you
        setViewing(next.id);
        setNote("Making it again with the same settings. It keeps going if you lock the phone or switch apps.");
        return;
      }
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
        <div className="mb-1 flex items-center gap-3">
          {active > 0 && <span className="font-mono text-[12px] text-teal">{active} rendering</span>}
          {!picking && (
            <button type="button" onClick={() => setShowPosts(true)} className="rounded-full border border-edge bg-surface px-3 py-1.5 text-[12.5px] font-semibold">
              On YouTube
            </button>
          )}
          {(jobs ?? []).some(canPost) && (
            <button
              type="button"
              onClick={() => {
                setPicking(!picking);
                setPicked([]);
              }}
              className={`rounded-full px-3 py-1.5 text-[12.5px] font-semibold ${picking ? "bg-ink text-bg" : "border border-edge bg-surface"}`}
            >
              {picking ? "Cancel" : "Schedule posts"}
            </button>
          )}
        </div>
      </header>
      {picking && <p className="mt-2 text-[13px] text-ink-soft">Tap the videos to post, in the order they should go out.</p>}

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
          const order = picked.indexOf(j.id);
          const pickable = picking && canPost(j);
          return (
            <li key={j.id} className={`rise ${picking && !pickable ? "opacity-35" : ""}`} style={{ animationDelay: `${Math.min(i, 8) * 40}ms` }}>
              <button
                type="button"
                disabled={picking && !pickable}
                onClick={() => (picking ? setPicked(order >= 0 ? picked.filter((x) => x !== j.id) : [...picked, j.id]) : setViewing(j.id))}
                className="group block w-full text-left"
                aria-label={picking ? `${order >= 0 ? "Remove" : "Add"} ${j.title}` : `Open ${j.title}`}
                aria-pressed={picking ? order >= 0 : undefined}
              >
                <div className={`relative aspect-[9/16] overflow-hidden rounded-[18px] border bg-raised transition-transform group-active:scale-[0.97] ${order >= 0 ? "border-teal ring-2 ring-teal" : "border-edge"}`}>
                  {order >= 0 && (
                    <span className="absolute bottom-3 left-3 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-teal font-mono text-[13px] font-semibold text-on-accent">{order + 1}</span>
                  )}
                  {j.thumb && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={j.thumb} alt="" className={`h-full w-full object-cover ${working ? "opacity-40" : ""}`} />
                  )}
                  <span className={`absolute left-2 top-2 rounded-full px-2 py-0.5 text-[10.5px] font-medium ${j.kind === "ai" ? "bg-plum text-on-accent" : "bg-teal text-on-accent"}`}>
                    {j.kind === "ai" ? "AI video" : "Clip"}
                  </span>
                  {j.ytState === "posted" && (
                    <span className={`absolute right-2 top-2 rounded-full px-2 py-0.5 text-[10.5px] font-medium ${scheduled(j) ? "bg-ink text-bg" : "bg-[#ff0033] text-white"}`}>
                      {scheduled(j) ? "Scheduled" : "Posted"}
                    </span>
                  )}
                  {j.ytState === "uploading" && (
                    <span className="absolute right-2 top-2 rounded-full bg-bg/80 px-2 py-0.5 text-[10.5px] font-medium">Posting {j.ytPercent ?? 0}%</span>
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
                <p className="mt-0.5 truncate text-[12px] text-ink-faint">
                  {working ? STAGE[j.stage] : scheduled(j) && j.ytPublishAt ? `Goes live ${when(j.ytPublishAt)}` : ago(j.createdAt)}
                </p>
              </button>
            </li>
          );
        })}
      </ul>

      {jobs && <RestoreKept hereVideoIds={jobs.map((j) => j.videoId ?? "").filter(Boolean)} />}
      <CloudList hereIds={(jobs ?? []).map((j) => j.id)} />
      {showPosts && <YouTubePosts onClose={() => setShowPosts(false)} />}

      {open && (
        <Viewer
          job={open}
          onClose={() => setViewing(null)}
          onAct={(what) => act(open, what)}
          onPost={() => setPosting(open)}
        />
      )}
      {posting && <PostSheet job={posting} onClose={() => setPosting(null)} />}

      {picking && picked.length > 0 && !planning && (
        <div className="fixed inset-x-0 bottom-0 z-40 mx-auto max-w-[460px] px-4 pb-[max(14px,env(safe-area-inset-bottom))] lg:left-[240px] lg:max-w-[720px]">
          <button type="button" className="btn btn-teal w-full shadow-lg" onClick={() => setPlanning(true)}>
            Schedule {picked.length} on YouTube
          </button>
        </div>
      )}
      {planning && (
        <ScheduleSheet
          jobs={picked.map((id) => (jobs ?? []).find((j) => j.id === id)).filter((j): j is VideoJob => !!j)}
          onClose={() => setPlanning(false)}
          onDone={(problem) => {
            setPlanning(false);
            setPicking(false);
            setPicked([]);
            setNote(problem);
          }}
        />
      )}
    </main>
  );
}

/** One video, full screen, with everything you can do with it */
function Viewer({ job, onClose, onAct, onPost }: { job: VideoJob; onClose: () => void; onAct: (w: "play" | "share" | "delete" | "retry") => void; onPost: () => void }) {
  useBackClose(onClose);
  const working = job.stage === "preparing" || job.stage === "queued" || job.stage === "framing" || job.stage === "rendering";
  const [cancelNote, setCancelNote] = useState("");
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
    <div className="fixed inset-0 z-50 flex flex-col overflow-y-auto overscroll-contain bg-bg animate-[fade_.2s_ease]" role="dialog" aria-modal="true" aria-label={job.title}>
      <div className="mx-auto flex w-full max-w-[460px] flex-none flex-col px-4 pb-[max(16px,env(safe-area-inset-bottom))] pt-[max(12px,env(safe-area-inset-top))]">
        <div className="flex items-center justify-between">
          <span className={`rounded-full px-2.5 py-1 text-[11.5px] font-medium ${job.kind === "ai" ? "bg-plum-tint text-plum" : "bg-teal-tint text-teal"}`}>
            {job.kind === "ai" ? "AI video" : "Clip"} · {ago(job.createdAt)}
          </span>
          <button type="button" onClick={onClose} aria-label="Close" className="flex h-10 w-10 items-center justify-center rounded-full bg-surface text-[20px] leading-none">×</button>
        </div>

        {inline && src ? (
          <div className="relative mx-auto mt-4 flex h-[58dvh] w-full flex-none items-center justify-center">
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
          className="relative mx-auto mt-4 flex h-[58dvh] w-full flex-none items-center justify-center"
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
        {job.stage === "failed" && (
          <>
            <p className="mt-2 text-[12.5px] font-medium text-danger">{plainError(job.error) || STAGE.failed}</p>
            {job.kind === "ai" || canRetryClip(job) ? (
              <button type="button" className="btn btn-teal mt-3 w-full" onClick={() => onAct("retry")}>
                Try again
              </button>
            ) : (
              job.projectId && (
                <Link href={`/project/${job.projectId}/?clip=${job.shortIndex}`} className="btn btn-teal mt-3 w-full">
                  Try again
                </Link>
              )
            )}
          </>
        )}
        {job.kind === "ai" && job.stage === "ready" && job.videoId && !job.title.endsWith("(premium)") && <PremiumBox job={job} onMade={onClose} />}
        {canEdit(job) && <ChangeBox job={job} onMade={onClose} />}
        {job.ytState === "uploading" && <p className="mt-2 text-[12.5px] text-teal" role="status">Posting to YouTube… {job.ytPercent ?? 0}%</p>}
        {job.ytState === "posted" && scheduled(job) && job.ytPublishAt && (
          <p className="mt-2 text-[12.5px] text-ink-soft">
            Uploaded and scheduled for <span className="font-semibold text-ink">{when(job.ytPublishAt)}</span>. Until YouTube finishes reviewing Rupantar, it keeps app uploads private and won&apos;t make them public at that time. See it in On YouTube.
          </p>
        )}
        {job.ytState === "posted" && !scheduled(job) && <p className="mt-2 text-[12.5px] text-ink-soft">On YouTube as private: YouTube keeps app uploads private until it finishes reviewing Rupantar.</p>}
        {job.ytState === "failed" && <p className="mt-2 text-[12.5px] font-medium text-danger">{job.ytError || "Couldn't post to YouTube."}</p>}

        {working && (
          <div className="mt-3">
            <button
              type="button"
              className="btn btn-ghost btn-sm w-full"
              onClick={async () => {
                const { Clips } = await import("@/lib/native/clips");
                try {
                  await Clips.cancelJob({ id: job.id });
                  onClose();
                } catch {
                  setCancelNote("Update the app to cancel a video while it's being made.");
                }
              }}
            >
              Cancel {job.kind === "ai" ? "this AI video" : "this clip"}
            </button>
            {cancelNote && <p className="mt-1.5 text-center text-[12px] text-ink-soft">{cancelNote}</p>}
          </div>
        )}
        {job.projectId && job.kind === "clip" && !working && job.stage !== "failed" && (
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
        {ready && job.ytState !== "posted" && <YouTubeAppButton job={job} />}
      </div>
    </div>
  );
}

/**
 * Opens the video in the YouTube app, with its title, description and hashtags copied, so it can be posted or
 * scheduled there. (Until YouTube finishes reviewing Rupantar, its own uploads stay private.)
 */
function YouTubeAppButton({ job }: { job: VideoJob }) {
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <div className="mt-3">
      <button
        type="button"
        disabled={busy || !job.path}
        className="btn btn-ghost w-full"
        onClick={async () => {
          setBusy(true);
          setNote(null);
          let title = job.title;
          let text = job.title;
          try {
            const r = await fetch("/api/youtube/token/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ projectId: job.projectId, shortIndex: job.shortIndex, madeAt: job.createdAt }) });
            const d = (await r.json().catch(() => ({}))) as { title?: string; description?: string };
            if (d.title) title = d.title;
            text = [title, "", d.description ?? ""].join("\n").trim();
          } catch {
            /* the video's own title is enough */
          }
          let copied = false;
          try {
            await navigator.clipboard.writeText(text);
            copied = true;
          } catch {
            /* some phones block the clipboard; the text is still sent with the video */
          }
          try {
            const { Clips } = await import("@/lib/native/clips");
            await Clips.share({ path: job.path!, text, subject: title, app: "com.google.android.youtube" });
            setNote(copied ? "Title, description and hashtags are copied: paste them in the YouTube app, then tap Schedule or Upload." : "In the YouTube app, add the title and description, then tap Schedule or Upload.");
          } catch (e) {
            setNote((e as Error).message || "Couldn't open the YouTube app.");
          } finally {
            setBusy(false);
          }
        }}
      >
        Post or schedule with the YouTube app
      </button>
      <p className="mt-1.5 text-center text-[12px] text-ink-faint">{note ?? "Goes public at the time you pick. Works now, while YouTube reviews Rupantar."}</p>
    </div>
  );
}

/** Title, description and visibility for a YouTube post, prefilled from the Short */
function PostSheet({ job, onClose }: { job: VideoJob; onClose: () => void }) {
  useBackClose(onClose);
  const [state, setState] = useState<"loading" | "ready" | "sending" | "connect" | "error">("loading");
  const [error, setError] = useState("");
  const [token, setToken] = useState("");
  const [channel, setChannel] = useState("");
  const [title, setTitle] = useState(job.title);
  const [description, setDescription] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [privacy, setPrivacy] = useState<"public" | "unlisted" | "private">("public");
  const [later, setLater] = useState(false);
  const [at, setAt] = useState(nextSlot);

  useEffect(() => {
    (async () => {
      const res = await fetch("/api/youtube/token/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectId: job.projectId, shortIndex: job.shortIndex, madeAt: job.createdAt }),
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
    const time = later ? new Date(at) : null;
    if (time && (Number.isNaN(time.getTime()) || tooSoon(time))) {
      setError("Pick a time at least 15 minutes from now.");
      return;
    }
    setError("");
    setState("sending");
    try {
      const { Clips } = await import("@/lib/native/clips");
      await Clips.postYouTube({
        id: job.id,
        accessToken: token,
        title: title.trim() || job.title,
        description,
        tags,
        privacy,
        synthetic: job.kind === "ai",
        ...(time ? { publishAt: time.toISOString() } : {}),
      });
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
            <div className="flex gap-1.5" role="radiogroup" aria-label="When">
              {([[false, "Post now"], [true, "Schedule"]] as const).map(([v, label]) => (
                <button key={label} type="button" role="radio" aria-checked={later === v} onClick={() => setLater(v)}
                  className={`rounded-full px-3 py-1.5 text-[12px] font-semibold ${later === v ? "bg-ink text-bg" : "bg-ink/5 text-ink-soft"}`}>
                  {label}
                </button>
              ))}
            </div>
            {later ? (
              <label className="block text-[12px] font-semibold">
                Goes public on
                <input type="datetime-local" className="mt-1 w-full rounded-xl border border-edge bg-raised px-3 py-2 text-[14px] font-normal" value={at} onChange={(e) => setAt(e.target.value)} />
                <span className="mt-1 block text-[11.5px] font-normal text-ink-faint">It uploads now as private, and YouTube publishes it at this time, even if your phone is off.</span>
              </label>
            ) : (
              <div className="flex gap-1.5" role="radiogroup" aria-label="Who can watch">
                {(["public", "unlisted", "private"] as const).map((p) => (
                  <button key={p} type="button" role="radio" aria-checked={privacy === p} onClick={() => setPrivacy(p)}
                    className={`rounded-full px-3 py-1.5 text-[12px] font-semibold capitalize ${privacy === p ? "bg-ink text-bg" : "bg-ink/5 text-ink-soft"}`}>
                    {p}
                  </button>
                ))}
              </div>
            )}
            {error && <p className="text-[12.5px] font-semibold text-danger">{error}</p>}
            {job.kind === "ai" && <p className="text-[11.5px] text-ink-faint">Marked as AI-made, as YouTube requires.</p>}
            <button type="button" className="btn btn-teal w-full" disabled={state === "sending"} onClick={post}>
              {state === "sending" ? "Starting…" : later ? "Schedule" : "Post"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

const GAPS = [
  { hours: 6, label: "Every 6 hours" },
  { hours: 12, label: "Every 12 hours" },
  { hours: 24, label: "One a day" },
  { hours: 48, label: "Every 2 days" },
] as const;

/** Several videos onto YouTube at once, spaced out: each uploads now and YouTube publishes it at its slot */
function ScheduleSheet({ jobs, onClose, onDone }: { jobs: VideoJob[]; onClose: () => void; onDone: (problem: string | null) => void }) {
  useBackClose(onClose);
  const [first, setFirst] = useState(nextSlot);
  const [gap, setGap] = useState<number>(24);
  const [state, setState] = useState<"ready" | "sending" | "connect">("ready");
  const [error, setError] = useState("");
  const [done, setDone] = useState(0);

  const start = new Date(first);
  const slots = jobs.map((_, i) => new Date(start.getTime() + i * gap * 3600_000));

  async function schedule() {
    if (Number.isNaN(start.getTime()) || tooSoon(start)) {
      setError("Pick a first time at least 15 minutes from now.");
      return;
    }
    setError("");
    setState("sending");
    const { Clips } = await import("@/lib/native/clips");
    const failed: string[] = [];
    for (let i = 0; i < jobs.length; i++) {
      const job = jobs[i];
      try {
        // Each Short gets its own title, description and tags from its script
        const res = await fetch("/api/youtube/token/", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ projectId: job.projectId, shortIndex: job.shortIndex, madeAt: job.createdAt }),
        });
        const body = await res.json().catch(() => ({}));
        if (res.status === 409 || res.status === 503) return setState("connect");
        if (!res.ok) throw new Error(body.error ?? "Couldn't reach YouTube.");
        await Clips.postYouTube({
          id: job.id,
          accessToken: body.accessToken,
          title: body.title || job.title,
          description: body.description ?? "",
          tags: body.tags ?? [],
          privacy: "private",
          synthetic: job.kind === "ai",
          publishAt: slots[i].toISOString(),
        });
      } catch {
        failed.push(job.title);
      }
      setDone(i + 1);
    }
    onDone(failed.length ? `Couldn't schedule ${failed.length === 1 ? `"${failed[0]}"` : `${failed.length} videos`}. Open it and try again.` : null);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end bg-black/65" role="dialog" aria-modal="true" aria-label="Schedule on YouTube" onClick={state === "sending" ? undefined : onClose}>
      <div className="glass max-h-[90dvh] w-full overflow-y-auto rounded-b-none p-5 pb-8" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-[17px] font-semibold">Schedule {jobs.length} on YouTube</h2>
        {state === "connect" ? (
          <div className="mt-3">
            <p className="text-[13px] text-ink-soft">Connect your YouTube channel once, then schedule as many as you like.</p>
            <Link href="/profile/" className="btn btn-teal btn-sm mt-3">Connect YouTube</Link>
          </div>
        ) : (
          <div className="mt-3 space-y-3">
            <label className="block text-[12px] font-semibold">
              First one goes public on
              <input type="datetime-local" className="mt-1 w-full rounded-xl border border-edge bg-raised px-3 py-2 text-[14px] font-normal" value={first} onChange={(e) => setFirst(e.target.value)} />
            </label>
            <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Then">
              {GAPS.map((g) => (
                <button key={g.hours} type="button" role="radio" aria-checked={gap === g.hours} onClick={() => setGap(g.hours)}
                  className={`rounded-full px-3 py-1.5 text-[12px] font-semibold ${gap === g.hours ? "bg-ink text-bg" : "bg-ink/5 text-ink-soft"}`}>
                  {g.label}
                </button>
              ))}
            </div>
            <ol className="divide-y divide-edge rounded-[14px] border border-edge bg-surface">
              {jobs.map((j, i) => (
                <li key={j.id} className="flex items-baseline justify-between gap-3 px-3 py-2.5">
                  <span className="truncate text-[13px] font-medium">{j.title}</span>
                  <span className="shrink-0 font-mono text-[11.5px] text-ink-soft">{Number.isNaN(slots[i].getTime()) ? "–" : when(slots[i].toISOString())}</span>
                </li>
              ))}
            </ol>
            <p className="text-[11.5px] text-ink-faint">
              They upload now as private, one after another, using each Short&rsquo;s own title and hashtags. YouTube publishes each at its time, even if your phone is off. Keep the app open until the uploads finish.
            </p>
            {error && <p className="text-[12.5px] font-semibold text-danger">{error}</p>}
            <button type="button" className="btn btn-teal w-full" disabled={state === "sending"} onClick={schedule}>
              {state === "sending" ? `Starting ${done} of ${jobs.length}…` : `Schedule ${jobs.length}`}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

const IDEAS = ["Change the colour to gold", "Change 200 to 999", "Make the headline shorter", "Remove the logo"];

/** Change a finished video by typing: the plan is edited and a new version is made; the original stays */
function PremiumBox({ job, onMade }: { job: VideoJob; onMade: () => void }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);
  return (
    <div className="mt-4 rounded-[18px] border border-edge bg-surface p-3">
      <p className="text-[14px] font-semibold">Premium version</p>
      <p className="mt-0.5 text-[12px] text-ink-faint">AI designs a custom animated scene for every line, with the same voice. About ₹25. Drawing takes a few minutes; keep Rupantar open.</p>
      <button
        type="button"
        className="btn btn-teal btn-sm mt-2 w-full"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setMsg(null);
          try {
            const { makePremium } = await import("@/lib/native/clips");
            await makePremium(job);
            setMsg({ text: "Making the premium version; it shows up in Videos." });
            setTimeout(onMade, 1800);
          } catch (e) {
            setMsg({ text: (e as Error).message, bad: true });
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy ? "Starting…" : "Make premium version"}
      </button>
      {msg && <p className={`mt-2 text-[12.5px] ${msg.bad ? "text-danger" : "text-ink-soft"}`} role="status">{msg.text}</p>}
    </div>
  );
}

function ChangeBox({ job, onMade }: { job: VideoJob; onMade: () => void }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null);
  async function go(ask: string) {
    if (ask.trim().length < 3 || busy) return;
    setBusy(true);
    setMsg(null);
    try {
      const { editVideo } = await import("@/lib/native/clips");
      const r = await editVideo(job, ask.trim());
      setMsg({ text: r.job ? `${r.reply} Making the new version now; it shows up in Videos.` : r.reply });
      if (r.job) {
        setText("");
        setTimeout(onMade, 1800);
      }
    } catch (e) {
      setMsg({ text: (e as Error).message, bad: true });
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="mt-4 rounded-[18px] border border-edge bg-surface p-3">
      <label htmlFor="change-video" className="block text-[14px] font-semibold">Change something</label>
      <p className="mt-0.5 text-[12px] text-ink-faint">Say it in a sentence. Text, numbers, colours and graphics change; the voice stays. About ₹2.</p>
      <form
        className="mt-2 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          go(text);
        }}
      >
        <input
          id="change-video"
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={300}
          placeholder="Change the colour to gold"
          className="h-10 min-w-0 flex-1 rounded-[12px] border border-edge bg-raised px-3 text-[14px]"
        />
        <button type="submit" className="btn btn-teal btn-sm shrink-0" disabled={busy || text.trim().length < 3}>
          {busy ? "Changing…" : "Change"}
        </button>
      </form>
      {!text && !msg && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {IDEAS.map((x) => (
            <button key={x} type="button" className="rounded-full border border-edge px-2.5 py-1 text-[12px] text-ink-soft" onClick={() => setText(x)}>
              {x}
            </button>
          ))}
        </div>
      )}
      {msg && <p className={`mt-2 text-[12.5px] ${msg.bad ? "text-danger" : "text-ink-soft"}`} role="status">{msg.text}</p>}
    </div>
  );
}
