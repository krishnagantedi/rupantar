"use client";

import { useState } from "react";
import { IconCheck, IconDoor, IconPlus, IconRollover, IconRupee } from "@/components/icons";
import { Ring, ScreenHeader } from "@/components/ui";
import { USAGE } from "@/lib/mock";
import { type Currency, PLANS, formatPrice } from "@/lib/plans";

export default function Plan() {
  const [currency, setCurrency] = useState<Currency>("INR");
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [cancelled, setCancelled] = useState(false);
  const total = USAGE.videosLimit + USAGE.rolledOver;
  const current = "basic";

  const tiles = [
    { label: "Videos", value: `${USAGE.videosUsed}/${total}`, pct: USAGE.videosUsed / total, color: "var(--teal)" },
    { label: "Minutes", value: `${USAGE.minutesUsed}`, pct: USAGE.minutesUsed / USAGE.minutesLimit, color: "var(--coral)" },
    { label: "Rolled over", value: `+${USAGE.rolledOver}`, pct: USAGE.rolledOver / USAGE.videosLimit, color: "var(--amber)" },
  ];

  return (
    <main className="pb-10 pt-4">
      <ScreenHeader title="Plan & billing" />

      <section className="glass p-5" aria-labelledby="allowance">
        <h2 id="allowance" className="text-[12px] font-semibold text-ink-faint">Monthly allowance</h2>
        <div className="mt-1 flex items-baseline justify-between">
          <p><span className="num">{USAGE.videosUsed}</span> <span className="text-[13px] font-semibold text-ink-soft">videos used</span></p>
          <p className="text-[12px] font-semibold text-ink-faint">{USAGE.videosUsed} / {total}</p>
        </div>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-coral-tint" aria-hidden="true">
          <div className="h-full rounded-full bg-coral" style={{ width: `${(USAGE.videosUsed / total) * 100}%` }} />
        </div>
        <p className="mt-2 text-[12px] text-ink-faint">Renews on 18 December by UPI autopay</p>
      </section>

      <div className="mt-3 grid grid-cols-3 gap-3">
        {tiles.map((t) => (
          <div key={t.label} className="glass flex flex-col items-center p-3 text-center">
            <span className="text-[11px] font-semibold text-ink-faint">{t.label}</span>
            <span className="mt-0.5 text-[17px] font-extrabold">{t.value}</span>
            <div className="mt-2">
              <Ring value={t.pct} size={38} stroke={4} color={t.color} track="rgba(29,43,40,0.08)">
                <span className="text-[9px] font-bold">{Math.round(t.pct * 100)}%</span>
              </Ring>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-7 flex items-center justify-between">
        <h2 className="h-card">Plans</h2>
        <div className="glass flex gap-1 p-1 !rounded-full" role="group" aria-label="Currency">
          {(["INR", "USD"] as Currency[]).map((c) => (
            <button key={c} type="button" aria-pressed={currency === c} onClick={() => setCurrency(c)}
              className={`rounded-full px-3 py-1 text-[12px] font-bold ${currency === c ? "bg-teal text-white" : "text-ink-soft"}`}>
              {c === "INR" ? "₹ INR" : "$ USD"}
            </button>
          ))}
        </div>
      </div>

      <ul className="mt-3 flex flex-col gap-3">
        {PLANS.map((p) => {
          const isCurrent = p.id === current && !cancelled;
          const tone = { free: "bg-teal-tint text-teal-deep", basic: "bg-coral-tint text-[#c9573f]", pro: "bg-plum-tint text-[#6d4fa8]" }[p.id];
          return (
            <li key={p.id} className={`glass flex items-center gap-3 p-3 ${isCurrent ? "!border-teal ring-2 ring-teal/20" : ""}`}>
              <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-[16px] text-[15px] font-extrabold ${tone}`}>
                {p.name[0]}
              </span>
              <div className="flex-1">
                <p className="text-[12px] text-ink-faint">{p.summary}</p>
                <p className="text-[15px] font-extrabold">{p.name}</p>
                <p className="text-[12px] text-ink-soft">
                  {p.id === "free" ? "1 video, up to 15 min" : `${p.videos[currency]} videos, ${p.minutes[currency]} min a month`}
                </p>
              </div>
              <div className="flex flex-col items-end gap-1.5">
                <span className="text-[15px] font-extrabold">{formatPrice(p.price[currency], currency)}</span>
                {isCurrent ? (
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-teal text-white" aria-label="Current plan"><IconCheck size={15} /></span>
                ) : (
                  <span className="flex h-7 w-7 items-center justify-center rounded-full border border-ink/15 text-ink-soft" aria-hidden="true"><IconPlus size={15} /></span>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      <ul className="mt-6 space-y-3 px-1 text-[13px] text-ink-soft">
        <li className="flex gap-2.5"><span className="text-teal"><IconRupee size={18} /></span>Pay in rupees with UPI autopay, cards or netbanking.</li>
        <li className="flex gap-2.5"><span className="text-teal"><IconRollover size={18} /></span>Videos you don&rsquo;t use roll over to next month.</li>
        <li className="flex gap-2.5"><span className="text-teal"><IconDoor size={18} /></span>Cancel in one tap. No email, no survey.</li>
      </ul>

      <button type="button" className="btn btn-coral mt-7 w-full">Upgrade to Pro</button>

      {cancelled ? (
        <p className="glass mt-4 p-4 text-[13px]">Basic is cancelled. You keep it until 18 December, then move to Free. Your projects stay.</p>
      ) : !confirmCancel ? (
        <button type="button" onClick={() => setConfirmCancel(true)} className="mt-3 w-full py-3 text-[13px] font-bold text-ink-soft">
          Cancel plan
        </button>
      ) : (
        <div className="glass mt-4 p-4">
          <p className="text-[13px]">Cancel Basic? You keep it until 18 December. No more UPI charges after that.</p>
          <div className="mt-3 flex gap-2">
            <button type="button" onClick={() => setCancelled(true)} className="btn btn-sm btn-teal">Cancel plan</button>
            <button type="button" onClick={() => setConfirmCancel(false)} className="btn btn-sm btn-ghost">Keep Basic</button>
          </div>
        </div>
      )}
    </main>
  );
}
