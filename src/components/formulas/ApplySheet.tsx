"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { IconCheck } from "@/components/icons";
import { Sheet } from "@/components/Sheet";
import { FormulaArt } from "@/components/formulas/FormulaArt";
import { FormulaEditor } from "@/components/formulas/FormulaEditor";
import { FormulaLibrary } from "@/components/formulas/FormulaLibrary";
import { type Formula, summary } from "@/lib/formulas";
import { chooseVideo, clipRange, knownVideo, type ProjectRef, runFormula, type ShortRef } from "@/lib/runFormula";

type Stage = { kind: "pick" } | { kind: "setup" } | { kind: "running"; done: number; total: number } | { kind: "done"; made: number; skipped: number } | { kind: "error"; message: string };

/**
 * Applies a formula to one Short, or to any of a week's Shorts at once.
 * Everything is queued on the phone and made one after another in the background.
 */
export function ApplySheet({ project, shorts, only, onClose }: { project: ProjectRef; shorts: ShortRef[]; only?: boolean; onClose: () => void }) {
  const [stage, setStage] = useState<Stage>({ kind: "pick" });
  const [formula, setFormula] = useState<Formula | null>(null);
  const [adjust, setAdjust] = useState(false);
  const [picked, setPicked] = useState<number[]>(() => shorts.map((_, i) => i));
  const [aiLeft, setAiLeft] = useState<number | null>(null);

  useEffect(() => {
    fetch(`/api/projects/${project.id}/voice/`)
      .then((r) => (r.ok ? r.json() : null))
      .then((a) => a && setAiLeft(a.aiLeft))
      .catch(() => {});
  }, [project.id]);

  // Clips need the Short to map onto the video; AI videos only need the script
  const usable = (i: number) => formula?.kind === "ai" || !!clipRange(shorts[i].short, project.segments, 0);
  const voices = formula && (formula.kind === "ai" || formula.steps.dub);
  const chosen = picked.filter(usable);
  const over = voices && aiLeft !== null && chosen.length > aiLeft;
  const what = formula?.kind === "ai" ? (chosen.length === 1 ? "AI video" : "AI videos") : chosen.length === 1 ? "clip" : "clips";

  async function run() {
    if (!formula) return;
    const list = voices && aiLeft !== null ? chosen.slice(0, aiLeft) : chosen;
    if (!list.length) return;
    let uri: string | null = null;
    if (formula.kind === "clip") {
      uri = await knownVideo(project.id);
      if (!uri) {
        try {
          uri = await chooseVideo(project);
        } catch (e) {
          if ((e as { code?: string }).code === "CANCELLED") return;
          setStage({ kind: "error", message: (e as Error).message });
          return;
        }
      }
    }
    setStage({ kind: "running", done: 0, total: list.length });
    let made = 0;
    for (const i of list) {
      try {
        await runFormula(formula, project, shorts[i], uri);
        made++;
      } catch (e) {
        if (made === 0 && list.length === 1) {
          setStage({ kind: "error", message: (e as Error).message || "It couldn't be started." });
          return;
        }
      }
      setStage({ kind: "running", done: made, total: list.length });
    }
    setStage({ kind: "done", made, skipped: chosen.length - made + (picked.length - chosen.length) });
  }

  if (adjust && formula) {
    return <FormulaEditor initial={formula} mode="apply" useLabel="Done" onClose={() => setAdjust(false)} onUse={(f) => { setFormula(f); setAdjust(false); }} />;
  }

  if (stage.kind === "pick") {
    return (
      <Sheet title={only ? "Make with a formula" : "Apply a formula"} sub={only ? shorts[0].short.hook : "Pick a formula, then the Shorts to make with it."} onClose={onClose}>
        <FormulaLibrary compact onPick={(f) => { setFormula(f); setStage({ kind: "setup" }); }} />
      </Sheet>
    );
  }

  if (stage.kind === "done" || stage.kind === "running" || stage.kind === "error") {
    return (
      <Sheet title={stage.kind === "error" ? "Didn't start" : stage.kind === "running" ? "Starting…" : "On its way"} onClose={onClose}
        footer={stage.kind !== "running" && (
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className="btn btn-ghost flex-1">Close</button>
            {stage.kind === "done" && <Link href="/videos/" className="btn btn-teal flex-1">Open Videos</Link>}
            {stage.kind === "error" && <button type="button" onClick={() => setStage({ kind: "setup" })} className="btn btn-teal flex-1">Back</button>}
          </div>
        )}>
        {stage.kind === "running" && (
          <div role="status" aria-live="polite">
            <p className="text-[15px]">Queuing {stage.done} of {stage.total}…</p>
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-raised">
              <div className="h-full rounded-full bg-teal transition-[width]" style={{ width: `${(100 * stage.done) / stage.total}%` }} />
            </div>
          </div>
        )}
        {stage.kind === "done" && (
          <div role="status">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-teal text-on-accent"><IconCheck size={26} /></span>
            <p className="mt-4 text-[17px] font-semibold tracking-[-0.02em]">
              {stage.made} {formula?.kind === "ai" ? (stage.made === 1 ? "AI video" : "AI videos") : stage.made === 1 ? "clip" : "clips"} queued with {formula?.name}
            </p>
            <p className="mt-1.5 text-[13.5px] leading-relaxed text-ink-soft">
              They&rsquo;re made one after another, even with the screen off. A notification tells you as each is ready.
              {stage.skipped > 0 ? ` ${stage.skipped} couldn't be started.` : ""}
            </p>
          </div>
        )}
        {stage.kind === "error" && <p className="text-[14px] leading-relaxed text-danger">{stage.message}</p>}
      </Sheet>
    );
  }

  // setup
  return (
    <Sheet
      title={formula!.name}
      sub={only ? shorts[0].short.hook : "Choose which Shorts to make."}
      onClose={onClose}
      footer={
        <>
          <p className="px-1.5 pb-2.5 text-[12px] text-ink-soft">
            {over
              ? `Only ${aiLeft} AI voices left this week, so ${aiLeft} will be made.`
              : voices
                ? `Uses ${chosen.length} of ${aiLeft ?? "your"} AI voices left this week.`
                : formula!.kind === "clip" && !formula!.steps.pictures
                  ? "Made on your phone. Free, and doesn't use your AI allowance."
                  : "AI pictures count toward this week's picture allowance."}
          </p>
          <button type="button" disabled={!chosen.length || aiLeft === 0 && !!voices} onClick={run} className="btn btn-teal w-full">
            Make {Math.min(chosen.length, voices && aiLeft !== null ? aiLeft : chosen.length)} {what}
          </button>
        </>
      }
    >
      <button type="button" onClick={() => setAdjust(true)} className="flex w-full items-center gap-3.5 rounded-[20px] border border-edge bg-surface p-3 text-left">
        <FormulaArt formula={formula!} size="sm" />
        <span className="min-w-0 flex-1">
          <span className="block text-[13px] text-ink-soft">{summary(formula!).join(" · ")}</span>
          <span className="mt-1 block text-[13px] font-medium text-teal">Adjust edits for this run</span>
        </span>
      </button>
      <button type="button" onClick={() => setStage({ kind: "pick" })} className="mt-2 text-[13px] text-ink-soft underline">Pick a different formula</button>

      {!only && (
        <>
          <div className="mt-7 flex items-baseline justify-between">
            <h3 className="text-[17px] font-semibold tracking-[-0.02em]">Shorts</h3>
            <button type="button" onClick={() => setPicked(picked.length === shorts.length ? [] : shorts.map((_, i) => i))} className="text-[13px] font-medium text-teal">
              {picked.length === shorts.length ? "Clear all" : "Select all"}
            </button>
          </div>
          <ul className="mt-3 space-y-2">
            {shorts.map(({ index, short: s }, i) => {
              const ok = usable(i);
              const on = picked.includes(i) && ok;
              return (
                <li key={i}>
                  <button type="button" role="checkbox" aria-checked={on} disabled={!ok}
                    onClick={() => setPicked(on ? picked.filter((x) => x !== i) : [...picked, i])}
                    className={`flex w-full items-start gap-3 rounded-[16px] border p-3 text-left transition-colors disabled:opacity-40 ${on ? "border-teal/60 bg-teal-tint" : "border-edge bg-surface"}`}>
                    <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-[6px] border ${on ? "border-teal bg-teal text-on-accent" : "border-edge-strong"}`}>
                      {on && <IconCheck size={13} />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="line-clamp-2 text-[13.5px] font-medium leading-snug">{s.hook}</span>
                      <span className="mt-0.5 block font-mono text-[11px] text-ink-faint">
                        Short {index + 1} · {ok ? `${s.seconds}s from ${s.from}` : "no matching part of the video"}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </Sheet>
  );
}
