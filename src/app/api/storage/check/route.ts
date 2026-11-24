import { NextResponse } from "next/server";
import { deleteFiles, getBuffer, listFiles, putFile, usingR2 } from "@/lib/server/store";

// Writes, reads and deletes one tiny file to show storage works (no file contents or keys are returned)
export async function GET() {
  const path = "health/probe.txt";
  try {
    await putFile(path, "ok", "text/plain");
    const back = (await getBuffer(path))?.toString();
    // A binary file the size of a sound effect too, as music and effects are stored
    const bin = Buffer.alloc(48_000, 7);
    await putFile("health/probe.pcm", bin, "application/octet-stream");
    const binOk = (await getBuffer("health/probe.pcm"))?.equals(bin);
    await deleteFiles("health/probe.pcm");
    if (!binOk) throw new Error("binary file didn't come back intact");
    const listed = (await listFiles("health/")).some((f) => f.pathname === path);
    await deleteFiles(path);
    const library = { music: (await listFiles("music/")).filter((f) => f.pathname.endsWith(".pcm")).length, sfx: (await listFiles("sfx/")).filter((f) => f.pathname.endsWith(".pcm")).length };
    return NextResponse.json({ r2: usingR2(), ok: back === "ok" && listed, library });
  } catch (e) {
    // Only lengths, never the values, to spot a key pasted into the wrong box
    const len = (v?: string) => (v ?? "").length;
    const trimmed = (v?: string) => (v ?? "") !== (v ?? "").trim();
    const e2 = process.env;
    return NextResponse.json({ r2: usingR2(), ok: false, error: (e as Error).message.slice(0, 200), lengths: { account: len(e2.R2_ACCOUNT_ID), key: len(e2.R2_ACCESS_KEY_ID), secret: len(e2.R2_SECRET_ACCESS_KEY), bucket: len(e2.R2_BUCKET) }, hadSpaces: [e2.R2_ACCOUNT_ID, e2.R2_ACCESS_KEY_ID, e2.R2_SECRET_ACCESS_KEY, e2.R2_BUCKET].map(trimmed) }, { status: 500 });
  }
}
