"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { IconPlus, IconSearch } from "@/components/icons";
import { Thumb } from "@/components/ui";
import { UsageBanner, UsageChip } from "@/components/UsageSheet";
import type { Summary } from "@/lib/data";
import type { Project, ProjectStatus } from "@/lib/mock";

const FILTERS: { id: "all" | "ready" | "working" | "attention"; label: string }[] = [
  { id: "all", label: "All" },
  { id: "ready", label: "Ready" },
  { id: "working", label: "In progress" },
  { id: "attention", label: "Needs you" },
];

const WORKING: ProjectStatus[] = ["draft", "uploading", "transcribing", "generating"];
const ATTENTION: ProjectStatus[] = ["review", "failed", "needs-upload"];

/* What a project is doing, in the order the steps happen */
const STEP: Partial<Record<ProjectStatus, { label: string }>> = {
  draft: { label: "Starting" },
  uploading: { label: "Uploading" },
  transcribing: { label: "Transcribing" },
  generating: { label: "Writing your week" },
};
const NEEDS: Partial<Record<ProjectStatus, string>> = {
  review: "Check the transcript",
  failed: "Didn't finish. Tap to retry",
  "needs-upload": "Upload the audio again",
};

export function ProjectsView({ projects, summary }: { projects: Project[]; summary: Summary }) {
  const router = useRouter();
  const [filter, setFilter] = useState<(typeof FILTERS)[number]["id"]>("all");
  const [q, setQ] = useState("");
  const [searching, setSearching] = useState(false);
  const anyWorking = projects.some((p) => WORKING.includes(p.status));

  // Keep progress moving on screen while something is being made
  useEffect(() => {
    if (!anyWorking) return;
    const t = window.setInterval(() => router.refresh(), 8000);
    return () => window.clearInterval(t);
  }, [anyWorking, router]);

  const list = useMemo(
    () =>
      projects.filter((p) => {
        const ok =
          filter === "all" ||
          (filter === "ready" && p.status === "ready") ||
          (filter === "working" && WORKING.includes(p.status)) ||
          (filter === "attention" && ATTENTION.includes(p.status));
        return ok && p.title.toLowerCase().includes(q.trim().toLowerCase());
      }),
    [projects, filter, q],
  );

  return (
    <main>
      <header className="flex items-center gap-2 pt-2">
        <h1 className="h-large flex-1">Projects</h1>
        <button
          type="button"
          onClick={() => setSearching((v) => !v)}
          aria-pressed={searching}
          aria-label="Search projects"
          className={`flex h-9 w-9 items-center justify-center rounded-full border border-edge ${searching ? "bg-ink text-bg" : "bg-surface text-ink-soft"}`}
        >
          <IconSearch size={16} />
        </button>
        <UsageChip summary={summary} />
      </header>

      <UsageBanner summary={summary} />

      {searching && (
        <input
          autoFocus
          className="field mt-4 !min-h-[44px]"
          placeholder="Search by title"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          aria-label="Search by title"
        />
      )}

      {projects.length > 0 && (
        <div className="-mx-5 mt-4 flex gap-1.5 overflow-x-auto px-5 pb-1 [scrollbar-width:none]" role="group" aria-label="Filter">
          {FILTERS.map((f) => (
            <button key={f.id} type="button" className="chip" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>
              {f.label}
            </button>
          ))}
        </div>
      )}

      {projects.length === 0 ? (
        <section className="mt-6">
          <Link href="/new/" className="flex aspect-[16/10] flex-col lg:mx-auto lg:aspect-[16/7] lg:max-w-[720px] items-center justify-center gap-3 rounded-[22px] border border-dashed border-edge-strong bg-surface/60">
            <span className="flex h-12 w-12 items-center justify-center rounded-[14px] bg-teal text-on-accent"><IconPlus size={22} /></span>
            <span className="text-[15px] font-semibold">Bring your first video</span>
          </Link>
          <p className="mt-4 text-center text-[13px] text-ink-soft">
            Not sure yet? <Link href="/project/sample/" className="font-medium text-teal">See a finished week</Link>
          </p>
        </section>
      ) : (
        <ul className="mt-4 grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 lg:mt-6 lg:grid-cols-4 lg:gap-x-5 lg:gap-y-8">
          {list.map((p, i) => (
            <li key={p.id} className="rise" style={{ animationDelay: `${Math.min(i, 8) * 40}ms` }}>
              <Card p={p} />
            </li>
          ))}
          {list.length === 0 && (
            <li className="col-span-full rounded-[20px] border border-edge bg-surface p-5 text-center text-[13px] text-ink-soft">
              Nothing here. Try another filter.
            </li>
          )}
        </ul>
      )}
    </main>
  );
}

function Card({ p }: { p: Project }) {
  const step = STEP[p.status];
  const needs = NEEDS[p.status];
  return (
    <Link href={`/project/${p.id}/`} className="group block">
      <div className="relative aspect-[16/11] overflow-hidden rounded-[18px] border border-edge transition-transform group-active:scale-[0.97]">
        <div className={`absolute inset-0 flex ${step ? "opacity-40" : ""}`}>
          <Thumb project={p} size="fill" />
        </div>
        {step && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-bg/40">
            <span className="relative flex h-14 w-14 items-center justify-center">
              <svg viewBox="0 0 56 56" className="absolute inset-0 animate-[orbit_1.4s_linear_infinite]" aria-hidden="true">
                <circle cx="28" cy="28" r="24" fill="none" stroke="rgba(255,255,255,.1)" strokeWidth="4" />
                <circle cx="28" cy="28" r="24" fill="none" stroke="var(--teal)" strokeWidth="4" strokeLinecap="round" strokeDasharray="40 151" />
              </svg>
              <span className="h-2 w-2 animate-pulse rounded-full bg-teal" />
            </span>
          </div>
        )}
        {p.status === "ready" && (
          <span className="absolute bottom-2 left-2 rounded-full bg-bg/75 px-2 py-0.5 font-mono text-[10.5px] text-ink backdrop-blur">
            {p.shorts} Shorts
          </span>
        )}
        {needs && <span className="absolute right-2 top-2 h-2.5 w-2.5 rounded-full bg-amber ring-2 ring-bg" aria-hidden="true" />}
      </div>
      <p className="mt-2 line-clamp-2 text-[13.5px] font-semibold leading-snug tracking-[-0.01em]">{p.title}</p>
      <p className={`mt-0.5 truncate text-[12px] ${step ? "text-teal" : needs ? "text-amber" : "text-ink-faint"}`}>
        {step ? `${step.label}…` : needs ?? `${p.durationMin ? `${p.durationMin} min · ` : ""}${p.when}`}
      </p>
    </Link>
  );
}
