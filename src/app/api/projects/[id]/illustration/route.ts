import { NextResponse } from "next/server";
import type { WeekOutput } from "@/lib/server/generation";
import { illustrate, ILLUSTRATION_STYLES } from "@/lib/server/images";
import { createAdmin, createClient } from "@/lib/supabase/server";
import { PALETTES } from "@/lib/styles";
import { isPremiumUser, withPremium } from "@/lib/server/premium";

import { startMeter } from "@/lib/server/meter";
import { record } from "@/lib/server/usage";
import { getFile, putFile } from "@/lib/server/store";
import { createHash } from "node:crypto";
export const maxDuration = 60;

// Illustrations per written week (about ₹4 each; three per AI video)
const PER_WRITE = 90;

/** Draws one topic illustration for an AI video, in the video's colours and drawing style. Returns the image. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  // Row-level security: only the owner can see their project
  const { data: project } = await supabase.from("projects").select("id, status").eq("id", id).maybeSingle();
  if (!project || project.status !== "ready") return NextResponse.json({ error: "Video not found." }, { status: 404 });

  const body = (await request.json().catch(() => null)) as { visual?: string; topic?: string; palette?: string; style?: number; video?: string } | null;
  const visual = body?.visual?.trim().slice(0, 200);
  const palette = PALETTES.find((p) => p.name === body?.palette);
  if (!visual || !palette) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  const style = ILLUSTRATION_STYLES[Math.abs(Number(body?.style) || 0) % ILLUSTRATION_STYLES.length];

  // The same picture for the same video is kept, so a video made again after an edit doesn't pay for it twice
  const { data: me } = await supabase.auth.getClaims();
  const baseVideo = (body?.video ?? "").split("~")[0].replace(/[^\w-]/g, "").slice(0, 40);
  const cacheKey = baseVideo && me?.claims?.sub ? `pictures/${me.claims.sub}/${baseVideo}/${createHash("sha1").update(`${visual}|${palette.name}|${style}`).digest("hex").slice(0, 16)}` : "";
  if (cacheKey) {
    const kept = await getFile(cacheKey).catch(() => null);
    if (kept) return new Response(kept.stream, { headers: { "Content-Type": kept.contentType || "image/png", "Cache-Control": "no-store" } });
  }

  const admin = createAdmin();
  const { data: gen } = await admin.from("generations").select("id, output").eq("project_id", id).order("created_at", { ascending: false }).limit(1).single();
  const output = gen?.output as (WeekOutput & { illustrations?: number }) | undefined;
  if (!gen || !output) return NextResponse.json({ error: "Not found." }, { status: 404 });
  if ((output.illustrations ?? 0) >= PER_WRITE) return NextResponse.json({ error: "Illustration limit reached for this week." }, { status: 429 });

  const { data: who } = await supabase.auth.getClaims();
  const premium = await isPremiumUser(who?.claims?.sub as string | undefined);
  const meter = startMeter();
  const img = await withPremium(premium, () => illustrate((body?.topic ?? "").slice(0, 120), visual, palette, style));
  if (!img) return NextResponse.json({ error: "Couldn't draw it." }, { status: 502 });
  await record({ userId: who?.claims?.sub as string, projectId: id, video: body?.video?.slice(0, 40) || null, kind: "picture", usd: meter.usd, detail: { parts: meter.parts } });
  output.illustrations = (output.illustrations ?? 0) + 1;
  await admin.from("generations").update({ output }).eq("id", gen.id);
  if (cacheKey) await putFile(cacheKey, Buffer.from(img.data), img.mime).catch(() => undefined);
  return new Response(new Uint8Array(img.data), { headers: { "Content-Type": img.mime, "Cache-Control": "no-store" } });
}
