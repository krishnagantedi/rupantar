import { issueSignedToken, presignUrl } from "@vercel/blob";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/** Every finished video of the signed-in creator, from any device, with links that work for a few hours */
export async function GET() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const { data, error } = await supabase
    .from("videos")
    .select("id, local_id, project_id, project_title, short_index, kind, title, path, thumb, duration_ms, made_on, created_at")
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const validUntil = Date.now() + 6 * 3600_000;
  const token = data.length ? await issueSignedToken({ pathname: "*", operations: ["get"], validUntil }) : null;
  const videos = await Promise.all(
    data.map(async (v) => ({
      ...v,
      url: token ? (await presignUrl(token, { operation: "get", pathname: v.path, access: "private", validUntil })).presignedUrl : "",
    })),
  );
  return NextResponse.json({ videos });
}

/** Records a video once its file is uploaded */
export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const b = (await request.json().catch(() => null)) as {
    localId?: string; projectId?: string | null; projectTitle?: string; shortIndex?: number; kind?: string; title?: string; path?: string; thumb?: string; durationMs?: number; sizeBytes?: number; madeOn?: string;
  } | null;
  if (!b?.localId || !b.path?.startsWith(`videos/${user.id}/`) || (b.kind !== "clip" && b.kind !== "ai")) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  const { error } = await supabase.from("videos").upsert(
    {
      user_id: user.id,
      local_id: b.localId.slice(0, 120),
      project_id: b.projectId || null,
      project_title: (b.projectTitle ?? "").slice(0, 200),
      short_index: Number(b.shortIndex) || 0,
      kind: b.kind,
      title: (b.title ?? "").slice(0, 300),
      path: b.path,
      thumb: (b.thumb ?? "").slice(0, 120_000),
      duration_ms: Math.round(Number(b.durationMs) || 0),
      size_bytes: Math.round(Number(b.sizeBytes) || 0),
      made_on: b.madeOn === "app" ? "app" : "web",
    },
    { onConflict: "user_id,local_id" },
  );
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
