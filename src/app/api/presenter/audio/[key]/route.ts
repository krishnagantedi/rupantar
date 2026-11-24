import { getFile } from "@/lib/server/store";
import { checkAudioSig } from "@/lib/server/presenter";

/** HeyGen reads the voice track from here, with a signed link (the file itself stays private) */
export async function GET(request: Request, { params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  if (!/^[0-9a-f-]{36}$/.test(key) || !checkAudioSig(key, new URL(request.url).searchParams.get("sig"))) return new Response("Not found", { status: 404 });
  const file = await getFile(`presenter/${key}.wav`).catch(() => null);
  if (!file) return new Response("Not found", { status: 404 });
  return new Response(file.stream, { headers: { "Content-Type": "audio/wav", "Cache-Control": "no-store" } });
}
