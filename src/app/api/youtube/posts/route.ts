import { NextResponse } from "next/server";
import { accessToken, deletePost, listPosts, reschedule, YouTubeError } from "@/lib/server/youtube";
import { createClient } from "@/lib/supabase/server";

// The Shorts on the connected channel: GET lists them with their status, PATCH {id, publishAt|null} moves or
// cancels a schedule, DELETE ?id= removes one from YouTube.

async function token() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) return { error: NextResponse.json({ error: "Sign in first." }, { status: 401 }) };
  const t = await accessToken(userId).catch(() => null);
  if (!t) return { error: NextResponse.json({ connected: false, posts: [] }) };
  return { t };
}

function failed(e: unknown, what: string) {
  console.error(`youtube posts: ${what}`, e);
  const reconnect = e instanceof YouTubeError && (e.status === 401 || e.status === 403);
  return NextResponse.json(
    { reconnect, error: reconnect ? "Reconnect YouTube from Profile to allow this." : e instanceof YouTubeError && e.status === 404 ? "That video isn't on your channel any more." : `Couldn't ${what}. Try again.` },
    { status: reconnect ? 409 : 502 },
  );
}

export async function GET() {
  const { t, error } = await token();
  if (error) return error;
  try {
    return NextResponse.json({ connected: true, channel: t.channel, posts: await listPosts(t.token) });
  } catch (e) {
    return failed(e, "load your posts");
  }
}

export async function PATCH(request: Request) {
  const { t, error } = await token();
  if (error) return error;
  const b = (await request.json().catch(() => ({}))) as { id?: string; publishAt?: string | null };
  const id = String(b.id ?? "").replace(/[^\w-]/g, "");
  if (!id) return NextResponse.json({ error: "Which video?" }, { status: 400 });
  let when: string | null = null;
  if (b.publishAt) {
    const d = new Date(b.publishAt);
    if (Number.isNaN(d.getTime()) || d.getTime() < Date.now() + 10 * 60_000) return NextResponse.json({ error: "Pick a time at least 10 minutes from now." }, { status: 400 });
    when = d.toISOString();
  }
  try {
    await reschedule(t.token, id, when);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return failed(e, when ? "change the time" : "cancel the schedule");
  }
}

export async function DELETE(request: Request) {
  const { t, error } = await token();
  if (error) return error;
  const id = (new URL(request.url).searchParams.get("id") ?? "").replace(/[^\w-]/g, "");
  if (!id) return NextResponse.json({ error: "Which video?" }, { status: 400 });
  try {
    await deletePost(t.token, id);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return failed(e, "delete it");
  }
}
