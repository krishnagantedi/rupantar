import "server-only";
import { createAdmin } from "@/lib/supabase/server";
import { downloadSegments, jobStatus, type JobStatus } from "./sarvam";

function monthStart(d = new Date()) {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)).toISOString().slice(0, 10);
}

/**
 * Moves a project from "transcribing" to "review" (or "failed") once Sarvam has finished.
 * Called from Sarvam's webhook and, as a fallback, whenever the creator opens the project.
 * Safe to call more than once: it only acts while the project is still transcribing.
 */
export async function finalizeTranscription(projectId: string, known?: JobStatus) {
  const admin = createAdmin();
  const { data: project } = await admin
    .from("projects")
    .select("id, user_id, status, sarvam_job_id, duration_sec")
    .eq("id", projectId)
    .maybeSingle();
  if (!project || project.status !== "transcribing" || !project.sarvam_job_id) return project?.status ?? null;

  const status = known ?? (await jobStatus(project.sarvam_job_id));
  if (status.job_state === "Failed") {
    await admin.from("projects").update({ status: "failed", error: status.error_message ?? "Transcription failed" }).eq("id", projectId).eq("status", "transcribing");
    return "failed";
  }
  if (status.job_state !== "Completed") return "transcribing";

  const detail = status.job_details?.[0];
  const output = detail?.outputs?.[0]?.file_name;
  if (!output) {
    await admin.from("projects").update({ status: "failed", error: detail?.error_message ?? "No transcript was produced. Check the audio has speech." }).eq("id", projectId).eq("status", "transcribing");
    return "failed";
  }

  const segments = await downloadSegments(project.sarvam_job_id, output);
  const lastEnd = segments.reduce((m, s) => Math.max(m, s.end), 0);
  const durationSec = Math.round(lastEnd) || project.duration_sec || 0;

  // Claim the transition first so a webhook and a page view can't both count usage
  const { data: claimed } = await admin
    .from("projects")
    .update({ status: "review", duration_sec: durationSec, error: null })
    .eq("id", projectId)
    .eq("status", "transcribing")
    .select("id");
  if (!claimed?.length) return "review";

  await admin.from("transcripts").upsert(
    { project_id: projectId, user_id: project.user_id, provider: "sarvam:saaras:v3", segments, cost_inr: Math.round((durationSec / 3600) * 30 * 100) / 100 },
    { onConflict: "project_id" },
  );

  // Count the video against this month's allowance
  const period = monthStart();
  const minutes = Math.ceil(durationSec / 60);
  const { data: usage } = await admin.from("usage").select("videos_used, minutes_used").eq("user_id", project.user_id).eq("period_start", period).maybeSingle();
  await admin.from("usage").upsert(
    { user_id: project.user_id, period_start: period, videos_used: (usage?.videos_used ?? 0) + 1, minutes_used: (usage?.minutes_used ?? 0) + minutes },
    { onConflict: "user_id,period_start" },
  );

  return "review";
}
