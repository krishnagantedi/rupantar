import { deleteFiles } from "@/lib/server/store";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/** Deletes a video everywhere: its file and its record */
export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  // By the record's id, or by the id the device gave it
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
  const { data: v } = await supabase.from("videos").select("id, path").eq(uuid ? "id" : "local_id", id).maybeSingle();
  if (!v) return NextResponse.json({ ok: true });
  await deleteFiles(v.path).catch(() => undefined);
  await supabase.from("videos").delete().eq("id", v.id);
  return NextResponse.json({ ok: true });
}
