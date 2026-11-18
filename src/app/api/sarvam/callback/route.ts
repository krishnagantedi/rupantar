import { NextResponse } from "next/server";
import { finalizeTranscription } from "@/lib/server/transcription";
import { type JobStatus, verifyCallbackToken } from "@/lib/server/sarvam";

// Sarvam calls this when a batch job finishes. It must answer within 30 seconds.
export const maxDuration = 30;

export async function POST(request: Request) {
  const projectId = new URL(request.url).searchParams.get("project");
  if (!projectId || !verifyCallbackToken(projectId, request.headers.get("x-sarvam-job-callback-token"))) {
    return NextResponse.json({ error: "Not allowed" }, { status: 401 });
  }
  const payload = (await request.json().catch(() => null)) as JobStatus | null;
  try {
    await finalizeTranscription(projectId, payload?.job_state ? payload : undefined);
  } catch (e) {
    // The project page retries on its next view, so acknowledge anyway
    console.error("callback finalize failed", e);
  }
  return NextResponse.json({ ok: true });
}
