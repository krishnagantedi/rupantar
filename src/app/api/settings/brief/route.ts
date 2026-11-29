import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getBrief, saveBrief } from "@/lib/server/brief";

// The standing video brief: read and save
async function signedIn() {
  const { data } = await (await createClient()).auth.getClaims();
  return Boolean(data?.claims?.sub);
}

export async function GET() {
  if (!(await signedIn())) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  return NextResponse.json({ brief: await getBrief() });
}

export async function POST(request: Request) {
  if (!(await signedIn())) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  return NextResponse.json({ brief: await saveBrief(await request.json().catch(() => ({}))) });
}
