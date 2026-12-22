import { notFound, redirect } from "next/navigation";
import type { WeekOutput } from "@/lib/server/generation";
import { loadStudio, studioProfile, whoami } from "@/lib/server/studioStore";
import { EMPTY_STUDIO, type StudioState } from "@/lib/studio/state";
import { StudioView } from "./StudioView";

export const metadata = { title: "Studio" };

type Query = { id?: string; from?: string; short?: string };

/** Studio: a Short from an idea or a script. `id` opens a kept one; `from` and `short` bring in a Short already written. */
export default async function StudioPage({ searchParams }: { searchParams: Promise<Query> }) {
  const q = await searchParams;
  const me = await whoami();
  if (!me) redirect("/sign-in/?next=/studio/");
  let state: StudioState = EMPTY_STUDIO;
  if (q.id) {
    const kept = await loadStudio(me, q.id);
    if (!kept) notFound();
    state = kept.state;
  } else if (q.from && /^[0-9a-f-]{36}$/i.test(q.from)) {
    const { data: gen } = await me.supabase.from("generations").select("output").eq("project_id", q.from).order("created_at", { ascending: false }).limit(1).maybeSingle();
    const s = (gen?.output as WeekOutput | undefined)?.shorts?.[Number(q.short) || 0];
    if (s) state = { ...EMPTY_STUDIO, topic: s.hook, script: [s.hook, s.body, s.cta].filter(Boolean).join("\n") };
  }
  const [profile, { data: prefs }] = await Promise.all([studioProfile(me), me.supabase.from("profiles").select("voice_id").single()]);
  return <StudioView key={q.id ?? "new"} id={q.id ?? null} initial={state} profile={profile} hasClone={Boolean(prefs?.voice_id)} />;
}
