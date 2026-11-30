"use client";

import { useState } from "react";

export type CopiedStyle = {
  summary: string;
  palette: string;
  type: string;
  look: "explainer" | "motion";
  mood: string;
  feel: string[];
  note: string;
  music: boolean;
  sfx: boolean;
  captionPlace: "smart" | "bottom";
};

/** Paste a public YouTube Short you like: its editing style is copied into this video's settings */
export function CopyStyle({ onCopy }: { onCopy: (s: CopiedStyle) => void }) {
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  async function study() {
    setBusy(true);
    setNote(null);
    try {
      const res = await fetch("/api/reference-style/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url }) });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || "Couldn't study that video. Try again.");
      onCopy(d as CopiedStyle);
      setNote({ ok: true, text: `Copied: ${(d as CopiedStyle).summary || "its style"}. Change anything below.` });
    } catch (e) {
      setNote({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  if (!open)
    return (
      <button type="button" onClick={() => setOpen(true)} className="mb-6 w-full rounded-[16px] border border-dashed border-edge px-3.5 py-3 text-left">
        <span className="block text-[14px] font-semibold">Copy a Short&apos;s style</span>
        <span className="mt-0.5 block text-[12px] text-ink-faint">Paste a YouTube Short you like; its colours, fonts, pace and feel are matched</span>
      </button>
    );
  return (
    <div className="mb-6 rounded-[16px] border border-edge bg-surface p-3.5">
      <p className="text-[14px] font-semibold">Copy a Short&apos;s style</p>
      <p className="mt-0.5 text-[12px] text-ink-faint">A public YouTube Short. Only its style is copied, never its words or pictures. Takes about a minute.</p>
      <div className="mt-2.5 flex gap-2">
        <input
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          inputMode="url"
          placeholder="youtube.com/shorts/…"
          aria-label="YouTube Short link"
          className="min-w-0 flex-1 rounded-[12px] border border-edge bg-bg px-3 py-2 text-[13.5px] placeholder:text-ink-faint focus:border-teal focus:outline-none"
        />
        <button type="button" className="btn btn-teal btn-sm shrink-0" disabled={busy || url.trim().length < 10} onClick={study}>
          {busy ? "Watching…" : "Copy"}
        </button>
      </div>
      {note && (
        <p role={note.ok ? "status" : "alert"} className={`mt-2 text-[12.5px] ${note.ok ? "text-ink-soft" : "text-danger"}`}>
          {note.text}
        </p>
      )}
    </div>
  );
}
