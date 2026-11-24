import { NextResponse } from "next/server";
import { writeLink } from "@/lib/server/store";
import { createClient } from "@/lib/supabase/server";

// A one-hour link to upload one file straight to storage, only to the signed-in creator's own paths:
// a project's source file while it waits for its upload, or a finished video. { blob: true } means use Vercel Blob.
export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const b = (await request.json().catch(() => null)) as { kind?: string; path?: string; projectId?: string; contentType?: string } | null;
  const path = b?.path ?? "";
  const type = b?.contentType || "application/octet-stream";
  if (b?.kind === "source") {
    const { data: project } = await supabase.from("projects").select("status, input_file").eq("id", b.projectId ?? "").maybeSingle();
    if (!project || project.status !== "uploading") return NextResponse.json({ error: "This project isn't waiting for an upload." }, { status: 400 });
    if (path !== `${user.id}/${b.projectId}/${project.input_file}`) return NextResponse.json({ error: "Unexpected file path." }, { status: 400 });
    if (!/^(audio|video)\/|^application\/octet-stream$/.test(type)) return NextResponse.json({ error: "Unexpected file type." }, { status: 400 });
  } else if (b?.kind === "video") {
    if (!path.startsWith(`videos/${user.id}/`) || !path.endsWith(".mp4") || path.includes("..") || type !== "video/mp4") return NextResponse.json({ error: "Unexpected file path." }, { status: 400 });
  } else return NextResponse.json({ error: "Bad request" }, { status: 400 });
  const url = await writeLink(path, type);
  return NextResponse.json(url ? { url, contentType: type } : { blob: true });
}
