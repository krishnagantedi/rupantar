import "server-only";
import { AwsClient } from "aws4fetch";
import * as vb from "@vercel/blob";

// Private file storage. Cloudflare R2 when its keys are set (10 GB free, no download fees), otherwise Vercel Blob.
// Every caller goes through here, so the two are interchangeable.

const r2 = () => {
  // Trimmed: a pasted key often carries a space or line break
  const [account, key, secret, bucket] = [process.env.R2_ACCOUNT_ID, process.env.R2_ACCESS_KEY_ID, process.env.R2_SECRET_ACCESS_KEY, process.env.R2_BUCKET].map((v) => v?.trim());
  if (!account || !key || !secret || !bucket) return null;
  return { client: new AwsClient({ accessKeyId: key, secretAccessKey: secret, service: "s3", region: "auto" }), base: `https://${account}.r2.cloudflarestorage.com/${bucket}` };
};

export const usingR2 = () => !!r2();

const at = (base: string, path: string) => `${base}/${path.split("/").map(encodeURIComponent).join("/")}`;

export async function putFile(path: string, body: Buffer | string, contentType: string) {
  const s = r2();
  if (!s) {
    await vb.put(path, body, { access: "private", contentType, addRandomSuffix: false, allowOverwrite: true });
    return;
  }
  // Signed first, then sent with a plain body so the size goes with it (R2 refuses uploads without one)
  const bytes = typeof body === "string" ? Buffer.from(body) : body;
  const signed = await s.client.sign(at(s.base, path), { method: "PUT", body: new Uint8Array(bytes), headers: { "Content-Type": contentType, "Content-Length": String(bytes.length) } });
  // Brief storage outages (503, 429, 500s) are tried again: a plan that isn't kept can't be designed by HyperFrames
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(signed.url, { method: "PUT", headers: signed.headers, body: new Uint8Array(bytes) }).catch(() => null);
    if (res?.ok) return;
    const busy = !res || res.status === 429 || res.status >= 500;
    if (!busy || attempt >= 3) throw new Error(`storage put ${res?.status ?? "network"} ${res ? (await res.text()).slice(0, 200) : ""}`);
    await new Promise((r) => setTimeout(r, 600 * 2 ** attempt));
  }
}

/** The file as a stream with its size, or null when it isn't there */
export async function getFile(path: string): Promise<{ stream: ReadableStream<Uint8Array>; size: number; contentType: string } | null> {
  const s = r2();
  if (!s) {
    const f = await vb.get(path, { access: "private", useCache: false }).catch(() => null);
    if (!f || f.statusCode !== 200 || !f.stream) return null;
    return { stream: f.stream, size: f.blob.size, contentType: f.blob.contentType };
  }
  const res = await s.client.fetch(at(s.base, path));
  if (res.status === 404) return null;
  if (!res.ok || !res.body) throw new Error(`storage get ${res.status}`);
  return { stream: res.body, size: Number(res.headers.get("content-length") || 0), contentType: res.headers.get("content-type") || "application/octet-stream" };
}

export async function getBuffer(path: string) {
  const f = await getFile(path);
  return f ? Buffer.from(await new Response(f.stream).arrayBuffer()) : null;
}

export async function listFiles(prefix: string): Promise<{ pathname: string; size: number }[]> {
  const s = r2();
  if (!s) return (await vb.list({ prefix })).blobs.map((b) => ({ pathname: b.pathname, size: b.size }));
  const out: { pathname: string; size: number }[] = [];
  let token = "";
  do {
    const q = new URLSearchParams({ "list-type": "2", prefix, ...(token ? { "continuation-token": token } : {}) });
    const res = await s.client.fetch(`${s.base}?${q}`);
    if (!res.ok) throw new Error(`storage list ${res.status}`);
    const xml = await res.text();
    for (const m of xml.matchAll(/<Contents>[\s\S]*?<Key>([^<]*)<\/Key>[\s\S]*?<Size>(\d+)<\/Size>[\s\S]*?<\/Contents>/g)) out.push({ pathname: unxml(m[1]), size: Number(m[2]) });
    token = /<IsTruncated>true<\/IsTruncated>/.test(xml) ? unxml(/<NextContinuationToken>([^<]*)</.exec(xml)?.[1] ?? "") : "";
  } while (token);
  return out;
}

const unxml = (s: string) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");

export async function deleteFiles(paths: string | string[]) {
  const all = (Array.isArray(paths) ? paths : [paths]).filter(Boolean);
  if (!all.length) return;
  const s = r2();
  if (!s) return void (await vb.del(all));
  await Promise.all(all.map((p) => s.client.fetch(at(s.base, p), { method: "DELETE" })));
}

/** A link that reads the file for a while, without signing in */
export async function readLink(path: string, seconds = 6 * 3600) {
  const s = r2();
  if (!s) {
    const validUntil = Date.now() + seconds * 1000;
    const token = await vb.issueSignedToken({ pathname: path, operations: ["get"], validUntil });
    return (await vb.presignUrl(token, { operation: "get", pathname: path, access: "private", validUntil })).presignedUrl;
  }
  const url = new URL(at(s.base, path));
  url.searchParams.set("X-Amz-Expires", String(Math.min(seconds, 7 * 24 * 3600)));
  return (await s.client.sign(url.toString(), { method: "GET", aws: { signQuery: true } })).url;
}

/** A link the browser or app can PUT one file to (R2 only) */
export async function writeLink(path: string, contentType: string, seconds = 3600) {
  const s = r2();
  if (!s) return null;
  const url = new URL(at(s.base, path));
  url.searchParams.set("X-Amz-Expires", String(seconds));
  return (await s.client.sign(url.toString(), { method: "PUT", headers: { "Content-Type": contentType }, aws: { signQuery: true } })).url;
}
