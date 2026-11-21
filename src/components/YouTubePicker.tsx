"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

type Video = { id: string; title: string; thumb: string; durationSec: number; publishedAt: string };

function length(sec: number) {
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60);
  return h ? `${h} h ${m} min` : `${m} min`;
}

/** Pick one of your own YouTube videos; its captions become the transcript */
export function YouTubePicker({ onUploadInstead }: { onUploadInstead: () => void }) {
  const router = useRouter();
  const [state, setState] = useState<{ kind: "loading" } | { kind: "connect"; reconnect?: boolean } | { kind: "list"; channel: string; videos: Video[] } | { kind: "error"; message: string }>({ kind: "loading" });
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<{ message: string; noCaptions?: boolean } | null>(null);

  useEffect(() => {
    fetch("/api/youtube/videos/", { cache: "no-store" })
      .then(async (r) => ({ ok: r.ok, body: await r.json().catch(() => ({})) }))
      .then(({ ok, body }) => {
        if (body.reconnect) setState({ kind: "connect", reconnect: true });
        else if (!body.connected) setState({ kind: "connect" });
        else if (!ok) setState({ kind: "error", message: body.error ?? "Couldn't load your videos." });
        else setState({ kind: "list", channel: body.channel ?? "", videos: body.videos ?? [] });
      })
      .catch(() => setState({ kind: "error", message: "Couldn't load your videos. Check your connection." }));
  }, []);

  const [link, setLink] = useState("");

  async function pick(v: Pick<Video, "id"> & { link?: string }) {
    setBusy(v.id);
    setError(null);
    const res = await fetch("/api/youtube/import/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(v.link ? { link: v.link } : { videoId: v.id }) });
    const body = await res.json().catch(() => ({}));
    if (res.ok && body.projectId) {
      router.push(`/project/${body.projectId}/`);
      return;
    }
    setBusy(null);
    setError({ message: body.error ?? "Couldn't use that video. Try again.", noCaptions: body.noCaptions });
  }

  if (state.kind === "loading") return <div className="glass mt-5 p-5 text-[13px] text-ink-soft">Loading your channel…</div>;
  if (state.kind === "connect")
    return (
      <div className="glass mt-5 p-5">
        <p className="text-[14px] font-semibold">{state.reconnect ? "Reconnect your YouTube channel" : "Connect your YouTube channel"}</p>
        <p className="mt-1 text-[13px] text-ink-soft">
          {state.reconnect ? "Rupantar needs permission to read your videos' captions. Reconnect once from Profile." : "Pick from your own uploaded videos, with no link to paste. Connect once from Profile."}
        </p>
        <Link href="/profile/" className="btn btn-teal btn-sm mt-4">{state.reconnect ? "Reconnect YouTube" : "Connect YouTube"}</Link>
      </div>
    );
  if (state.kind === "error")
    return (
      <div className="glass mt-5 p-5">
        <p className="text-[13px] font-semibold text-danger">{state.message}</p>
        <button type="button" onClick={onUploadInstead} className="btn btn-ghost btn-sm mt-4">Upload a file instead</button>
      </div>
    );
  return (
    <div className="mt-5">
      <p className="px-1 text-[12.5px] text-ink-soft">
        From <span className="font-semibold text-ink">{state.channel || "your channel"}</span>. Rupantar reads the video&rsquo;s captions, so there&rsquo;s nothing to upload. Clips need the video file, so use Upload file for those.
      </p>
      {/* Not a <form>: this sits inside the page's upload form, and forms can't nest */}
      <div className="mt-3 flex gap-2">
        <input
          type="url"
          inputMode="url"
          aria-label="Link to one of your YouTube videos"
          placeholder="Or paste a link to your video"
          value={link}
          onChange={(e) => setLink(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              if (link.trim() && !busy) pick({ id: "link", link: link.trim() });
            }
          }}
          className="min-w-0 flex-1 rounded-full border border-edge bg-raised px-4 py-2.5 text-[13px]"
        />
        <button type="button" disabled={!!busy || !link.trim()} onClick={() => pick({ id: "link", link: link.trim() })} className="btn btn-teal btn-sm">
          {busy === "link" ? "Reading…" : "Use"}
        </button>
      </div>
      {error && (
        <div role="alert" className="glass mt-3 p-4">
          <p className="text-[13px] font-semibold text-danger">{error.message}</p>
          {error.noCaptions && <button type="button" onClick={onUploadInstead} className="btn btn-ghost btn-sm mt-3">Upload the file instead</button>}
        </div>
      )}
      {state.videos.length === 0 ? (
        <div className="glass mt-3 p-5 text-[13px] text-ink-soft">No videos longer than 2 minutes on this channel yet.</div>
      ) : (
        <ul className="mt-3 space-y-2.5">
          {state.videos.map((v) => (
            <li key={v.id}>
              <button type="button" disabled={!!busy} onClick={() => pick(v)} className="glass flex w-full items-center gap-3 p-2.5 text-left disabled:opacity-60">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={v.thumb} alt="" className="h-[62px] w-[110px] shrink-0 rounded-xl object-cover" />
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 text-[13.5px] font-semibold">{v.title}</span>
                  <span className="mt-0.5 block text-[12px] text-ink-faint">
                    {busy === v.id ? "Reading captions…" : `${length(v.durationSec)} · ${new Date(v.publishedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}`}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
