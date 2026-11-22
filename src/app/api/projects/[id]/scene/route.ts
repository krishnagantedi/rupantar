import { NextResponse } from "next/server";
import type { WeekOutput } from "@/lib/server/generation";
import { drawScene } from "@/lib/server/images";
import { locate } from "@/lib/server/locate";
import { isPremiumUser, withPremium } from "@/lib/server/premium";
import { createAdmin, createClient } from "@/lib/supabase/server";
import { MOODS } from "@/lib/explainerLook";
import { startMeter } from "@/lib/server/meter";
import { record } from "@/lib/server/usage";

export const maxDuration = 90;

// Pictures per written week, shared with other AI pictures (explainers use up to 10 each)
const PER_WRITE = 150;

/**
 * One picture for an explainer video, and where its labelled parts are.
 * body: { visual, labels, world, topic, mood, ref?: { data (base64), mime } }
 * Returns { image (base64), mime, subject, spots }.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: project } = await supabase.from("projects").select("id, status").eq("id", id).maybeSingle();
  if (!project || project.status !== "ready") return NextResponse.json({ error: "Video not found." }, { status: 404 });

  const body = (await request.json().catch(() => null)) as { visual?: string; labels?: string[]; world?: string; topic?: string; mood?: string; video?: string; ref?: { data?: string; mime?: string } } | null;
  const visual = body?.visual?.trim().slice(0, 300);
  if (!visual) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  const labels = (body?.labels ?? []).filter((l) => typeof l === "string" && l.trim()).map((l) => l.trim().slice(0, 24)).slice(0, 3);
  const mood = MOODS.find((m) => m.name === body?.mood) ?? MOODS[0];
  const ref = body?.ref?.data && body.ref.data.length < 2_500_000 ? { data: body.ref.data, mime: body.ref.mime || "image/jpeg" } : undefined;

  const admin = createAdmin();
  const { data: gen } = await admin.from("generations").select("id, output").eq("project_id", id).order("created_at", { ascending: false }).limit(1).single();
  const output = gen?.output as (WeekOutput & { illustrations?: number }) | undefined;
  if (!gen || !output) return NextResponse.json({ error: "Not found." }, { status: 404 });
  if ((output.illustrations ?? 0) >= PER_WRITE) return NextResponse.json({ error: "Picture limit reached for this week." }, { status: 429 });

  const { data: who } = await supabase.auth.getClaims();
  const premium = await isPremiumUser(who?.claims?.sub as string | undefined);
  const meter = startMeter();
  const img = await withPremium(premium, () =>
    drawScene({ world: (body?.world ?? "").slice(0, 300), light: mood.light, visual, topic: (body?.topic ?? "").slice(0, 120), ref }),
  );
  if (!img) return NextResponse.json({ error: "Couldn't draw it." }, { status: 502 });
  const where = await locate(img.data, img.mime, labels);
  await record({ userId: who?.claims?.sub as string, projectId: id, video: body?.video?.slice(0, 40) || null, kind: "picture", usd: meter.usd, detail: { parts: meter.parts } });
  // Re-read before counting: several pictures are drawn at once
  const { data: fresh } = await admin.from("generations").select("output").eq("id", gen.id).single();
  const now = (fresh?.output ?? output) as WeekOutput & { illustrations?: number };
  now.illustrations = (now.illustrations ?? 0) + 1;
  await admin.from("generations").update({ output: now }).eq("id", gen.id);
  return NextResponse.json({ image: img.data.toString("base64"), mime: img.mime, subject: where.subject, spots: where.spots });
}
