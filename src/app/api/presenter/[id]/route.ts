import { NextResponse } from "next/server";
import { presenterStatus } from "@/lib/server/presenter";
import { createClient } from "@/lib/supabase/server";

/** The app polls this until the presenter video is ready */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const s = await presenterStatus(userId, id).catch((e) => {
    console.error("presenter status", e);
    return { status: "rendering" as const };
  });
  if (!s) return NextResponse.json({ error: "Not found." }, { status: 404 });
  return NextResponse.json(s, { headers: { "Cache-Control": "no-store" } });
}
