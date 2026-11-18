import "server-only";
import { PLANS, type PlanId } from "@/lib/plans";
import { createAdmin } from "@/lib/supabase/server";

function monthStart(d = new Date()) {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)).toISOString().slice(0, 10);
}

async function planOf(userId: string): Promise<PlanId> {
  const { data: sub } = await createAdmin().from("subscriptions").select("plan, status").eq("user_id", userId).maybeSingle();
  return (sub && ["active", "grace", "cancelled"].includes(sub.status) ? sub.plan : "free") as PlanId;
}

/** How many times one video's week can be written (first write included), and items rewritten per write */
export const WRITES_PER_VIDEO: Record<PlanId, number> = { free: 3, basic: 10, pro: 10 };
export const REWRITES_PER_WRITE = 30;

/** Returns writes left for a project, counting the first write */
export async function writesLeft(userId: string, projectId: string): Promise<number> {
  const [plan, { count }] = await Promise.all([
    planOf(userId),
    createAdmin().from("generations").select("id", { count: "exact", head: true }).eq("project_id", projectId),
  ]);
  return Math.max(0, WRITES_PER_VIDEO[plan] - (count ?? 0));
}

/** Checks plan limits on the server before a new video is accepted. Returns an error message, or null if allowed. */
export async function checkCanAddVideo(userId: string, durationSec: number | null): Promise<string | null> {
  const admin = createAdmin();
  const [{ data: sub }, { data: usage }, { count: lifetime }] = await Promise.all([
    admin.from("subscriptions").select("plan, status").eq("user_id", userId).maybeSingle(),
    admin.from("usage").select("videos_used, minutes_used, rolled_over").eq("user_id", userId).eq("period_start", monthStart()).maybeSingle(),
    admin.from("projects").select("id", { count: "exact", head: true }).eq("user_id", userId).neq("status", "failed"),
  ]);
  // Usage rows outlive deleted projects, so deleting a video doesn't hand back the free one
  const { data: allUsage } = await admin.from("usage").select("videos_used").eq("user_id", userId);
  const everUsed = Math.max(lifetime ?? 0, (allUsage ?? []).reduce((n, u) => n + (u.videos_used ?? 0), 0));
  const active = sub && ["active", "grace", "cancelled"].includes(sub.status);
  const plan = (active ? sub.plan : "free") as PlanId;
  const def = PLANS.find((p) => p.id === plan)!;
  const minutes = durationSec ? Math.ceil(durationSec / 60) : 0;

  if (durationSec && durationSec > 2 * 3600) return "Videos can be up to 2 hours long.";

  if (plan === "free") {
    if (everUsed >= 1) return "The free plan includes one video. Upgrade to Basic for 10 videos a month.";
    if (minutes > def.minutes.INR) return `The free video can be up to ${def.minutes.INR} minutes. This one is ${minutes} minutes.`;
    return null;
  }

  const videosLeft = def.videos.INR + (usage?.rolled_over ?? 0) - (usage?.videos_used ?? 0);
  if (videosLeft <= 0) return `You've used all your videos for this month on ${def.name}.`;
  const minutesLeft = def.minutes.INR - (usage?.minutes_used ?? 0);
  if (minutes > minutesLeft) return `This video is ${minutes} minutes, and you have ${Math.max(0, minutesLeft)} minutes left this month.`;
  return null;
}
