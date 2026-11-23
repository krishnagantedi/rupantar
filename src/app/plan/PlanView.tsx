"use client";

import Link from "next/link";
import { useState } from "react";
import { IconCheck } from "@/components/icons";
import { ScreenHeader } from "@/components/ui";
import { UsageChip } from "@/components/UsageSheet";
import type { Summary } from "@/lib/data";
import { type Currency, type PlanId, PLANS, formatPrice } from "@/lib/plans";

const PAID = PLANS.filter((p) => p.id !== "free");
const MOST_SHORTS = 12;

export function PlanView({ summary }: { summary: Summary }) {
  const current = summary.plan;
  const [pick, setPick] = useState<PlanId>(current === "basic" ? "pro" : current === "pro" ? "pro" : "basic");
  const [currency, setCurrency] = useState<Currency>("INR");
  const [note, setNote] = useState<string | null>(null);
  const plan = PLANS.find((p) => p.id === pick)!;
  const isCurrent = plan.id === current;
  const shorts = plan.videos[currency] * MOST_SHORTS;

  return (
    <main className="pb-48 pt-4">
      <ScreenHeader title="Plans" action={<UsageChip summary={summary} />} />

      <p className="rise text-[34px] font-bold leading-[1.05] tracking-[-0.045em]">
        Post every day,
        <br />
        <span className="text-ink-soft">film once a week.</span>
      </p>

      {/* Plan switch */}
      <div className="mt-7 grid grid-cols-2 gap-1 rounded-full border border-edge bg-surface p-1" role="radiogroup" aria-label="Plan">
        {PAID.map((p) => (
          <button
            key={p.id}
            type="button"
            role="radio"
            aria-checked={pick === p.id}
            onClick={() => setPick(p.id)}
            className={`flex items-center justify-center gap-1.5 rounded-full py-2.5 text-[14px] font-medium transition-colors ${pick === p.id ? "bg-ink text-bg" : "text-ink-soft"}`}
          >
            {p.name}
            {p.id === current && <span className="h-1.5 w-1.5 rounded-full bg-teal" aria-label="(your plan)" />}
          </button>
        ))}
      </div>

      {/* The concrete number: how much content this plan turns into */}
      <section key={plan.id} className="rise mt-6 rounded-[24px] border border-edge bg-surface p-5" aria-label={`${plan.name} plan`}>
        <p className="text-[13px] text-ink-soft">{plan.summary}</p>
        <div className="mt-3 flex items-baseline gap-2">
          <span className="num !text-[44px] !leading-none text-teal">{shorts}</span>
          <span className="text-[14px] text-ink-soft">Shorts a month, at most</span>
        </div>
        <div className="mt-4 flex h-8 items-end gap-[3px]" aria-hidden="true">
          {Array.from({ length: 30 }, (_, i) => (
            <span
              key={i}
              className={`flex-1 rounded-[3px] ${i < Math.min(30, Math.round(shorts / 4)) ? "bg-teal" : "bg-raised"}`}
              style={{ height: `${40 + ((i * 37) % 60)}%`, opacity: i < Math.min(30, Math.round(shorts / 4)) ? 0.4 + ((i * 13) % 6) / 10 : 1 }}
            />
          ))}
        </div>
        <p className="mt-2 font-mono text-[11px] text-ink-faint">{plan.videos[currency]} videos × up to {MOST_SHORTS} Shorts each</p>

        <ul className="mt-5 space-y-3 border-t border-edge pt-5 text-[14px]">
          {[`${plan.videos[currency]} videos a month, up to ${plan.minutes[currency]} minutes in total`, ...plan.features, "Clips and AI videos made on your phone"].map((f) => (
            <li key={f} className="flex gap-3">
              <span className="mt-0.5 text-teal"><IconCheck size={17} /></span>
              <span>{f}</span>
            </li>
          ))}
        </ul>
      </section>

      <p className="mt-5 text-center text-[12px] text-ink-faint">
        Prices in{" "}
        {(["INR", "USD"] as Currency[]).map((c, i) => (
          <span key={c}>
            {i > 0 && " · "}
            <button type="button" onClick={() => setCurrency(c)} aria-pressed={currency === c} className={currency === c ? "font-medium text-ink" : "underline"}>
              {c === "INR" ? "rupees" : "dollars"}
            </button>
          </span>
        ))}
        . Cancel any time from Google Play.
      </p>

      {/* Price and action, always in reach */}
      <div className="fixed inset-x-0 bottom-0 z-30 mx-auto max-w-[460px] px-4 lg:left-[240px] lg:max-w-[720px] pb-[max(14px,env(safe-area-inset-bottom))]">
        <div className="frost rounded-[26px] p-3">
          <div className="flex items-baseline justify-between px-2 pb-3 pt-1">
            <span>
              <span className="num !text-[24px]">{formatPrice(plan.price[currency], currency)}</span>
              <span className="text-[13px] text-ink-soft"> / month</span>
            </span>
            <span className="text-[12px] text-ink-faint">Billed monthly</span>
          </div>
          {note && <p role="status" className="mb-2.5 rounded-[14px] bg-raised px-3.5 py-2.5 text-[12.5px] text-ink-soft">{note}</p>}
          {isCurrent ? (
            <a href="https://play.google.com/store/account/subscriptions" className="btn btn-ghost w-full">Manage in Google Play</a>
          ) : (
            <button
              type="button"
              onClick={() => setNote("Subscriptions open in the Android app once closed testing ends. Your free video works now.")}
              className="btn btn-teal w-full"
            >
              {current === "pro" ? `Switch to ${plan.name}` : `Upgrade to ${plan.name}`}
            </button>
          )}
          <p className="mt-2.5 text-center text-[11.5px] text-ink-faint">
            <Link href="/privacy/" className="underline">Privacy</Link> · <Link href="/terms/" className="underline">Terms</Link>
          </p>
        </div>
      </div>
    </main>
  );
}
