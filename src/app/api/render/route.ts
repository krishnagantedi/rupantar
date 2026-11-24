import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getFile } from "@/lib/server/store";

/** A finished (or edited) AI video's plan with its voice, for the phone to make again. Only the owner's. */
export async function GET(request: Request) {
  const key = (new URL(request.url).searchParams.get("key") ?? "").replace(/[^\w~-]/g, "").slice(0, 60);
  const supabase = await createClient();
  const { data: me } = await supabase.auth.getClaims();
  if (!me?.claims?.sub) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const file = key ? await getFile(`renders/${me.claims.sub}/${key}.json`).catch(() => null) : null;
  if (!file) return NextResponse.json({ error: "This video's plan isn't kept any more. Make it again from its Short." }, { status: 404 });
  return new Response(file.stream, { headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
}
