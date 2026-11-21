"use client";

import Link from "next/link";
import { Ring, WeekBars } from "@/components/ui";
import type { Summary } from "@/lib/data";
import { PLANS } from "@/lib/plans";

export function UsageView({ summary }: { summary: Summary }) {
  const total = summary.videosLimit + summary.rolledOver;
  const today = (new Date().getDay() + 6) % 7;
  const weekTotal = summary.videosThisWeek.reduce((a, b) => a + b, 0);
  const hoursSaved = Math.round(((summary.piecesMade * 10) / 60) * 10) / 10; // ~10 minutes of writing per piece
  const planName = PLANS.find((p) => p.id === summary.plan)!.name;

  const rings = [
    { label: "Videos", value: total ? summary.videosUsed / total : 0, text: `${summary.videosUsed} / ${total}`, color: "var(--coral)", track: "rgba(255,159,107,0.16)" },
    { label: "Minutes", value: summary.minutesLimit ? summary.minutesUsed / summary.minutesLimit : 0, text: `${summary.minutesUsed} / ${summary.minutesLimit}`, color: "var(--teal)", track: "rgba(200,245,96,0.14)" },
    { label: "Rollover", value: summary.videosLimit ? summary.rolledOver / summary.videosLimit : 0, text: `+${summary.rolledOver} videos`, color: "var(--amber)", track: "rgba(255,200,87,0.16)" },
  ];

  return (
    <main>
      <header className="flex items-baseline justify-between pt-1">
        <h1 className="h-screen-title">Usage</h1>
        <Link href="/plan/" className="chip">{planName} plan</Link>
      </header>

      <section className="glass mt-4 p-5" aria-labelledby="plan-use">
        <h2 id="plan-use" className="h-card">This month</h2>
        <div className="mt-4 flex items-center gap-5">
          <div className="relative h-[118px] w-[118px] shrink-0" aria-hidden="true">
            <div className="absolute inset-0"><Ring value={rings[0].value} size={118} stroke={10} color={rings[0].color} track={rings[0].track} /></div>
            <div className="absolute inset-[15px]"><Ring value={rings[1].value} size={88} stroke={10} color={rings[1].color} track={rings[1].track} /></div>
            <div className="absolute inset-[30px]"><Ring value={rings[2].value} size={58} stroke={10} color={rings[2].color} track={rings[2].track} /></div>
          </div>
          <dl className="flex-1 space-y-3 text-[13px]">
            {rings.map((r) => (
              <div key={r.label} className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: r.color }} />
                <dt className="flex-1 font-semibold">{r.label}</dt>
                <dd className="text-ink-soft">{r.text}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section className="glass mt-4 p-5" aria-labelledby="week">
        <div className="flex items-baseline justify-between">
          <h2 id="week" className="h-card">Videos this week</h2>
          <span className="text-[12px] font-semibold text-ink-faint">{weekTotal}</span>
        </div>
        <div className="mt-4">
          <WeekBars values={summary.videosThisWeek} highlight={today} />
        </div>
      </section>

      <section className="glass mt-4 p-5" aria-labelledby="saved">
        <h2 id="saved" className="text-[12px] font-semibold text-ink-faint">Writing time saved so far</h2>
        <p className="mt-1"><span className="num">{hoursSaved}</span> <span className="text-[13px] font-semibold text-ink-soft">hours</span></p>
        <p className="mt-1 text-[12px] text-ink-faint">{summary.piecesMade} pieces made, at about 10 minutes of writing each</p>
      </section>
    </main>
  );
}
