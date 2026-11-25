"use client";

import { useCallback, useEffect, useState } from "react";
import { Sheet } from "@/components/Sheet";

type Post = { id: string; title: string; thumb: string; privacy: string; publishAt: string | null; publishedAt: string; uploadStatus: string };

const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
/** For a datetime-local field, in the phone's own time */
const local = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

function state(p: Post): { label: string; tone: "live" | "soon" | "stuck" | "private" } {
  if (p.uploadStatus && p.uploadStatus !== "processed" && p.uploadStatus !== "uploaded") return { label: `Upload ${p.uploadStatus}`, tone: "stuck" };
  if (p.privacy === "public") return { label: "Public", tone: "live" };
  if (p.privacy === "unlisted") return { label: "Unlisted", tone: "private" };
  if (p.publishAt && Date.parse(p.publishAt) > Date.now()) return { label: `Goes live ${when(p.publishAt)}`, tone: "soon" };
  if (p.publishAt) return { label: `Didn't go live (was set for ${when(p.publishAt)})`, tone: "stuck" };
  return { label: "Private", tone: "private" };
}

async function fetchPosts(): Promise<{ posts: Post[]; connected: boolean; error: string | null }> {
  try {
    const r = await fetch("/api/youtube/posts/", { cache: "no-store" });
    const d = (await r.json()) as { connected?: boolean; posts?: Post[]; error?: string };
    if (!r.ok) throw new Error(d.error || "Couldn't load your posts.");
    return { posts: d.posts ?? [], connected: d.connected !== false, error: null };
  } catch (e) {
    return { posts: [], connected: true, error: (e as Error).message };
  }
}

/** The Shorts on the connected YouTube channel: see what's scheduled, move or cancel it, or delete a post */
export function YouTubePosts({ onClose }: { onClose: () => void }) {
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [connected, setConnected] = useState(true);
  const [editing, setEditing] = useState<string | null>(null);
  const [time, setTime] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  const [minTime] = useState(() => local(new Date(Date.now() + 15 * 60_000)));

  const load = useCallback(async () => {
    const got = await fetchPosts();
    setError(got.error);
    setConnected(got.connected);
    setPosts(got.posts);
  }, []);
  useEffect(() => {
    let on = true;
    fetchPosts().then((got) => {
      if (!on) return;
      setError(got.error);
      setConnected(got.connected);
      setPosts(got.posts);
    });
    return () => {
      on = false;
    };
  }, []);

  async function act(id: string, how: "move" | "cancel" | "delete") {
    setBusy(id);
    setNote(null);
    try {
      const r =
        how === "delete"
          ? await fetch(`/api/youtube/posts/?id=${encodeURIComponent(id)}`, { method: "DELETE" })
          : await fetch("/api/youtube/posts/", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, publishAt: how === "move" ? new Date(time).toISOString() : null }) });
      const d = (await r.json().catch(() => ({}))) as { error?: string };
      if (!r.ok) throw new Error(d.error || "That didn't work. Try again.");
      setNote(how === "delete" ? "Deleted from YouTube." : how === "move" ? "New time saved." : "Schedule cancelled. It stays private on YouTube.");
      setEditing(null);
      await load();
    } catch (e) {
      setNote((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  const stuck = (posts ?? []).some((p) => state(p).tone === "stuck" || (p.privacy === "private" && !p.publishAt));

  return (
    <Sheet title="On YouTube" sub="Your channel's Shorts: what's scheduled, live or private." onClose={onClose}>
      {stuck && (
        <p className="mb-4 rounded-[16px] border border-edge bg-surface p-3 text-[12.5px] text-ink-soft">
          YouTube keeps videos uploaded by apps it hasn&apos;t reviewed yet <b className="text-ink">private</b>, and a scheduled time can&apos;t make them public. Rupantar is waiting for that review. Until then, post from the YouTube app to go public.
        </p>
      )}
      {note && <p role="status" className="mb-3 rounded-[14px] bg-raised px-3.5 py-2.5 text-[12.5px] text-ink-soft">{note}</p>}
      {posts === null && <p className="text-[13px] text-ink-faint">Loading…</p>}
      {!connected && <p className="text-[13px] text-ink-soft">Connect your YouTube channel in Profile first.</p>}
      {error && <p className="text-[13px] text-danger">{error}</p>}
      {posts && connected && !posts.length && !error && <p className="text-[13px] text-ink-soft">No Shorts on your channel yet.</p>}
      <ul className="space-y-3">
        {(posts ?? []).map((p) => {
          const s = state(p);
          const scheduled = s.tone === "soon";
          return (
            <li key={p.id} className="rounded-[18px] border border-edge bg-surface p-3">
              <div className="flex gap-3">
                {p.thumb ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.thumb} alt="" className="h-[72px] w-[54px] shrink-0 rounded-[10px] object-cover" />
                ) : (
                  <div className="h-[72px] w-[54px] shrink-0 rounded-[10px] bg-raised" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-2 text-[13.5px] font-semibold leading-snug">{p.title}</p>
                  <p className={`mt-1 text-[12px] ${s.tone === "live" ? "text-teal" : s.tone === "stuck" ? "text-danger" : "text-ink-soft"}`}>{s.label}</p>
                </div>
              </div>
              {editing === p.id ? (
                <div className="mt-3">
                  <label className="text-[12px] text-ink-faint" htmlFor={`t-${p.id}`}>New time</label>
                  <input id={`t-${p.id}`} type="datetime-local" value={time} min={minTime} onChange={(e) => setTime(e.target.value)} className="mt-1 w-full rounded-[12px] border border-edge bg-raised px-3 py-2 text-[14px]" />
                  <div className="mt-2 flex gap-2">
                    <button type="button" className="btn btn-teal btn-sm flex-1" disabled={!time || busy === p.id} onClick={() => act(p.id, "move")}>{busy === p.id ? "Saving…" : "Save time"}</button>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditing(null)}>Back</button>
                  </div>
                </div>
              ) : (
                <div className="mt-3 flex flex-wrap gap-2">
                  <a href={`https://studio.youtube.com/video/${p.id}/edit`} target="_blank" rel="noreferrer" className="btn btn-ghost btn-sm">Open in Studio</a>
                  {p.privacy === "private" && (
                    <button type="button" className="btn btn-ghost btn-sm" disabled={!!busy} onClick={() => { setEditing(p.id); setTime(local(p.publishAt && Date.parse(p.publishAt) > Date.now() ? new Date(p.publishAt) : new Date(Date.now() + 60 * 60_000))); }}>
                      {scheduled ? "Change time" : "Schedule"}
                    </button>
                  )}
                  {scheduled && <button type="button" className="btn btn-ghost btn-sm" disabled={!!busy} onClick={() => act(p.id, "cancel")}>Cancel schedule</button>}
                  <button type="button" className="btn btn-ghost btn-sm text-danger" disabled={!!busy} onClick={() => { if (window.confirm(`Delete "${p.title}" from YouTube? This can't be undone.`)) void act(p.id, "delete"); }}>Delete</button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </Sheet>
  );
}
