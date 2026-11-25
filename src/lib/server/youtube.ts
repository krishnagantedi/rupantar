import "server-only";
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { createAdmin } from "@/lib/supabase/server";

/*
  YouTube channel connection: OAuth with the youtube.upload scope. The refresh token is stored encrypted;
  the phone gets a short-lived access token and uploads the video file straight to YouTube.
*/

export const REDIRECT = "https://rupantar.vercel.app/api/youtube/callback";
// upload: post Shorts. force-ssl: list your videos and read their captions (captions need it; it includes read access)
const SCOPES = ["https://www.googleapis.com/auth/youtube.upload", "https://www.googleapis.com/auth/youtube.force-ssl"];

export const youtubeReady = () => !!(process.env.YOUTUBE_CLIENT_ID && process.env.YOUTUBE_CLIENT_SECRET);
const secret = () => process.env.YOUTUBE_CLIENT_SECRET!;
const key = () => createHash("sha256").update(`rupantar-yt:${secret()}`).digest();

/** Signed, expiring state so the callback knows which user connected (works from Chrome, without the app's session) */
export function signState(userId: string, app: boolean) {
  const body = Buffer.from(JSON.stringify({ u: userId, a: app ? 1 : 0, e: Date.now() + 15 * 60_000 })).toString("base64url");
  const sig = createHmac("sha256", key()).update(body).digest("base64url");
  return `${body}.${sig}`;
}

export function readState(state: string | null): { userId: string; app: boolean } | null {
  if (!state) return null;
  const [body, sig] = state.split(".");
  if (!body || !sig) return null;
  const want = createHmac("sha256", key()).update(body).digest();
  const got = Buffer.from(sig, "base64url");
  if (got.length !== want.length || !timingSafeEqual(got, want)) return null;
  const v = JSON.parse(Buffer.from(body, "base64url").toString()) as { u: string; a: number; e: number };
  return v.e > Date.now() ? { userId: v.u, app: v.a === 1 } : null;
}

export function authUrl(state: string) {
  const q = new URLSearchParams({
    client_id: process.env.YOUTUBE_CLIENT_ID!,
    redirect_uri: REDIRECT,
    response_type: "code",
    scope: SCOPES.join(" "),
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "true",
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${q}`;
}

function encrypt(text: string) {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(), iv);
  const enc = Buffer.concat([c.update(text, "utf8"), c.final()]);
  return [iv, c.getAuthTag(), enc].map((b) => b.toString("base64url")).join(".");
}

function decrypt(blob: string) {
  const [iv, tag, enc] = blob.split(".").map((x) => Buffer.from(x, "base64url"));
  const d = createDecipheriv("aes-256-gcm", key(), iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(enc), d.final()]).toString("utf8");
}

async function tokenCall(params: Record<string, string>) {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: process.env.YOUTUBE_CLIENT_ID!, client_secret: secret(), ...params }),
    signal: AbortSignal.timeout(20_000),
  });
  const body = (await res.json().catch(() => ({}))) as { access_token?: string; refresh_token?: string; expires_in?: number; error?: string };
  if (!res.ok || !body.access_token) throw new Error(`Google token ${res.status} ${body.error ?? ""}`);
  return body;
}

/** Finishes the connection: code → tokens → channel → saved */
export async function connect(userId: string, code: string) {
  const t = await tokenCall({ code, grant_type: "authorization_code", redirect_uri: REDIRECT });
  if (!t.refresh_token) throw new Error("No refresh token");
  const ch = await fetch("https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true", {
    headers: { Authorization: `Bearer ${t.access_token}` },
    signal: AbortSignal.timeout(20_000),
  }).then((r) => r.json() as Promise<{ items?: { id: string; snippet?: { title?: string } }[] }>);
  const channel = ch.items?.[0];
  if (!channel) throw new Error("no-channel");
  const { error } = await createAdmin()
    .from("youtube_connections")
    .upsert({ user_id: userId, channel_id: channel.id, channel_title: channel.snippet?.title ?? "", refresh_token_enc: encrypt(t.refresh_token) });
  if (error) throw new Error(error.message);
  return channel.snippet?.title ?? "";
}

export async function connection(userId: string) {
  const { data } = await createAdmin().from("youtube_connections").select("channel_id, channel_title, refresh_token_enc").eq("user_id", userId).maybeSingle();
  return data;
}

/** A fresh access token for uploading (valid about an hour) */
export async function accessToken(userId: string) {
  const c = await connection(userId);
  if (!c) return null;
  const t = await tokenCall({ refresh_token: decrypt(c.refresh_token_enc), grant_type: "refresh_token" });
  return { token: t.access_token!, channel: c.channel_title, channelId: c.channel_id };
}

export async function disconnect(userId: string) {
  const c = await connection(userId);
  if (!c) return;
  await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(decrypt(c.refresh_token_enc))}`, { method: "POST" }).catch(() => {});
  await createAdmin().from("youtube_connections").delete().eq("user_id", userId);
}

/* ---------- importing your own videos via their captions ---------- */

const YT = "https://www.googleapis.com/youtube/v3";
async function yt<T>(token: string, path: string) {
  const res = await fetch(`${YT}${path}`, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(20_000) });
  if (!res.ok) throw new YouTubeError(res.status, (await res.text()).slice(0, 300));
  return (await res.json()) as T;
}

export class YouTubeError extends Error {
  constructor(public status: number, msg: string) {
    super(msg);
  }
}

/** ISO 8601 duration (PT1H2M3S) to seconds */
function seconds(iso: string) {
  const m = iso.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  return m ? Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0) : 0;
}

export type ChannelVideo = { id: string; title: string; thumb: string; durationSec: number; publishedAt: string };

/** The channel's latest uploads (Shorts left out: there's nothing to repurpose in them) */
export async function listUploads(token: string): Promise<ChannelVideo[]> {
  const ch = await yt<{ items?: { contentDetails?: { relatedPlaylists?: { uploads?: string } } }[] }>(token, "/channels?part=contentDetails&mine=true");
  const uploads = ch.items?.[0]?.contentDetails?.relatedPlaylists?.uploads;
  if (!uploads) return [];
  const pl = await yt<{ items?: { contentDetails?: { videoId?: string } }[] }>(token, `/playlistItems?part=contentDetails&maxResults=40&playlistId=${uploads}`);
  const ids = (pl.items ?? []).map((i) => i.contentDetails?.videoId).filter(Boolean) as string[];
  if (!ids.length) return [];
  const v = await yt<{ items?: { id: string; snippet?: { title?: string; publishedAt?: string; thumbnails?: Record<string, { url: string }> }; contentDetails?: { duration?: string } }[] }>(
    token,
    `/videos?part=snippet,contentDetails&id=${ids.join(",")}`,
  );
  return (v.items ?? [])
    .map((x) => ({
      id: x.id,
      title: x.snippet?.title ?? "",
      thumb: x.snippet?.thumbnails?.medium?.url ?? x.snippet?.thumbnails?.default?.url ?? "",
      durationSec: seconds(x.contentDetails?.duration ?? ""),
      publishedAt: x.snippet?.publishedAt ?? "",
    }))
    .filter((x) => x.durationSec > 120);
}

/** One video, only if it belongs to the connected channel */
export async function ownVideo(token: string, channelId: string, videoId: string): Promise<ChannelVideo | null> {
  const v = await yt<{ items?: { id: string; snippet?: { channelId?: string; title?: string; publishedAt?: string; thumbnails?: Record<string, { url: string }> }; contentDetails?: { duration?: string } }[] }>(
    token,
    `/videos?part=snippet,contentDetails&id=${videoId}`,
  );
  const x = v.items?.[0];
  if (!x || x.snippet?.channelId !== channelId) return null;
  return { id: x.id, title: x.snippet?.title ?? "", thumb: x.snippet?.thumbnails?.medium?.url ?? "", durationSec: seconds(x.contentDetails?.duration ?? ""), publishedAt: x.snippet?.publishedAt ?? "" };
}

/** The video id from any YouTube link (watch, youtu.be, shorts, live, embed) or a bare id */
export function videoIdFrom(input: string) {
  const s = input.trim();
  if (/^[\w-]{11}$/.test(s)) return s;
  const m = s.match(/(?:v=|youtu\.be\/|shorts\/|live\/|embed\/)([\w-]{11})/);
  return m ? m[1] : null;
}

export type Cue = { start: number; end: number; text: string };

function srtTime(t: string) {
  const m = t.trim().match(/(\d+):(\d+):(\d+)[,.](\d+)/);
  return m ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number(m[4]) / 1000 : 0;
}

/** SRT cues joined into sentence-sized pieces, like a transcript */
export function srtToSegments(srt: string) {
  const cues: Cue[] = [];
  for (const block of srt.replace(/\r/g, "").split(/\n\s*\n/)) {
    const lines = block.split("\n").filter(Boolean);
    const timing = lines.findIndex((l) => l.includes("-->"));
    if (timing < 0) continue;
    const [a, b] = lines[timing].split("-->");
    const text = lines.slice(timing + 1).join(" ").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
    if (text) cues.push({ start: srtTime(a), end: srtTime(b), text });
  }
  const out: Cue[] = [];
  let cur: Cue | null = null;
  let last = "";
  for (const raw of cues) {
    // Automatic captions roll: each line often repeats the one before it, so keep only what's new
    let text = raw.text;
    if (last && text === last) continue;
    if (last && text.startsWith(last)) text = text.slice(last.length).trim();
    last = raw.text;
    if (!text) continue;
    const c = { ...raw, text };
    if (!cur) cur = c;
    else {
      cur.text = `${cur.text} ${c.text}`;
      cur.end = c.end;
    }
    if (cur.end - cur.start >= 9 || /[.?!।]$/.test(cur.text)) {
      out.push(cur);
      cur = null;
    }
  }
  if (cur) out.push(cur);
  return out;
}

/** Downloads the best caption track: your language first, typed captions over automatic ones */
export async function captionsFor(token: string, videoId: string, language: string) {
  const list = await yt<{ items?: { id: string; snippet?: { language?: string; trackKind?: string } }[] }>(token, `/captions?part=snippet&videoId=${videoId}`);
  const tracks = list.items ?? [];
  if (!tracks.length) return null;
  const score = (t: (typeof tracks)[number]) =>
    (t.snippet?.language?.toLowerCase().startsWith(language) ? 10 : 0) + (t.snippet?.trackKind?.toLowerCase() === "asr" ? 0 : 3);
  const best = [...tracks].sort((a, b) => score(b) - score(a))[0];
  const res = await fetch(`${YT}/captions/${best.id}?tfmt=srt`, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new YouTubeError(res.status, (await res.text()).slice(0, 300));
  return { srt: await res.text(), language: best.snippet?.language ?? "", auto: best.snippet?.trackKind?.toLowerCase() === "asr" };
}

/* ---------- the Shorts this channel has posted or scheduled ---------- */

export type Post = { id: string; title: string; thumb: string; privacy: string; publishAt: string | null; publishedAt: string; uploadStatus: string; durationSec: number };
type VideoStatus = { privacyStatus?: string; publishAt?: string; uploadStatus?: string; selfDeclaredMadeForKids?: boolean; embeddable?: boolean; license?: string; publicStatsViewable?: boolean; containsSyntheticMedia?: boolean };

/** The channel's latest Shorts, with whether each is public, private or scheduled */
export async function listPosts(token: string): Promise<Post[]> {
  const ch = await yt<{ items?: { contentDetails?: { relatedPlaylists?: { uploads?: string } } }[] }>(token, "/channels?part=contentDetails&mine=true");
  const uploads = ch.items?.[0]?.contentDetails?.relatedPlaylists?.uploads;
  if (!uploads) return [];
  const pl = await yt<{ items?: { contentDetails?: { videoId?: string } }[] }>(token, `/playlistItems?part=contentDetails&maxResults=50&playlistId=${uploads}`);
  const ids = (pl.items ?? []).map((i) => i.contentDetails?.videoId).filter(Boolean) as string[];
  if (!ids.length) return [];
  const v = await yt<{ items?: { id: string; snippet?: { title?: string; publishedAt?: string; thumbnails?: Record<string, { url: string }> }; contentDetails?: { duration?: string }; status?: VideoStatus }[] }>(
    token,
    `/videos?part=snippet,contentDetails,status&id=${ids.join(",")}`,
  );
  return (v.items ?? [])
    .map((x) => ({
      id: x.id,
      title: x.snippet?.title ?? "",
      thumb: x.snippet?.thumbnails?.medium?.url ?? x.snippet?.thumbnails?.default?.url ?? "",
      privacy: x.status?.privacyStatus ?? "",
      publishAt: x.status?.publishAt ?? null,
      publishedAt: x.snippet?.publishedAt ?? "",
      uploadStatus: x.status?.uploadStatus ?? "",
      durationSec: seconds(x.contentDetails?.duration ?? ""),
    }))
    .filter((x) => x.durationSec <= 180)
    .sort((a, b) => (b.publishAt ?? b.publishedAt).localeCompare(a.publishAt ?? a.publishedAt));
}

async function ytSend(token: string, method: "PUT" | "DELETE", path: string, body?: unknown) {
  const res = await fetch(`${YT}${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new YouTubeError(res.status, (await res.text()).slice(0, 300));
}

/** Moves a post's go-live time, or with null cancels the schedule (it stays private) */
export async function reschedule(token: string, id: string, publishAt: string | null) {
  const v = await yt<{ items?: { id: string; status?: VideoStatus }[] }>(token, `/videos?part=status&id=${encodeURIComponent(id)}`);
  const cur = v.items?.[0]?.status;
  if (!cur) throw new YouTubeError(404, "not found");
  const status: VideoStatus = {
    privacyStatus: "private",
    selfDeclaredMadeForKids: cur.selfDeclaredMadeForKids ?? false,
    embeddable: cur.embeddable,
    license: cur.license,
    publicStatsViewable: cur.publicStatsViewable,
    containsSyntheticMedia: cur.containsSyntheticMedia,
    ...(publishAt ? { publishAt } : {}),
  };
  await ytSend(token, "PUT", "/videos?part=status", { id, status });
}

/** Deletes a post from YouTube */
export async function deletePost(token: string, id: string) {
  await ytSend(token, "DELETE", `/videos?id=${encodeURIComponent(id)}`);
}
