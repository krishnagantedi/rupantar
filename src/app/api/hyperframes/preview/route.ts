import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getBuffer } from "@/lib/server/store";
import { SCENES_REV, steady } from "@/lib/server/hyperframes";
import { BRIEF_DEFAULTS, cleanBrief, type Brief } from "@/lib/brief";
import { graphicsFor } from "@/lib/brief";

// What the creator checks before the full video is drawn: the plan, the designed composition (for the 3 style
// frames, drawn in the page) and a QA sheet against their brief. Reads only what's already made: costs nothing.
type Line = { say: string; startMs: number; endMs: number };
type Kept = { brief?: unknown; lines?: Line[]; hfLines?: number[]; durationMs?: number; hook?: string; loudness?: { before: number | null; target: number } };

export async function GET(request: Request) {
  const { data: me } = await (await createClient()).auth.getClaims();
  const user = me?.claims?.sub as string | undefined;
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const videoId = (new URL(request.url).searchParams.get("videoId") ?? "").replace(/[^\w~-]/g, "").slice(0, 60);
  const [kept, html] = await Promise.all([
    getBuffer(`renders/${user}/${videoId}.json`).catch(() => null),
    getBuffer(`hyperframes/${user}/${videoId}.r${SCENES_REV}.html`).catch(() => null),
  ]);
  if (!kept || !html) return NextResponse.json({ error: "This video's scenes aren't ready yet." }, { status: 404 });
  const r = JSON.parse(kept.toString()) as Kept;
  const lines = (r.lines ?? []).map((l) => ({ say: l.say, startMs: l.startMs, endMs: l.endMs }));
  const brief: Brief = r.brief ? cleanBrief(r.brief) : BRIEF_DEFAULTS;
  const script = lines.map((l) => l.say).join(" ");
  const last = lines[lines.length - 1]?.say ?? "";
  const hf = r.hfLines ?? lines.map((_, i) => i);

  // The QA sheet: each check passes, warns or is left out when the brief doesn't ask for it
  const qa: { label: string; ok: boolean; detail: string }[] = [];
  const secs = (r.durationMs ?? 0) / 1000;
  qa.push({ label: "Length", ok: secs >= 15 && secs <= 60, detail: `${secs.toFixed(0)} s, ${lines.length} lines` });
  if (brief.cta) qa.push({ label: "Call to action", ok: last.toLowerCase().includes(brief.cta.toLowerCase()), detail: last.toLowerCase().includes(brief.cta.toLowerCase()) ? `Last line says "${brief.cta}"` : `Last line doesn't say "${brief.cta}"; the closing scene still shows it` });
  for (const s of brief.spellings) {
    const exact = script.includes(s), loose = script.toLowerCase().includes(s.toLowerCase());
    if (loose) qa.push({ label: `Spelling: ${s}`, ok: exact, detail: exact ? "Spelled right" : "Appears with different capitals" });
  }
  const triggered = brief.graphics.flatMap((g) => lines.map((l, i) => (graphicsFor({ ...brief, graphics: [g] }, l.say).length ? `line ${i + 1}: "${g.when}"` : "")).filter(Boolean));
  if (brief.graphics.length) qa.push({ label: "Graphics rules", ok: true, detail: triggered.length ? triggered.join(", ") : "None of your phrases are said in this video" });
  const numbered = lines.filter((l) => /\d/.test(l.say)).length;
  if (brief.numbersBig && numbered) qa.push({ label: "Numbers", ok: true, detail: `${numbered} line${numbered === 1 ? "" : "s"} with numbers, shown as big animated text` });
  if (r.loudness?.before != null) qa.push({ label: "Loudness", ok: true, detail: `${r.loudness.before} → ${r.loudness.target} LUFS` });
  qa.push({ label: "Captions", ok: true, detail: `${brief.wordsPerCaption} words per line${brief.highlightKeyWords ? ", key words highlighted" : ""}` });

  return NextResponse.json({
    lines: lines.map((l, i) => ({ ...l, engine: hf.includes(i) ? "hyperframes" : "rupantar" })),
    hfLines: hf,
    durationMs: r.durationMs ?? 0,
    html: steady(html.toString()).replace(/assets\/fonts\//g, "/fonts/full/"),
    qa,
  });
}
