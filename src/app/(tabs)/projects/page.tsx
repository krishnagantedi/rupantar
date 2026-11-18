"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { IconArrow, IconSearch, IconSliders } from "@/components/icons";
import { StatusPill, Thumb } from "@/components/ui";
import { PROJECTS, type ProjectStatus } from "@/lib/mock";

const FILTERS: { id: "all" | ProjectStatus | "working"; label: string }[] = [
  { id: "all", label: "All" },
  { id: "ready", label: "Ready" },
  { id: "working", label: "In progress" },
  { id: "needs-upload", label: "Needs audio" },
];

export default function Projects() {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["id"]>("all");
  const [q, setQ] = useState("");

  const list = useMemo(
    () =>
      PROJECTS.filter((p) => {
        const matchesFilter =
          filter === "all" || (filter === "working" ? p.status === "generating" || p.status === "transcribing" : p.status === filter);
        return matchesFilter && p.title.toLowerCase().includes(q.trim().toLowerCase());
      }),
    [filter, q],
  );

  return (
    <main>
      <header className="flex items-center justify-between pt-1">
        <h1 className="h-screen-title">Projects</h1>
        <span className="text-[12px] font-semibold text-ink-faint">{PROJECTS.length} videos</span>
      </header>

      <div className="mt-4 flex gap-2">
        <label className="relative flex-1">
          <span className="sr-only">Search projects</span>
          <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-faint"><IconSearch size={18} /></span>
          <input className="field !min-h-[46px] !pl-10" placeholder="Search projects…" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <span className="glass flex h-[46px] w-[46px] items-center justify-center !rounded-[16px] text-ink-soft" aria-hidden="true">
          <IconSliders size={19} />
        </span>
      </div>

      <div className="-mx-5 mt-4 flex gap-2 overflow-x-auto px-5 pb-1" role="group" aria-label="Filter">
        {FILTERS.map((f) => (
          <button key={f.id} type="button" className="chip" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>
            {f.label}
          </button>
        ))}
      </div>

      <ul className="mt-5 flex flex-col gap-3">
        {list.map((p) => (
          <li key={p.id}>
            <Link href={`/project/${p.id}/`} className="glass flex min-h-[124px] gap-3 p-2.5 hover:bg-white/80">
              <div className="flex flex-1 flex-col justify-between py-1.5 pl-2">
                <div>
                  <p className="text-[15px] font-extrabold leading-snug">{p.title}</p>
                  <p className="mt-1 text-[12px] text-ink-faint">
                    {p.durationMin} min, {p.when}
                  </p>
                </div>
                <div className="mt-3 flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-ink"><IconArrow size={15} /></span>
                  <StatusPill status={p.status} />
                </div>
              </div>
              <Thumb project={p} />
            </Link>
          </li>
        ))}
        {list.length === 0 && (
          <li className="glass p-6 text-center text-[14px] text-ink-soft">
            No projects match. Try another filter, or <Link href="/new/" className="font-bold text-teal">bring a new video</Link>.
          </li>
        )}
      </ul>
    </main>
  );
}
