import "server-only";
import type { LangId, WritingStyle } from "@/lib/prefs";
import { PLANS, type PlanId } from "@/lib/plans";
import type { Pack, Project, ProjectStatus } from "@/lib/mock";
import { createClient } from "@/lib/supabase/server";

const TONES: Project["tone"][] = ["teal", "coral", "amber", "plum"];

type ProjectRow = {
  id: string;
  title: string;
  source_type: "youtube" | "upload" | "prompt";
  duration_sec: number | null;
  status: ProjectStatus;
  created_at: string;
  content_language: LangId;
  writing_style: WritingStyle;
};

function whenLabel(iso: string) {
  const d = new Date(iso);
  const today = new Date();
  if (d.toDateString() === today.toDateString()) return "Today";
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

function toProject(r: ProjectRow): Project {
  const hash = [...r.id].reduce((n, c) => n + c.charCodeAt(0), 0);
  return {
    id: r.id,
    title: r.title,
    source: r.source_type,
    durationMin: r.duration_sec ? Math.round(r.duration_sec / 60) : 0,
    status: r.status,
    when: whenLabel(r.created_at),
    shorts: r.status === "ready" ? 10 : 0,
    posts: r.status === "ready" ? 6 : 0,
    tone: TONES[hash % TONES.length],
  };
}

const PROJECT_COLUMNS = "id, title, source_type, duration_sec, status, created_at, content_language, writing_style";

export async function getProjects(): Promise<Project[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("projects").select(PROJECT_COLUMNS).order("created_at", { ascending: false }).limit(100);
  return (data ?? []).map((r) => toProject(r as ProjectRow));
}

export type Segment = { at: string; start: number; end: number; text: string };

export type ProjectDetail = {
  project: Project;
  language: LangId;
  style: WritingStyle;
  pack: Pack | null;
  segments: Segment[] | null;
  error: string | null;
};

export async function getProject(id: string): Promise<ProjectDetail | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("projects").select(`${PROJECT_COLUMNS}, error`).eq("id", id).maybeSingle();
  if (!data) return null;
  const row = data as ProjectRow & { error: string | null };

  let segments: Segment[] | null = null;
  if (row.status === "review") {
    const { data: tr } = await supabase.from("transcripts").select("segments, edited_segments").eq("project_id", id).maybeSingle();
    segments = ((tr?.edited_segments ?? tr?.segments) as Segment[] | null) ?? [];
  }

  let pack: Pack | null = null;
  if (row.status === "ready") {
    const [{ data: gen }, { data: tr }] = await Promise.all([
      supabase.from("generations").select("output").eq("project_id", id).order("created_at", { ascending: false }).limit(1).maybeSingle(),
      supabase.from("transcripts").select("segments, edited_segments").eq("project_id", id).maybeSingle(),
    ]);
    if (gen?.output) {
      const out = gen.output as Omit<Pack, "transcript">;
      const segs = ((tr?.edited_segments ?? tr?.segments) as Segment[] | null) ?? [];
      // A real transcript exists in one writing style, so every style field shows the same text
      pack = { ...out, transcript: segs.map((x) => ({ at: x.at, native: x.text, roman: x.text, mixed: x.text })) };
      segments = segs;
    }
  }
  return { project: toProject(row), language: row.content_language, style: row.writing_style, pack, segments, error: row.error };
}

export type Summary = {
  plan: PlanId;
  videosUsed: number;
  videosLimit: number;
  rolledOver: number;
  minutesUsed: number;
  minutesLimit: number;
  piecesMade: number;
  videosThisWeek: number[]; // Mon..Sun
  renewsOn: string | null;
};

function monthStart(d = new Date()) {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)).toISOString().slice(0, 10);
}

export async function getSummary(): Promise<Summary> {
  const supabase = await createClient();
  const now = new Date();
  const monday = new Date(now);
  monday.setHours(0, 0, 0, 0);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));

  const [{ data: sub }, { data: usage }, { data: week }, { count: readyCount }] = await Promise.all([
    supabase.from("subscriptions").select("plan, status, current_period_end").maybeSingle(),
    supabase.from("usage").select("videos_used, minutes_used, rolled_over").eq("period_start", monthStart(now)).maybeSingle(),
    supabase.from("projects").select("created_at").gte("created_at", monday.toISOString()),
    supabase.from("projects").select("id", { count: "exact", head: true }).eq("status", "ready"),
  ]);

  const active = sub && ["active", "grace", "cancelled"].includes(sub.status);
  const plan = (active ? sub.plan : "free") as PlanId;
  const def = PLANS.find((p) => p.id === plan)!;

  const videosThisWeek = [0, 0, 0, 0, 0, 0, 0];
  for (const r of week ?? []) videosThisWeek[(new Date(r.created_at).getDay() + 6) % 7] += 1;

  return {
    plan,
    videosUsed: usage?.videos_used ?? 0,
    videosLimit: def.videos.INR,
    rolledOver: usage?.rolled_over ?? 0,
    minutesUsed: usage?.minutes_used ?? 0,
    minutesLimit: def.minutes.INR,
    piecesMade: (readyCount ?? 0) * 24,
    videosThisWeek,
    renewsOn: active && sub.current_period_end ? new Date(sub.current_period_end).toLocaleDateString("en-IN", { day: "numeric", month: "long" }) : null,
  };
}
