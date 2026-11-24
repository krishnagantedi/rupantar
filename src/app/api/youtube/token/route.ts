import { NextResponse } from "next/server";
import type { WeekOutput } from "@/lib/server/generation";
import { accessToken } from "@/lib/server/youtube";
import { createAdmin, createClient } from "@/lib/supabase/server";

/** An upload token plus a ready title, description and tags for one Short */
export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const body = (await request.json().catch(() => ({}))) as { projectId?: string; shortIndex?: number; madeAt?: number };

  let title = "";
  let description = "";
  let tags: string[] = [];
  if (body.projectId) {
    // Row-level security: only the owner's project is found
    const { data: project } = await supabase.from("projects").select("id, title").eq("id", body.projectId).maybeSingle();
    if (project) {
      const { data: gen } = await createAdmin().from("generations").select("output").eq("project_id", project.id).order("created_at", { ascending: false }).limit(1).maybeSingle();
      const out = gen?.output as WeekOutput | undefined;
      const s = out?.shorts?.[body.shortIndex ?? 0];
      tags = (out?.hashtags ?? []).map((h) => h.replace(/^#/, "")).slice(0, 8);
      if (s) {
        title = s.hook.replace(/\s+/g, " ").trim();
        description = [s.caption || s.body, "", tags.map((t) => `#${t}`).join(" "), "#Shorts"].join("\n").trim();
      }
      // Free music that asks for a credit: the AI video made for this Short just before this one was saved
      const before = new Date((body.madeAt ?? Date.now()) + 60_000).toISOString();
      const { data: made } = await createAdmin().from("ai_events").select("detail").eq("project_id", project.id).in("kind", ["ai_video", "explainer"]).lte("created_at", before).order("created_at", { ascending: false }).limit(10);
      const mine = (made ?? []).find((e) => (e.detail as { short?: number })?.short === (body.shortIndex ?? 0));
      const credit = (mine?.detail as { musicCredit?: string } | undefined)?.musicCredit;
      if (credit) description = `${description}\n\n${credit}`.trim();
    }
  }
  if (title.length > 95) title = `${title.slice(0, 92).replace(/\s+\S*$/, "")}…`;

  const t = await accessToken(userId).catch((e) => {
    console.error("youtube token failed", e);
    return null;
  });
  if (!t) return NextResponse.json({ error: "Connect your YouTube channel again from Profile." }, { status: 409 });
  return NextResponse.json({ accessToken: t.token, channel: t.channel, title: title || "My Short", description, tags });
}
