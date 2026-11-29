import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { listFiles } from "@/lib/server/store";

// The AI videos this account has made whose plan and voice are still kept, so the app can make them again for
// free (after a reinstall, or on a new phone). Newest first.
export async function GET() {
  const supabase = await createClient();
  const { data: me } = await supabase.auth.getClaims();
  const user = me?.claims?.sub as string | undefined;
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  const kept = new Set((await listFiles(`renders/${user}/`).catch(() => [])).map((f) => f.pathname.split("/").pop()!.replace(/\.json$/, "")));
  const { data: events } = await supabase
    .from("ai_events")
    .select("video, kind, project_id, detail, created_at")
    .eq("user_id", user)
    .in("kind", ["ai_video", "explainer"])
    .order("created_at", { ascending: false })
    .limit(200);
  const rows = (events ?? []).filter((e) => e.video && kept.has(e.video));
  const projectIds = [...new Set(rows.map((r) => r.project_id).filter(Boolean))] as string[];
  const titles = new Map<string, string>();
  const hooks = new Map<string, string[]>();
  if (projectIds.length) {
    const { data: projects } = await supabase.from("projects").select("id, title").in("id", projectIds);
    for (const p of projects ?? []) titles.set(p.id, p.title ?? "");
    const { data: gens } = await supabase.from("generations").select("project_id, output, created_at").in("project_id", projectIds).order("created_at", { ascending: false });
    for (const g of gens ?? []) {
      if (hooks.has(g.project_id)) continue;
      const shorts = ((g.output as { shorts?: { hook?: string }[] } | null)?.shorts ?? []).map((s) => s.hook ?? "");
      hooks.set(g.project_id, shorts);
    }
  }
  const seen = new Set<string>();
  const videos = rows
    .filter((r) => (seen.has(r.video!) ? false : (seen.add(r.video!), true)))
    .map((r) => {
      const shortIndex = Number((r.detail as { short?: number } | null)?.short ?? 0);
      return {
        videoId: r.video!,
        kind: r.kind,
        projectId: r.project_id ?? "",
        projectTitle: titles.get(r.project_id ?? "") ?? "",
        shortIndex,
        title: hooks.get(r.project_id ?? "")?.[shortIndex] || titles.get(r.project_id ?? "") || "AI video",
        madeAt: r.created_at,
      };
    });
  return NextResponse.json({ videos });
}
