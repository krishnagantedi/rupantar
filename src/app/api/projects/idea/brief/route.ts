import { NextResponse } from "next/server";
import { z } from "zod";
import { completeWithClaude, extractJson } from "@/lib/server/llm";
import { createClient } from "@/lib/supabase/server";
import { briefPrompt } from "@/prompts/idea.v1";

export const maxDuration = 60;

const Brief = z.object({ title: z.string().min(1), prompt: z.string().min(40) });

/** Turns the creator's description into a full writing prompt they can read and edit */
export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const body = (await request.json().catch(() => ({}))) as { description?: string };
  const description = String(body.description ?? "").trim().slice(0, 2000);
  if (description.length < 10) return NextResponse.json({ error: "Say a little more about the video: a sentence or two." }, { status: 400 });

  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const res = await completeWithClaude({ ...briefPrompt(description), maxTokens: 3000 });
      const v = Brief.parse(extractJson(res.text));
      return NextResponse.json({ title: v.title.slice(0, 120), prompt: v.prompt.trim() });
    } catch (e) {
      console.error("idea brief failed", attempt, (e as Error).message.slice(0, 200));
    }
  }
  return NextResponse.json({ error: "Couldn't write the prompt. Try again." }, { status: 502 });
}
