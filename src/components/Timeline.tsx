"use client";

import { useRef } from "react";
import { type CapDoc, editedLength, keptOf, removeAt, splitAt } from "@/lib/captionDoc";

const clock = (ms: number) => {
  const s = Math.max(0, ms) / 1000;
  return `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, "0")}`;
};

/**
 * The clip on a track: kept parts in colour, removed parts hatched. Drag a part's edge to trim it,
 * tap to move the playhead, split at the playhead, delete the part under it.
 */
export function Timeline({ doc, t, onSeek, onChange, onUndo, canUndo }: {
  doc: CapDoc;
  t: number;
  onSeek: (ms: number) => void;
  onChange: (d: CapDoc) => void;
  onUndo: () => void;
  canUndo: boolean;
}) {
  const len = doc.endMs - doc.startMs;
  const keep = keptOf(doc);
  const bar = useRef<HTMLDivElement>(null);
  const drag = useRef<{ i: number; edge: 0 | 1 } | null>(null);
  const pct = (ms: number) => `${(ms / len) * 100}%`;
  const msAt = (clientX: number) => {
    const r = bar.current!.getBoundingClientRect();
    return Math.max(0, Math.min(len, ((clientX - r.left) / r.width) * len));
  };

  const onMove = (e: React.PointerEvent) => {
    if (!drag.current) return;
    const { i, edge } = drag.current;
    const ms = Math.round(msAt(e.clientX) / 50) * 50;
    const k = keep.map((p) => [...p] as [number, number]);
    // An edge stays inside its neighbours and leaves the part at least half a second long
    if (edge === 0) k[i][0] = Math.max(i > 0 ? k[i - 1][1] : 0, Math.min(k[i][1] - 500, ms));
    else k[i][1] = Math.min(i + 1 < k.length ? k[i + 1][0] : len, Math.max(k[i][0] + 500, ms));
    onChange({ ...doc, keep: k });
    onSeek(k[i][edge]);
  };

  const inPart = keep.some(([a, b]) => t >= a && t < b);
  const canSplit = keep.some(([a, b]) => t > a + 150 && t < b - 150);
  const btn = "h-9 rounded-full border border-edge bg-surface px-3.5 text-[12.5px] font-medium disabled:opacity-40";

  return (
    <div className="mt-3">
      <div
        ref={bar}
        className="relative h-14 touch-none select-none overflow-hidden rounded-[12px] bg-[repeating-linear-gradient(135deg,var(--raised)_0_6px,transparent_6px_12px)]"
        onPointerDown={(e) => {
          if ((e.target as HTMLElement).dataset.edge) return;
          onSeek(msAt(e.clientX));
        }}
        onPointerMove={onMove}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
        role="group"
        aria-label="Timeline"
      >
        {keep.map(([a, b], i) => (
          <div key={i} className="absolute inset-y-0 rounded-[10px] border-2 border-teal bg-teal-tint" style={{ left: pct(a), width: pct(b - a) }}>
            {/* Caption marks inside this part */}
            {doc.caps.filter((c) => !c.hidden && c.startMs >= a && c.startMs < b).map((c, j) => (
              <span key={j} className="absolute bottom-1.5 h-1.5 rounded-full bg-teal/60" style={{ left: `${((c.startMs - a) / (b - a)) * 100}%`, width: `${(Math.min(c.endMs, b) - c.startMs) / (b - a) * 100}%` }} />
            ))}
            {([0, 1] as const).map((edge) => (
              <span
                key={edge}
                data-edge="1"
                aria-label={edge ? "Trim end of this part" : "Trim start of this part"}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  (e.currentTarget.parentElement!.parentElement as HTMLElement).setPointerCapture(e.pointerId);
                  drag.current = { i, edge };
                }}
                className={`absolute inset-y-0 w-4 cursor-ew-resize bg-teal ${edge ? "-right-0.5 rounded-r-[8px]" : "-left-0.5 rounded-l-[8px]"}`}
              >
                <span data-edge="1" className="absolute left-1/2 top-1/2 h-5 w-0.5 -translate-x-1/2 -translate-y-1/2 rounded bg-on-accent/70" />
              </span>
            ))}
          </div>
        ))}
        <span className="pointer-events-none absolute inset-y-0 w-0.5 bg-ink" style={{ left: pct(t) }} />
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <button type="button" className={btn} disabled={!canSplit} onClick={() => onChange(splitAt(doc, t))}>Split here</button>
        <button type="button" className={btn} disabled={!inPart || keep.length < 2} onClick={() => onChange(removeAt(doc, t))}>Delete this part</button>
        <button type="button" className={btn} disabled={!canUndo} onClick={onUndo}>Undo</button>
        <span className="ml-auto font-mono text-[11px] text-ink-faint">Final {clock(editedLength(doc))}</span>
      </div>
    </div>
  );
}
