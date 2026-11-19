import { NextResponse } from "next/server";
import { startJob, verifyCallbackToken } from "@/lib/server/sarvam";
import { createAdmin } from "@/lib/supabase/server";

// Called by the Android app's background upload when the file is in. Signed per project, so no session is needed.
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const token = new URL(request.url).searchParams.get("token") ?? "";
  if (!verifyCallbackToken(`start:${id}`, token)) return NextResponse.json({ error: "Not allowed" }, { status: 403 });

  const admin = createAdmin();
  const { data: project } = await admin.from("projects").select("id, status, sarvam_job_id").eq("id", id).maybeSingle();
  if (!project?.sarvam_job_id) return NextResponse.json({ error: "Project not found." }, { status: 404 });
  if (project.status !== "uploading") return NextResponse.json({ ok: true });
  try {
    await startJob(project.sarvam_job_id);
    await admin.from("projects").update({ status: "transcribing" }).eq("id", id).eq("status", "uploading");
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("start failed", e);
    return NextResponse.json({ error: "Couldn't start transcription" }, { status: 502 });
  }
}
