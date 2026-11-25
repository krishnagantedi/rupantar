import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getBuffer, putFile } from "@/lib/server/store";
import { SCENES_REV, writeComposition, type Render } from "@/lib/server/hyperframes";
import { record } from "@/lib/server/usage";

// Premium video for rendering on the phone: the AI designs each line as a HyperFrames scene, and the phone plays
// the composition frame by frame. Written once per video and kept, so making it again costs nothing.
export const maxDuration = 300;

export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: me } = await supabase.auth.getClaims();
  const user = me?.claims?.sub as string | undefined;
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const videoId = String(((await request.json().catch(() => ({}))) as { videoId?: string }).videoId ?? "").replace(/[^\w~-]/g, "").slice(0, 60);
  if (!videoId) return NextResponse.json({ error: "Which video?" }, { status: 400 });

  const keptHtml = await getBuffer(`hyperframes/${user}/${videoId}.r${SCENES_REV}.html`).catch(() => null);
  if (keptHtml) return new Response(keptHtml.toString(), { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });

  const kept = await getBuffer(`renders/${user}/${videoId}.json`).catch(() => null);
  if (!kept) return NextResponse.json({ error: "This video's plan isn't kept any more. Make it again from its Short." }, { status: 404 });
  const render = JSON.parse(kept.toString()) as Render & { mode?: string };
  if (!render.lines?.length || render.mode) return NextResponse.json({ error: "Premium works on AI videos only." }, { status: 400 });
  try {
    // Fonts load from this site, since the phone opens the page with the site as its address
    const made = await writeComposition(render);
    const html = made.html.replace(/assets\/fonts\//g, "/fonts/full/");
    await putFile(`hyperframes/${user}/${videoId}.r${SCENES_REV}.html`, html, "text/html");
    await record({ userId: user, video: videoId, kind: "premium_scenes", usd: made.usd, detail: { lines: render.lines.length } });
    return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("premium compose failed", e);
    return NextResponse.json({ error: "The premium scenes couldn't be designed. Try again." }, { status: 502 });
  }
}
