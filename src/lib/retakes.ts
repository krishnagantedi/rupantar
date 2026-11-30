/*
  "Later take wins": in a raw recording a creator often starts a line, stops, and says it again. The transcript shows
  that as a phrase followed shortly by one that repeats it (or starts the same way). The earlier take's time is cut,
  so the clip keeps only the final take.
*/

export type Phrase = { text: string; startMs: number; endMs: number };

const norm = (s: string) =>
  s.toLowerCase().normalize("NFKC").replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter(Boolean);

function overlap(a: string[], b: string[]) {
  // Share of a's word pairs that also appear in b (catches rewordings that keep most of the line)
  if (a.length < 2 || b.length < 2) return a.length && b.length && a[0] === b[0] ? 0.5 : 0;
  const pairs = (w: string[]) => new Set(w.slice(1).map((x, i) => `${w[i]} ${x}`));
  const pa = pairs(a), pb = pairs(b);
  let n = 0;
  pa.forEach((p) => pb.has(p) && n++);
  return n / pa.size;
}

/** Whether `later` is a retake of `earlier` */
export function isRetake(earlier: string, later: string): boolean {
  const a = norm(earlier), b = norm(later);
  if (a.length < 2 || b.length < 2) return false;
  // A false start: the later line begins with (most of) the earlier one's words
  const k = Math.min(a.length, 4);
  if (a.length <= b.length + 2 && a.slice(0, k).join(" ") === b.slice(0, k).join(" ")) return true;
  // The same line said again, a little reworded
  return overlap(a, b) >= 0.6 && a.length <= b.length * 1.6;
}

/**
 * Source time ranges (ms, as given) to cut: each earlier take, from its start to where the take that replaces it
 * starts. Only nearby phrases count (a line repeated much later in the video is on purpose).
 */
export function earlierTakes(phrases: Phrase[], withinMs = 20_000): [number, number][] {
  const cut: [number, number][] = [];
  for (let i = 0; i < phrases.length; i++) {
    for (let j = i + 1; j < phrases.length && j <= i + 3; j++) {
      if (phrases[j].startMs - phrases[i].endMs > withinMs) break;
      if (isRetake(phrases[i].text, phrases[j].text)) {
        cut.push([phrases[i].startMs, phrases[j].startMs]);
        break;
      }
    }
  }
  // Merge overlaps (a line tried three times)
  cut.sort((x, y) => x[0] - y[0]);
  const out: [number, number][] = [];
  for (const c of cut) {
    const last = out[out.length - 1];
    if (last && c[0] <= last[1]) last[1] = Math.max(last[1], c[1]);
    else out.push([c[0], c[1]]);
  }
  return out;
}
