"use client";

import { useEffect, useRef, useState } from "react";
import { IconMore } from "@/components/icons";
import { FormulaArt } from "@/components/formulas/FormulaArt";
import { type Formula, summary, usesAi } from "@/lib/formulas";

export type CardAction = { label: string; danger?: boolean; run: () => void };

/** A formula in a list: its picture, name, what it does, and a menu of actions */
export function FormulaCard({ formula, onOpen, actions, selected, compact }: {
  formula: Formula;
  onOpen: () => void;
  actions?: CardAction[];
  selected?: boolean;
  compact?: boolean;
}) {
  const [menu, setMenu] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menu) return;
    const close = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setMenu(false);
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [menu]);
  const edits = summary(formula);

  return (
    <div ref={ref} className={`relative flex gap-3.5 rounded-[20px] border p-3 transition-colors ${selected ? "border-teal bg-teal-tint" : "border-edge bg-surface"}`}>
      <button type="button" onClick={onOpen} className="flex min-w-0 flex-1 gap-3.5 text-left" aria-label={`Open ${formula.name}`}>
        <FormulaArt formula={formula} size={compact ? "sm" : "md"} />
        <span className="flex min-w-0 flex-1 flex-col py-0.5">
          <span className="flex items-center gap-1.5">
            <span className="truncate text-[15px] font-semibold tracking-[-0.015em]">{formula.name}</span>
          </span>
          <span className="mt-1 flex flex-wrap items-center gap-1">
            <span className="rounded-full bg-raised px-2 py-0.5 text-[10.5px] text-ink-soft">{formula.kind === "ai" ? "AI video" : "Clip"}</span>
            <span className="font-mono text-[10.5px] text-ink-faint">{edits.length} edits</span>
            {usesAi(formula) && <span className="rounded-full bg-plum-tint px-1.5 py-0.5 text-[10px] font-medium text-plum">AI</span>}
          </span>
          {!compact && formula.blurb && <span className="mt-1.5 line-clamp-3 text-[12.5px] leading-snug text-ink-soft">{formula.blurb}</span>}
          {compact && <span className="mt-1 truncate text-[11.5px] text-ink-faint">{edits.slice(0, 3).join(" · ")}</span>}
        </span>
      </button>
      {actions && actions.length > 0 && (
        <>
          <button type="button" onClick={() => setMenu((m) => !m)} aria-label={`More for ${formula.name}`} aria-expanded={menu}
            className="-mr-1 -mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-ink-soft active:bg-raised">
            <IconMore size={18} />
          </button>
          {menu && (
            <div role="menu" className="absolute right-3 top-11 z-20 min-w-[176px] overflow-hidden rounded-[16px] border border-edge bg-raised py-1 shadow-[0_18px_40px_-12px_rgba(0,0,0,0.8)] animate-[fade_.15s_ease]">
              {actions.map((a) => (
                <button key={a.label} type="button" role="menuitem" onClick={() => { setMenu(false); a.run(); }}
                  className={`block w-full px-4 py-2.5 text-left text-[13.5px] active:bg-edge ${a.danger ? "text-danger" : "text-ink"}`}>
                  {a.label}
                </button>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
