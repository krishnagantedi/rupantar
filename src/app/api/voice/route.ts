import { NextResponse } from "next/server";
import type { LangId } from "@/lib/prefs";
import { createVoice, deleteVoice, VoiceError } from "@/lib/server/tts";
import { createAdmin, createClient } from "@/lib/supabase/server";

export const maxDuration = 60;

/** Saves the creator's own voice from a sample they recorded in the app, with their consent */
export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  const form = await request.formData().catch(() => null);
  const sample = form?.get("sample");
  if (form?.get("consent") !== "yes") return NextResponse.json({ error: "Confirm this is your own voice first." }, { status: 400 });
  if (!(sample instanceof Blob) || sample.size < 50_000) return NextResponse.json({ error: "The recording is too short. Use at least 8 seconds of you speaking." }, { status: 400 });
  if (sample.size > 8_000_000) return NextResponse.json({ error: "The recording is too long. Keep it under 20 seconds." }, { status: 400 });

  const { data: profile } = await supabase.from("profiles").select("content_language, voice_id, display_name").single();
  try {
    const voiceId = await createVoice(sample, `${profile?.display_name ?? "Creator"} (${user.id.slice(0, 8)})`, (profile?.content_language ?? "te") as LangId);
    await createAdmin().from("profiles").update({ voice_id: voiceId, voice_consent_at: new Date().toISOString() }).eq("id", user.id);
    if (profile?.voice_id) await deleteVoice(profile.voice_id);
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("voice create failed", e);
    if (e instanceof VoiceError && e.status === 422) {
      return NextResponse.json({ error: "That recording wasn't clear enough. Record again somewhere quiet, or pick a part of your file with only your voice." }, { status: 422 });
    }
    if (e instanceof VoiceError && (e.status === 403 || e.status === 401)) {
      return NextResponse.json({ error: "Voice cloning isn't switched on for Rupantar's account yet." }, { status: 503 });
    }
    return NextResponse.json({ error: "Couldn't save your voice. Try again in a minute." }, { status: 502 });
  }
}

/** Removes the creator's cloned voice */
export async function DELETE() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const { data: profile } = await supabase.from("profiles").select("voice_id").single();
  if (profile?.voice_id) await deleteVoice(profile.voice_id);
  await createAdmin().from("profiles").update({ voice_id: null, voice_consent_at: null }).eq("id", user.id);
  return NextResponse.json({ ok: true });
}
