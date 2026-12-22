import { createHash } from "node:crypto";
import { createServerClient } from "@supabase/ssr";
import { NextResponse } from "next/server";
import { createAdmin } from "@/lib/supabase/server";
import { deleteFiles, listFiles } from "@/lib/server/store";

// Temporary: runs the Studio routes as a throwaway test account while Studio is being checked. Removed afterwards.
export const maxDuration = 300;
const HASH = "84aa5a9a221e1cc505d516482cdbcd1dc6d01ffc82bd8d2079ef507bca8be2e4";
const EMAIL = "studio-selftest@example.com";
const ALLOWED = /^\/(api\/studio\/(profile|write|build|kit)|api\/render|api\/hyperframes\/compose|studio)\//;

export async function GET(request: Request) {
  const url = new URL(request.url), t = url.searchParams.get("t") ?? "";
  if (createHash("sha256").update(t).digest("hex") !== HASH) return new Response("Not found", { status: 404 });
  const admin = createAdmin(), password = createHash("sha256").update(`pw:${t}`).digest("hex");
  const path = url.searchParams.get("p") ?? "";
  if (path === "remove") {
    const { data } = await admin.auth.admin.listUsers({ perPage: 200 });
    const u = data.users.find((x) => x.email === EMAIL);
    if (!u) return NextResponse.json({ gone: true });
    const files = (await Promise.all([`renders/${u.id}/`, `studio/takes/${u.id}/`, `hyperframes/${u.id}/`].map((p) => listFiles(p)))).flat().map((f) => f.pathname);
    await deleteFiles(files);
    const { error } = await admin.auth.admin.deleteUser(u.id);
    return NextResponse.json({ files: files.length, error: error?.message ?? null });
  }
  if (!ALLOWED.test(path)) return NextResponse.json({ error: "path" }, { status: 400 });
  const jar = new Map<string, string>();
  const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { cookies: { getAll: () => [...jar].map(([name, value]) => ({ name, value })), setAll: (c) => c.forEach((x) => jar.set(x.name, x.value)) } });
  let signed = await supabase.auth.signInWithPassword({ email: EMAIL, password });
  if (signed.error) {
    const made = await admin.auth.admin.createUser({ email: EMAIL, password, email_confirm: true });
    if (made.error) return NextResponse.json({ error: made.error.message }, { status: 500 });
    signed = await supabase.auth.signInWithPassword({ email: EMAIL, password });
  }
  if (signed.error) return NextResponse.json({ error: signed.error.message }, { status: 500 });
  const began = Date.now(), body = url.searchParams.get("b");
  const res = await fetch(new URL(path, url.origin), { method: url.searchParams.get("m") ?? "GET", headers: { cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; "), ...(body ? { "Content-Type": "application/json" } : {}) }, body: body || undefined, cache: "no-store" });
  const text = await res.text();
  let out: unknown = text.slice(0, Number(url.searchParams.get("n")) || 3000);
  try {
    const d = JSON.parse(text) as Record<string, unknown>;
    if (typeof d.audio === "string") d.audio = `${d.audio.length} characters`;
    out = d;
  } catch {}
  return NextResponse.json({ status: res.status, seconds: (Date.now() - began) / 1000, bytes: text.length, out });
}
