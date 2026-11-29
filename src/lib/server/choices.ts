import "server-only";
import { getBuffer, putFile } from "@/lib/server/store";
import { cleanChoices, DEFAULTS, type Choices, type Step } from "@/lib/choices";

// The app-wide service choices (Rupantar is a personal app for now), kept in storage and cached for 30 s
const KEY = "settings/choices.json";
let cached: { at: number; c: Choices } | null = null;

export async function getChoices(): Promise<Choices> {
  if (cached && Date.now() - cached.at < 30_000) return cached.c;
  let c = DEFAULTS;
  try {
    const b = await getBuffer(KEY);
    if (b) c = cleanChoices(JSON.parse(b.toString()));
  } catch {
    /* defaults */
  }
  cached = { at: Date.now(), c };
  return c;
}

export async function choice(step: Step) {
  return (await getChoices())[step];
}

export async function saveChoices(raw: unknown) {
  const c = cleanChoices(raw);
  await putFile(KEY, JSON.stringify(c), "application/json");
  cached = { at: Date.now(), c };
  return c;
}
