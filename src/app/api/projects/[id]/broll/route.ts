import { NextResponse } from "next/server";
import { startMeter } from "@/lib/server/meter";
import { allowance, creditsMessage, CREDITS, record } from "@/lib/server/usage";
import { z } from "zod";
import type { WeekOutput } from "@/lib/server/generation";
import { illustrate, ILLUSTRATION_STYLES } from "@/lib/server/images";
import { complete, extractJson } from "@/lib/server/llm";
import { isPremiumUser, withPremium } from "@/lib/server/premium";
import { geminiAllowed } from "@/lib/server/spend";
import { createAdmin, createClient } from "@/lib/supabase/server";
import { BASE_PALETTES as PALETTES } from "@/lib/styles";

export const maxDuration = 90;

const PER_WRITE = 90; // shared with AI video pictures
const Picks = z.object({
  pictures: z.array(z.object({ at: z.number().int().min(0), visual: z.string().min(4).max(200) })).min(1).max(3),
});

/**
 * AI pictures for a clip: picks the two moments where a picture best shows what's being said,
 * draws them, and returns them with the caption group they belong to.
 * body: { index, captions: string[] }
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: project } = await supabase.from("projects").select("id, status, content_language").eq("id", id).maybeSingle();
  if (!project || project.status !== "ready") return NextResponse.json({ error: "Video not found." }, { status: 404 });

  const body = (await request.json().catch(() => null)) as { index?: number; captions?: string[] } | null;
  const captions = (body?.captions ?? []).filter((c) => typeof c === "string").slice(0, 80).map((c) => c.slice(0, 120));
  if (typeof body?.index !== "number" || captions.length < 3) return NextResponse.json({ error: "Bad request" }, { status: 400 });

  const admin = createAdmin();
  const { data: gen } = await admin.from("generations").select("id, output").eq("project_id", id).order("created_at", { ascending: false }).limit(1).single();
  const output = gen?.output as (WeekOutput & { illustrations?: number }) | undefined;
  const short = output?.shorts[body.index];
  if (!gen || !output || !short) return NextResponse.json({ error: "Short not found." }, { status: 404 });
  if ((output.illustrations ?? 0) + 2 > PER_WRITE) return NextResponse.json({ error: "You've used this week's AI pictures. The clip was made without them.", limitReached: true }, { status: 429 });
  const { data: me } = await supabase.auth.getClaims();
  const userId = me?.claims?.sub as string;
  const allowed = await allowance(userId, me?.claims?.email as string | undefined);
  if (allowed.creditsLeft < CREDITS.broll) return NextResponse.json({ error: creditsMessage(allowed, CREDITS.broll), limitReached: true, needsPlan: true }, { status: 402 });
  const meter = startMeter();
  if (!(await geminiAllowed())) {
    return NextResponse.json({ error: "AI pictures have reached today's limit. They're back after 5:30 AM.", limitReached: true }, { status: 503 });
  }

  const { data: who } = await supabase.auth.getClaims();
  const premium = await isPremiumUser(who?.claims?.sub as string | undefined);
  try {
    // 1. Where a picture helps most: concrete things, places, numbers, before/after
    const res = await complete({
      system:
        "You pick B-roll moments for a vertical talking-head clip. Reply with JSON only.",
      user: `Numbered caption groups from the clip, in order (the speaker may use ${project.content_language === "en" ? "English" : "an Indian language, possibly mixed with English"}):
${captions.map((c, i) => `${i}. ${c}`).join("\n")}

Pick the 2 moments where a picture on screen would best show what the speaker is describing: a concrete object, place, action, comparison or number. Not the first 2 groups (the speaker's face matters there), and at least 4 groups apart.
For each, describe one picture in English: a single clear scene in one sentence, no text or numbers in the picture, no logos or brand names, no real or famous people.
{"pictures":[{"at":<group number>,"visual":"<one sentence>"}]}`,
      maxTokens: 400,
      task: "plan",
    });
    const picks = Picks.parse(extractJson(res.text))
      .pictures.filter((p) => p.at >= 2 && p.at < captions.length)
      .sort((a, b) => a.at - b.at)
      .filter((p, i, a) => i === 0 || p.at - a[i - 1].at >= 3)
      .slice(0, 2);
    if (!picks.length) return NextResponse.json({ pictures: [] });

    // 2. Draw them, in parallel, each in a different palette and style for variety
    const offset = Math.floor(Math.random() * PALETTES.length);
    const drawn = await Promise.all(
      picks.map((p, i) =>
        withPremium(premium, () =>
          illustrate(short.hook.slice(0, 120), p.visual, PALETTES[(offset + i * 7) % PALETTES.length], ILLUSTRATION_STYLES[(offset + i) % ILLUSTRATION_STYLES.length]),
        ).catch(() => null),
      ),
    );
    const pictures = picks
      .map((p, i) => (drawn[i] ? { at: p.at, mime: drawn[i]!.mime, image: drawn[i]!.data.toString("base64") } : null))
      .filter((p) => p !== null);
    output.illustrations = (output.illustrations ?? 0) + pictures.length;
    await admin.from("generations").update({ output }).eq("id", gen.id);
    console.log("broll", id, body.index, `${pictures.length} pictures`);
    await record({ userId, projectId: id, kind: "broll", credits: CREDITS.broll, usd: meter.usd, detail: { short: body.index, parts: meter.parts } });
    return NextResponse.json({ pictures });
  } catch (e) {
    console.error("broll failed", e);
    return NextResponse.json({ error: "AI pictures didn't work this time. The clip was made without them." }, { status: 502 });
  }
}
