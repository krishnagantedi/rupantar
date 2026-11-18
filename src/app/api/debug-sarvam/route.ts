import { NextResponse } from "next/server";
import { downloadSegments, jobStatus } from "@/lib/server/sarvam";
import { createAdmin } from "@/lib/supabase/server";

// TEMPORARY: re-reads one finished job and rebuilds its timed lines. Remove after use.
export async function GET(request: Request) {
  const q = new URL(request.url).searchParams;
  if (q.get("t") !== "fcb1d781b105281d159772df") return NextResponse.json({}, { status: 404 });
  const job = q.get("job")!;
  const st = await jobStatus(job);
  const out = st.job_details?.[0]?.outputs?.[0]?.file_name;
  const segments = await downloadSegments(job, out!);
  const admin = createAdmin();
  const { data: project } = await admin.from("projects").select("id").eq("sarvam_job_id", job).single();
  const { data, error } = await admin.from("transcripts").update({ segments }).eq("project_id", project!.id).is("edited_segments", null).select("id");
  return NextResponse.json({ lines: segments.length, updated: data?.length ?? 0, error: error?.message ?? null });
}
