import { after, NextResponse } from "next/server";
import { generateWeek } from "@/lib/server/generation";
import { createAdmin, createClient } from "@/lib/supabase/server";

// Writing runs after the response is sent, so the phone isn't kept waiting.
export const maxDuration = 300;

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: project } = await supabase.from("projects").select("id, status").eq("id", id).maybeSingle();
  if (!project) return NextResponse.json({ error: "Project not found." }, { status: 404 });
  if (project.status === "generating") return NextResponse.json({ ok: true });
  if (project.status !== "review" && project.status !== "ready") {
    return NextResponse.json({ error: "This video isn't ready to write from yet." }, { status: 409 });
  }

  const admin = createAdmin();
  const { data: claimed } = await admin
    .from("projects")
    .update({ status: "generating", error: null })
    .eq("id", id)
    .in("status", ["review", "ready"])
    .select("id");
  if (!claimed?.length) return NextResponse.json({ ok: true });

  after(() => generateWeek(id));
  return NextResponse.json({ ok: true });
}
