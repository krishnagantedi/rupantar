import { NextResponse } from "next/server";

// In the Android app, Google sign-in runs in Chrome (Google blocks it inside apps' web views).
// Google returns here in Chrome; this hands the one-time code back to the app.
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = searchParams.get("next") ?? "";
  if (!code) return NextResponse.redirect(`${origin}/sign-in/?error=1`);
  const target = `in.rupantar.app://auth?code=${encodeURIComponent(code)}${next ? `&next=${encodeURIComponent(next)}` : ""}`;
  // A page with a button as well as the redirect, in case Chrome asks before opening the app
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="refresh" content="0;url=${target}"><title>Back to Rupantar</title>
<style>body{margin:0;min-height:100dvh;display:flex;align-items:center;justify-content:center;font-family:sans-serif;background:#eef6f2;color:#1d2b28;text-align:center}a{display:inline-block;margin-top:16px;border-radius:999px;background:#2a9d80;color:#fff;font-weight:700;padding:14px 28px;text-decoration:none}</style>
</head><body><div><p>Signed in. Returning to the app…</p><a href="${target}">Open Rupantar</a></div><script>location.href=${JSON.stringify(target)}</script></body></html>`;
  return new NextResponse(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
}
