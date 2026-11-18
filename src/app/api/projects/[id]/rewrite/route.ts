import { NextResponse } from "next/server";
import { RewriteLimit, rewriteItem } from "@/lib/server/generation";
import { createClient } from "@/lib/supabase/server";

export const maxDuration = 120;

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: project } = await supabase.from("projects").select("id, status").eq("id", id).maybeSingle();
  if (!project || project.status !== "ready") return NextResponse.json({ error: "Project not found." }, { status: 404 });

  const body = (await request.json().catch(() => null)) as { kind?: string; index?: number } | null;
  if ((body?.kind !== "short" && body?.kind !== "post") || typeof body.index !== "number") {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }
  try {
    const item = await rewriteItem(id, body.kind, body.index);
    return NextResponse.json({ item });
  } catch (e) {
    if (e instanceof RewriteLimit) {
      return NextResponse.json({ error: "That's the most rewrites for this week. Tap Write again for a fresh set." }, { status: 429 });
    }
    console.error("rewrite failed", e);
    return NextResponse.json({ error: "Couldn't rewrite that one. Try again." }, { status: 502 });
  }
}
