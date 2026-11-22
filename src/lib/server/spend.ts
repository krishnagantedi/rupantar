import "server-only";
import { createAdmin } from "@/lib/supabase/server";
import { charge } from "@/lib/server/meter";

/*
  Daily budget for paid AI (Gemini). Once today's spend (India time) passes the cap,
  callers switch to Sarvam until midnight. Cap in USD via GEMINI_DAILY_USD (default 1.1 ≈ ₹100).
*/

const cap = () => Number(process.env.GEMINI_DAILY_USD || 1.1);
let cached = { at: 0, usd: 0 };

function today() {
  return new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10);
}

/**
 * True while today's Gemini spend is under the cap (checked at most every 30 s per server).
 * Writing and scene planning ("text") are cheap and matter most, so they get an extra ₹50 a day
 * after illustrations and the expressive voice have stopped.
 */
export async function geminiAllowed(kind: "text" | "media" = "media") {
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
  const ok = cached.usd < cap() + (kind === "text" ? Number(process.env.GEMINI_TEXT_EXTRA_USD || 0.57) : 0);
  if (!ok) console.warn(`Gemini daily cap reached ($${cached.usd.toFixed(2)} of $${cap()}), using Sarvam`);
  return ok;
}

/** Records Gemini spend; never throws */
export async function addSpend(usd: number, part = "gemini") {
  if (!(usd > 0)) return;
  charge(usd, part);
  try {
    const { data, error } = await createAdmin().rpc("add_ai_spend", { p_provider: "gemini", p_usd: usd });
    if (error) throw new Error(error.message);
    cached = { at: Date.now(), usd: Number(data ?? cached.usd + usd) };
  } catch (e) {
    console.error("spend record failed", e);
  }
}
