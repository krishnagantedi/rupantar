import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import { createAdmin } from "@/lib/supabase/server";

/*
  Premium AI (Gemini Pro for writing and scenes, Pro image model for illustrations) for the users in
  PREMIUM_USERS (user ids or emails, comma separated). Set per request, read where models are called.
*/

const store = new AsyncLocalStorage<boolean>();

export const premiumNow = () => store.getStore() === true;
export const withPremium = <T>(on: boolean, fn: () => Promise<T>) => store.run(on, fn);

function listed(...keys: (string | null | undefined)[]) {
  const allow = (process.env.PREMIUM_USERS ?? "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  return keys.some((k) => !!k && allow.includes(k.toLowerCase()));
}

export async function isPremiumUser(userId: string | null | undefined) {
  // Paused: premium models cost too much while testing. Set PREMIUM_ENABLED=1 in Vercel to turn them back on.
  if (process.env.PREMIUM_ENABLED !== "1") return false;
  if (!userId || !process.env.PREMIUM_USERS) return false;
  if (listed(userId)) return true;
  const { data } = await createAdmin().auth.admin.getUserById(userId);
  return listed(data.user?.email);
}
