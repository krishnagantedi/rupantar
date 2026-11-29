"use client";

import { useEffect, useRef, useState } from "react";
import type { VideoJob } from "@/lib/native/clips";

type Line = { say: string; startMs: number; endMs: number; engine: "hyperframes" | "rupantar" };
type Preview = { lines: Line[]; hfLines: number[]; durationMs: number; html: string; qa: { label: string; ok: boolean; detail: string }[] };

/** Shows a composition at one moment, drawn by the page itself (the same scenes the phone will draw) */
function Frame({ html, at, label }: { html: string; at: number; label: string }) {
  const ref = useRef<HTMLIFrameElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.1);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const w = box.current?.clientWidth ?? 108;
    setScale(w / 1080);
  }, []);
  const seek = () => {
    const win = ref.current?.contentWindow as (Window & { __timelines?: { main?: { seek: (t: number, s?: boolean) => void } }; gsap?: unknown }) | null;
    if (!win?.__timelines?.main || !win.document) return false;
    // The same as the phone: show the parts that cover this moment, then move the timeline there
    win.document.querySelectorAll<HTMLElement>("[data-start]").forEach((e) => {
      if (e.id === "root" || e.tagName === "AUDIO") return;
      const s = parseFloat(e.getAttribute("data-start") ?? "0") || 0, d = parseFloat(e.getAttribute("data-duration") ?? "0") || 0;
      e.style.visibility = at >= s && at < s + d ? "visible" : "hidden";
    });
    win.document.querySelectorAll("audio,video").forEach((m) => ((m as HTMLMediaElement).muted = true));
    win.__timelines.main.seek(at, false);
    return true;
  };
  const onLoad = () => {
    let tries = 0;
    const t = setInterval(() => {
      if (seek() || ++tries > 40) {
        clearInterval(t);
        // Fonts can arrive a moment later: draw once more when they have
        ref.current?.contentWindow?.document.fonts?.ready.then(() => seek()).catch(() => undefined);
        setReady(true);
      }
    }, 250);
  };
  return (
    <figure className="min-w-0 flex-1">
      <div ref={box} className="relative aspect-[9/16] w-full overflow-hidden rounded-[12px] border border-edge bg-raised">
        <iframe
          ref={ref}
          title={label}
          srcDoc={html}
          onLoad={onLoad}
          className="pointer-events-none absolute left-0 top-0 origin-top-left border-0"
          style={{ width: 1080, height: 1920, transform: `scale(${scale})` }}
        />
        {!ready && <span className="absolute inset-0 flex items-center justify-center text-[11px] text-ink-faint">Drawing…</span>}
      </div>
      <figcaption className="mt-1 text-center text-[11px] text-ink-faint">{label}</figcaption>
    </figure>
  );
}

/** The brief's process step: the plan, 3 style frames and the QA sheet, then the full video is drawn on OK */
export function StyleFrames({ job, onDone }: { job: VideoJob; onDone: () => void }) {
  const [p, setP] = useState<Preview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let on = true;
    fetch(`/api/hyperframes/preview/?videoId=${encodeURIComponent(job.videoId ?? "")}`, { cache: "no-store" })
      .then(async (r) => {
        const d = await r.json();
        if (!on) return;
        if (!r.ok) setError(d.error || "Couldn't load the style frames.");
        else setP(d as Preview);
      })
      .catch(() => on && setError("Couldn't load the style frames. Check your connection."));
    return () => {
      on = false;
    };
  }, [job.videoId]);

  // Three moments: the opening, the middle and the closing HyperFrames lines, after their entrances
  const frames = p
    ? (() => {
        const hf = p.hfLines.length ? p.hfLines : p.lines.map((_, i) => i);
        const pick = [...new Set([hf[0], hf[Math.floor(hf.length / 2)], hf[hf.length - 1]])];
        return pick.map((i) => {
          const l = p.lines[i];
          return { i, at: (l.startMs + Math.min(1600, (l.endMs - l.startMs) * 0.7)) / 1000 };
        });
      })()
    : [];

  async function draw() {
    setBusy(true);
    setError(null);
    try {
      const { Clips } = await import("@/lib/native/clips");
      await Clips.approveJob({ id: job.id });
      onDone();
    } catch (e) {
      setError((e as Error).message || "Couldn't start drawing.");
      setBusy(false);
    }
  }

  return (
    <section className="mt-4 rounded-[20px] border border-edge bg-surface p-4" aria-labelledby="sf">
      <h2 id="sf" className="h-card">Check before drawing</h2>
      <p className="mt-0.5 text-[12.5px] text-ink-soft">Nothing is drawn until you OK it. The scenes are already designed, so changing your mind costs nothing more.</p>
      {error && <p role="alert" className="mt-3 text-[12.5px] font-medium text-danger">{error}</p>}
      {!p && !error && <p className="mt-3 text-[12.5px] text-ink-faint">Loading the plan…</p>}
      {p && (
        <>
          <h3 className="mt-4 text-[13px] font-semibold">Style frames</h3>
          <div className="mt-2 flex gap-2">
            {frames.map((f) => (
              <Frame key={f.i} html={p.html} at={f.at} label={`Line ${f.i + 1}`} />
            ))}
          </div>

          <h3 className="mt-4 text-[13px] font-semibold">Plan</h3>
          <ol className="mt-1.5 space-y-1.5">
            {p.lines.map((l, i) => (
              <li key={i} className="flex gap-2 text-[12.5px]">
                <span className="w-5 flex-none text-right tabular-nums text-ink-faint">{i + 1}</span>
                <span className="min-w-0 flex-1">{l.say}</span>
                <span className="flex-none text-[11px] text-ink-faint">{l.engine === "hyperframes" ? "HyperFrames" : "Rupantar"}</span>
              </li>
            ))}
          </ol>

          <h3 className="mt-4 text-[13px] font-semibold">QA sheet</h3>
          <ul className="mt-1.5 space-y-1.5">
            {p.qa.map((q, i) => (
              <li key={i} className="flex gap-2 text-[12.5px]">
                <span aria-hidden className={`flex-none font-semibold ${q.ok ? "text-teal" : "text-danger"}`}>{q.ok ? "✓" : "!"}</span>
                <span className="min-w-0 flex-1"><span className="font-medium">{q.label}:</span> {q.detail}</span>
              </li>
            ))}
          </ul>

          <button type="button" className="btn btn-teal mt-4 w-full" disabled={busy} onClick={draw}>{busy ? "Starting…" : "Draw the full video"}</button>
        </>
      )}
    </section>
  );
}
