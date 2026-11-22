import { NextResponse } from "next/server";
import { cleanFormula } from "@/lib/formulas";
import { createClient } from "@/lib/supabase/server";

/** Updates one of the creator's formulas */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const f = cleanFormula(await request.json().catch(() => null));
  if (!f) return NextResponse.json({ error: "Give the formula a name." }, { status: 400 });
  const { data, error } = await supabase
    .from("formulas")
    .update({ name: f.name, blurb: f.blurb, kind: f.kind, steps: f.steps, art: f.art, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select("id, name, blurb, kind, steps, art")
    .maybeSingle();
  if (error || !data) return NextResponse.json({ error: "Couldn't save the formula. Try again." }, { status: error ? 500 : 404 });
  return NextResponse.json({ formula: cleanFormula(data) });
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { error } = await supabase.from("formulas").delete().eq("id", id);
  if (error) return NextResponse.json({ error: "Couldn't delete it. Try again." }, { status: 500 });
  return NextResponse.json({ ok: true });
}
