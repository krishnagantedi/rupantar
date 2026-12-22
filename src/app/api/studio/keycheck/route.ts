import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { elevenAccount } from "@/lib/server/eleven";
import { createAdmin } from "@/lib/supabase/server";

// Temporary: whether the ElevenLabs key can do what Studio needs. Makes no audio and shows no key. Removed afterwards.
export const maxDuration = 60;
const HASH = "76fbd793db1019fb3a56264f70859466ecab12a6042db8e52d730e189cb01193";
const sha = (s: string) => createHash("sha256").update(s).digest("hex");

export async function GET(request: Request) {
  if (sha(new URL(request.url).searchParams.get("t") ?? "") !== HASH) return new Response("Not found", { status: 404 });
  const key = (process.env.ELEVENLABS_API_KEY ?? "").trim();
  const { data: p } = await createAdmin().from("studio_profiles").select("eleven_voice_id, eleven_voice_name").limit(1).maybeSingle();
  const account = await elevenAccount().then((a) => ({ voices: a.voices.filter((v) => v.mine).map((v) => v.name), total: a.voices.length, found: a.voices.some((v) => v.id === p?.eleven_voice_id), left: a.left, resets: a.resets, limited: a.limited })).catch((e: Error) => ({ error: e.message }));
  // Requests with nothing in them: ElevenLabs refuses them, and says whether it is for want of permission
  const refusal = async (path: string, body: BodyInit, json = true) => {
    const r = await fetch(`https://api.elevenlabs.io${path}`, { method: "POST", headers: { "xi-api-key": key, ...(json ? { "Content-Type": "application/json" } : {}) }, body, cache: "no-store" });
    const t = await r.text();
    return { status: r.status, lacks: /missing the permission (\w+)/.exec(t)?.[1] ?? null, says: r.ok ? "unexpectedly accepted" : t.slice(0, 160) };
  };
  const [speech, listening, sounds] = await Promise.all([refusal(`/v1/text-to-speech/${p?.eleven_voice_id}`, "{}"), refusal("/v1/speech-to-text", new FormData(), false), refusal("/v1/sound-generation", "{}")]);
  return NextResponse.json({ voice: p?.eleven_voice_name, account, speech, listening, sounds, spaces: key.length !== (process.env.ELEVENLABS_API_KEY ?? "").length, fingerprint: sha(key).slice(0, 8) });
}
