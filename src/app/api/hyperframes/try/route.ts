import { NextResponse } from "next/server";
import { getBuffer, listFiles } from "@/lib/server/store";
import { writeComposition, type Render } from "@/lib/server/hyperframes";

// Temporary: writes a premium composition for the newest AI video, to test the scene writer. Removed after testing.
export const maxDuration = 300;
export async function GET(request: Request) {
  if (new URL(request.url).searchParams.get("k") !== "035909d3f90e3c9ad57023f549c024fe") return NextResponse.json({}, { status: 404 });
  const files = (await listFiles("renders/")).filter((f) => f.pathname.endsWith(".json") && !f.pathname.includes("~"));
  for (const f of files.sort((a, b) => b.size - a.size)) {
    const r = JSON.parse((await getBuffer(f.pathname))!.toString()) as Render & { mode?: string };
    if (!r.lines?.length || !r.audio || r.mode) continue;
    const t = Date.now();
    const html = await writeComposition(r);
    return new Response(`<!-- ms=${Date.now() - t} lines=${r.lines.length} durationMs=${r.durationMs} fonts=${JSON.stringify(r.style?.fonts ?? {})} -->\n` + html, { headers: { "Content-Type": "text/plain" } });
  }
  return NextResponse.json({ error: "none" });
}
