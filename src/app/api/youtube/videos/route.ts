import { NextResponse } from "next/server";
import { accessToken, listUploads, YouTubeError } from "@/lib/server/youtube";
import { createClient } from "@/lib/supabase/server";

/** The connected channel's long videos, to pick one to repurpose */
export async function GET() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const t = await accessToken(userId).catch(() => null);
  if (!t) return NextResponse.json({ connected: false, videos: [] });
  try {
    return NextResponse.json({ connected: true, channel: t.channel, videos: await listUploads(t.token) });
  } catch (e) {
    console.error("youtube list", e);
    const reconnect = e instanceof YouTubeError && (e.status === 401 || e.status === 403);
    return NextResponse.json({ connected: !reconnect, reconnect, error: reconnect ? "Reconnect YouTube from Profile to allow this." : "Couldn't load your videos." }, { status: reconnect ? 409 : 502 });
  }
}
