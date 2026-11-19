import "server-only";
import { createAdmin } from "@/lib/supabase/server";

/*
  Daily budget for paid AI (Gemini). Once today's spend (India time) passes the cap,
  callers switch to Sarvam until midnight. Cap in USD via GEMINI_DAILY_USD (default 1.1 ≈ ₹100).
*/

const cap = () => Number(process.env.GEMINI_DAILY_USD || 1.1);
let cached = { at: 0, usd: 0 };

function today() {
  return new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10);
}

/** True while today's Gemini spend is under the cap (checked at most every 30 s per server) */
export async function geminiAllowed() {
  if (!process.env.GEMINI_API_KEY) return false;
  if (Date.now() - cached.at > 30_000) {
    const { data, error } = await createAdmin().from("ai_spend").select("usd").eq("day", today()).eq("provider", "gemini").maybeSingle();
    if (error) {
      // Can't see today's spend: play safe and use Sarvam
      console.error("spend check failed", error.message);
      return false;
    }
    cached = { at: Date.now(), usd: Number(data?.usd ?? 0) };
  }
  const ok = cached.usd < cap();
  if (!ok) console.warn(`Gemini daily cap reached ($${cached.usd.toFixed(2)} of $${cap()}), using Sarvam`);
  return ok;
}

/** Records Gemini spend; never throws */
export async function addSpend(usd: number) {
  if (!(usd > 0)) return;
  try {
    const { data, error } = await createAdmin().rpc("add_ai_spend", { p_provider: "gemini", p_usd: usd });
    if (error) throw new Error(error.message);
    cached = { at: Date.now(), usd: Number(data ?? cached.usd + usd) };
  } catch (e) {
    console.error("spend record failed", e);
  }
}
