import { NextResponse } from "next/server";
import { listFiles, getBuffer } from "@/lib/server/store";
import { MUSIC_MOODS, musicFor } from "@/lib/server/music";
import { findFree, importFree, rawSearch } from "@/lib/server/freeMusic";

export const maxDuration = 120;

// The background-music library: list it, add a track for a mood (?make=calm), or fetch one as a WAV in
// base64 parts (?file=music/calm/x.pcm&part=0) so it can be listened to outside a video
export async function GET(request: Request) {
  const q = new URL(request.url).searchParams;
  // Free CC0 music from Openverse: ?find=calm lists candidates, ?import=calm&n=5 adds them to the library
  const find = q.get("find"), imp = q.get("import");
  if (q.get("raw")) return NextResponse.json(await rawSearch(q.get("raw")!));
  if (find || imp) {
    const mood = (find || imp)!;
    if (!MUSIC_MOODS.includes(mood)) return NextResponse.json({ error: "Unknown mood" }, { status: 400 });
    if (find) return NextResponse.json({ tracks: await findFree(mood) });
    return NextResponse.json(await importFree(mood, Math.min(8, Number(q.get("n") || 5))));
  }
  const make = q.get("make");
  if (make) {
    if (!MUSIC_MOODS.includes(make)) return NextResponse.json({ error: "Unknown mood" }, { status: 400 });
    const before = (await listFiles(`music/${make}/`)).filter((f) => f.pathname.endsWith(".pcm")).length;
    const got = await musicFor(make);
    const after = (await listFiles(`music/${make}/`)).filter((f) => f.pathname.endsWith(".pcm")).length;
    return NextResponse.json({ made: after > before, ok: !!got, tracks: after });
  }
  const file = q.get("file");
  if (file) {
    if (!/^music\/[a-z]+\/[\w.-]+\.pcm$/.test(file)) return NextResponse.json({ error: "Bad file" }, { status: 400 });
    const pcm = await getBuffer(file);
    if (!pcm) return NextResponse.json({ error: "Not found" }, { status: 404 });
    const head = Buffer.alloc(44);
    head.write("RIFF", 0); head.writeUInt32LE(36 + pcm.length, 4); head.write("WAVEfmt ", 8);
    head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22); head.writeUInt32LE(24000, 24);
    head.writeUInt32LE(48000, 28); head.writeUInt16LE(2, 32); head.writeUInt16LE(16, 34); head.write("data", 36); head.writeUInt32LE(pcm.length, 40);
    const wav = Buffer.concat([head, pcm]);
    const size = 600_000, part = Number(q.get("part") || 0);
    return NextResponse.json({ parts: Math.ceil(wav.length / size), part, data: wav.subarray(part * size, (part + 1) * size).toString("base64") });
  }
  const all = (await listFiles("music/")).filter((f) => f.pathname.endsWith(".pcm"));
  return NextResponse.json({ tracks: all.map((f) => ({ file: f.pathname, seconds: Math.round(f.size / 48000), free: f.pathname.includes("/ov-") })) });
}
