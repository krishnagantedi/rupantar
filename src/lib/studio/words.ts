/* Numbers as a script says them ("nineteen", "twenty twenty-four", "4.3 lakh"), and splitting a script into beats. */

const ONES = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
const SCALE: Record<string, number> = { hundred: 100, thousand: 1e3, k: 1e3, lakh: 1e5, lakhs: 1e5, l: 1e5, million: 1e6, m: 1e6, mn: 1e6, crore: 1e7, crores: 1e7, cr: 1e7, billion: 1e9, b: 1e9, bn: 1e9, trillion: 1e12, t: 1e12 };

const unit = (w: string): number | null => {
  const o = ONES.indexOf(w);
  if (o >= 0) return o;
  const t = TENS.indexOf(w);
  return t > 1 ? t * 10 : null;
};

/** Every number the text states, in every size it can be written: "4.3 lakh" gives 4.3 and 430000 */
export function numbersIn(text: string): Set<number> {
  const out = new Set<number>();
  const add = (n: number) => Number.isFinite(n) && out.add(Math.round(n * 1000) / 1000);
  const parts = text.toLowerCase().replace(/[‐-―]/g, "-").replace(/(\d),(?=\d)/g, "$1").split(/[^a-z0-9.]+/).map((w) => w.replace(/^\.+|\.+$/g, "")).filter(Boolean);
  let run: number[] = []; // the pieces of a number said in words
  const close = () => {
    if (!run.length) return;
    // "twenty twenty-four" and "nineteen eighty": two halves of a year
    if (run.length >= 2 && run[0] >= 10 && run[0] < 100) {
      const rest = run.slice(1).reduce((a, b) => a + b, 0);
      if (rest >= 1 && rest < 100) add(run[0] * 100 + rest);
    }
    if (run.length === 2 && run[0] >= 20 && run[1] < 10) add(run[0] + run[1]);
    if (run.length === 3 && run[1] >= 20 && run[2] < 10) add(run[0] * 100 + run[1] + run[2]);
    run.forEach(add);
    run = [];
  };
  let total = 0, cur = 0, open = false;
  const flush = () => { if (open && total + cur) add(total + cur); total = 0; cur = 0; open = false; };
  for (let i = 0; i < parts.length; i++) {
    const w = parts[i];
    const m = /^(\d+(?:\.\d+)?)([a-z]*)$/.exec(w);
    if (m) {
      close(); flush();
      const n = Number(m[1]);
      add(n);
      const by = SCALE[m[2]] ?? SCALE[parts[i + 1] ?? ""];
      if (by) { add(n * by); const more = SCALE[parts[i + 2] ?? ""]; if (!m[2] && more) add(n * by * more); }
      continue;
    }
    // "four-point-three"
    if (w === "point" && run.length) {
      let frac = "";
      for (let j = i + 1; j < parts.length; j++) { const u = unit(parts[j]); if (u === null || u > 9) break; frac += u; }
      if (frac) { const n = Number(`${run.reduce((a, b) => a + b, 0)}.${frac}`); add(n); const by = SCALE[parts[i + 1 + frac.length] ?? ""]; if (by) add(n * by); }
      continue;
    }
    const u = unit(w);
    if (u !== null) { run.push(u); cur += u; open = true; continue; }
    if (w === "and" && open) continue;
    if (SCALE[w] && w.length > 2) {
      const c = cur || 1;
      if (SCALE[w] === 100) cur = c * 100; else { total += c * SCALE[w]; cur = 0; }
      open = true;
      add(c);
      add(c * SCALE[w]);
      close();
      continue;
    }
    close(); flush();
  }
  close(); flush();
  return out;
}

/** The numbers a text claims, each once at its full size: "forty-nine million" is 49000000, "twenty twenty-five" is 2025 */
export const claimsIn = (text: string): number[] => text.split(/[,;:.!?…]+(?=\s|$)/).flatMap(claims);
function claims(text: string): number[] {
  const out: number[] = [];
  const parts = text.toLowerCase().replace(/[‐-―]/g, "-").replace(/(\d),(?=\d)/g, "$1").split(/[^a-z0-9.]+/).map((w) => w.replace(/^\.+|\.+$/g, "")).filter(Boolean);
  const big = (w = "") => (w.length > 2 ? SCALE[w] : undefined);
  for (let i = 0; i < parts.length; i++) {
    const m = /^(\d+(?:\.\d+)?)([a-z]*)$/.exec(parts[i]);
    if (m) {
      let n = Number(m[1]) * (SCALE[m[2]] ?? 1);
      while (big(parts[i + 1])) n *= big(parts[++i])!;
      out.push(n);
      continue;
    }
    if (unit(parts[i]) === null && !(parts[i - 1] === "a" && big(parts[i]))) continue;
    const run: number[] = [];
    let total = 0, cur = 0, scaled = false, frac = "";
    for (; i < parts.length; i++) {
      const u = unit(parts[i]), by = big(parts[i]);
      if (u !== null) { run.push(u); if (frac) frac += u; else cur += u; }
      else if (parts[i] === "point" && unit(parts[i + 1] ?? "") !== null) frac = ".";
      else if (by) { const c = Number(`${cur}${frac}`) || 1; frac = ""; scaled = true; if (by === 100) cur = c * 100; else { total += c * by; cur = 0; } }
      else if (parts[i] !== "and" || unit(parts[i + 1] ?? "") === null) break;
    }
    i--;
    const rest = run.slice(1).reduce((a, b) => a + b, 0);
    out.push(!scaled && !frac && run.length > 1 && run[0] >= 10 && rest >= 10 && rest < 100 ? run[0] * 100 + rest : total + Number(`${cur}${frac}`));
  }
  return out;
}

/** True when every number written in `text` was said in the script (0-9 as list numbers or counts are fine) */
export function numbersKnown(text: string, known: ReadonlySet<number>): boolean {
  for (const raw of text.replace(/(\d),(?=\d)/g, "$1").match(/\d+(?:\.\d+)?/g) ?? []) {
    const n = Number(raw);
    if (known.has(n)) continue;
    if (Number.isInteger(n) && n < 10) continue;
    return false;
  }
  return true;
}

export const plain = (w: string) => w.toLowerCase().normalize("NFKC").replace(/[^\p{L}\p{M}\p{N}]+/gu, "");
export const wordsOf = (text: string) => text.trim().split(/\s+/).filter(Boolean);

/**
 * Splits a script into beats: one screen each, a sentence or a clause of 3 to 15 words. The words are never changed.
 */
export function beatsOf(script: string, max = 15): string[] {
  const sentences = script.replace(/\s+/g, " ").trim().split(/(?<=[.!?।…]["”’)]?)\s+(?=\S)/).filter(Boolean);
  const out: string[] = [];
  for (const s of sentences) {
    let ws = wordsOf(s);
    while (ws.length > max) {
      // Cut after a comma or dash near the middle, else before a joining word, else in the middle
      let best = -1, score = Infinity;
      for (let i = 3; i <= ws.length - 3; i++) {
        const mid = Math.abs(i - Math.min(ws.length / 2, max * 0.8));
        const s2 = mid + (/[,;:—]$/.test(ws[i - 1]) ? 0 : /^(and|but|so|because|while|when|who|which|that|then|to|with|for|as|if)$/i.test(ws[i]) ? 3 : 8);
        if (i <= max && s2 < score) { score = s2; best = i; }
      }
      if (best < 0) best = max;
      out.push(ws.slice(0, best).join(" "));
      ws = ws.slice(best);
    }
    if (ws.length) out.push(ws.join(" "));
  }
  // A one- or two-word sentence joins the one before, unless it's a question or a one-word punch at the end
  const joined: string[] = [];
  for (const b of out) {
    const prev = joined[joined.length - 1];
    if (prev && wordsOf(b).length <= 2 && wordsOf(prev).length + wordsOf(b).length <= max) joined[joined.length - 1] = `${prev} ${b}`;
    else joined.push(b);
  }
  return joined;
}
