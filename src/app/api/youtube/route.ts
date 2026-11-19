import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { connection, disconnect, youtubeReady } from "@/lib/server/youtube";

/** Is a YouTube channel connected? */
export async function GET() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  if (!youtubeReady()) return NextResponse.json({ available: false, connected: false });
  const c = await connection(userId);
  return NextResponse.json({ available: true, connected: !!c, channel: c?.channel_title ?? "" });
}

/** Disconnects the channel and revokes Rupantar's access */
export async function DELETE() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  await disconnect(userId);
  return NextResponse.json({ ok: true });
}
