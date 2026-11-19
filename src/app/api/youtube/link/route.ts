import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { authUrl, signState, youtubeReady } from "@/lib/server/youtube";

/** The Google page where the user picks their channel and allows uploads */
export async function POST(request: Request) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  if (!youtubeReady()) return NextResponse.json({ error: "YouTube isn't set up yet." }, { status: 503 });
  const body = (await request.json().catch(() => ({}))) as { app?: boolean };
  return NextResponse.json({ url: authUrl(signState(userId, !!body.app)) });
}
