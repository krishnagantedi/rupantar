import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { startMeter } from "@/lib/server/meter";
import { record } from "@/lib/server/usage";
import { planScenes, type Phrase } from "@/lib/server/scenes";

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
  return NextResponse.json(plan);
}


// TEMPORARY: plans scenes for a sample speech so the composer can be checked (removed after testing)
export async function GET(request: Request) {
  if (new URL(request.url).searchParams.get("demo") !== "compose-check-91c2") return NextResponse.json({ error: "Not found" }, { status: 404 });
  const s = [
    ["Just 20 days lo naaku", 0, 1600], ["2,000+ subscribers vachaaru.", 1600, 3600], ["Naaku ardhamaina tips konni", 3600, 5600],
    ["YouTube is all about quality.", 5600, 7800], ["Nuvvu entha quality stuff istavo, neeku antha reach peruguthundhi.", 7800, 11400],
    ["Because Instagram is more about trends and quantity.", 11400, 14200], ["Nuvvu enni reels upload chesthunnav, enni shares, enni likes vachini.", 14200, 17800],
    ["But YouTube is how much quality you deliver to the audience.", 17800, 20600], ["Endhukante YouTube loki velle prathi okkaru edho okati nerchukundaam ani velthaaru.", 20600, 24400],
    ["Entertainment ki Instagram undhi, Twitter undhi.", 24400, 26400], ["Naa salary 30 thousand nunchi 1 lakh ki vellindhi, finance nunchi startups ki shift ayyaka.", 26400, 31000],
    ["So YouTube primary purpose enti? Edhaina nerchukundham ani velthaaru kabbatti", 31000, 34000],
    ["you need that quality. Comment YOUTUBE, I'll share that document which can help you!", 34000, 37000],
  ].map(([text, startMs, endMs]) => ({ text: text as string, startMs: startMs as number, endMs: endMs as number }));
  const meter = startMeter();
  const plan = await planScenes({ phrases: s, clipMs: 37000, language: "te" });
  return NextResponse.json({ usd: meter.usd, person: plan.person, lines: plan.lines.map((l) => ({ startMs: l.startMs, endMs: l.endMs, template: l.scene.template })), badges: plan.badges, accent: (plan.style.palette as { a1?: string; a2?: string }).a1, accent2: (plan.style.palette as { a2?: string }).a2 });
}
