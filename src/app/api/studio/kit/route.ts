import { NextResponse } from "next/server";
import { startMeter } from "@/lib/server/meter";
import { cleanState, loadStudio, saveStudio, studioProfile, whoami } from "@/lib/server/studioStore";
import { postingKit } from "@/lib/server/studioWrite";
import { record } from "@/lib/server/usage";

export const maxDuration = 120;

/** Writes the titles, description, tags, pinned comment and captions for a Studio Short */
export async function POST(request: Request) {
  const me = await whoami();
  if (!me) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const b = (await request.json().catch(() => ({}))) as { projectId?: string; state?: unknown };
  const state = cleanState(b.state);
  if (!state.script.trim()) return NextResponse.json({ error: "Write the script first." }, { status: 400 });
  const meter = startMeter();
  try {
    const profile = await studioProfile(me);
    const kit = await postingKit({ script: state.script, notes: state.notes, sources: state.sources, profile: profile.voice_profile, credit: state.credit ?? "", aiVoice: true });
    const next = { ...state, kit, title: kit.titles[0]?.text ?? state.title };
    const projectId = await saveStudio(me, b.projectId ?? null, next);
    await record({ userId: me.id, projectId, kind: "studio_kit", usd: meter.usd, detail: { parts: meter.parts } });
    return NextResponse.json({ projectId, state: next });
  } catch (e) {
    console.error("studio kit failed", e);
    return NextResponse.json({ error: "The posting kit didn't come out right. Try again." }, { status: 502 });
  }
}

/** Saves what is on the screen (topic, script, look, title). The first save creates the project. */
export async function PUT(request: Request) {
  const me = await whoami();
  if (!me) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const b = (await request.json().catch(() => ({}))) as { projectId?: string; state?: unknown };
  if (b.projectId && !(await loadStudio(me, b.projectId))) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const state = cleanState(b.state);
  if (!state.topic.trim() && !state.script.trim()) return NextResponse.json({ error: "Nothing to save yet." }, { status: 400 });
  return NextResponse.json({ projectId: await saveStudio(me, b.projectId ?? null, state) });
}
