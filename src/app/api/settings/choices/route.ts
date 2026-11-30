import { NextResponse } from "next/server";
import { createAdmin, createClient } from "@/lib/supabase/server";

import { getChoices, saveChoices } from "@/lib/server/choices";

// The service picked for each step, and where this month's AI money went (from the cost of every call)
const INR = 88;
const PART_LABEL: Record<string, string> = { writing: "Writing and planning", voice: "AI voice", captions: "Word timings (Scribe)", pictures: "Pictures", music: "Music", sfx: "Sound effects" };
const KIND_LABEL: Record<string, string> = { ai_video: "AI videos", explainer: "Explainer videos", picture: "Pictures", premium_scenes: "Premium scenes (old)", hyperframes_scenes: "HyperFrames scenes", scenes: "Scene graphics on clips", edit: "Edits by typing", music: "Music", transcript: "Transcripts" };

async function me() {
  const { data } = await (await createClient()).auth.getClaims();
  return data?.claims?.sub as string | undefined;
}

export async function GET() {
  const user = await me();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const start = new Date();
  start.setDate(1);
  start.setHours(0, 0, 0, 0);
  const { data } = await createAdmin().from("ai_events").select("kind, usd, detail").eq("user_id", user).gte("created_at", start.toISOString()).limit(5000);
  const byKind: Record<string, { label: string; inr: number; count: number }> = {};
  const byPart: Record<string, { label: string; inr: number }> = {};
  let total = 0;
  for (const e of (data ?? []).filter((x) => x.kind !== "diagnostic")) {
    const inr = Number(e.usd ?? 0) * INR;
    total += inr;
    const k = (byKind[e.kind] ??= { label: KIND_LABEL[e.kind] ?? e.kind, inr: 0, count: 0 });
    k.inr += inr;
    k.count++;
    const parts = (e.detail as { parts?: Record<string, number> } | null)?.parts;
    if (parts) for (const [p, usd] of Object.entries(parts)) (byPart[p] ??= { label: PART_LABEL[p] ?? p, inr: 0 }).inr += Number(usd) * INR;
    else (byPart[e.kind === "premium_scenes" || e.kind === "hyperframes_scenes" || e.kind === "scenes" || e.kind === "edit" ? "writing" : e.kind] ??= { label: PART_LABEL[e.kind] ?? KIND_LABEL[e.kind] ?? e.kind, inr: 0 }).inr += inr;
  }
  const round = (n: number) => Math.round(n * 100) / 100;
  return NextResponse.json({
    choices: await getChoices(),
    month: start.toISOString().slice(0, 7),
    total: round(total),
    byKind: Object.values(byKind).map((k) => ({ ...k, inr: round(k.inr) })).sort((a, b) => b.inr - a.inr),
    byPart: Object.values(byPart).map((p) => ({ ...p, inr: round(p.inr) })).filter((p) => p.inr > 0).sort((a, b) => b.inr - a.inr),
  });
}

export async function POST(request: Request) {
  if (!(await me())) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const saved = await saveChoices(await request.json().catch(() => ({})));
  return NextResponse.json({ choices: saved });
}
