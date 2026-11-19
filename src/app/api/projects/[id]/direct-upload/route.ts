import { NextResponse } from "next/server";
import { audioContentType, callbackToken, uploadUrl } from "@/lib/server/sarvam";
import { createClient } from "@/lib/supabase/server";

/**
 * For the Android app: where to upload the file directly (phones have no browser upload limits),
 * and a signed link the app calls when the upload finishes, even if the app is in the background.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: project } = await supabase.from("projects").select("id, status, sarvam_job_id, input_file").eq("id", id).maybeSingle();
  if (!project?.sarvam_job_id || !project.input_file) return NextResponse.json({ error: "Project not found." }, { status: 404 });
  if (project.status !== "uploading") return NextResponse.json({ error: "This video is already uploaded." }, { status: 409 });
  try {
    const url = await uploadUrl(project.sarvam_job_id, project.input_file);
    const origin = new URL(request.url).origin;
    return NextResponse.json({
      url,
      contentType: audioContentType(project.input_file),
      startUrl: `${origin}/api/projects/${id}/start/?token=${callbackToken(`start:${id}`)}`,
    });
  } catch (e) {
    console.error("direct upload url failed", e);
    return NextResponse.json({ error: "The transcription service didn't respond. Try again in a minute." }, { status: 502 });
  }
}
