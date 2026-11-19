import "server-only";
import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { del, put } from "@vercel/blob";
import { createAdmin } from "@/lib/supabase/server";

/*
  HeyGen presenter: an avatar lip-synced to the video's own voice track. Pro only (plus testers in
  PRESENTER_ALLOW), 10 a month. The voice is stored privately and HeyGen reads it through a signed link.
*/

const API = "https://api.heygen.com";
export const PRESENTERS_PER_MONTH = 10;
export const presenterReady = () => !!process.env.HEYGEN_API_KEY;
const headers = () => ({ "x-api-key": process.env.HEYGEN_API_KEY!, "Content-Type": "application/json" });

/** Pro plan, or a tester listed in PRESENTER_ALLOW (user ids or emails, comma separated) */
export async function presenterAllowed(userId: string, email?: string | null) {
  const allow = (process.env.PRESENTER_ALLOW ?? "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  if (allow.includes(userId.toLowerCase()) || (email && allow.includes(email.toLowerCase()))) return true;
  const { data: sub } = await createAdmin().from("subscriptions").select("plan, status").eq("user_id", userId).maybeSingle();
  return !!sub && sub.plan === "pro" && ["active", "grace", "cancelled"].includes(sub.status);
}

export async function presentersLeft(userId: string) {
  const start = new Date();
  start.setUTCDate(1);
  start.setUTCHours(0, 0, 0, 0);
  const { count } = await createAdmin().from("presenter_videos").select("id", { count: "exact", head: true }).eq("user_id", userId).gte("created_at", start.toISOString());
  return Math.max(0, PRESENTERS_PER_MONTH - (count ?? 0));
}

const sign = (key: string) => createHmac("sha256", process.env.HEYGEN_API_KEY!).update(`presenter-audio:${key}`).digest("base64url");
export function checkAudioSig(key: string, sig: string | null) {
  if (!sig) return false;
  const want = Buffer.from(sign(key));
  const got = Buffer.from(sig);
  return got.length === want.length && timingSafeEqual(got, want);
}

// Public avatar looks, picked once per server instance
let looks: { male?: string; female?: string } | null = null;
async function avatarFor(gender: "male" | "female") {
  const fixed = gender === "female" ? process.env.HEYGEN_AVATAR_FEMALE : process.env.HEYGEN_AVATAR_MALE;
  if (fixed) return fixed;
  if (!looks) {
    looks = {};
    const res = await fetch(`${API}/v3/avatars/looks?ownership=public&limit=100`, { headers: headers(), signal: AbortSignal.timeout(20_000) });
    const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    // Find the list whatever it's called, then pick by the gender field (or a gendered name)
    const lists: unknown[] = [];
    const walk = (v: unknown) => {
      if (Array.isArray(v)) lists.push(v);
      else if (v && typeof v === "object") Object.values(v).forEach(walk);
    };
    walk(body);
    const items = (lists.find((l) => (l as unknown[]).some((x) => x && typeof x === "object" && "id" in (x as object))) ?? []) as Record<string, unknown>[];
    for (const it of items) {
      const g = String(it.gender ?? it.avatar_gender ?? "").toLowerCase();
      const id = String(it.id ?? it.look_id ?? "");
      if (!id) continue;
      if (!looks.male && g === "male") looks.male = id;
      if (!looks.female && g === "female") looks.female = id;
    }
    if (!looks.male || !looks.female) console.warn("presenter: couldn't find gendered avatars", Object.keys(body), items.slice(0, 2));
    looks.male ??= String(items[0]?.id ?? "");
    looks.female ??= String(items[1]?.id ?? items[0]?.id ?? "");
  }
  return gender === "female" ? looks.female : looks.male;
}

/** Stores the voice and asks HeyGen for the presenter. Returns our row id, or an error message. */
export async function startPresenter(opts: { userId: string; projectId: string; wavBase64: string; gender: "male" | "female"; bg: string }) {
  const avatar = await avatarFor(opts.gender);
  if (!avatar) return { error: "No presenter is available right now." };
  const key = randomUUID();
  const path = `presenter/${key}.wav`;
  await put(path, Buffer.from(opts.wavBase64, "base64"), { access: "private", contentType: "audio/wav", addRandomSuffix: false });
  const audioUrl = `https://rupantar.vercel.app/api/presenter/audio/${key}/?sig=${sign(key)}`;
  const res = await fetch(`${API}/v3/videos`, {
    method: "POST",
    headers: headers(),
    signal: AbortSignal.timeout(30_000),
    body: JSON.stringify({
      type: "avatar",
      avatar_id: avatar,
      audio_url: audioUrl,
      aspect_ratio: "9:16",
      resolution: "720p",
      background: { type: "color", value: opts.bg },
      engine: { type: process.env.HEYGEN_ENGINE || "avatar_iii" },
      title: `Rupantar ${opts.projectId}`,
    }),
  });
  const body = (await res.json().catch(() => ({}))) as { data?: { video_id?: string }; error?: unknown; message?: string };
  const heygenId = body.data?.video_id;
  if (!res.ok || !heygenId) {
    console.error("presenter start failed", res.status, JSON.stringify(body).slice(0, 400));
    await del(path).catch(() => {});
    return { error: res.status === 402 ? "The presenter service is out of credit." : "The presenter couldn't be started." };
  }
  const { data: row } = await createAdmin()
    .from("presenter_videos")
    .insert({ user_id: opts.userId, project_id: opts.projectId, heygen_id: heygenId, audio_path: path })
    .select("id")
    .single();
  console.log("presenter started", heygenId);
  return { id: row?.id as string };
}

/** Where the presenter render is: rendering, ready (with a download link) or failed */
export async function presenterStatus(userId: string, id: string) {
  const admin = createAdmin();
  const { data: row } = await admin.from("presenter_videos").select("id, heygen_id, audio_path, status").eq("id", id).eq("user_id", userId).maybeSingle();
  if (!row) return null;
  const res = await fetch(`${API}/v3/videos/${row.heygen_id}`, { headers: headers(), signal: AbortSignal.timeout(20_000) });
  const body = (await res.json().catch(() => ({}))) as { data?: { status?: string; video_url?: string; error?: unknown; failure_message?: string } };
  const st = String(body.data?.status ?? "").toLowerCase();
  if (st === "completed" && body.data?.video_url) {
    if (row.audio_path) await del(row.audio_path).catch(() => {});
    await admin.from("presenter_videos").update({ status: "ready", audio_path: null }).eq("id", id);
    return { status: "ready" as const, url: body.data.video_url };
  }
  if (st === "failed" || st === "error") {
    console.error("presenter failed", JSON.stringify(body.data).slice(0, 400));
    if (row.audio_path) await del(row.audio_path).catch(() => {});
    await admin.from("presenter_videos").update({ status: "failed", audio_path: null }).eq("id", id);
    return { status: "failed" as const };
  }
  return { status: "rendering" as const };
}
