"use client";

import Link from "next/link";
import { IconBell, IconChevron, IconGlobe, IconLink, IconRupee, IconUpload } from "@/components/icons";
import { IconWell, Ring, StatusPill, Thumb, WeekBars } from "@/components/ui";
import { PROJECTS, USAGE } from "@/lib/mock";
import { languageOf, usePrefs } from "@/lib/prefs";

export default function Home() {
  const { language } = usePrefs();
  const lang = languageOf(language);
  const total = USAGE.videosLimit + USAGE.rolledOver;
  const pct = USAGE.videosUsed / total;
  const today = (new Date().getDay() + 6) % 7; // Monday = 0
  const latest = PROJECTS[0];

  return (
    <main>
      <header className="flex items-center gap-3">
        <div className="flex-1">
          <h1 className="text-[1.25rem] font-extrabold tracking-[-0.01em]">Hi there 👋</h1>
          <p className="text-[13px] text-ink-soft">Ready to make this week&rsquo;s content?</p>
        </div>
        <Link href="/language/" className="chip" aria-label={`Language: ${lang.name}. Change`}>
          <IconGlobe size={15} /> {lang.name}
        </Link>
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white/60 text-ink-soft" aria-hidden="true">
          <IconBell size={19} />
        </span>
      </header>

      <section className="glass mt-6 p-5" aria-labelledby="month">
        <h2 id="month" className="h-card">This month</h2>
        <div className="mt-4 flex items-center gap-5">
          <Ring value={pct}>
            <span className="num">{Math.round(pct * 100)}%</span>
            <span className="text-[10.5px] font-semibold text-ink-faint">of videos</span>
          </Ring>
          <dl className="flex-1 space-y-2.5 text-[13px]">
            {[
              ["var(--teal)", "Videos", `${USAGE.videosUsed} of ${total}`],
              ["var(--coral)", "Minutes", `${USAGE.minutesUsed} of ${USAGE.minutesLimit}`],
              ["var(--amber)", "Pieces made", "64"],
              ["var(--plum)", "Rolled over", `+${USAGE.rolledOver} videos`],
            ].map(([c, k, v]) => (
              <div key={k} className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full" style={{ background: c }} />
                <dt className="flex-1 text-ink-soft">{k}</dt>
                <dd className="font-bold">{v}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section className="glass mt-4 p-5" aria-labelledby="week">
        <div className="flex items-baseline justify-between">
          <h2 id="week" className="h-card">Posted this week</h2>
          <span className="text-[12px] font-semibold text-ink-faint">29 pieces</span>
        </div>
        <div className="mt-4">
          <WeekBars values={USAGE.piecesThisWeek} highlight={today} />
        </div>
      </section>

      <section className="mt-6" aria-labelledby="quick">
        <h2 id="quick" className="h-card">Quick actions</h2>
        <div className="mt-3 grid grid-cols-2 gap-3">
          {[
            { href: "/new/", tone: "teal", Icon: IconLink, label: "Paste a link" },
            { href: "/new/#upload", tone: "coral", Icon: IconUpload, label: "Upload audio" },
            { href: "/language/", tone: "plum", Icon: IconGlobe, label: "Change language" },
            { href: "/plan/", tone: "amber", Icon: IconRupee, label: "Plan & billing" },
          ].map(({ href, tone, Icon, label }) => (
            <Link key={label} href={href} className="glass flex items-center gap-3 p-3 hover:bg-white/80">
              <IconWell tone={tone as "teal"}>
                <Icon size={19} />
              </IconWell>
              <span className="text-[13px] font-bold leading-tight">{label}</span>
            </Link>
          ))}
        </div>
      </section>

      <section className="mt-6" aria-labelledby="latest">
        <div className="flex items-baseline justify-between">
          <h2 id="latest" className="h-card">Latest project</h2>
          <Link href="/projects/" className="text-[12px] font-bold text-teal">See all</Link>
        </div>
        <Link href={`/project/${latest.id}/`} className="glass mt-3 flex gap-3 p-2.5 hover:bg-white/80">
          <Thumb project={latest} />
          <div className="flex flex-1 flex-col justify-center py-1 pr-1">
            <span className="self-start"><StatusPill status={latest.status} /></span>
            <p className="mt-2 text-[14px] font-bold leading-snug">{latest.title}</p>
            <p className="mt-1 text-[12px] text-ink-faint">{latest.shorts} Shorts, {latest.posts} posts</p>
          </div>
          <span className="self-center text-ink-faint"><IconChevron size={18} /></span>
        </Link>
      </section>
    </main>
  );
}
