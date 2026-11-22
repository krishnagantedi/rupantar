import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";

/*
  Adds up what one request spends on paid AI (writing models, voices, pictures, speech-to-text),
  so the route can record the real cost of each video. Every paid call reports through charge().
*/

type Meter = { usd: number; parts: Record<string, number> };
const store = new AsyncLocalStorage<Meter>();

/** Runs fn with a fresh meter; returns its result and what it spent */
export async function metered<T>(fn: () => Promise<T>): Promise<{ value: T; usd: number; parts: Record<string, number> }> {
  const m: Meter = { usd: 0, parts: {} };
  const value = await store.run(m, fn);
  return { value, usd: m.usd, parts: m.parts };
}

/** Records spend against the current request's meter (no-op outside one) */
export function charge(usd: number, part: string) {
  const m = store.getStore();
  if (!m || !(usd > 0)) return;
  m.usd += usd;
  m.parts[part] = (m.parts[part] ?? 0) + usd;
}

/** Starts a meter for the rest of this request (for route handlers); read .usd and .parts at the end */
export function startMeter(): Meter {
  const m: Meter = { usd: 0, parts: {} };
  store.enterWith(m);
  return m;
}
