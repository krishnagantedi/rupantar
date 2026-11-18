"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { IconBack, IconLink, IconMore, IconUpload } from "./icons";
import type { Project, ProjectStatus } from "@/lib/mock";

/* App mark: a play button turning into stacked lines (one video becomes many pieces) */
export function Mark({ size = 34 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 34 34" aria-hidden="true">
      <rect width="34" height="34" rx="11" fill="var(--teal)" />
      <path d="M10 10.8v12.4a1 1 0 0 0 1.5.9l5.2-3.1" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M11.5 10 21 15.7" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M20 19.5h5M20 23.5h3" stroke="#ffd9cf" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

export function ScreenHeader({ title, back = true, action }: { title: string; back?: boolean; action?: React.ReactNode }) {
  const router = useRouter();
  return (
    <header className="flex items-center gap-3 pb-4 pt-2">
      {back && (
        <button type="button" onClick={() => router.back()} aria-label="Back" className="-ml-1 flex h-10 w-10 items-center justify-center rounded-full hover:bg-white/60">
          <IconBack size={20} />
        </button>
      )}
      <h1 className="h-screen-title flex-1">{title}</h1>
      {action ?? (
        <span className="flex h-10 w-10 items-center justify-center text-ink-soft" aria-hidden="true">
          <IconMore size={20} />
        </span>
      )}
    </header>
  );
}

/* Progress ring, as on the reference's "Today's Progress" card */
export function Ring({
  value,
  size = 112,
  stroke = 11,
  color = "var(--teal)",
  track = "rgba(42,157,128,0.14)",
  children,
}: {
  value: number; // 0..1
  size?: number;
  stroke?: number;
  color?: string;
  track?: string;
  children?: React.ReactNode;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${c * Math.min(1, value)} ${c}`}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">{children}</div>
    </div>
  );
}

/* Rounded bars with one highlighted day, as on "Weekly Activity" */
export function WeekBars({ values, highlight, labels = ["M", "T", "W", "T", "F", "S", "S"] }: { values: number[]; highlight: number; labels?: string[] }) {
  const max = Math.max(...values);
  return (
    <div className="flex h-28 items-end justify-between gap-2" role="img" aria-label={`Pieces published per day: ${values.join(", ")}`}>
      {values.map((v, i) => (
        <div key={i} className="flex flex-1 flex-col items-center gap-2">
          <div className="flex h-20 w-full items-end justify-center">
            <div
              className="w-3 rounded-full"
              style={{ height: `${Math.max(14, (v / max) * 100)}%`, background: i === highlight ? "var(--teal)" : "rgba(29,43,40,0.1)" }}
            />
          </div>
          <span className={`text-[11px] font-semibold ${i === highlight ? "flex h-5 w-5 items-center justify-center rounded-full bg-teal text-white" : "text-ink-faint"}`}>
            {labels[i]}
          </span>
        </div>
      ))}
    </div>
  );
}

/* Smooth area line, as on "Calories Burned" */
export function AreaLine({ values, labels }: { values: number[]; labels: string[] }) {
  const w = 300;
  const h = 110;
  const max = Math.max(...values) * 1.1;
  const min = Math.min(...values) * 0.7;
  const pts = values.map((v, i) => [(i / (values.length - 1)) * w, h - ((v - min) / (max - min)) * h] as const);
  const d = pts.reduce((acc, [x, y], i) => {
    if (i === 0) return `M${x},${y}`;
    const [px, py] = pts[i - 1];
    const cx = (px + x) / 2;
    return `${acc} C${cx},${py} ${cx},${y} ${x},${y}`;
  }, "");
  const last = pts[pts.length - 1];
  return (
    <div role="img" aria-label={`Pieces created per week: ${values.join(", ")}`}>
      <svg viewBox={`0 0 ${w} ${h + 8}`} className="w-full overflow-visible" aria-hidden="true">
        <defs>
          <linearGradient id="area" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#f0806a" stopOpacity="0.32" />
            <stop offset="1" stopColor="#f0806a" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={`${d} L${w},${h + 8} L0,${h + 8} Z`} fill="url(#area)" />
        <path d={d} fill="none" stroke="#f0806a" strokeWidth="2.5" strokeLinecap="round" />
        <line x1={last[0]} x2={last[0]} y1={last[1]} y2={h + 8} stroke="#f0806a" strokeDasharray="3 4" strokeOpacity="0.6" />
        <circle cx={last[0]} cy={last[1]} r="5" fill="#fff" stroke="#f0806a" strokeWidth="2.5" />
      </svg>
      <div className="mt-2 flex justify-between text-[11px] font-semibold text-ink-faint">
        {labels.map((l, i) => (
          <span key={i}>{l}</span>
        ))}
      </div>
    </div>
  );
}

const TONES = {
  teal: { bg: "linear-gradient(135deg,#cdeee2,#a9dcc9)", fg: "#1f7c65" },
  coral: { bg: "linear-gradient(135deg,#fde3db,#f7c3b4)", fg: "#c9573f" },
  amber: { bg: "linear-gradient(135deg,#fdeccf,#f6d39a)", fg: "#a86a10" },
  plum: { bg: "linear-gradient(135deg,#ece4f8,#d4c3ef)", fg: "#6d4fa8" },
};

/* Project artwork: a soundwave of the video, drawn instead of using photos */
export function Thumb({ project, size = "md" }: { project: Project; size?: "md" | "lg" }) {
  const t = TONES[project.tone];
  const seed = project.id.length;
  const bars = Array.from({ length: size === "lg" ? 34 : 16 }, (_, i) => 0.25 + Math.abs(Math.sin((i + seed) * 1.7) * Math.cos(i * 0.6)) * 0.75);
  return (
    <div
      className={`relative overflow-hidden ${size === "lg" ? "h-44 rounded-[20px]" : "h-full min-h-[96px] w-[42%] shrink-0 rounded-[18px]"}`}
      style={{ background: t.bg }}
      aria-hidden="true"
    >
      <div className="absolute inset-x-4 top-1/2 flex -translate-y-1/2 items-center justify-between gap-[3px]">
        {bars.map((b, i) => (
          <span key={i} className="w-[3px] rounded-full" style={{ height: `${b * (size === "lg" ? 70 : 44)}px`, background: t.fg, opacity: 0.35 + b * 0.5 }} />
        ))}
      </div>
      <span className="absolute left-3 top-3 flex h-7 w-7 items-center justify-center rounded-full bg-white/75" style={{ color: t.fg }}>
        {project.source === "youtube" ? <IconLink size={15} /> : <IconUpload size={15} />}
      </span>
    </div>
  );
}

const WORKING = "bg-amber-tint text-[#8a5a0e]";
const STATUS: Record<ProjectStatus, { label: string; cls: string }> = {
  draft: { label: "Draft", cls: "bg-ink/5 text-ink-soft" },
  uploading: { label: "Uploading", cls: WORKING },
  transcribing: { label: "Transcribing", cls: WORKING },
  review: { label: "Check transcript", cls: "bg-plum-tint text-[#6d4fa8]" },
  generating: { label: "Writing", cls: WORKING },
  ready: { label: "Ready", cls: "bg-teal-tint text-teal-deep" },
  failed: { label: "Failed", cls: "bg-coral-tint text-[#b5503b]" },
  "needs-upload": { label: "Needs audio", cls: "bg-coral-tint text-[#b5503b]" },
};

export function StatusPill({ status }: { status: ProjectStatus }) {
  const s = STATUS[status];
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-bold ${s.cls}`}>{s.label}</span>;
}

/* Tinted round icon well, as on "Quick Actions" */
export function IconWell({ tone, children }: { tone: keyof typeof TONES; children: React.ReactNode }) {
  const bg = { teal: "var(--teal-tint)", coral: "var(--coral-tint)", amber: "var(--amber-tint)", plum: "var(--plum-tint)" }[tone];
  return (
    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px]" style={{ background: bg, color: TONES[tone].fg }}>
      {children}
    </span>
  );
}

export function CardLink({ href, children, className = "" }: { href: string; children: React.ReactNode; className?: string }) {
  return (
    <Link href={href} className={`glass block transition-colors hover:bg-white/80 ${className}`}>
      {children}
    </Link>
  );
}
