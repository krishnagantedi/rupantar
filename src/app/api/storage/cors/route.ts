import { AwsClient } from "aws4fetch";

// Temporary: checks (and with ?set=1 sets) the R2 bucket's CORS rules so the app and website can upload directly.
export async function GET(request: Request) {
  const u = new URL(request.url);
  if (u.searchParams.get("k") !== "18e5a177c8c374cfbdc38b71b5375b72") return new Response("", { status: 404 });
  const [account, key, secret, bucket] = [process.env.R2_ACCOUNT_ID, process.env.R2_ACCESS_KEY_ID, process.env.R2_SECRET_ACCESS_KEY, process.env.R2_BUCKET].map((v) => v?.trim());
  const c = new AwsClient({ accessKeyId: key!, secretAccessKey: secret!, service: "s3", region: "auto" });
  const url = `https://${account}.r2.cloudflarestorage.com/${bucket}?cors`;
  const out: string[] = [];
  const g = await c.fetch(url);
  out.push(`get ${g.status}: ${(await g.text()).slice(0, 800)}`);
  if (u.searchParams.get("set") === "1") {
    const body = `<CORSConfiguration><CORSRule><AllowedOrigin>https://rupantar.vercel.app</AllowedOrigin><AllowedOrigin>https://localhost</AllowedOrigin><AllowedOrigin>capacitor://localhost</AllowedOrigin><AllowedOrigin>http://localhost:3000</AllowedOrigin><AllowedMethod>GET</AllowedMethod><AllowedMethod>PUT</AllowedMethod><AllowedMethod>HEAD</AllowedMethod><AllowedHeader>*</AllowedHeader><ExposeHeader>ETag</ExposeHeader><MaxAgeSeconds>3600</MaxAgeSeconds></CORSRule></CORSConfiguration>`;
    const p = await c.fetch(url, { method: "PUT", body, headers: { "Content-Type": "application/xml" } });
    out.push(`put ${p.status}: ${(await p.text()).slice(0, 800)}`);
  }
  return new Response(out.join("\n"), { headers: { "Content-Type": "text/plain" } });
}
