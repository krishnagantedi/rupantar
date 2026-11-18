import { del, get } from "@vercel/blob";
import { NextResponse } from "next/server";
import { audioContentType, startJob, uploadUrl } from "@/lib/server/sarvam";
import { createAdmin, createClient } from "@/lib/supabase/server";

// The phone uploads to private Blob storage (browsers can't upload to the transcription
// service directly). This passes the file on, starts transcription, then deletes our copy.
export const maxDuration = 300;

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
    const url = await uploadUrl(project.sarvam_job_id, project.input_file);
    const contentType = audioContentType(project.input_file);
    // Files up to 600 MB are read fully first so the length is exact; larger ones are streamed.
    // One retry with a fresh stream covers a dropped connection.
    let lastError: unknown = null;
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        const file = await get(path, { access: "private", useCache: false });
        if (!file || file.statusCode !== 200 || !file.stream) throw new Error("upload not found in storage");
        const small = file.blob.size <= 600 * 1024 * 1024;
        const body = small ? Buffer.from(await new Response(file.stream).arrayBuffer()) : file.stream;
        const length = small ? (body as Buffer).length : file.blob.size;
        const put = await fetch(url, {
          method: "PUT",
          body,
          headers: { "Content-Type": contentType, "Content-Length": String(length), "x-ms-blob-type": "BlockBlob" },
          redirect: "manual",
          // @ts-expect-error Node's fetch needs this to send a streamed body
          duplex: "half",
        });
        if (!put.ok) throw new Error(`relay upload failed: ${put.status} ${(await put.text()).slice(0, 300)}`);
        lastError = null;
        break;
      } catch (e) {
        lastError = e;
        console.error(`relay attempt ${attempt} failed`, e);
      }
    }
    if (lastError) throw lastError;
    await startJob(project.sarvam_job_id);
    await admin.from("projects").update({ status: "transcribing" }).eq("id", id).eq("status", "uploading");
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error(e);
    await admin.from("projects").update({ status: "failed", error: "The upload didn't reach the transcription service" }).eq("id", id);
    return NextResponse.json({ error: "The upload didn't go through. Try again." }, { status: 502 });
  } finally {
    await del(path).catch(() => undefined);
  }
}
