"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { IconMore, IconUpload } from "@/components/icons";

/** Shares text through the phone's share sheet. Falls back to copying where sharing isn't available. */
export async function shareText(text: string, title?: string): Promise<"shared" | "copied" | "cancelled"> {
  if (typeof navigator !== "undefined" && navigator.share) {
    try {
      await navigator.share({ text, title });
      return "shared";
    } catch (e) {
      if ((e as Error).name === "AbortError") return "cancelled";
    }
  }
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    /* clipboard can be blocked in embedded views */
  }
  return "copied";
}

/** The ⋯ button on a video's screen: share everything and delete the video */
export function ProjectMenu({ projectId, title, shareAll }: { projectId: string; title: string; shareAll?: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function close() {
    setOpen(false);
    setConfirm(false);
    setError(null);
  }

  async function remove() {
    setBusy(true);
    setError(null);
    const res = await fetch(`/api/projects/${projectId}/`, { method: "DELETE" });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      setError(body.error ?? "Couldn't delete this video. Try again.");
      setBusy(false);
      return;
    }
    router.replace("/projects/");
    router.refresh();
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} aria-label="More options" aria-haspopup="dialog" className="-mr-1 flex h-10 w-10 items-center justify-center rounded-full text-ink-soft hover:bg-raised">
        <IconMore size={20} />
      </button>
      {open && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-ink/30" onClick={close}>
          <div role="dialog" aria-modal="true" aria-label={confirm ? "Delete this video?" : "Video options"} onClick={(e) => e.stopPropagation()}
            className="mb-4 w-[calc(100%-1.5rem)] max-w-[420px] rounded-[28px] bg-surface border border-edge p-4 shadow-2xl">
            {!confirm ? (
              <div className="flex flex-col gap-2">
                {shareAll && (
                  <button type="button" className="btn border border-edge bg-raised text-ink" onClick={async () => { await shareText(shareAll, title); close(); }}>
                    <IconUpload size={18} /> Share everything
                  </button>
                )}
                <button type="button" className="btn border border-edge bg-raised text-danger" onClick={() => setConfirm(true)}>
                  Delete video
                </button>
                <button type="button" className="btn text-ink-soft" onClick={close}>Cancel</button>
              </div>
            ) : (
              <div>
                <h2 className="px-1 text-[17px] font-bold">Delete this video?</h2>
                <p className="mt-1 px-1 text-[13px] text-ink-soft">
                  Its transcript and everything written from it go too. This can&rsquo;t be undone, and it doesn&rsquo;t give back the video on your plan.
                </p>
                {error && <p role="alert" className="mt-2 px-1 text-[13px] font-semibold text-danger">{error}</p>}
                <div className="mt-4 flex gap-2">
                  <button type="button" className="btn flex-1 border border-edge bg-raised text-ink" onClick={close} disabled={busy}>Keep it</button>
                  <button type="button" className="btn btn-coral flex-1" onClick={remove} disabled={busy}>{busy ? "Deleting…" : "Delete"}</button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
