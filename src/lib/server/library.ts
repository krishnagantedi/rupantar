import "server-only";
import catalog from "@/lib/hyperframes-catalog.json";

// The Scene library (HyperFrames catalog) as a design source for AI videos: each line is matched to the closest
// design, whose source the scene designer adapts to the line's words in portrait.

type Item = { name: string; type: string; title: string; description: string; tags: string[]; entry?: string; gpu?: boolean; heavy?: boolean };
const SHA = (catalog as { sha: string }).sha;
// Other companies' products and brand pieces aren't used as designs for your videos
const BRANDS = /chatgpt|claude|heygen|slack|spotify|tiktok|instagram|youtube|apple|google|figma|notion|x-post|twitter|reddit|linkedin|discord|github|logo/i;
const ITEMS = ((catalog as { items: Item[] }).items).filter((i) => i.entry && !i.gpu && !i.heavy && !BRANDS.test(`${i.name} ${i.title}`));

const STOP = new Set("a an the and or of to in on for with is are was be it this that your you we our as at by from how what why when who".split(" "));
const words = (s: string) => s.toLowerCase().match(/[a-z]{3,}/g)?.filter((w) => !STOP.has(w)) ?? [];

// What a storyboard layout is about, in the catalog's words
const LAYOUT_HINTS: Record<string, string> = {
  counter: "number counter stat statistics data", stat: "number stat statistics data counter", chart: "chart data graph bars statistics",
  list: "list items steps checklist", steps: "steps process flow timeline", compare: "comparison versus split before after",
  timeline: "timeline history years", quote: "quote text typography", title: "title typography text hero kinetic", statement: "typography text kinetic",
  flow: "flow diagram nodes connections", map: "map location globe", money: "money finance coins growth chart",
};

export type LibraryPick = { item: Item; score: number };

/**
 * A library design for a line. Not always the single closest one: that gave every video the same design for the same
 * kind of line. Among the designs that match nearly as well, one is picked at random (weighted by how well it fits),
 * and a design already used by another line of this video is skipped.
 */
export function libraryFor(say: string, scene: Record<string, unknown> | undefined, used: ReadonlySet<string> = new Set()): LibraryPick | null {
  const template = String(scene?.template ?? "");
  const want = [...words(say), ...words(JSON.stringify(scene ?? {})), ...words(LAYOUT_HINTS[template] ?? ""), ...words(LAYOUT_HINTS[template] ?? "")];
  if (!want.length) return null;
  const ranked: LibraryPick[] = [];
  for (const item of ITEMS) {
    const tags = new Set(item.tags.flatMap(words));
    const text = new Set(words(`${item.title} ${item.description}`));
    let score = 0;
    for (const w of want) score += tags.has(w) ? 3 : text.has(w) ? 1 : 0;
    if (item.type === "block") score += 1; // whole scenes adapt better than small effects
    if (score >= 6) ranked.push({ item, score });
  }
  ranked.sort((a, b) => b.score - a.score);
  if (!ranked.length) return null;
  const fresh = ranked.filter((x) => !used.has(x.item.name));
  const close = fresh.filter((x) => x.score >= ranked[0].score * 0.4).slice(0, 10);
  const pool = close.length ? close : fresh.slice(0, 3);
  if (!pool.length) return null;
  let roll = Math.random() * pool.reduce((n, x) => n + x.score, 0);
  for (const x of pool) if ((roll -= x.score) <= 0) return x;
  return pool[0];
}

/**
 * Which lines HyperFrames draws when both engines share a video: every line. Rupantar's scenes stay only as the
 * automatic stand-in for a line the scene designer could not produce, so one bad scene never sinks the video.
 */
export function hyperframesLines(lines: { say: string; scene?: Record<string, unknown> }[]): number[] {
  return lines.map((_, i) => i);
}

const cache = new Map<string, string>();

/** A library design's source, trimmed to what a designer needs to see */
export async function librarySource(item: Item): Promise<string> {
  const hit = cache.get(item.name);
  if (hit !== undefined) return hit;
  let src = "";
  try {
    const res = await fetch(`https://raw.githubusercontent.com/heygen-com/hyperframes/${SHA}/registry/${item.entry}`, { signal: AbortSignal.timeout(8000) });
    if (res.ok) src = (await res.text()).replace(/<script[^>]+src=[^>]+><\/script>/g, "").replace(/\n\s*\n/g, "\n").slice(0, 4000);
  } catch {
    // No source: the designer works from the description alone
  }
  cache.set(item.name, src);
  return src;
}
