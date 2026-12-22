import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getBuffer, putFile } from "@/lib/server/store";
import { SCENES_REV, steady, writeComposition, type Render } from "@/lib/server/hyperframes";
import { record } from "@/lib/server/usage";
import { keepMotionSound } from "@/lib/server/motionSound";
import { BRIEF_DEFAULTS, cleanBrief, type Brief } from "@/lib/brief";
import { studioPage } from "@/lib/studio/page";

// HyperFrames AI video for rendering on the phone: the AI designs each line (or, when both engines share the video,
// its HyperFrames lines) as a scene starting from the closest Scene library design, and the phone plays the
// composition frame by frame. Written once per video and kept, so making it again costs nothing.
export const maxDuration = 300;

export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: me } = await supabase.auth.getClaims();
  const user = me?.claims?.sub as string | undefined;
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const sent = (await request.json().catch(() => ({}))) as { videoId?: string; plan?: Render & { mode?: string } };
  const videoId = String(sent.videoId ?? "").replace(/[^\w~-]/g, "").slice(0, 60);
  if (!videoId) return NextResponse.json({ error: "Which video?" }, { status: 400 });

  // Kept designs are brought up to date (steady frames, caption band) each time, at no cost
  const keptHtml = await getBuffer(`hyperframes/${user}/${videoId}.r${SCENES_REV}.html`).catch(() => null);
  if (keptHtml) return new Response(steady(keptHtml.toString()), { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });

  const kept = await getBuffer(`renders/${user}/${videoId}.json`).catch(() => null);
  // Not kept (storage was down when the video was made): the phone sends the plan it was given
  const fromPhone = !kept && sent.plan && typeof sent.plan === "object" && String(sent.plan.videoId ?? "") === videoId ? sent.plan : null;
  if (!kept && !fromPhone) return NextResponse.json({ error: "This video's plan isn't kept any more. Make it again from its Short." }, { status: 404 });
  const render = (kept ? JSON.parse(kept.toString()) : fromPhone) as Render & { mode?: string };
  if (fromPhone) console.log("hyperframes plan sent by the phone", videoId);
  // A Studio Short: its scenes are already chosen and timed, so its page is ready at once
  const studio = (render as { studio?: Record<string, unknown> }).studio;
  if (studio && typeof studio === "object") return new Response(studioPage(studio), { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
  if (!render.lines?.length || render.mode) return NextResponse.json({ error: "HyperFrames works on AI videos only." }, { status: 400 });
  try {
    // Fonts load from this site, since the phone opens the page with the site as its address
    // The brief the AI wrote for this video, kept with its plan
    const made = await writeComposition({ ...render, brief: render.brief ? cleanBrief(render.brief) : BRIEF_DEFAULTS });
    const html = made.html.replace(/assets\/fonts\//g, "/fonts/full/");
    await putFile(`hyperframes/${user}/${videoId}.r${SCENES_REV}.html`, html, "text/html");
    // Sounds where things land in the scenes, mixed into the kept voice track the phone renders with
    const sounds = await keepMotionSound(user, videoId, made.cues).catch((e) => {
      console.warn("motion sound failed", e);
      return 0;
    });
    console.log("motion sound", videoId, `${sounds} cues`);
    await record({ userId: user, video: videoId, kind: "hyperframes_scenes", usd: made.usd, detail: { lines: render.hfLines?.length ?? render.lines.length, designs: made.designs, sounds: made.cues.length } });
    return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("hyperframes compose failed", e);
    const m = e instanceof Error && /designer isn't available/.test(e.message) ? e.message : "The HyperFrames scenes couldn't be designed. Try again.";
    return NextResponse.json({ error: m }, { status: 502 });
  }
}
