import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

// The Android app sends its last crash here on the next launch, so it shows up in the server logs
export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { report?: string; build?: string } | null;
  if (!body?.report) return NextResponse.json({ ok: true });
  const { data } = await (await createClient()).auth.getClaims();
  console.error("APP CRASH", { user: data?.claims?.sub ?? null, build: body.build ?? null }, body.report.slice(0, 8000));
  return NextResponse.json({ ok: true });
}
