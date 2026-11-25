import { getBuffer, listFiles } from "@/lib/server/store";

// Temporary: shows a kept premium composition to debug phone rendering. Removed after debugging.
export async function GET(request: Request) {
  const u = new URL(request.url);
  if (u.searchParams.get("k") !== "18e5a177c8c374cfbdc38b71b5375b72") return new Response("", { status: 404 });
  const v = (u.searchParams.get("v") ?? "").replace(/[^\w~-]/g, "");
  const f = (await listFiles("hyperframes/")).find((x) => x.pathname.endsWith("/" + v + ".html"));
  const b = f ? await getBuffer(f.pathname) : null;
  return new Response(b ? b.toString() : "none", { headers: { "Content-Type": "text/plain" } });
}
