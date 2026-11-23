import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/** The signed-in creator's id (for naming their uploads) */
export async function GET() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const id = data?.claims?.sub as string | undefined;
  return id ? NextResponse.json({ id }) : NextResponse.json({ error: "Sign in first." }, { status: 401 });
}
