import { NextResponse } from "next/server";
import type { LangId } from "@/lib/prefs";
import { startMeter } from "@/lib/server/meter";
import { isPremiumUser, withPremium } from "@/lib/server/premium";
import { cleanState, saveStudio, studioProfile, whoami } from "@/lib/server/studioStore";
import { research, writeShort } from "@/lib/server/studioWrite";
import { record } from "@/lib/server/usage";

export const maxDuration = 300;

/** Researches a topic and writes the Short in the creator's voice. Saves it as a project and returns it. */
export async function POST(request: Request) {
  const me = await whoami();
  if (!me) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const b = (await request.json().catch(() => ({}))) as { projectId?: string; state?: unknown; seconds?: number; facts?: boolean };
  const state = cleanState(b.state);
  if (state.topic.trim().length < 8) return NextResponse.json({ error: "Say what the Short is about, in a few words." }, { status: 400 });
  const seconds = Math.max(30, Math.min(110, Number(b.seconds) || 55));
  const meter = startMeter();
  const [profile, { data: prefs }] = await Promise.all([studioProfile(me), me.supabase.from("profiles").select("content_language").single()]);
  const language = (prefs?.content_language ?? "en") as LangId;
  try {
    const premium = await isPremiumUser(me.id);
    const found = b.facts === false ? { notes: "", sources: [] } : await research(state.topic);
    const draft = await withPremium(premium, () => writeShort({ topic: state.topic, notes: found.notes, profile: profile.voice_profile, seconds, language }));
    const next = { ...state, ...draft, notes: found.notes, sources: found.sources, unchecked: !found.sources.length, kit: undefined, title: undefined };
    const projectId = await saveStudio(me, b.projectId ?? null, next);
    await record({ userId: me.id, projectId, kind: "studio_script", usd: meter.usd, detail: { parts: meter.parts, sources: found.sources.length } });
    return NextResponse.json({ projectId, state: next, researched: Boolean(found.notes) });
  } catch (e) {
    console.error("studio write failed", e);
    if (meter.usd > 0) await record({ userId: me.id, kind: "failed", usd: meter.usd, detail: { step: "studio_script", parts: meter.parts } });
    return NextResponse.json({ error: "The script didn't come out right. Tap Write again." }, { status: 502 });
  }
}
