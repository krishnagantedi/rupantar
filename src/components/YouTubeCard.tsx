"use client";

import { useEffect, useState } from "react";
import { isApp } from "@/lib/native";

const RESULT: Record<string, string> = {
  ok: "YouTube connected.",
  denied: "YouTube wasn't connected: access wasn't allowed.",
  "no-channel": "That Google account has no YouTube channel. Create one on YouTube first.",
  error: "YouTube couldn't be connected. Try again.",
};

/** Connect or disconnect the YouTube channel that videos are posted to */
export function YouTubeCard() {
  const [status, setStatus] = useState<{ available: boolean; connected: boolean; channel?: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  async function load() {
    const res = await fetch("/api/youtube/", { cache: "no-store" });
    if (res.ok) setStatus(await res.json());
  }

  useEffect(() => {
    const r = new URLSearchParams(window.location.search).get("youtube");
    fetch("/api/youtube/", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((s) => {
        if (s) setStatus(s);
        if (r) setNote(RESULT[r] ?? RESULT.error);
      });
  }, []);

  async function connect() {
    setBusy(true);
    setNote(null);
    const res = await fetch("/api/youtube/link/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ app: isApp() }) });
    const body = await res.json().catch(() => ({}));
    if (!res.ok || !body.url) {
      setNote(body.error ?? RESULT.error);
      setBusy(false);
      return;
    }
    if (isApp()) {
      // Google doesn't allow its sign-in inside apps' web views, so this opens in Chrome and comes back
      const { Browser } = await import("@capacitor/browser");
      await Browser.open({ url: body.url });
      setBusy(false);
    } else window.location.href = body.url;
  }

  async function disconnect() {
    setBusy(true);
    await fetch("/api/youtube/", { method: "DELETE" });
    await load();
    setBusy(false);
    setNote("YouTube disconnected.");
  }

  if (status && !status.available) return null;
  return (
    <section className="glass mt-4 p-5">
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#ff0033] text-white" aria-hidden>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z" /></svg>
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[14px] font-semibold">YouTube</p>
          <p className="truncate text-[12px] text-ink-faint">
            {!status ? "Checking…" : status.connected ? `Posting to ${status.channel || "your channel"}` : "Post Shorts straight from Videos"}
          </p>
        </div>
        {status && (status.connected ? (
          <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={disconnect}>Disconnect</button>
        ) : (
          <button type="button" className="btn btn-teal btn-sm" disabled={busy} onClick={connect}>{busy ? "Opening…" : "Connect"}</button>
        ))}
      </div>
      {note && <p role="status" className="mt-3 text-[12.5px] font-semibold text-ink-soft">{note}</p>}
    </section>
  );
}
