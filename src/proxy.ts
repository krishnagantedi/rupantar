import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

// Screens that need a signed-in creator
const PROTECTED = ["/home", "/projects", "/usage", "/profile", "/new", "/plan", "/project", "/language", "/voice", "/videos", "/formulas"];

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    },
  );

  // Refreshes the session cookie when needed and checks the sign-in token locally (no network
  // round trip when the token is still valid). Keep this call directly after creating the client.
  const { data } = await supabase.auth.getClaims();
  const user = data?.claims?.sub ? { id: data.claims.sub } : null;

  const path = request.nextUrl.pathname;
  const needsUser = PROTECTED.some((p) => path === p || path.startsWith(`${p}/`));
  // The sample project stays open to everyone, so people can see results before signing in
  const isSample = path.startsWith("/project/sample");

  if (needsUser && !isSample && !user) {
    const url = request.nextUrl.clone();
    url.pathname = "/sign-in/";
    url.searchParams.set("next", path);
    return NextResponse.redirect(url);
  }

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|woff2?)$).*)"],
};
