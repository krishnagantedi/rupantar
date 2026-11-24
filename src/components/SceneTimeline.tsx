"use client";

import { useEffect, useRef, useState } from "react";
import { Sheet } from "@/components/Sheet";

export type SceneLine = { say: string; startMs: number; endMs: number; scene: Record<string, unknown>; alts: string[] };
export type SceneBadge = { startMs: number; endMs: number; brand: string; icon: string; label: string };
export type ScenePlan = { lines: SceneLine[]; badges: SceneBadge[]; style: Record<string, unknown> & { palette: unknown; fonts: unknown }; moods: string[] };

const clock = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, "0")}`;
const shotName = (id: string) => id.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());
const plainMain = (s: unknown) => String(s ?? "").replace(/\*/g, "");

/** A still of one graphic, drawn by the same renderer as the clip, at a moment it's fully in */
function SceneStill({ line, style }: { line: SceneLine; style: ScenePlan["style"] }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let live = true;
    (async () => {
      const canvas = ref.current;
      if (!canvas) return;
      const { motionFonts, motionPainter } = await import("@/lib/web/motionPaint");
      const s = { ...style, variants: { ...((style.variants as object) ?? {}), transition: 0, camera: 0 } } as Parameters<typeof motionPainter>[2];
      await motionFonts(s).catch(() => undefined);
      if (!live) return;
      const len = Math.max(1500, line.endMs - line.startMs);
      const p = motionPainter([{ say: line.say, startMs: 0, endMs: len, scene: line.scene as never }], len + 400, s, new Map());
      const ctx = canvas.getContext("2d") as unknown as OffscreenCanvasRenderingContext2D;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      p.draw(ctx, Math.min(len / 1000 - 0.2, 1.3));
    })().catch(() => undefined);
    return () => {
      live = false;
    };
  }, [line, style]);
  return <canvas ref={ref} width={180} height={320} className="aspect-[9/16] w-[64px] shrink-0 rounded-[10px] border border-edge bg-black" aria-hidden="true" />;
}

/**
 * The scene builder's timeline: every graphic and badge in the order they appear, each with what's being said.
 * Swap a graphic for another that fits the same words, fix its headline, or remove it. Nothing here is required.
 */
export function SceneTimeline({ plan, onChange, onClose, onMake, makeLabel }: { plan: ScenePlan; onChange: (p: ScenePlan) => void; onClose: () => void; onMake: () => void; makeLabel: string }) {
  const [editing, setEditing] = useState<number | null>(null);
  const items = [
    ...plan.lines.map((l, i) => ({ at: l.startMs, kind: "graphic" as const, i })),
    ...plan.badges.map((b, i) => ({ at: b.startMs, kind: "badge" as const, i })),
  ].sort((a, b) => a.at - b.at);

  const setLine = (i: number, l: SceneLine) => onChange({ ...plan, lines: plan.lines.map((x, k) => (k === i ? l : x)) });
  const swap = (i: number) => {
    const l = plan.lines[i];
    const now = String(l.scene.template);
    const others = l.alts.filter(Boolean);
    if (others.length < 2) return;
    const next = others[(others.indexOf(now) + 1) % others.length];
    setLine(i, { ...l, scene: { ...l.scene, template: next } });
  };

  return (
    <Sheet
      title="Scenes"
      sub={`${plan.lines.length} graphic${plan.lines.length === 1 ? "" : "s"} and ${plan.badges.length} logo${plan.badges.length === 1 ? "" : "s"}, placed on your words. Change any, or make it as it is.`}
      onClose={onClose}
      footer={
        <button type="button" className="btn btn-teal w-full" onClick={onMake}>
          {makeLabel}
        </button>
      }
    >
      {!items.length && <p className="text-[14px] text-ink-soft">No graphics this time: the clip is mostly opinion, so it stays on your face with captions.</p>}
      <ol className="flex flex-col gap-3">
        {items.map((it) => {
          if (it.kind === "badge") {
            const b = plan.badges[it.i];
            return (
              <li key={`b${it.i}`} className="flex items-center gap-3 rounded-[18px] border border-edge bg-surface p-3">
                <span className="w-[64px] shrink-0 text-center font-mono text-[12px] text-ink-faint">{clock(b.startMs)}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[14px] font-semibold">{b.label || b.brand || b.icon}</span>
                  <span className="block text-[12px] text-ink-faint">{b.brand ? "Logo" : "Icon"} above your head</span>
                </span>
                <button type="button" className="rounded-full border border-edge px-3 py-1.5 text-[12.5px] text-ink-soft" onClick={() => onChange({ ...plan, badges: plan.badges.filter((_, k) => k !== it.i) })}>
                  Remove
                </button>
              </li>
            );
          }
          const l = plan.lines[it.i];
          return (
            <li key={`g${it.i}-${String(l.scene.template)}`} className="flex gap-3 rounded-[18px] border border-edge bg-surface p-3">
              <SceneStill line={l} style={plan.style} />
              <span className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="font-mono text-[12px] text-ink-faint">
                  {clock(l.startMs)}–{clock(l.endMs)} · {shotName(String(l.scene.template))}
                </span>
                <span className="line-clamp-2 text-[13px] text-ink-soft">&ldquo;{l.say}&rdquo;</span>
                {editing === it.i ? (
                  <input
                    autoFocus
                    className="mt-1 h-9 rounded-[10px] border border-edge bg-raised px-2.5 text-[14px]"
                    defaultValue={plainMain(l.scene.main)}
                    maxLength={40}
                    aria-label="Headline"
                    onBlur={(e) => {
                      setLine(it.i, { ...l, scene: { ...l.scene, main: e.target.value.trim() } });
                      setEditing(null);
                    }}
                  />
                ) : (
                  <span className="text-[14px] font-semibold">{plainMain(l.scene.main) || "No headline"}</span>
                )}
                <span className="mt-1 flex flex-wrap gap-1.5">
                  {l.alts.length > 1 && (
                    <button type="button" className="rounded-full border border-edge px-3 py-1.5 text-[12.5px]" onClick={() => swap(it.i)}>
                      Swap
                    </button>
                  )}
                  <button type="button" className="rounded-full border border-edge px-3 py-1.5 text-[12.5px]" onClick={() => setEditing(it.i)}>
                    Edit text
                  </button>
                  <button type="button" className="rounded-full border border-edge px-3 py-1.5 text-[12.5px] text-ink-soft" onClick={() => onChange({ ...plan, lines: plan.lines.filter((_, k) => k !== it.i) })}>
                    Remove
                  </button>
                </span>
              </span>
            </li>
          );
        })}
      </ol>
    </Sheet>
  );
}
