"use client";

import { useEffect } from "react";
import { createPortal } from "react-dom";
import { useBackClose } from "@/lib/useBackClose";

let locks = 0;

/** A full-screen step with a pinned action at the bottom */
export function Sheet({ title, sub, onClose, footer, action, children }: { title: string; sub?: string; onClose: () => void; footer?: React.ReactNode; action?: React.ReactNode; children: React.ReactNode }) {
  useBackClose(onClose);
  useEffect(() => {
    // Counted, so a sheet opening as another closes can't leave the page locked (or unlocked under a sheet)
    locks++;
    document.body.style.overflow = "hidden";
    return () => {
      locks = Math.max(0, locks - 1);
      if (!locks) document.body.style.overflow = "";
    };
  }, []);
  if (typeof document === "undefined") return null;
  // On document.body, so no animated parent can trap the fixed layer
  return createPortal(
    <div className="fixed inset-0 z-50 overflow-y-auto bg-bg animate-[sheet_.34s_cubic-bezier(.2,.9,.25,1)]" role="dialog" aria-modal="true" aria-label={title}>
      <div className="mx-auto max-w-[460px] px-5 pb-44 lg:max-w-[760px] pt-[max(14px,env(safe-area-inset-top))]">
        <div className="flex items-center justify-between">
          <button type="button" onClick={onClose} className="rounded-full border border-edge bg-surface px-4 py-2 text-[13px] font-medium">Cancel</button>
          {action}
        </div>
        <h2 className="h-large mt-5">{title}</h2>
        {sub && <p className="mt-1.5 line-clamp-2 text-[14px] text-ink-soft">{sub}</p>}
        <div className="mt-7">{children}</div>
      </div>
      {footer && (
        <div className="fixed inset-x-0 bottom-0 z-30 mx-auto max-w-[460px] px-4 pb-[max(14px,env(safe-area-inset-bottom))] lg:max-w-[760px]">
          <div className="frost rounded-[26px] p-3">{footer}</div>
        </div>
      )}
    </div>,
    document.body,
  );
}

/** An on/off switch */
export function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className={`relative h-[30px] w-[50px] shrink-0 rounded-full transition-colors duration-200 ${on ? "bg-teal" : "bg-[#3a3a46]"}`}
    >
      <span className={`absolute top-[3px] h-6 w-6 rounded-full bg-white shadow transition-[left] duration-200 ${on ? "left-[23px]" : "left-[3px]"}`} />
    </button>
  );
}
