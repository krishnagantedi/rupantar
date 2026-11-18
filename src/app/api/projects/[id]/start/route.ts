import { NextResponse } from "next/server";
import { startJob } from "@/lib/server/sarvam";
import { createAdmin, createClient } from "@/lib/supabase/server";

// Called after the file has been uploaded: starts transcription.
export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  // Row-level security makes this return nothing unless the project is the caller's
  const { data: project } = await supabase.from("projects").select("id, status, sarvam_job_id").eq("id", id).maybeSingle();
  if (!project?.sarvam_job_id) return NextResponse.json({ error: "Project not found." }, { status: 404 });
  if (project.status !== "uploading") return NextResponse.json({ ok: true });

  const admin = createAdmin();
  try {
    await startJob(project.sarvam_job_id);
    await admin.from("projects").update({ status: "transcribing" }).eq("id", id).eq("status", "uploading");
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error(e);
    await admin.from("projects").update({ status: "failed", error: "Couldn't start transcription" }).eq("id", id);
    return NextResponse.json({ error: "Couldn't start transcription. Try uploading again." }, { status: 502 });
  }
}
