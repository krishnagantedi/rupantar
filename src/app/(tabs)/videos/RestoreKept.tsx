"use client";

import { useEffect, useState } from "react";

type Kept = { videoId: string; kind: string; projectId: string; projectTitle: string; shortIndex: number; title: string; madeAt: string };

/**
 * AI videos made on this account that aren't on this phone (after a reinstall, or on a new phone). Their plan and
 * voice are kept, so making them again costs nothing.
 */
export function RestoreKept({ hereVideoIds }: { hereVideoIds: string[] }) {
  const [kept, setKept] = useState<Kept[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    let on = true;
    fetch("/api/render/kept/", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { videos: [] }))
      .then((d: { videos?: Kept[] }) => on && setKept(d.videos ?? []))
      .catch(() => on && setKept([]));
    return () => {
      on = false;
    };
  }, []);

  const missing = (kept ?? []).filter((k) => !hereVideoIds.includes(k.videoId));
  if (!missing.length && !note) return null;

  async function restore(list: Kept[]) {
    setBusy(true);
    setNote(null);
    const { Clips } = await import("@/lib/native/clips");
    let started = 0;
    for (const k of list) {
      try {
        await Clips.makeAiFromServer({ projectId: k.projectId, projectTitle: k.projectTitle, shortIndex: k.shortIndex, title: k.title, baseUrl: window.location.origin, replay: k.videoId });
        started++;
      } catch {
        /* one that can't start doesn't stop the rest */
      }
    }
    setBusy(false);
    setNote(started ? `Making ${started} video${started === 1 ? "" : "s"} again. They appear above as each finishes.` : "Couldn't start them. Try again.");
  }

  return (
    <section className="mt-6 rounded-[20px] border border-edge bg-surface p-4" aria-labelledby="restore">
      <h2 id="restore" className="h-card">Bring back your AI videos</h2>
      <p className="mt-1 text-[12.5px] text-ink-soft">
        {missing.length} AI video{missing.length === 1 ? "" : "s"} you made aren&apos;t on this phone. Their script and voice are saved, so making them again is free. It takes a minute or two each.
      </p>
      {missing.length > 0 && (
        <>
          <ul className="mt-3 max-h-56 space-y-1.5 overflow-y-auto">
            {missing.map((k) => (
              <li key={k.videoId} className="flex items-center justify-between gap-3 text-[13px]">
                <span className="line-clamp-1">{k.title}</span>
                <button type="button" className="btn btn-ghost btn-sm shrink-0" disabled={busy} onClick={() => restore([k])}>
                  Restore
                </button>
              </li>
            ))}
          </ul>
          <button type="button" className="btn btn-teal mt-3 w-full" disabled={busy} onClick={() => restore(missing)}>
            {busy ? "Starting…" : `Restore all ${missing.length} (free)`}
          </button>
        </>
      )}
      {note && <p role="status" className="mt-2 text-[12.5px] text-ink-soft">{note}</p>}
    </section>
  );
}
