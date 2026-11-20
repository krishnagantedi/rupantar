"use client";

import { useEffect, useState } from "react";

// Shown in turn while the AI works, so it's clear nothing is stuck. One voice: dry, self-aware, never mean.
const LINES = [
  "Teaching the AI what a hook is. Again.",
  "Convincing the narrator to stop sounding like a train announcement.",
  "Picking fonts. Rejecting Comic Sans on your behalf.",
  "Your Short is in makeup. It insists on good lighting.",
  "Counting to 30 seconds very carefully.",
  "Asking the charts to sit up straight.",
  "Removing the bits where everyone says “basically”.",
  "Rehearsing the punchline. Twice. For timing.",
  "Arguing with the AI about which word gets the colour.",
  "Making it look like you hired a designer.",
  "Turning “umm” into insight. Mostly.",
  "Polishing pixels nobody will zoom into, but still.",
  "The voice actor wants a chai break. Denied.",
  "Laying out scenes like a wedding planner with a deadline.",
  "Almost there. The AI said that last time too, but this time it means it.",
];

/** Live waiting state: moving bar, elapsed time and a rotating line, so it never looks frozen */
export function WaitCard({ label, percent }: { label: string; percent: number }) {
  // The card stays mounted through every step of one wait, so this is when the wait began
  const [startedAt] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());
  const [line, setLine] = useState(() => Math.floor(Math.random() * LINES.length));

  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 1000);
    const rotate = setInterval(() => setLine((i) => (i + 1) % LINES.length), 3500);
    return () => {
      clearInterval(tick);
      clearInterval(rotate);
    };
  }, []);

  const secs = Math.max(0, Math.floor((now - startedAt) / 1000));
  const elapsed = secs < 60 ? `${secs}s` : `${Math.floor(secs / 60)}m ${String(secs % 60).padStart(2, "0")}s`;
  const slow = secs > 120;

  return (
    <div role="status" aria-live="polite">
      <div className="flex items-baseline justify-between gap-3">
        <p className="text-[13px] font-semibold">
          {label}… {percent > 0 ? `${Math.round(percent)}%` : ""}
        </p>
        <span className="shrink-0 font-mono text-[11.5px] tabular-nums text-ink-faint">{elapsed}</span>
      </div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-ink/10">
        {percent > 0 ? (
          <div className="h-full rounded-full bg-teal transition-[width] duration-500" style={{ width: `${Math.max(4, percent)}%` }} />
        ) : (
          <div className="wait-slide h-full w-1/3 rounded-full bg-teal" />
        )}
      </div>
      <p key={line} className="wait-line mt-2.5 text-[12.5px] italic text-ink-soft">{LINES[line]}</p>
      <p className="mt-1.5 text-[11.5px] text-ink-faint">
        {slow ? "Taking longer than usual: the AI services are busy. It's still working, so keep the app open." : "Usually under a minute. Keep the app open."}
      </p>
    </div>
  );
}
