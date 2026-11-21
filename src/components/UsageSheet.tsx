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
        className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 font-mono text-[12px] transition-colors active:bg-raised ${
          left === 0 ? "border-danger/40 bg-coral-tint text-danger" : left === 1 ? "border-amber/40 bg-surface text-amber" : "border-edge bg-surface text-ink"
        }`}
        aria-label={`${left} videos left this month. Details`}
      >
        <span className={left === 0 ? "text-danger" : left === 1 ? "text-amber" : "text-teal"}><IconSpark size={13} /></span>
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

/** A banner when the month's videos or minutes are nearly or fully used */
export function UsageBanner({ summary }: { summary: Summary }) {
  const videosLeft = Math.max(0, summary.videosLimit + summary.rolledOver - summary.videosUsed);
  const minutesLeft = Math.max(0, summary.minutesLimit - summary.minutesUsed);
  const out = videosLeft === 0 || minutesLeft === 0;
  const low = !out && (videosLeft === 1 || minutesLeft < 15);
  if (!out && !low) return null;
  const when = summary.renewsOn ? `on ${summary.renewsOn}` : "at the start of next month";
  return (
    <section
      role="status"
      className={`mt-4 rounded-[20px] border p-4 ${out ? "border-danger/30 bg-coral-tint" : "border-amber/30 bg-amber/10"}`}
    >
      <p className={`text-[14px] font-semibold ${out ? "text-danger" : "text-amber"}`}>
        {out
          ? videosLeft === 0
            ? "You've used this month's videos"
            : "You've used this month's minutes"
          : videosLeft === 1
            ? "1 video left this month"
            : `${minutesLeft} minutes left this month`}
      </p>
      <p className="mt-1 text-[12.5px] leading-snug text-ink-soft">
        {out
          ? `New uploads open again ${when}. Everything you've already made still works: rewrite, clips and AI videos.`
          : `Your allowance refills ${when}. Unused videos roll over for a month.`}
      </p>
      <Link href="/plan/" className={`btn btn-sm mt-3 ${out ? "btn-teal" : "btn-ghost"}`}>
        {out ? "Get more videos" : "See plans"}
      </Link>
    </section>
  );
}
