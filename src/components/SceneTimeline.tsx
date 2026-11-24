"use client";

import { useEffect, useRef, useState } from "react";
import { Sheet } from "@/components/Sheet";
import type { Comp } from "@/lib/web/composePaint";

/** A still of a composed graphic over a stand-in speaker, as it will sit around them in the clip */
function CompStill({ comp, durMs, accent, accent2 }: { comp: Comp; durMs: number; accent: string; accent2: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    (async () => {
      const canvas = ref.current;
      if (!canvas) return;
      const { drawComp } = await import("@/lib/web/composePaint");
      const c = canvas.getContext("2d")!;
      c.setTransform(1, 0, 0, 1, 0, 0);
      const g = c.createLinearGradient(0, 0, 0, canvas.height);
      g.addColorStop(0, "#3a3f47");
      g.addColorStop(1, "#1d2026");
      c.fillStyle = g;
      c.fillRect(0, 0, canvas.width, canvas.height);
      c.scale(canvas.width / 1080, canvas.height / 1920);
      // the speaker: head and shoulders
      c.fillStyle = "#59606b";
      c.beginPath(); c.ellipse(540, 595, 105, 125, 0, 0, Math.PI * 2); c.fill();
      c.beginPath(); c.roundRect(300, 760, 480, 1200, 200); c.fill();
      drawComp(c, comp, Math.max(0.2, Math.min(durMs / 1000 - 0.45, 2.6)), 0.45, { x: 0.5, y: 0.31, h: 0.12 }, { accent, accent2 });
    })().catch(() => undefined);
  }, [comp, durMs, accent, accent2]);
  return <canvas ref={ref} width={180} height={320} className="aspect-[9/16] w-[64px] shrink-0 rounded-[10px] border border-edge" aria-hidden="true" />;
}

export type SceneLine = { say: string; startMs: number; endMs: number; scene: Record<string, unknown>; alts: string[] };
export type SceneBadge = { startMs: number; endMs: number; brand: string; icon: string; label: string };
export type PersonMoment = { startMs: number; endMs: number; say: string; look: string; main: string; label: string; number: string; icon: string; query: string; items: { icon: string; label: string; number: string }[]; looks: string[]; comp?: Comp };
export type ScenePlan = { lines: SceneLine[]; person?: PersonMoment[]; badges: SceneBadge[]; style: Record<string, unknown> & { palette: unknown; fonts: unknown }; moods: string[] };

const LOOK_NAMES: Record<string, [string, string]> = {
  number: ["Counter", "A number counting up beside your face"],
  list: ["List", "Points ticking in beside your face"],
  flow: ["A → B", "An arrow arcing across your chest from one to the other"],
  versus: ["Versus", "Two options on either side of your face"],
  chart: ["Bars", "Bars growing beside your face"],
  search: ["Search", "A search bar typing beside your head"],
  word: ["Big word", "One word slammed in under your chin"],
};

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
  const person = plan.person ?? [];
  const items = [
    ...plan.lines.map((l, i) => ({ at: l.startMs, kind: "graphic" as const, i })),
    ...person.map((m, i) => ({ at: m.startMs, kind: "person" as const, i })),
    ...plan.badges.map((b, i) => ({ at: b.startMs, kind: "badge" as const, i })),
  ].sort((a, b) => a.at - b.at);

  const setPerson = (i: number, m: PersonMoment) => onChange({ ...plan, person: person.map((x, k) => (k === i ? m : x)) });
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
      sub={`${person.length} around you, ${plan.lines.length} full screen and ${plan.badges.length} logo${plan.badges.length === 1 ? "" : "s"}, placed on your words. Change any, or make it as it is.`}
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
          if (it.kind === "person") {
            const m = person[it.i];
            const [name, hint] = LOOK_NAMES[m.look] ?? ["Graphic", ""];
            return (
              <li key={`p${it.i}-${m.look}`} className="flex gap-3 rounded-[18px] border border-edge bg-surface p-3">
                {m.comp ? (
                  <CompStill comp={m.comp} durMs={m.endMs - m.startMs} accent={String((plan.style.palette as { a1?: string })?.a1 ?? "#ff4d4d")} accent2={String((plan.style.palette as { a2?: string })?.a2 ?? "#ffd23f")} />
                ) : (
                  <span className="flex aspect-[9/16] w-[64px] shrink-0 flex-col items-center justify-center rounded-[10px] border border-edge bg-raised px-1 text-center text-[11px] font-semibold leading-tight">{name}</span>
                )}
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="font-mono text-[12px] text-ink-faint">{clock(m.startMs)}–{clock(m.endMs)} · around you</span>
                  <span className="line-clamp-2 text-[13px] text-ink-soft">&ldquo;{m.say}&rdquo;</span>
                  {editing === 1000 + it.i ? (
                    <input autoFocus className="mt-1 h-9 rounded-[10px] border border-edge bg-raised px-2.5 text-[14px]" defaultValue={plainMain(m.look === "number" ? m.number : m.look === "search" ? m.query || m.main : m.main)} maxLength={40} aria-label="Text"
                      onBlur={(e) => {
                        const v = e.target.value.trim();
                        setPerson(it.i, m.look === "number" ? { ...m, number: v } : m.look === "search" ? { ...m, query: v } : { ...m, main: v });
                        setEditing(null);
                      }} />
                  ) : (
                    <span className="text-[14px] font-semibold">{m.look === "number" ? `${m.number} ${m.label}` : m.look === "search" ? m.query || plainMain(m.main) : m.items.length && m.look !== "word" ? m.items.map((x) => x.label).join(m.look === "flow" ? " → " : m.look === "versus" ? " vs " : ", ") : plainMain(m.main)}</span>
                  )}
                  <span className="text-[12px] text-ink-faint">{m.comp ? "Designed for these words" : hint}</span>
                  <span className="mt-1 flex flex-wrap gap-1.5">
                    {(m.comp || m.looks.length > 1) && (
                      <button type="button" className="rounded-full border border-edge px-3 py-1.5 text-[12.5px]" onClick={() => setPerson(it.i, m.comp ? { ...m, comp: undefined } : { ...m, look: m.looks[(m.looks.indexOf(m.look) + 1) % m.looks.length] })}>
                        {m.comp ? "Simpler look" : "Change look"}
                      </button>
                    )}
                    {!m.comp && m.look !== "list" && m.look !== "chart" && m.look !== "flow" && m.look !== "versus" && (
                      <button type="button" className="rounded-full border border-edge px-3 py-1.5 text-[12.5px]" onClick={() => setEditing(1000 + it.i)}>Edit text</button>
                    )}
                    <button type="button" className="rounded-full border border-edge px-3 py-1.5 text-[12.5px] text-ink-soft" onClick={() => onChange({ ...plan, person: person.filter((_, k) => k !== it.i) })}>Remove</button>
                  </span>
                </span>
              </li>
            );
          }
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
