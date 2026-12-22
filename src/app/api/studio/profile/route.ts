import { NextResponse } from "next/server";
import { elevenAccount, ElevenError, elevenReady } from "@/lib/server/eleven";
import { studioProfile, whoami } from "@/lib/server/studioStore";

/** The creator's Studio settings: their channel voice in words, and the ElevenLabs voice that reads their Shorts */
export async function GET() {
  const me = await whoami();
  if (!me) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const profile = await studioProfile(me);
  if (!elevenReady()) return NextResponse.json({ profile, eleven: { ready: false, voices: [], left: null, resets: null, problem: "No ElevenLabs key is set in Vercel yet." } });
  try {
    const a = await elevenAccount();
    // A key that can't list voices may still speak with one: it is tried, and ElevenLabs says so if the voice isn't there
    if (a.limited) return NextResponse.json({ profile, eleven: { ready: Boolean(profile.eleven_voice_id), ...a, problem: profile.eleven_voice_id ? "" : "Rupantar's ElevenLabs key can't list your voices. Turn on Voices (read) for that key in ElevenLabs, then pick one in the settings at the top." } });
    const found = !profile.eleven_voice_id || a.voices.some((v) => v.id === profile.eleven_voice_id);
    return NextResponse.json({ profile, eleven: { ready: Boolean(profile.eleven_voice_id) && found, ...a, problem: found ? "" : `"${profile.eleven_voice_name || "Your voice"}" isn't in the ElevenLabs account that Rupantar's key belongs to. In Vercel, replace ELEVENLABS_API_KEY with the key of the account that has it.` } });
  } catch (e) {
    return NextResponse.json({ profile, eleven: { ready: false, voices: [], left: null, resets: null, problem: e instanceof ElevenError ? e.message : "ElevenLabs didn't answer. Try again in a minute." } });
  }
}

export async function PUT(request: Request) {
  const me = await whoami();
  if (!me) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const b = (await request.json().catch(() => ({}))) as { voice_profile?: string; eleven_voice_id?: string; eleven_voice_name?: string };
  const now = await studioProfile(me);
  const next = {
    user_id: me.id,
    voice_profile: typeof b.voice_profile === "string" ? b.voice_profile.slice(0, 12000) : now.voice_profile,
    eleven_voice_id: typeof b.eleven_voice_id === "string" ? b.eleven_voice_id.replace(/[^\w-]/g, "").slice(0, 60) : now.eleven_voice_id,
    eleven_voice_name: typeof b.eleven_voice_name === "string" ? b.eleven_voice_name.slice(0, 80) : now.eleven_voice_name,
    updated_at: new Date().toISOString(),
  };
  const { error } = await me.supabase.from("studio_profiles").upsert(next);
  if (error) {
    console.error("studio profile", error);
    return NextResponse.json({ error: "Couldn't save. Try again." }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
