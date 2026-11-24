import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getBuffer, putFile } from "@/lib/server/store";
import { startMeter } from "@/lib/server/meter";
import { record } from "@/lib/server/usage";
import { applyChanges, planEdit, viewOf } from "@/lib/server/edit";

export const maxDuration = 60;

/**
 * Change a finished video by typing ("change 200 to 999", "make the colour gold").
 * AI video: { videoId, request } → the edited plan is kept as a new version; returns { replay, reply }.
 * Clip with scene graphics: { plan, request } → returns { plan, reply }; the phone makes it again.
 */
export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: me } = await supabase.auth.getClaims();
  const userId = me?.claims?.sub as string | undefined;
  if (!userId) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const body = (await request.json().catch(() => null)) as { videoId?: string; plan?: Record<string, unknown>; request?: string } | null;
  const ask = body?.request?.trim() ?? "";
  if (ask.length < 3) return NextResponse.json({ error: "Say what to change." }, { status: 400 });
  const meter = startMeter();
  try {
    if (body?.videoId) {
      const id = body.videoId.replace(/[^\w~-]/g, "").slice(0, 60);
      const raw = await getBuffer(`renders/${userId}/${id}.json`).catch(() => null);
      if (!raw) return NextResponse.json({ error: "This video's plan isn't kept, so it can't be changed by typing. Make it again from its Short." }, { status: 404 });
      const render = JSON.parse(raw.toString()) as Record<string, unknown>;
      if (render.kind === "clip") {
        // A clip's scene graphics: the phone makes the clip again with the changed plan
        const { changes, reply } = await planEdit("clip", render.plan, ask);
        const { plan, applied } = applyChanges(render.plan as Record<string, unknown>, "clip", changes);
        console.log("edit clip", id, `${changes.length} asked, ${applied} applied`, JSON.stringify(changes).slice(0, 400));
        await record({ userId, projectId: null, video: id, kind: "edit", usd: meter.usd, detail: { applied, parts: meter.parts } });
        if (!applied) return NextResponse.json({ reply: reply || "Nothing to change there.", replay: null });
        const version = `${id.split("~")[0]}~${Date.now().toString(36)}`;
        plan.planId = version;
        await putFile(`renders/${userId}/${version}.json`, JSON.stringify({ kind: "clip", plan }), "application/json");
        return NextResponse.json({ reply: reply || "Done.", replay: version, plan });
      }
      const kind = render.mode === "explainer" ? "explainer" : "ai";
      const { changes, reply } = await planEdit(kind, viewOf(render), ask);
      const { plan, applied } = applyChanges(render, kind, changes);
      console.log("edit", id, kind, `${changes.length} asked, ${applied} applied`, JSON.stringify(changes).slice(0, 400));
      await record({ userId, projectId: null, video: id, kind: "edit", usd: meter.usd, detail: { applied, parts: meter.parts } });
      if (!applied) return NextResponse.json({ reply: reply || "Nothing to change there.", replay: null });
      // A new version, so the original stays as it was
      const base = id.split("~")[0], version = `${base}~${Date.now().toString(36)}`;
      plan.videoId = version;
      await putFile(`renders/${userId}/${version}.json`, JSON.stringify(plan), "application/json");
      return NextResponse.json({ reply: reply || "Done.", replay: version });
    }
    if (body?.plan && typeof body.plan === "object") {
      const { changes, reply } = await planEdit("clip", body.plan, ask);
      const { plan, applied } = applyChanges(body.plan, "clip", changes);
      console.log("edit clip", `${changes.length} asked, ${applied} applied`, JSON.stringify(changes).slice(0, 400));
      await record({ userId, projectId: null, video: null, kind: "edit", usd: meter.usd, detail: { applied, parts: meter.parts } });
      return NextResponse.json({ reply: reply || (applied ? "Done." : "Nothing to change there."), plan: applied ? plan : null });
    }
    return NextResponse.json({ error: "Nothing to change." }, { status: 400 });
  } catch (e) {
    console.error("edit failed", e);
    return NextResponse.json({ error: "Couldn't make that change. Try saying it another way." }, { status: 500 });
  }
}

// TEMPORARY: checks the edit engine on a sample plan (removed after testing)
export async function GET(request: Request) {
  const q = new URL(request.url).searchParams;
  if (q.get("demo") !== "edit-check-55a1") return NextResponse.json({ error: "Not found" }, { status: 404 });
  const render = {
    videoId: "demo", hook: "How I hit 200 clients", style: { palette: { name: "neon", a1: "#00E5FF", a2: "#FF2BD6", bg: "#0B0F14" }, variants: { camera: 0 } },
    lines: [
      { say: "How I got 200 clients in a year", startMs: 0, endMs: 2600, scene: { template: "big_number", kicker: "In one year", main: "*200* clients", number: "200", label: "clients" } },
      { say: "Three things changed everything", startMs: 2600, endMs: 5200, scene: { template: "checklist", main: "Three *changes*", items: [{ icon: "target", label: "One niche" }, { icon: "bolt", label: "Fast replies" }, { icon: "star", label: "Reviews" }] } },
      { say: "Follow for part two", startMs: 5200, endMs: 7000, scene: { template: "cta", main: "Follow for *part 2*" } },
    ],
  };
  const ask = q.get("ask") ?? "change 200 to 999 and make the colour gold";
  const { changes, reply } = await planEdit("ai", render, ask);
  const { plan, applied } = applyChanges(render, "ai", changes);
  return NextResponse.json({ ask, reply, changes, applied, lines: (plan as typeof render).lines.map((l) => l.scene), palette: (plan as typeof render).style.palette });
}
