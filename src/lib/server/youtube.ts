import "server-only";
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { createAdmin } from "@/lib/supabase/server";

/*
  YouTube channel connection: OAuth with the youtube.upload scope. The refresh token is stored encrypted;
  the phone gets a short-lived access token and uploads the video file straight to YouTube.
*/

export const REDIRECT = "https://rupantar.vercel.app/api/youtube/callback";
const SCOPES = ["https://www.googleapis.com/auth/youtube.upload", "https://www.googleapis.com/auth/youtube.readonly"];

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
  return { token: t.access_token!, channel: c.channel_title };
}

export async function disconnect(userId: string) {
  const c = await connection(userId);
  if (!c) return;
  await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(decrypt(c.refresh_token_enc))}`, { method: "POST" }).catch(() => {});
  await createAdmin().from("youtube_connections").delete().eq("user_id", userId);
}
