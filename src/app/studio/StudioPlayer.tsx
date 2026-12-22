"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { IconPlay } from "@/components/icons";
import { studioPage } from "@/lib/studio/page";

type Page = Window & { __timelines?: { main?: { seek(t: number): void } } };

/** A 1080x1920 page shown at the width of its box */
function useScale() {
  const box = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const o = new ResizeObserver(() => setScale(el.clientWidth / 1080));
    o.observe(el);
    return () => o.disconnect();
  }, []);
  return { box, scale };
}

/** Calls back once the engine in the frame has drawn its first picture */
function whenReady(frame: HTMLIFrameElement | null, then: () => void) {
  const t = setInterval(() => {
    if (!(frame?.contentWindow as Page | null)?.__timelines?.main) return;
    clearInterval(t);
    then();
  }, 120);
  return () => clearInterval(t);
}
const seek = (frame: HTMLIFrameElement | null, t: number) => (frame?.contentWindow as Page | null)?.__timelines?.main?.seek(t);

const FRAME: React.CSSProperties = { width: 1080, height: 1920, border: 0, transformOrigin: "0 0", pointerEvents: "none", position: "absolute", left: 0, top: 0 };

/** One still picture from the engine: the cover */
export function StudioStill({ html, at, label, className = "" }: { html: string; at: number; label: string; className?: string }) {
  const { box, scale } = useScale();
  const frame = useRef<HTMLIFrameElement>(null);
  useEffect(() => whenReady(frame.current, () => seek(frame.current, at)), [html, at]);
  return (
    <div ref={box} className={`relative aspect-[9/16] overflow-hidden bg-black ${className}`} role="img" aria-label={label}>
      <iframe key={html} ref={frame} srcDoc={html} title={label} tabIndex={-1} aria-hidden="true" style={{ ...FRAME, transform: `scale(${scale})` }} />
    </div>
  );
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** Plays a built Studio Short live: the engine draws the scenes on the voice track's clock, as the phone will film them */
export function StudioPlayer({ videoId }: { videoId: string }) {
  const { box, scale } = useScale();
  const frame = useRef<HTMLIFrameElement>(null);
  const audio = useRef<HTMLAudioElement>(null);
  const [made, setMade] = useState<{ html: string; src: string; seconds: number } | null>(null);
  const [problem, setProblem] = useState("");
  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [now, setNow] = useState(0);
  const [tries, setTries] = useState(0);

  useEffect(() => {
    let url = "", gone = false;
    void (async () => {
      try {
        const res = await fetch(`/api/render/?key=${encodeURIComponent(videoId)}`, { cache: "no-store" });
        const plan = (await res.json()) as { studio?: object; audio?: string; durationMs?: number; error?: string };
        if (!res.ok || !plan.studio || !plan.audio) throw new Error(plan.error || "The preview couldn't be loaded.");
        const raw = atob(plan.audio), bytes = new Uint8Array(raw.length);
        for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
        if (gone) return;
        url = URL.createObjectURL(new Blob([bytes], { type: "audio/wav" }));
        setMade({ html: studioPage(plan.studio), src: url, seconds: (plan.durationMs ?? 0) / 1000 });
      } catch (e) {
        if (!gone) setProblem(e instanceof SyntaxError || e instanceof TypeError ? "The preview couldn't be loaded. Check your connection." : (e as Error).message);
      }
    })();
    return () => {
      gone = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [videoId, tries]);

  // The first picture: far enough in for the opening scene to have landed
  useEffect(() => (made ? whenReady(frame.current, () => { seek(frame.current, 1.2); setReady(true); }) : undefined), [made]);

  useEffect(() => {
    if (!playing) return;
    let id = 0, shown = -1;
    const tick = () => {
      const t = audio.current?.currentTime ?? 0;
      seek(frame.current, t);
      if (Math.abs(t - shown) > 0.2) { shown = t; setNow(t); }
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [playing]);

  const toggle = useCallback(() => {
    const a = audio.current;
    if (!a || !ready) return;
    if (a.paused) void a.play().catch(() => setProblem("The sound couldn't be played on this phone."));
    else a.pause();
  }, [ready]);

  if (problem)
    return (
      <div className="glass p-5 text-center">
        <p className="text-[14px] font-medium">{problem}</p>
        <button type="button" className="btn btn-ghost btn-sm mt-3" onClick={() => { setProblem(""); setTries((n) => n + 1); }}>Load it again</button>
      </div>
    );
  const total = made?.seconds ?? 0;
  return (
    <div className="mx-auto w-full max-w-[300px]">
      <div ref={box} className="relative aspect-[9/16] overflow-hidden rounded-[22px] border border-edge bg-black">
        {made && <iframe ref={frame} srcDoc={made.html} title="Preview of your Short" tabIndex={-1} style={{ ...FRAME, transform: `scale(${scale})` }} />}
        <button type="button" onClick={toggle} aria-label={playing ? "Pause" : "Play"} className="absolute inset-0 flex items-center justify-center">
          {!playing && (
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-black/60 text-white">
              {ready ? <IconPlay size={26} /> : <span className="h-6 w-6 animate-spin rounded-full border-2 border-white/30 border-t-white" aria-hidden="true" />}
            </span>
          )}
        </button>
      </div>
      {made && (
        <>
          <audio ref={audio} src={made.src} preload="auto" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => { setPlaying(false); setNow(0); if (audio.current) audio.current.currentTime = 0; seek(frame.current, 1.2); }} />
          <div className="mt-3 flex items-center gap-3">
            <span className="w-9 font-mono text-[11.5px] text-ink-soft">{clock(now)}</span>
            <input
              type="range" min={0} max={total} step={0.05} value={Math.min(now, total)} aria-label="Move through the Short" className="h-8 flex-1 accent-[var(--teal)]" disabled={!ready}
              onChange={(e) => { const t = Number(e.target.value); setNow(t); if (audio.current) audio.current.currentTime = t; seek(frame.current, t); }}
            />
            <span className="w-9 text-right font-mono text-[11.5px] text-ink-faint">{clock(total)}</span>
          </div>
        </>
      )}
    </div>
  );
}
