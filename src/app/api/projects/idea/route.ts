import { after, NextResponse } from "next/server";
import { z } from "zod";
import type { Segment } from "@/lib/data";
import { cleanMake } from "@/lib/make";
import type { LangId, WritingStyle } from "@/lib/prefs";
import { generateWeek } from "@/lib/server/generation";
import { checkCanAddVideo } from "@/lib/server/limits";
import { completeWithClaude, extractJson } from "@/lib/server/llm";
import { createAdmin, createClient } from "@/lib/supabase/server";
import { IDEA_VERSION, talkPrompt } from "@/prompts/idea.v1";

// The talk and the week are written after the response is sent
export const maxDuration = 300;

const SECONDS_PER_LINE = 12;
const Talk = z.object({ lines: z.array(z.string()).min(12) });

function clock(sec: number) {
  return `${String(Math.floor(sec / 60)).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}`;
}

function monthStart(d = new Date()) {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)).toISOString().slice(0, 10);
}

/** A week written from the creator's description: their prompt becomes a talk, and the talk becomes the week */
export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub as string | undefined;
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const body = (await request.json().catch(() => ({}))) as { idea?: string; prompt?: string; title?: string; make?: unknown };
  const idea = String(body.idea ?? "").trim().slice(0, 2000);
  const prompt = String(body.prompt ?? "").trim().slice(0, 6000);
  if (prompt.length < 40) return NextResponse.json({ error: "Write the direction plan first." }, { status: 400 });

  const blocked = await checkCanAddVideo(userId, null);
  if (blocked) return NextResponse.json({ error: blocked, limit: true }, { status: 403 });

  const { data: profile } = await supabase.from("profiles").select("content_language, writing_style").single();
  const language = (profile?.content_language ?? "te") as LangId;
  const style = (profile?.writing_style ?? "mixed") as WritingStyle;
  const title = (String(body.title ?? "").trim() || idea.slice(0, 60) || "My video").slice(0, 120);
  const make = cleanMake(body.make);

  const admin = createAdmin();
  const { data: project, error } = await admin
    .from("projects")
    .insert({ user_id: userId, title, source_type: "prompt", idea, prompt, content_language: language, writing_style: style, status: "generating" })
    .select("id")
    .single();
  if (error || !project) {
    console.error("idea project", error);
    return NextResponse.json({ error: "Couldn't create the project. Try again." }, { status: 500 });
  }

  after(async () => {
    try {
      let lines: string[] | null = null;
      let cost = 0;
      for (let attempt = 1; attempt <= 2 && !lines; attempt++) {
        try {
          const res = await completeWithClaude({ ...talkPrompt(prompt, language, style), maxTokens: 16000 });
          cost += res.costUsd;
          lines = Talk.parse(extractJson(res.text)).lines.map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean);
        } catch (e) {
          console.error("idea talk failed", attempt, (e as Error).message.slice(0, 200));
        }
      }
      if (!lines) throw new Error("talk");
      const segments: Segment[] = lines.map((text, i) => ({ at: clock(i * SECONDS_PER_LINE), start: i * SECONDS_PER_LINE, end: (i + 1) * SECONDS_PER_LINE, text }));
      const durationSec = lines.length * SECONDS_PER_LINE;
      await admin.from("transcripts").upsert(
        { project_id: project.id, user_id: userId, provider: `prompt:${IDEA_VERSION}`, segments, cost_inr: Math.round(cost * 88 * 100) / 100 },
        { onConflict: "project_id" },
      );
      await admin.from("projects").update({ duration_sec: durationSec }).eq("id", project.id);
      const period = monthStart();
      const { data: usage } = await admin.from("usage").select("videos_used, minutes_used").eq("user_id", userId).eq("period_start", period).maybeSingle();
      await admin.from("usage").upsert(
        { user_id: userId, period_start: period, videos_used: (usage?.videos_used ?? 0) + 1, minutes_used: usage?.minutes_used ?? 0 },
        { onConflict: "user_id,period_start" },
      );
      console.log("idea talk", project.id, lines.length, "lines", `$${cost.toFixed(4)}`);
      await generateWeek(project.id, make);
    } catch (e) {
      console.error("idea project failed", e);
      await admin.from("projects").update({ status: "failed", error: "Couldn't write from your prompt. Try again." }).eq("id", project.id);
    }
  });
  return NextResponse.json({ projectId: project.id });
}
