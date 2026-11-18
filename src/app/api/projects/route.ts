import { NextResponse } from "next/server";
import { checkCanAddVideo } from "@/lib/server/limits";
import { callbackToken, createJob } from "@/lib/server/sarvam";
import { createAdmin, createClient } from "@/lib/supabase/server";

const EXT = /\.(mp3|m4a|wav|mp4|aac|ogg|opus|webm|flac)$/i;

// Creates a project and a transcription job, and returns where the phone should upload the file.
export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  const body = (await request.json().catch(() => null)) as { fileName?: string; title?: string; durationSec?: number | null } | null;
  const fileName = body?.fileName?.trim() ?? "";
  if (!EXT.test(fileName)) return NextResponse.json({ error: "Choose an mp3, m4a, wav or mp4 file." }, { status: 400 });
  const durationSec = typeof body?.durationSec === "number" && body.durationSec > 0 ? Math.round(body.durationSec) : null;

  const blocked = await checkCanAddVideo(user.id, durationSec);
  if (blocked) return NextResponse.json({ error: blocked, limit: true }, { status: 403 });

  const { data: profile } = await supabase.from("profiles").select("content_language, writing_style").single();
  const language = profile?.content_language ?? "te";
  const style = profile?.writing_style ?? "mixed";
  const title = (body?.title?.trim() || fileName.replace(EXT, "").replace(/[_-]+/g, " ")).slice(0, 120);
  const ext = fileName.match(EXT)![1].toLowerCase();
  // Sarvam accepts audio types only; an .mp4 video is the same container as .m4a audio
  const inputFile = `input.${ext === "mp4" ? "m4a" : ext}`;

  const admin = createAdmin();
  const { data: project, error } = await admin
    .from("projects")
    .insert({ user_id: user.id, title, source_type: "upload", duration_sec: durationSec, content_language: language, writing_style: style, status: "uploading", input_file: inputFile })
    .select("id")
    .single();
  if (error || !project) return NextResponse.json({ error: "Couldn't create the project. Try again." }, { status: 500 });

  try {
    const origin = new URL(request.url).origin;
    const jobId = await createJob({
      language,
      style,
      callbackUrl: `${origin}/api/sarvam/callback/?project=${project.id}`,
      callbackToken: callbackToken(project.id),
    });
    await admin.from("projects").update({ sarvam_job_id: jobId }).eq("id", project.id);
    return NextResponse.json({ projectId: project.id, uploadPath: `${user.id}/${project.id}/${inputFile}` });
  } catch (e) {
    console.error(e);
    await admin.from("projects").update({ status: "failed", error: "Transcription service unavailable" }).eq("id", project.id);
    return NextResponse.json({ error: "The transcription service didn't respond. Try again in a minute." }, { status: 502 });
  }
}
