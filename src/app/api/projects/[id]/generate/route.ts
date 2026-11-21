import { after, NextResponse } from "next/server";
import { cleanMake } from "@/lib/make";
import { generateWeek } from "@/lib/server/generation";
import { writesLeft } from "@/lib/server/limits";
import { createAdmin, createClient } from "@/lib/supabase/server";

// Writing runs after the response is sent, so the phone isn't kept waiting.
export const maxDuration = 300;

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: project } = await supabase.from("projects").select("id, status, user_id").eq("id", id).maybeSingle();
  if (!project) return NextResponse.json({ error: "Project not found." }, { status: 404 });
  if (project.status === "generating") return NextResponse.json({ ok: true });
  if (project.status !== "review" && project.status !== "ready") {
    return NextResponse.json({ error: "This video isn't ready to write from yet." }, { status: 409 });
  }

  if ((await writesLeft(project.user_id, id)) <= 0) {
    return NextResponse.json({ error: "You've written this video's week as many times as your plan allows. Rewrite single pieces instead." }, { status: 429 });
  }

  const admin = createAdmin();
  const { data: claimed } = await admin
    .from("projects")
    .update({ status: "generating", error: null })
    .eq("id", id)
    .in("status", ["review", "ready"])
    .select("id");
  if (!claimed?.length) return NextResponse.json({ ok: true });

  const make = cleanMake(await request.json().catch(() => null));
  after(() => generateWeek(id, make));
  return NextResponse.json({ ok: true });
}
