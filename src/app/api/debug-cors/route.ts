import { NextResponse } from "next/server";
import { createJob, uploadUrl } from "@/lib/server/sarvam";

// TEMPORARY: checks whether browsers may upload straight to Sarvam storage. Remove after the check.
export async function GET(request: Request) {
  if (new URL(request.url).searchParams.get("t") !== "81b465c8ce1c55328bda92b5") return NextResponse.json({}, { status: 404 });
  const jobId = await createJob({ language: "te", style: "mixed", callbackUrl: "https://rupantar.vercel.app/api/none/", callbackToken: "x" });
  const url = await uploadUrl(jobId, "input.mp4");
  const pre = await fetch(url, {
    method: "OPTIONS",
    headers: { Origin: "https://rupantar.vercel.app", "Access-Control-Request-Method": "PUT", "Access-Control-Request-Headers": "x-ms-blob-type,content-type" },
  });
  return NextResponse.json({ host: new URL(url).host, status: pre.status, headers: Object.fromEntries(pre.headers.entries()) });
}
