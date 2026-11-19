import { NextResponse } from "next/server";
import { connect, readState } from "@/lib/server/youtube";

/** Google sends the user back here after they allow uploads */
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const state = readState(searchParams.get("state"));
  const code = searchParams.get("code");
  let result = "ok";
  if (!state || !code) result = searchParams.get("error") === "access_denied" ? "denied" : "error";
  else {
    try {
      await connect(state.userId, code);
    } catch (e) {
      console.error("youtube connect failed", e);
      result = e instanceof Error && e.message === "no-channel" ? "no-channel" : "error";
    }
  }
  if (!state?.app) return NextResponse.redirect(`${origin}/profile/?youtube=${result}`);
  // From the app: hand control back to it (same pattern as sign-in)
  const target = `in.rupantar.app://youtube?result=${result}`;
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="refresh" content="0;url=${target}"><title>Back to Rupantar</title>
<style>body{margin:0;min-height:100dvh;display:flex;align-items:center;justify-content:center;font-family:sans-serif;background:#eef6f2;color:#1d2b28;text-align:center}a{display:inline-block;margin-top:16px;border-radius:999px;background:#2a9d80;color:#fff;font-weight:700;padding:14px 28px;text-decoration:none}</style>
</head><body><div><p>${result === "ok" ? "YouTube connected." : "YouTube wasn't connected."} Returning to the app…</p><a href="${target}">Open Rupantar</a></div><script>location.href=${JSON.stringify(target)}</script></body></html>`;
  return new NextResponse(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
}
