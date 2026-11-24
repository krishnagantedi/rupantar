import { deleteFiles, listFiles } from "@/lib/server/store";
import { NextResponse } from "next/server";
import { createAdmin, createClient } from "@/lib/supabase/server";

/** Deletes a video with its transcript and written content. Plan usage already counted stays counted. */
export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in again." }, { status: 401 });

  const { data: project } = await supabase.from("projects").select("id").eq("id", id).eq("user_id", user.id).maybeSingle();
  if (!project) return NextResponse.json({ error: "Video not found." }, { status: 404 });

  // An unfinished upload may still have its file in Blob storage
  try {
    const blobs = await listFiles(`${user.id}/${id}/`);
    if (blobs.length) await deleteFiles(blobs.map((b) => b.pathname));
  } catch (e) {
    console.error("blob cleanup failed", e);
  }

  // Transcripts and generations go with the project (on delete cascade)
  const { error } = await createAdmin().from("projects").delete().eq("id", id).eq("user_id", user.id);
  if (error) {
    console.error("delete failed", error);
    return NextResponse.json({ error: "Couldn't delete this video. Try again." }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
