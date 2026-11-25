import { getBuffer, listFiles } from "@/lib/server/store";
import { writeComposition, type Render } from "@/lib/server/hyperframes";

// Temporary: writes premium scenes for one AI video to check their quality. Removed after testing.
export const maxDuration = 300;
export async function GET(request: Request) {
  const u = new URL(request.url);
  if (u.searchParams.get("k") !== "18e5a177c8c374cfbdc38b71b5375b72") return new Response("", { status: 404 });
  const v = (u.searchParams.get("v") ?? "").replace(/[^\w~-]/g, "");
  const f = (await listFiles("renders/")).find((x) => x.pathname.endsWith("/" + v + ".json"));
  if (!f) return new Response("none");
  const r = JSON.parse((await getBuffer(f.pathname))!.toString()) as Render;
  const t = Date.now();
  const made = await writeComposition(r);
  return new Response(`<!-- ms=${Date.now() - t} usd=${made.usd.toFixed(4)} -->\n` + made.html.replace(/assets\/fonts\//g, "/fonts/full/"), { headers: { "Content-Type": "text/plain" } });
}
