import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { studyReference, youtubeLink } from "@/lib/server/referenceStyle";

export const maxDuration = 120;

/** Copy a Short's style: a public YouTube link in, Rupantar's look settings out */
export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const body = (await request.json().catch(() => ({}))) as { url?: string };
  const link = youtubeLink(String(body.url ?? ""));
  if (!link) return NextResponse.json({ error: "Paste a YouTube Shorts link, like youtube.com/shorts/…" }, { status: 400 });
  try {
    return NextResponse.json(await studyReference(link));
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message || "Couldn't study that video. Try again." }, { status: 502 });
  }
}
