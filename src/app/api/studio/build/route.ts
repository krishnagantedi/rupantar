import { NextResponse } from "next/server";
import type { LangId } from "@/lib/prefs";
import { ElevenError } from "@/lib/server/eleven";
import { startMeter } from "@/lib/server/meter";
import { fallbackPlan } from "@/lib/server/plainPlan";
import { putFile } from "@/lib/server/store";
import { cleanState, loadStudio, saveStudio, studioProfile, whoami } from "@/lib/server/studioStore";
import { cleanScript, makeStudio, type StudioVoice } from "@/lib/server/studioVideo";
import { allowance, CREDITS, creditsMessage, record } from "@/lib/server/usage";
import { pickStyle } from "@/lib/styles";

export const maxDuration = 300;

const VOICES = ["channel", "mine", "male", "female", "xmale", "xfemale"];

/** Where a Studio Short stands: asked again and again when the phone lost the connection while it was being made */
export async function GET(request: Request) {
  const me = await whoami();
  if (!me) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const kept = await loadStudio(me, new URL(request.url).searchParams.get("id") ?? "");
  return kept ? NextResponse.json({ state: kept.state }, { headers: { "Cache-Control": "no-store" } }) : NextResponse.json({ error: "Not found." }, { status: 404 });
}

/**
 * Builds a Studio Short: the voice, the scenes on its clock, music and effects. The finished plan is kept for the phone
 * (which draws it with "replay") and for the preview. With `reuse`, the last voice is kept and only the look changes.
 */
export async function POST(request: Request) {
  const me = await whoami();
  if (!me) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const b = (await request.json().catch(() => ({}))) as { projectId?: string; state?: unknown; reuse?: boolean; ask?: string };
  const state = cleanState(b.state);
  const script = cleanScript(state.script);
  if (script.split(" ").length < 12) return NextResponse.json({ error: "Write the script first: at least two or three sentences." }, { status: 400 });
  if (script.split(" ").length > 420) return NextResponse.json({ error: "This script is over 2 minutes. Cut it a little, then build it." }, { status: 400 });
  const voice = (VOICES.includes(state.voice) ? state.voice : "channel") as StudioVoice;
  const [profile, { data: prefs }, allowed] = await Promise.all([studioProfile(me), me.supabase.from("profiles").select("content_language, voice_id").single(), allowance(me.id, me.email)]);
  if (voice === "mine" && !prefs?.voice_id) return NextResponse.json({ error: "Record your voice once in Profile, My voice, then build it again.", needsVoice: true }, { status: 409 });
  if (allowed.creditsLeft < CREDITS.ai_video) return NextResponse.json({ error: creditsMessage(allowed, CREDITS.ai_video), needsPlan: true }, { status: 402 });
  const language = (prefs?.content_language ?? "en") as LangId;
  const meter = startMeter();
  let projectId = b.projectId ?? null;
  try {
    projectId = await saveStudio(me, projectId, state);
    const videoId = `st-${projectId.slice(0, 8)}-${Date.now().toString(36)}`;
    const made = await makeStudio(me.id, videoId, script, {
      look: state.look, voice, music: state.music, sfx: state.sfx, end: state.end, ask: String(b.ask ?? "").slice(0, 400), language,
      elevenVoice: profile.eleven_voice_id, clone: prefs?.voice_id ?? null, from: b.reuse ? state.videoId : undefined,
    });
    // Plain scenes for each line, for an app build that can't draw Studio pages
    const plain = fallbackPlan({ hook: made.lines[0].say, body: "", cta: "" }, [], made.lines.map((l) => l.say)).lines;
    const plan = {
      videoId, audio: made.wav, format: "wav", sound: "off", theme: "dark", style: pickStyle(undefined, undefined, language), topic: made.topic || state.topic, voiceNote: made.note, presenter: null, premium: false, illustrations: [],
      engine: "hyperframes", hfLines: made.lines.map((_, i) => i), approve: false, durationMs: made.durationMs, hook: state.title || made.lines[0].say, lines: made.lines.map((l, i) => ({ ...l, scene: plain[i]?.scene ?? plain[0].scene })),
      studio: made.edit, studioLook: state.look,
    };
    await putFile(`renders/${me.id}/${videoId}.json`, JSON.stringify(plan), "application/json");
    const next = { ...state, videoId, builtScript: state.script, built: { look: state.look, voice, music: state.music, sfx: state.sfx, end: state.end }, durationMs: made.durationMs, check: { ok: made.check.ok, notes: made.check.notes, lufs: made.check.lufs, over: made.check.over }, credit: made.credit || undefined, musicTitle: made.music || undefined, note: made.note || undefined };
    // A new track needs its own credit line in the description
    if (next.kit && state.credit && state.credit !== next.credit) next.kit = { ...next.kit, description: next.kit.description.replace(state.credit, next.credit ?? "").replace(/\n{3,}/g, "\n\n") };
    await saveStudio(me, projectId, next);
    await record({ userId: me.id, projectId, video: videoId, kind: "ai_video", credits: CREDITS.ai_video, usd: meter.usd, detail: { short: 0, studio: state.look, voice, reused: Boolean(b.reuse), plain: made.plain, beats: made.beats, check: made.check, parts: meter.parts, ...(made.credit ? { musicCredit: made.credit } : {}) } });
    return NextResponse.json({ projectId, state: next, edit: made.edit });
  } catch (e) {
    console.error("studio build failed", e);
    if (meter.usd > 0) await record({ userId: me.id, projectId, kind: "failed", usd: meter.usd, detail: { step: "studio_build", parts: meter.parts } });
    const m = e instanceof ElevenError ? `${e.message} You can also pick another voice.` : e instanceof Error && /too short/.test(e.message) ? e.message : /402|429|quota|credits/i.test(String(e)) ? "The AI voice has reached its limit for now. Pick another voice, or try again later." : "The video couldn't be built. Tap Build again.";
    return NextResponse.json({ error: m, projectId }, { status: 502 });
  }
}
