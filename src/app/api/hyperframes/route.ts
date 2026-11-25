import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getBuffer, getFile, putFile } from "@/lib/server/store";
import { buildProject, writeComposition, type Render } from "@/lib/server/hyperframes";
import { rm } from "node:fs/promises";

// Premium render: the AI designs every scene as HTML and HyperFrames renders it on AWS Lambda.
// POST {videoId} starts it; GET ?videoId= reports progress and, when done, a link to the MP4.
export const maxDuration = 300;

const configured = () => !!(process.env.HF_AWS_KEY_ID && process.env.HF_AWS_SECRET && process.env.HF_BUCKET && process.env.HF_STATE_MACHINE);
const region = () => process.env.HF_REGION || "ap-south-1";
const credentials = () => ({ accessKeyId: process.env.HF_AWS_KEY_ID!.trim(), secretAccessKey: process.env.HF_AWS_SECRET!.trim() });
const clean = (v: string | null | undefined) => String(v ?? "").replace(/[^\w~-]/g, "").slice(0, 60);
type Job = { executionArn: string; outputS3Uri: string; startedAt: string };

async function me() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  return data?.claims?.sub as string | undefined;
}

export async function POST(request: Request) {
  const user = await me();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  if (!configured()) return NextResponse.json({ error: "Premium rendering isn't switched on yet." }, { status: 503 });
  const videoId = clean(((await request.json().catch(() => ({}))) as { videoId?: string }).videoId);
  const kept = videoId ? await getBuffer(`renders/${user}/${videoId}.json`).catch(() => null) : null;
  if (!kept) return NextResponse.json({ error: "This video's plan isn't kept any more. Make it again from its Short." }, { status: 404 });
  const render = JSON.parse(kept.toString()) as Render;
  if (!render.lines?.length || !render.audio) return NextResponse.json({ error: "Premium rendering works on AI videos only." }, { status: 400 });

  let dir = "";
  try {
    const { html } = await writeComposition(render);
    dir = await buildProject(render, html, Buffer.from(render.audio, "base64"));
    const { S3Client } = await import("@aws-sdk/client-s3");
    const { SFNClient } = await import("@aws-sdk/client-sfn");
    const { renderToLambda } = await import("@hyperframes/aws-lambda/sdk");
    const handle = await renderToLambda({
      projectDir: dir,
      config: { fps: 30, width: 1080, height: 1920, format: "mp4", codec: "h264", quality: "high" },
      bucketName: process.env.HF_BUCKET!.trim(),
      stateMachineArn: process.env.HF_STATE_MACHINE!.trim(),
      region: region(),
      outputKey: `videos/${user}/${videoId}.mp4`,
      sfn: new SFNClient({ region: region(), credentials: credentials() }),
      s3: new S3Client({ region: region(), credentials: credentials() }),
    });
    const job: Job = { executionArn: handle.executionArn, outputS3Uri: handle.outputS3Uri, startedAt: handle.startedAt };
    await putFile(`hyperframes/${user}/${videoId}.json`, JSON.stringify(job), "application/json");
    await putFile(`hyperframes/${user}/${videoId}.html`, html, "text/html");
    return NextResponse.json({ started: true });
  } catch (e) {
    console.error("premium render failed to start", e);
    return NextResponse.json({ error: "The premium render didn't start. Try again." }, { status: 502 });
  } finally {
    if (dir) await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

export async function GET(request: Request) {
  const user = await me();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  if (!configured()) return NextResponse.json({ error: "Premium rendering isn't switched on yet." }, { status: 503 });
  const videoId = clean(new URL(request.url).searchParams.get("videoId"));
  const file = videoId ? await getFile(`hyperframes/${user}/${videoId}.json`).catch(() => null) : null;
  if (!file) return NextResponse.json({ error: "No premium render for this video." }, { status: 404 });
  const job = JSON.parse(await new Response(file.stream).text()) as Job;
  const { SFNClient } = await import("@aws-sdk/client-sfn");
  const { getRenderProgress } = await import("@hyperframes/aws-lambda/sdk");
  const p = await getRenderProgress({ executionArn: job.executionArn, region: region(), sfn: new SFNClient({ region: region(), credentials: credentials() }) });
  if (p.status === "RUNNING") return NextResponse.json({ status: "rendering", progress: Math.round((p.overallProgress ?? 0) * 100) });
  if (p.status !== "SUCCEEDED") {
    console.error("premium render failed", p.errors);
    return NextResponse.json({ status: "failed", error: "The premium render failed. Try again." });
  }
  const { S3Client, GetObjectCommand } = await import("@aws-sdk/client-s3");
  const { getSignedUrl } = await import("@aws-sdk/s3-request-presigner");
  const [, bucket, key] = /^s3:\/\/([^/]+)\/(.+)$/.exec(p.outputFile?.s3Uri ?? job.outputS3Uri) ?? [];
  const url = await getSignedUrl(new S3Client({ region: region(), credentials: credentials() }), new GetObjectCommand({ Bucket: bucket, Key: key }), { expiresIn: 3600 });
  return NextResponse.json({ status: "done", url, usd: p.costs?.accruedSoFarUsd });
}
