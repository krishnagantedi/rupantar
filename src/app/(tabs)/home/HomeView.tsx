"use client";

import Link from "next/link";
import { IconChevron, IconGlobe, IconLink, IconPlay, IconSpark, IconUpload } from "@/components/icons";
import { StatusPill, Thumb } from "@/components/ui";
import type { Project } from "@/lib/mock";
import { languageOf, usePrefs } from "@/lib/prefs";
import type { Summary } from "@/lib/data";

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

export function HomeView({ summary, latest }: { summary: Summary; latest: Project | null }) {
  const { language, name } = usePrefs();
  const lang = languageOf(language);
  const total = summary.videosLimit + summary.rolledOver;
  const left = Math.max(0, total - summary.videosUsed);
  const pct = total ? Math.min(1, summary.videosUsed / total) : 0;
  const first = name?.split(" ")[0];

  return (
    <main>
      <header className="rise flex items-start gap-3 pt-2">
        <div className="flex-1">
          <p className="font-mono text-[11.5px] tracking-[0.02em] text-ink-faint">
            {greeting()}
            {first ? `, ${first}` : ""}
          </p>
          <h1 className="h-large mt-1">What are we making?</h1>
        </div>
        <Link href="/plan/" className="mt-1 flex items-center gap-1.5 rounded-full border border-edge bg-surface px-3 py-1.5 font-mono text-[12px] text-ink" aria-label={`${left} videos left this month. Plans`}>
          <span className="text-teal"><IconSpark size={13} /></span>
          {left} left
        </Link>
      </header>

      {/* The one thing people come here to do */}
      <section className="rise glass mt-6 overflow-hidden p-5 [animation-delay:60ms]" aria-labelledby="bring">
        <h2 id="bring" className="text-[17px] font-semibold tracking-[-0.02em]">Bring a long video</h2>
        <p className="mt-1 text-[13px] text-ink-soft">A podcast, a vlog or a talk. Rupantar writes your week from it.</p>
        <div className="mt-4 grid grid-cols-2 gap-2.5">
          <Link href="/new/#link" className="flex flex-col gap-3 rounded-[16px] border border-edge bg-raised p-3.5 transition-colors hover:border-edge-strong active:scale-[0.98]">
            <span className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-[#ff0033] text-white"><IconPlay size={16} /></span>
            <span className="text-[13.5px] font-semibold leading-tight">From my YouTube</span>
          </Link>
          <Link href="/new/" className="flex flex-col gap-3 rounded-[16px] border border-edge bg-raised p-3.5 transition-colors hover:border-edge-strong active:scale-[0.98]">
            <span className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-teal text-on-accent"><IconUpload size={17} /></span>
            <span className="text-[13.5px] font-semibold leading-tight">Upload a file</span>
          </Link>
        </div>
        <Link href="/language/" className="mt-3 flex items-center gap-2 text-[12.5px] text-ink-soft">
          <IconGlobe size={14} /> Writing in <span className="font-semibold text-ink">{lang.name}</span>
          <span className="ml-auto text-ink-faint"><IconChevron size={15} /></span>
        </Link>
      </section>

      {/* This month, as one compact strip */}
      <section className="rise glass mt-3 p-4 [animation-delay:120ms]" aria-label="This month">
        <div className="flex items-baseline justify-between">
          <span className="label">THIS MONTH</span>
          <span className="font-mono text-[11.5px] text-ink-faint">{Math.round(pct * 100)}% used</span>
        </div>
        <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-raised">
          <div className="h-full rounded-full bg-teal" style={{ width: `${Math.max(2, pct * 100)}%` }} />
        </div>
        <dl className="mt-4 grid grid-cols-3 gap-2">
          {[
            ["Videos", `${summary.videosUsed}/${total}`],
            ["Minutes", `${summary.minutesUsed}`],
            ["Pieces", `${summary.piecesMade}`],
          ].map(([k, v]) => (
            <div key={k}>
              <dt className="text-[11.5px] text-ink-faint">{k}</dt>
              <dd className="num mt-0.5 !text-[20px]">{v}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="rise mt-7 [animation-delay:180ms]" aria-labelledby="latest">
        <div className="flex items-baseline justify-between">
          <h2 id="latest" className="h-card">Latest</h2>
          {latest && <Link href="/projects/" className="text-[13px] font-medium text-teal">See all</Link>}
        </div>
        {latest ? (
          <Link href={`/project/${latest.id}/`} className="glass mt-3 flex gap-3 p-2.5 transition-colors hover:border-edge-strong">
            <Thumb project={latest} />
            <div className="flex flex-1 flex-col justify-center py-1 pr-1">
              <span className="self-start"><StatusPill status={latest.status} /></span>
              <p className="mt-2 text-[14px] font-semibold leading-snug tracking-[-0.01em]">{latest.title}</p>
              <p className="mt-1 font-mono text-[11.5px] text-ink-faint">{latest.status === "ready" ? `${latest.shorts} Shorts · ${latest.posts} posts` : latest.when}</p>
            </div>
            <span className="self-center text-ink-faint"><IconChevron size={18} /></span>
          </Link>
        ) : (
          <div className="glass mt-3 p-5">
            <p className="text-[14px] font-semibold">No videos yet</p>
            <p className="mt-1 text-[13px] text-ink-soft">Bring your first video above, or see what a finished week looks like.</p>
            <Link href="/project/sample/" className="btn btn-ghost btn-sm mt-4">
              <IconLink size={15} /> See a sample week
            </Link>
          </div>
        )}
      </section>
    </main>
  );
}
