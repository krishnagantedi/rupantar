"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { IconSpark } from "@/components/icons";
import type { Summary } from "@/lib/data";
import { PLANS } from "@/lib/plans";

/** "N left" pill that opens a sheet explaining this month's allowance */
export function UsageChip({ summary }: { summary: Summary }) {
  const [open, setOpen] = useState(false);
  const left = Math.max(0, summary.videosLimit + summary.rolledOver - summary.videosUsed);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex items-center gap-1.5 rounded-full border border-edge bg-surface px-3 py-1.5 font-mono text-[12px] text-ink transition-colors active:bg-raised"
        aria-label={`${left} videos left this month. Details`}
      >
        <span className="text-teal"><IconSpark size={13} /></span>
        {left} left
      </button>
      {open && <UsageSheet summary={summary} onClose={() => setOpen(false)} />}
    </>
  );
}

export function UsageSheet({ summary, onClose }: { summary: Summary; onClose: () => void }) {
  const plan = PLANS.find((p) => p.id === summary.plan) ?? PLANS[0];
  const videosTotal = summary.videosLimit + summary.rolledOver;
  const videosLeft = Math.max(0, videosTotal - summary.videosUsed);
  const minutesLeft = Math.max(0, summary.minutesLimit - summary.minutesUsed);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const rows = [
    {
      big: videosLeft,
      of: videosTotal,
      unit: "videos left",
      pct: videosTotal ? videosLeft / videosTotal : 0,
      note: summary.rolledOver ? `Includes ${summary.rolledOver} rolled over from last month` : "Unused videos roll over one month",
    },
    {
      big: minutesLeft,
      of: summary.minutesLimit,
      unit: "minutes left",
      pct: summary.minutesLimit ? minutesLeft / summary.minutesLimit : 0,
      note: "Counted from each video's full length",
    },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 animate-[fade_.2s_ease]" role="dialog" aria-modal="true" aria-label="Your allowance" onClick={onClose}>
      <div
        className="w-full max-w-[460px] rounded-t-[28px] border border-b-0 border-edge bg-surface px-5 pb-[max(24px,env(safe-area-inset-bottom))] pt-3 animate-[sheet_.32s_cubic-bezier(.2,.9,.25,1)]"
        onClick={(e) => e.stopPropagation()}
      >
        <span className="mx-auto block h-1 w-9 rounded-full bg-edge-strong" aria-hidden="true" />
        <div className="mt-5 flex items-baseline justify-between">
          <h2 className="text-[26px] font-semibold tracking-[-0.035em]">This month</h2>
          <span className="rounded-full bg-raised px-2.5 py-1 text-[12px] font-medium">{plan.name} plan</span>
        </div>

        <ul className="mt-5 space-y-3">
          {rows.map((r) => (
            <li key={r.unit} className="rounded-[20px] bg-raised p-4">
              <div className="flex items-baseline gap-2">
                <span className="num !text-[30px]">{r.big}</span>
                <span className="text-[13px] text-ink-soft">{r.unit}</span>
                <span className="ml-auto font-mono text-[11.5px] text-ink-faint">of {r.of}</span>
              </div>
              <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-bg" aria-hidden="true">
                <div className="h-full rounded-full bg-teal" style={{ width: `${Math.max(2, r.pct * 100)}%` }} />
              </div>
              <p className="mt-2 text-[12px] text-ink-faint">{r.note}</p>
            </li>
          ))}
        </ul>

        <p className="mt-4 text-[12.5px] leading-relaxed text-ink-soft">
          One video is one long upload turned into a full week of Shorts and posts. Rewriting a single piece doesn&rsquo;t use a video.
          {summary.renewsOn ? ` Renews on ${summary.renewsOn}.` : ""}
        </p>

        <Link href="/plan/" className="btn btn-teal mt-5 w-full">{summary.plan === "pro" ? "Manage plan" : "Get more videos"}</Link>
      </div>
    </div>
  );
}
