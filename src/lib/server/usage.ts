import "server-only";
import { PLANS, type PlanId } from "@/lib/plans";
import { createAdmin } from "@/lib/supabase/server";

/** Credits an action uses from the creator's monthly AI allowance */
export const CREDITS = { ai_video: 1, explainer: 3, broll: 1, dub: 1 } as const;

/** The owner's own accounts (PREMIUM_USERS) aren't limited, so testing never hits the caps */
function owner(userId: string, email?: string | null) {
  const allow = (process.env.PREMIUM_USERS ?? "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  return allow.includes(userId.toLowerCase()) || (!!email && allow.includes(email.toLowerCase()));
}

export async function planOf(userId: string): Promise<PlanId> {
  const { data: sub } = await createAdmin().from("subscriptions").select("plan, status").eq("user_id", userId).maybeSingle();
  return (sub && ["active", "grace", "cancelled"].includes(sub.status) ? sub.plan : "free") as PlanId;
}

export type Allowance = { plan: PlanId; creditsLeft: number; creditsLimit: number; secondsLeft: number; secondsLimit: number; unlimited: boolean };

/** What's left of this month's AI allowance */
export async function allowance(userId: string, email?: string | null): Promise<Allowance> {
  const plan = await planOf(userId);
  const def = PLANS.find((p) => p.id === plan)!;
  const { data } = await createAdmin().rpc("ai_use_this_month", { p_user: userId }).single<{ credits: number; seconds: number }>();
  const used = { credits: Number(data?.credits ?? 0), seconds: Number(data?.seconds ?? 0) };
  const unlimited = owner(userId, email);
  return {
    plan,
    creditsLimit: def.aiCredits,
    creditsLeft: unlimited ? 999 : Math.max(0, def.aiCredits - used.credits),
    secondsLimit: def.captionMinutes * 60,
    secondsLeft: unlimited ? 999_999 : Math.max(0, def.captionMinutes * 60 - used.seconds),
    unlimited,
  };
}

/** Records one paid action; never throws */
export async function record(e: { userId: string; projectId?: string | null; video?: string | null; kind: string; credits?: number; seconds?: number; usd: number; detail?: object }) {
  try {
    const { error } = await createAdmin().from("ai_events").insert({
      user_id: e.userId,
      project_id: e.projectId ?? null,
      video: e.video ?? null,
      kind: e.kind,
      credits: e.credits ?? 0,
      seconds: Math.round(e.seconds ?? 0),
      usd: Math.round(e.usd * 1e5) / 1e5,
      detail: e.detail ?? {},
    });
    if (error) throw new Error(error.message);
    console.log("cost", e.kind, e.video ?? "", `$${e.usd.toFixed(4)}`, `₹${(e.usd * 88).toFixed(2)}`, e.detail ? JSON.stringify(e.detail) : "");
  } catch (err) {
    console.error("usage record failed", err);
  }
}

export function creditsMessage(a: Allowance, need: number) {
  if (a.creditsLimit === 0 || a.plan === "free") return `Your free AI videos are used up. Upgrade to Basic for ${PLANS.find((p) => p.id === "basic")!.aiCredits} AI video credits a month.`;
  return `You need ${need} AI credit${need > 1 ? "s" : ""} and have ${a.creditsLeft} left this month on ${PLANS.find((p) => p.id === a.plan)!.name}.`;
}
