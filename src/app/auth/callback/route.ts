import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

// Google sends the creator back here with a one-time code.
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = searchParams.get("next");
  // Only allow same-site paths, never a full URL
  const safeNext = next && next.startsWith("/") && !next.startsWith("//") ? next : null;

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      const { data: profile } = await supabase.from("profiles").select("onboarded").single();
      const dest = profile?.onboarded ? safeNext ?? "/home/" : "/language/";
      return NextResponse.redirect(`${origin}${dest}`);
    }
  }
  return NextResponse.redirect(`${origin}/sign-in/?error=1`);
}
