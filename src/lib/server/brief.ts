import "server-only";
import { getBuffer, putFile } from "@/lib/server/store";
import { BRIEF_DEFAULTS, cleanBrief, type Brief } from "@/lib/brief";

// The creator's standing video brief (Rupantar is a personal app for now), kept in storage and cached for 30 s
const KEY = "settings/brief.json";
let cached: { at: number; b: Brief } | null = null;

export async function getBrief(): Promise<Brief> {
  if (cached && Date.now() - cached.at < 30_000) return cached.b;
  let b = BRIEF_DEFAULTS;
  try {
    const raw = await getBuffer(KEY);
    if (raw) b = cleanBrief(JSON.parse(raw.toString()));
  } catch {
    /* defaults */
  }
  cached = { at: Date.now(), b };
  return b;
}

export async function saveBrief(raw: unknown) {
  const b = cleanBrief(raw);
  await putFile(KEY, JSON.stringify(b), "application/json");
  cached = { at: Date.now(), b };
  return b;
}
