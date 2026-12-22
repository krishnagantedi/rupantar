import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { elevenAccount } from "@/lib/server/eleven";
import { research } from "@/lib/server/studioWrite";

// Temporary: checks that research really searches the web. Removed afterwards.
export const maxDuration = 300;
export async function GET(request: Request) {
  if (createHash("sha256").update(new URL(request.url).searchParams.get("t") ?? "").digest("hex") !== "76fbd793db1019fb3a56264f70859466ecab12a6042db8e52d730e189cb01193") return new Response("Not found", { status: 404 });
  const topic = "The Heartbleed bug in OpenSSL. Write it as a story about Robin Seggelmann, the volunteer who made one small mistake on New Year's Eve in 2011, how it stayed hidden for two years, who found it and what it exposed. Start with the person, keep it simple for people who are not technical, end with a question about who should pay the volunteers who keep the internet running.";
  const t = Date.now();
  const r = await research(topic);
  const a = await elevenAccount().catch(() => null);
  return NextResponse.json({ seconds: (Date.now() - t) / 1000, sources: r.sources.map((s) => s.title), notes: r.notes.slice(0, 900), left: a?.left, resets: a?.resets });
}
