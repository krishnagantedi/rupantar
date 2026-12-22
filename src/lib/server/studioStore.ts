import "server-only";
import { createAdmin, createClient } from "@/lib/supabase/server";
import { EMPTY_STUDIO, type StudioState } from "@/lib/studio/state";
import type { LangId, WritingStyle } from "@/lib/prefs";
import type { WeekOutput } from "@/lib/server/generation";

type Output = WeekOutput & { studio?: StudioState; voices?: number };

export async function whoami() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const id = data?.claims?.sub as string | undefined;
  return id ? { id, email: data?.claims?.email as string | undefined, supabase } : null;
}
type Me = NonNullable<Awaited<ReturnType<typeof whoami>>>;

export type StudioProfile = { voice_profile: string; eleven_voice_id: string; eleven_voice_name: string };
export async function studioProfile(me: Me): Promise<StudioProfile> {
  const { data, error } = await me.supabase.from("studio_profiles").select("voice_profile, eleven_voice_id, eleven_voice_name").eq("user_id", me.id).maybeSingle();
  // Never carried on with quietly: a script in the wrong voice looks like a working one
  if (error) throw new Error(`studio profile not readable: ${error.message}`);
  return (data as StudioProfile | null) ?? { voice_profile: "", eleven_voice_id: "", eleven_voice_name: "" };
}

/** The Studio Short in a project, or null when the project isn't the user's or wasn't made in Studio */
export async function loadStudio(me: Me, projectId: string): Promise<{ state: StudioState; language: LangId } | null> {
  if (!/^[0-9a-f-]{36}$/i.test(projectId)) return null;
  const { data: project } = await me.supabase.from("projects").select("id, content_language").eq("id", projectId).maybeSingle();
  if (!project) return null;
  const { data: gen } = await createAdmin().from("generations").select("output").eq("project_id", projectId).order("created_at", { ascending: false }).limit(1).maybeSingle();
  const s = (gen?.output as Output | undefined)?.studio;
  return s ? { state: { ...EMPTY_STUDIO, ...s }, language: project.content_language as LangId } : null;
}

/** Hook, body and closing line, as every other Short in Rupantar is kept */
function shortOf(state: StudioState) {
  const lines = state.script.split(/\n+|(?<=[.!?…])\s+(?=\S)/).map((l) => l.trim()).filter(Boolean);
  const hook = lines[0] ?? state.topic, cta = lines.length > 2 ? lines[lines.length - 1] : "", body = lines.slice(1, cta ? -1 : undefined).join(" ");
  return { hook, body: body || hook, cta, caption: state.kit?.description ?? "", from: "0:00", seconds: Math.round((state.durationMs ?? 0) / 1000), fromLine: 1, toLine: 1 };
}

/** Creates the project on the first save, then keeps it up to date. Returns the project's id. */
export async function saveStudio(me: Me, projectId: string | null, state: StudioState): Promise<string> {
  const admin = createAdmin();
  const title = (state.title || state.topic || state.script.split(/\n/)[0] || "Studio Short").replace(/\s+/g, " ").slice(0, 120);
  const output: Output = { shorts: [shortOf(state)], posts: state.kit?.x ? [{ channel: "X", text: state.kit.x }] : [], thread: [], hashtags: state.kit?.hashtags.length ? [state.kit.hashtags.map((h) => `#${h}`).join(" ")] : [], studio: state };
  if (projectId) {
    const { data: mine } = await me.supabase.from("projects").select("id").eq("id", projectId).maybeSingle();
    if (!mine) throw new Error("not yours");
    const { data: gen } = await admin.from("generations").select("id").eq("project_id", projectId).order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (gen) await admin.from("generations").update({ output }).eq("id", gen.id);
    else await admin.from("generations").insert({ project_id: projectId, user_id: me.id, model: "studio", prompt_version: "studio.v1", output });
    await admin.from("projects").update({ title, duration_sec: Math.round((state.durationMs ?? 0) / 1000) || null }).eq("id", projectId);
    return projectId;
  }
  const { data: prefs } = await me.supabase.from("profiles").select("content_language, writing_style").single();
  const { data: project, error } = await admin.from("projects").insert({ user_id: me.id, title, source_type: "prompt", idea: state.topic.slice(0, 2000) || null, content_language: (prefs?.content_language ?? "en") as LangId, writing_style: (prefs?.writing_style ?? "mixed") as WritingStyle, status: "ready" }).select("id").single();
  if (error || !project) throw new Error(`studio project: ${error?.message}`);
  await admin.from("generations").insert({ project_id: project.id, user_id: me.id, model: "studio", prompt_version: "studio.v1", output });
  return project.id as string;
}

/** Keeps only known fields from what the screen sends */
export function cleanState(v: unknown): StudioState {
  const o = (v && typeof v === "object" ? v : {}) as Partial<StudioState>;
  const s = (x: unknown, n: number) => (typeof x === "string" ? x.slice(0, n) : "");
  return {
    ...EMPTY_STUDIO,
    topic: s(o.topic, 2000), script: s(o.script, 4000), lens: s(o.lens, 400), notes: s(o.notes, 9000),
    hooks: (Array.isArray(o.hooks) ? o.hooks : []).slice(0, 6).map((h) => ({ text: s(h?.text, 240), score: Number(h?.score) || 0 })).filter((h) => h.text),
    textHooks: (Array.isArray(o.textHooks) ? o.textHooks : []).slice(0, 5).map((t) => s(t, 80)).filter(Boolean),
    sources: (Array.isArray(o.sources) ? o.sources : []).slice(0, 10).map((x) => ({ title: s(x?.title, 160), url: s(x?.url, 600) })).filter((x) => /^https?:\/\//.test(x.url)),
    look: s(o.look, 20) || "mythkit", voice: s(o.voice, 20) || "channel", music: s(o.music, 20) || "suspense", sfx: o.sfx !== false, end: o.end !== false,
    ...(o.unchecked ? { unchecked: true } : {}),
    ...(o.videoId ? { videoId: s(o.videoId, 60).replace(/[^\w~-]/g, "") } : {}),
    ...(o.builtScript ? { builtScript: s(o.builtScript, 4000) } : {}),
    ...(o.built ? { built: { look: s(o.built.look, 20), voice: s(o.built.voice, 20), music: s(o.built.music, 20), sfx: o.built.sfx !== false, end: o.built.end !== false } } : {}),
    ...(o.durationMs ? { durationMs: Number(o.durationMs) || 0 } : {}),
    ...(o.check ? { check: o.check } : {}),
    ...(o.credit ? { credit: s(o.credit, 400) } : {}),
    ...(o.musicTitle ? { musicTitle: s(o.musicTitle, 120) } : {}),
    ...(o.note ? { note: s(o.note, 200) } : {}),
    ...(o.kit ? { kit: o.kit } : {}),
    ...(o.title ? { title: s(o.title, 100) } : {}),
  };
}
