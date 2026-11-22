"use client";

import { useState } from "react";
import { FormulaCard, type CardAction } from "@/components/formulas/FormulaCard";
import { FormulaEditor } from "@/components/formulas/FormulaEditor";
import { useFormulas } from "@/components/formulas/useFormulas";
import { BUILT_IN, type Formula } from "@/lib/formulas";

/**
 * Rupantar's formulas and your own, as tabs. Opening one shows every edit;
 * picking (in apply mode) hands it back to the caller.
 */
export function FormulaLibrary({ onPick, compact }: { onPick?: (f: Formula) => void; compact?: boolean }) {
  const { builtIn, mine, error, save, remove } = useFormulas();
  const [tab, setTab] = useState<"rupantar" | "mine">("rupantar");
  const [open, setOpen] = useState<Formula | null>(null);
  const [confirm, setConfirm] = useState<Formula | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const list = tab === "rupantar" ? builtIn : (mine ?? []);

  const duplicate = async (f: Formula) => {
    try {
      const copy = await save({ ...f, id: "", builtIn: undefined, name: `${f.name} copy`.slice(0, 40) } as Formula);
      setTab("mine");
      setNote(`Saved "${copy.name}" to Mine.`);
    } catch (e) {
      setNote((e as Error).message);
    }
  };

  const actionsFor = (f: Formula): CardAction[] =>
    f.builtIn
      ? [
          { label: "Open", run: () => setOpen(f) },
          { label: "Save a copy to Mine", run: () => duplicate(f) },
        ]
      : [
          { label: "Edit", run: () => setOpen(f) },
          { label: "Duplicate", run: () => duplicate(f) },
          { label: "Delete", danger: true, run: () => setConfirm(f) },
        ];

  return (
    <div>
      <div className="flex items-center gap-2">
        <div className="grid flex-1 grid-cols-2 gap-1 rounded-full border border-edge bg-surface p-1" role="tablist" aria-label="Formulas">
          {(
            [
              ["rupantar", "Rupantar"],
              ["mine", `Mine${mine?.length ? ` · ${mine.length}` : ""}`],
            ] as const
          ).map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
              className={`rounded-full py-2 text-[13px] font-medium transition-colors ${tab === id ? "bg-ink text-bg" : "text-ink-soft"}`}>
              {label}
            </button>
          ))}
        </div>
        <button type="button" onClick={() => setOpen({ ...BUILT_IN[0], id: "", name: "", blurb: "", builtIn: undefined } as Formula)}
          className="flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-teal px-4 text-[13px] font-semibold text-on-accent">
          + New
        </button>
      </div>

      {(note || error) && <p role="status" className="mt-3 rounded-[14px] bg-raised px-3.5 py-2.5 text-[12.5px] text-ink-soft">{note ?? error}</p>}

      {confirm && (
        <div role="alertdialog" aria-label="Delete formula" className="mt-3 rounded-[18px] border border-danger/30 bg-coral-tint p-4">
          <p className="text-[14px] font-semibold">Delete &ldquo;{confirm.name}&rdquo;?</p>
          <p className="mt-1 text-[12.5px] text-ink-soft">Videos you already made with it stay. This can&rsquo;t be undone.</p>
          <div className="mt-3 flex gap-2">
            <button type="button" className="btn btn-ghost btn-sm flex-1" onClick={() => setConfirm(null)}>Keep it</button>
            <button type="button" className="btn btn-sm flex-1 bg-danger text-white"
              onClick={async () => {
                const f = confirm;
                setConfirm(null);
                try {
                  await remove(f.id);
                  setNote(`Deleted "${f.name}".`);
                } catch (e) {
                  setNote((e as Error).message);
                }
              }}>
              Delete
            </button>
          </div>
        </div>
      )}

      <ul className="mt-4 space-y-2.5">
        {mine === null && tab === "mine" && <li className="h-24 animate-pulse rounded-[20px] bg-surface" />}
        {list.map((f) => (
          <li key={f.id} className="rise">
            <FormulaCard formula={f} compact={compact} onOpen={() => (onPick ? onPick(f) : setOpen(f))} actions={onPick ? undefined : actionsFor(f)} />
          </li>
        ))}
        {tab === "mine" && mine?.length === 0 && (
          <li className="rounded-[20px] border border-dashed border-edge-strong p-5">
            <p className="text-[14px] font-semibold">No formulas of your own yet</p>
            <p className="mt-1 text-[12.5px] leading-relaxed text-ink-soft">
              Open one of Rupantar&rsquo;s, switch edits on or off, and save a copy. Or start from scratch with New.
            </p>
          </li>
        )}
      </ul>

      {open && <FormulaEditor initial={open} mode="library" onClose={() => setOpen(null)} />}
    </div>
  );
}
