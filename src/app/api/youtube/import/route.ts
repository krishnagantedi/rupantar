import { NextResponse } from "next/server";
import { checkCanAddVideo } from "@/lib/server/limits";
import { accessToken, captionsFor, ownVideo, srtToSegments, videoIdFrom, YouTubeError } from "@/lib/server/youtube";
import { createAdmin, createClient } from "@/lib/supabase/server";

function clock(sec: number) {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}` : `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
}

function monthStart(d = new Date()) {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)).toISOString().slice(0, 10);
}

/** Makes a project from one of the user's own YouTube videos, using its captions as the transcript */
export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub as string | undefined;
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const body = (await request.json().catch(() => ({}))) as { videoId?: string; link?: string };
  const videoId = videoIdFrom(String(body.videoId ?? body.link ?? ""));
  if (!videoId) return NextResponse.json({ error: "That doesn't look like a YouTube link." }, { status: 400 });

  const t = await accessToken(userId).catch(() => null);
  if (!t) return NextResponse.json({ error: "Connect YouTube first.", reconnect: true }, { status: 409 });

  // Only videos from the user's own channel
  const video = await ownVideo(t.token, t.channelId, videoId).catch(() => null);
  if (!video) return NextResponse.json({ error: `That video isn't on ${t.channel || "your connected channel"}. Rupantar works with your own videos; for someone else's, ask them for the file and upload it.` }, { status: 404 });

  const blocked = await checkCanAddVideo(userId, video.durationSec);
  if (blocked) return NextResponse.json({ error: blocked, limit: true }, { status: 403 });

  const { data: profile } = await supabase.from("profiles").select("content_language, writing_style").single();
  const language = profile?.content_language ?? "te";
  let caps: Awaited<ReturnType<typeof captionsFor>>;
  try {
    caps = await captionsFor(t.token, videoId, language);
  } catch (e) {
    console.error("youtube captions", e);
    if (e instanceof YouTubeError && (e.status === 401 || e.status === 403)) return NextResponse.json({ error: "Reconnect YouTube from Profile to allow reading captions.", reconnect: true }, { status: 409 });
    return NextResponse.json({ error: "Couldn't read this video's captions. Try again." }, { status: 502 });
  }
  const cues = caps ? srtToSegments(caps.srt) : [];
  if (cues.length < 5) {
    return NextResponse.json({ error: "This video has no captions yet. YouTube adds automatic captions a while after upload, or upload the video file instead.", noCaptions: true }, { status: 422 });
  }
  const segments = cues.map((c) => ({ at: clock(c.start), start: Math.round(c.start * 10) / 10, end: Math.round(c.end * 10) / 10, text: c.text }));
  const durationSec = video.durationSec || Math.round(cues[cues.length - 1].end);

  const admin = createAdmin();
  const { data: project, error } = await admin
    .from("projects")
    .insert({
      user_id: userId,
      title: video.title.slice(0, 120) || "YouTube video",
      source_type: "youtube",
      source_url: `https://www.youtube.com/watch?v=${videoId}`,
      youtube_video_id: videoId,
      duration_sec: durationSec,
      content_language: language,
      writing_style: profile?.writing_style ?? "mixed",
      status: "review",
    })
    .select("id")
    .single();
  if (error || !project) return NextResponse.json({ error: "Couldn't create the project. Try again." }, { status: 500 });

  await admin.from("transcripts").upsert(
    { project_id: project.id, user_id: userId, provider: `youtube:${caps!.auto ? "auto" : "captions"}:${caps!.language}`, segments, cost_inr: 0 },
    { onConflict: "project_id" },
  );
  const period = monthStart();
  const { data: usage } = await admin.from("usage").select("videos_used, minutes_used").eq("user_id", userId).eq("period_start", period).maybeSingle();
  await admin.from("usage").upsert(
    { user_id: userId, period_start: period, videos_used: (usage?.videos_used ?? 0) + 1, minutes_used: (usage?.minutes_used ?? 0) + Math.ceil(durationSec / 60) },
    { onConflict: "user_id,period_start" },
  );
  console.log("youtube import", videoId, segments.length, "segments", caps!.language, caps!.auto ? "auto" : "typed");
  return NextResponse.json({ projectId: project.id, autoCaptions: caps!.auto, captionLanguage: caps!.language });
}
