import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { startMeter } from "@/lib/server/meter";
import { record } from "@/lib/server/usage";
import { planScenes, type Phrase } from "@/lib/server/scenes";
import { putFile } from "@/lib/server/store";

export const maxDuration = 90;

/**
 * The scene builder for a talking-head clip: which words get a full-screen motion graphic, which get a badge.
 * body: { index, phrases: [{ text, startMs, endMs }] (ms from the clip's start), clipMs, brief?, preset?, type? }
 * Returns { lines: [{ say, startMs, endMs, scene }], badges: [{ startMs, endMs, brand, icon, label }], style }.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: project } = await supabase.from("projects").select("id, status, content_language, idea").eq("id", id).maybeSingle();
  if (!project || project.status !== "ready") return NextResponse.json({ error: "Video not found." }, { status: 404 });
  const body = (await request.json().catch(() => null)) as { index?: number; phrases?: Phrase[]; clipMs?: number; brief?: string; preset?: string; type?: string } | null;
  const phrases = (body?.phrases ?? [])
    .filter((p) => p && typeof p.text === "string" && Number.isFinite(p.startMs) && Number.isFinite(p.endMs))
    .slice(0, 200)
    .map((p) => ({ text: p.text.slice(0, 400), startMs: Math.max(0, p.startMs), endMs: p.endMs }));
  const clipMs = Number(body?.clipMs) || Math.max(0, ...phrases.map((p) => p.endMs));
  if (phrases.length < 2 || clipMs < 4000) return NextResponse.json({ error: "This clip is too short for scenes." }, { status: 400 });

  const { data: me } = await supabase.auth.getClaims();
  const meter = startMeter();
  const plan = await planScenes({ phrases, clipMs, brief: [body?.brief, project.idea].filter(Boolean).join("\n"), language: project.content_language ?? "en", preset: body?.preset, type: body?.type });
  if (me?.claims?.sub && meter.usd > 0) await record({ userId: me.claims.sub as string, projectId: id, video: null, kind: "scenes", usd: meter.usd, detail: { short: body?.index ?? 0, graphics: plan.lines.length, around: plan.person.length, badges: plan.badges.length, parts: meter.parts } });
  // Kept so the clip can be changed by typing later; the phone remembers it by this id
  const planId = `${id.slice(0, 8)}-s-${Date.now().toString(36)}`;
  if (me?.claims?.sub) await putFile(`renders/${me.claims.sub}/${planId}.json`, JSON.stringify({ kind: "clip", plan: { ...plan, planId } }), "application/json").catch(() => undefined);
  return NextResponse.json({ ...plan, planId });
}


