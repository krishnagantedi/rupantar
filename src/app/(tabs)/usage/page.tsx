"use client";

import { useState } from "react";
import { AreaLine, Ring } from "@/components/ui";
import { USAGE } from "@/lib/mock";

const RANGES = ["Week", "Month", "Year"] as const;

export default function Usage() {
  const [range, setRange] = useState<(typeof RANGES)[number]>("Week");
  const weeks = USAGE.piecesByWeek;
  const now = weeks[weeks.length - 1];
  const prev = weeks[weeks.length - 2];
  const change = Math.round(((now - prev) / prev) * 100);
  const total = USAGE.videosLimit + USAGE.rolledOver;

  const rings = [
    { label: "Videos", value: USAGE.videosUsed / total, text: `${USAGE.videosUsed} / ${total}`, color: "var(--coral)", track: "rgba(240,128,106,0.15)" },
    { label: "Minutes", value: USAGE.minutesUsed / USAGE.minutesLimit, text: `${USAGE.minutesUsed} / ${USAGE.minutesLimit}`, color: "var(--teal)", track: "rgba(42,157,128,0.15)" },
    { label: "Rollover", value: USAGE.rolledOver / USAGE.videosLimit, text: `+${USAGE.rolledOver} videos`, color: "var(--amber)", track: "rgba(242,165,65,0.18)" },
  ];

  return (
    <main>
      <header className="pt-1">
        <h1 className="h-screen-title">Usage</h1>
      </header>

      <div className="glass mt-4 flex gap-1 p-1 !rounded-full" role="group" aria-label="Range">
        {RANGES.map((r) => (
          <button
            key={r}
            type="button"
            aria-pressed={range === r}
            onClick={() => setRange(r)}
            className={`flex-1 rounded-full py-2 text-[13px] font-bold ${range === r ? "bg-teal text-white" : "text-ink-soft"}`}
          >
            {r}
          </button>
        ))}
      </div>

      <section className="glass mt-4 p-5" aria-labelledby="pieces">
        <h2 id="pieces" className="text-[12px] font-semibold text-ink-faint">Pieces created this week</h2>
        <p className="mt-1 flex items-baseline gap-1.5">
          <span className="num">{now}</span>
          <span className="text-[13px] font-semibold text-ink-soft">pieces</span>
        </p>
        <p className="mt-1 text-[12px] font-bold text-teal">{change >= 0 ? "▲" : "▼"} {Math.abs(change)}% vs last week</p>
        <div className="mt-4">
          <AreaLine values={weeks} labels={["W1", "W2", "W3", "W4", "W5", "W6", "W7", "Now"]} />
        </div>
        {range !== "Week" && <p className="mt-3 text-[12px] text-ink-faint">Showing weekly totals. Monthly and yearly views fill in as you keep using Rupantar.</p>}
      </section>

      <section className="glass mt-4 p-5" aria-labelledby="plan-use">
        <h2 id="plan-use" className="h-card">Your plan this month</h2>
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

      <section className="glass mt-4 flex items-center gap-4 p-5" aria-labelledby="saved">
        <div className="flex-1">
          <h2 id="saved" className="text-[12px] font-semibold text-ink-faint">Time saved this month</h2>
          <p className="mt-1"><span className="num">10.7</span> <span className="text-[13px] font-semibold text-ink-soft">hours</span></p>
          <p className="mt-1 text-[12px] text-ink-faint">Based on 10 minutes of writing per piece</p>
        </div>
        <div className="flex h-14 items-end gap-1.5" aria-hidden="true">
          {[5, 8, 6, 10, 7, 12, 9, 14].map((h, i) => (
            <span key={i} className="w-2 rounded-full" style={{ height: `${h * 4}px`, background: i % 2 ? "var(--coral)" : "var(--teal)", opacity: 0.85 }} />
          ))}
        </div>
      </section>
    </main>
  );
}
