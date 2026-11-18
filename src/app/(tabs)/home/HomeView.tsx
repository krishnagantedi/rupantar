"use client";

import Link from "next/link";
import { IconBell, IconChevron, IconGlobe, IconLink, IconRupee, IconUpload } from "@/components/icons";
import { IconWell, Ring, StatusPill, Thumb, WeekBars } from "@/components/ui";
import type { Project } from "@/lib/mock";
import { languageOf, usePrefs } from "@/lib/prefs";
import type { Summary } from "@/lib/data";

export function HomeView({ summary, latest }: { summary: Summary; latest: Project | null }) {
  const { language, name } = usePrefs();
  const lang = languageOf(language);
  const total = summary.videosLimit + summary.rolledOver;
  const pct = total ? summary.videosUsed / total : 0;
  const today = (new Date().getDay() + 6) % 7; // Monday = 0
  const weekTotal = summary.videosThisWeek.reduce((a, b) => a + b, 0);
  const first = name?.split(" ")[0];

  return (
    <main>
      <header className="flex items-center gap-3">
        <div className="flex-1">
          <h1 className="text-[1.25rem] font-extrabold tracking-[-0.01em]">Hi{first ? `, ${first}` : " there"} 👋</h1>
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
              ["var(--teal)", "Videos", `${summary.videosUsed} of ${total}`],
              ["var(--coral)", "Minutes", `${summary.minutesUsed} of ${summary.minutesLimit}`],
              ["var(--amber)", "Pieces made", `${summary.piecesMade}`],
              ["var(--plum)", "Rolled over", `+${summary.rolledOver} videos`],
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
          <h2 id="week" className="h-card">Videos this week</h2>
          <span className="text-[12px] font-semibold text-ink-faint">{weekTotal} {weekTotal === 1 ? "video" : "videos"}</span>
        </div>
        <div className="mt-4">
          <WeekBars values={summary.videosThisWeek} highlight={today} />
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
          {latest && <Link href="/projects/" className="text-[12px] font-bold text-teal">See all</Link>}
        </div>
        {latest ? (
          <Link href={`/project/${latest.id}/`} className="glass mt-3 flex gap-3 p-2.5 hover:bg-white/80">
            <Thumb project={latest} />
            <div className="flex flex-1 flex-col justify-center py-1 pr-1">
              <span className="self-start"><StatusPill status={latest.status} /></span>
              <p className="mt-2 text-[14px] font-bold leading-snug">{latest.title}</p>
              <p className="mt-1 text-[12px] text-ink-faint">{latest.status === "ready" ? `${latest.shorts} Shorts, ${latest.posts} posts` : latest.when}</p>
            </div>
            <span className="self-center text-ink-faint"><IconChevron size={18} /></span>
          </Link>
        ) : (
          <div className="glass mt-3 p-5 text-center">
            <p className="text-[14px] font-bold">No videos yet</p>
            <p className="mt-1 text-[13px] text-ink-soft">Bring your first video, or see what a finished week looks like.</p>
            <div className="mt-4 flex justify-center gap-2">
              <Link href="/new/" className="btn btn-teal btn-sm">New video</Link>
              <Link href="/project/sample/" className="btn btn-ghost btn-sm">See a sample</Link>
            </div>
          </div>
        )}
      </section>
    </main>
  );
}
