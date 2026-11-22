import { NextResponse } from "next/server";
import { BUILT_IN, cleanFormula } from "@/lib/formulas";
import { createClient } from "@/lib/supabase/server";

const MOST = 30;

/** Rupantar's formulas and the creator's own */
export async function GET() {
  const supabase = await createClient();
  const { data } = await supabase.from("formulas").select("id, name, blurb, kind, steps, art").order("updated_at", { ascending: false });
  const mine = (data ?? []).map((r) => cleanFormula(r)).filter((f) => f !== null);
  return NextResponse.json({ builtIn: BUILT_IN, mine });
}

/** Saves a new formula */
export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: who } = await supabase.auth.getClaims();
  if (!who?.claims?.sub) return NextResponse.json({ error: "Sign in to save formulas." }, { status: 401 });
  const f = cleanFormula(await request.json().catch(() => null));
  if (!f) return NextResponse.json({ error: "Give the formula a name." }, { status: 400 });
  const { count } = await supabase.from("formulas").select("id", { count: "exact", head: true });
  if ((count ?? 0) >= MOST) return NextResponse.json({ error: `You can keep up to ${MOST} formulas. Delete one to save another.` }, { status: 409 });
  const { data, error } = await supabase
    .from("formulas")
    .insert({ name: f.name, blurb: f.blurb, kind: f.kind, steps: f.steps, art: f.art })
    .select("id, name, blurb, kind, steps, art")
    .single();
  if (error || !data) return NextResponse.json({ error: "Couldn't save the formula. Try again." }, { status: 500 });
  return NextResponse.json({ formula: cleanFormula(data) });
}
