import { NextResponse } from "next/server";
import { jobStatus } from "@/lib/server/sarvam";

// TEMPORARY: shows the shape (not the text) of a Sarvam output file. Remove after the check.
export async function GET(request: Request) {
  const q = new URL(request.url).searchParams;
  if (q.get("t") !== "fcb1d781b105281d159772df") return NextResponse.json({}, { status: 404 });
  const job = q.get("job")!;
  const st = await jobStatus(job);
  const out = st.job_details?.[0]?.outputs?.[0]?.file_name;
  const links = await fetch("https://api.sarvam.ai/speech-to-text/job/v1/download-files", {
    method: "POST",
    headers: { "api-subscription-key": process.env.SARVAM_API_KEY!, "Content-Type": "application/json" },
    body: JSON.stringify({ job_id: job, files: [out] }),
  }).then((r) => r.json());
  const url = links.download_urls[out!].file_url;
  const data = await fetch(url).then((r) => r.json());
  const shape = (v: unknown, d = 0): unknown =>
    Array.isArray(v) ? { array: v.length, first: v.length ? shape(v[0], d + 1) : null }
    : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, d > 3 ? typeof x : shape(x, d + 1)]))
    : typeof v === "string" ? `string(${v.length})` : v;
  return NextResponse.json({ status: st.job_state, detail: st.job_details?.[0], shape: shape(data) });
}
