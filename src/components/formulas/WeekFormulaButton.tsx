"use client";

import { useState, useSyncExternalStore } from "react";
import { IconSliders } from "@/components/icons";
import { ApplySheet } from "@/components/formulas/ApplySheet";
import type { Segment } from "@/lib/data";
import type { ShortScript } from "@/lib/mock";
import { isApp } from "@/lib/native";

const noop = () => () => {};

/** "Apply a formula to this week": every Short made with one set of edits, in the background */
export function WeekFormulaButton({ project, shorts, segments }: { project: { id: string; title: string; durationMin?: number; language?: string }; shorts: ShortScript[]; segments?: Segment[] }) {
  const app = useSyncExternalStore(noop, isApp, () => false);
  const [open, setOpen] = useState(false);
  if (!app) return null;
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}
        className="mb-3 flex w-full items-center gap-3 rounded-[18px] border border-edge bg-surface p-3.5 text-left transition-colors active:bg-raised">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-teal text-on-accent"><IconSliders size={19} /></span>
        <span className="min-w-0 flex-1">
          <span className="block text-[14px] font-semibold">Apply a formula to this week</span>
          <span className="block text-[12px] text-ink-faint">Make all {shorts.length} Shorts in one go, with the same edits</span>
        </span>
      </button>
      {open && <ApplySheet project={{ ...project, segments }} shorts={shorts.map((short, index) => ({ index, short }))} onClose={() => setOpen(false)} />}
    </>
  );
}
