import { NextResponse } from "next/server";
import { startJob, uploadUrl } from "@/lib/server/sarvam";
import { createAdmin, createClient } from "@/lib/supabase/server";

// Fallback when the phone can't upload straight to the transcription service:
// the file was put in Supabase Storage (up to 50 MB) and the server passes it on.
export const maxDuration = 120;

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const { data: project } = await supabase.from("projects").select("id, status, sarvam_job_id, input_file").eq("id", id).maybeSingle();
  if (!project?.sarvam_job_id || !project.input_file) return NextResponse.json({ error: "Project not found." }, { status: 404 });
  if (project.status !== "uploading") return NextResponse.json({ ok: true });

  const admin = createAdmin();
  const path = `${user.id}/${id}/${project.input_file}`;
  try {
    const { data: blob, error } = await admin.storage.from("uploads").download(path);
    if (error || !blob) throw error ?? new Error("missing upload");
    const url = await uploadUrl(project.sarvam_job_id, project.input_file);
    const put = await fetch(url, {
      method: "PUT",
      body: Buffer.from(await blob.arrayBuffer()),
      headers: { "x-ms-blob-type": "BlockBlob", "Content-Type": blob.type || "application/octet-stream" },
    });
    if (!put.ok) throw new Error(`relay upload failed: ${put.status}`);
    await startJob(project.sarvam_job_id);
    await admin.from("projects").update({ status: "transcribing" }).eq("id", id).eq("status", "uploading");
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error(e);
    await admin.from("projects").update({ status: "failed", error: "Upload didn't reach the transcription service" }).eq("id", id);
    return NextResponse.json({ error: "The upload didn't go through. Try again." }, { status: 502 });
  } finally {
    await admin.storage.from("uploads").remove([path]);
  }
}
