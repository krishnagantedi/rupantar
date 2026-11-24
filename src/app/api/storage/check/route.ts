import { NextResponse } from "next/server";
import { deleteFiles, getBuffer, listFiles, putFile, usingR2 } from "@/lib/server/store";

// Writes, reads and deletes one tiny file to show storage works (no file contents or keys are returned)
export async function GET() {
  const path = "health/probe.txt";
  try {
    await putFile(path, "ok", "text/plain");
    const back = (await getBuffer(path))?.toString();
    const listed = (await listFiles("health/")).some((f) => f.pathname === path);
    await deleteFiles(path);
    const library = { music: (await listFiles("music/")).filter((f) => f.pathname.endsWith(".pcm")).length, sfx: (await listFiles("sfx/")).filter((f) => f.pathname.endsWith(".pcm")).length };
    return NextResponse.json({ r2: usingR2(), ok: back === "ok" && listed, library });
  } catch (e) {
    return NextResponse.json({ r2: usingR2(), ok: false, error: (e as Error).message.slice(0, 200) }, { status: 500 });
  }
}
