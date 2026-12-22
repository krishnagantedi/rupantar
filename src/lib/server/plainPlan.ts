import "server-only";
import { cueShots } from "@/lib/shots";
import { layOut, type DirectedLine, type PlannedLine } from "@/lib/server/layout";

export type Plan = { theme: "dark" | "light"; topic: string; lines: PlannedLine[]; source: string; moods: string[] };

// Words that suggest an icon, for the backup plan
const ICON_WORDS: [RegExp, string][] = [
  [/\$|dollar|revenue|money|earn|income|profit|paid|pay/i, "dollar"],
  [/₹|rupee|lakh|crore/i, "rupee"],
  [/user|customer|people|audience|creator|follower/i, "users"],
  [/app|phone|mobile/i, "phone"],
  [/time|week|day|month|hour|minute/i, "calendar"],
  [/price|cost|plan|subscription|card|stripe|payment/i, "card"],
  [/ai|model|llm|gpt|claude/i, "sparkle"],
  [/build|code|deploy|develop/i, "code"],
  [/design|ui|colou?r|icon|font/i, "grid"],
  [/search|seo|google|find/i, "search"],
  [/video|youtube|reel|short|podcast/i, "video"],
  [/idea|think|learn/i, "bulb"],
  [/growth|scale|grow|chart|data/i, "chart"],
  [/launch|start|first/i, "rocket"],
  [/comment|reply|chat|message|dm/i, "chat"],
  [/save|keep|bookmark/i, "download"],
  [/goal|target|focus/i, "target"],
];
const iconFor = (s: string) => ICON_WORDS.find(([re]) => re.test(s))?.[1] ?? "bulb";

/** Backup plan when the director's reply can't be used: kinds guessed from the words, layouts rotated */
export function fallbackPlan(short: { hook: string; body: string; cta: string }, moods: string[] = [], beats?: string[]): Plan {
  const sentences = beats ?? [short.hook, ...short.body.split(/(?<=[.!?।])\s+/), short.cta].map((x) => x.trim()).filter(Boolean);
  const used = new Set<string>();
  const lines: DirectedLine[] = sentences.map((say, i) => {
    const english = [...new Set((say.match(/[A-Za-z$₹][A-Za-z0-9$₹,.%'-]*(?:\s+[A-Za-z][A-Za-z'-]+)?/g) ?? []).map((w) => w.replace(/[-.,]+$/, "")).filter((w) => w.length > 2 && !STOP.has(w.toLowerCase())))];
    const fresh = english.filter((w) => !used.has(w.toLowerCase()));
    fresh.slice(0, 4).forEach((w) => used.add(w.toLowerCase()));
    const numbers = say.match(new RegExp(NUMBER.source, "g"))?.map((x) => x.trim()).filter((x) => /\d/.test(x)) ?? [];
    const n = numbers[0] ?? "";
    const kind = i === 0 ? "hook" : i === sentences.length - 1 ? "cta" : /%/.test(n) ? "percent" : numbers.length >= 2 ? "compare" : n && /[$₹,]|\d{3,}|lakh|crore/i.test(n) ? "number" : fresh.length >= 3 ? "list" : /\?$/.test(say) ? "question" : "idea";
    const words = fresh.length ? fresh : english;
    return {
      say,
      pace: i === 0 ? 1.08 : 1,
      pause: 300,
      kind,
      icon: iconFor(say),
      kicker: words.slice(1, 3).join(" "),
      main: kind === "cta" ? (/comment/i.test(say) ? "Comment *below*" : /save/i.test(say) ? "*Save* this" : "Follow for *more*") : words[0] ? `*${words[0]}*${words[1] && kind !== "number" ? ` ${words[1]}` : ""}` : "",
      sub: "",
      number: n,
      visual: say,
      label: kind === "number" || kind === "percent" ? (words[0] ?? "") : "",
      shots: cueShots(say),
      items:
        kind === "compare"
          ? numbers.slice(0, 4).map((x, j) => ({ icon: iconFor(x), label: words[j] ?? `#${j + 1}`, sub: "", number: x }))
          : words.slice(0, 5).map((w) => ({ icon: iconFor(w), label: w, sub: "", number: "" })),
    };
  });
  return { theme: "dark", topic: short.hook, source: "fallback", lines: layOut(lines, moods), moods };
}

const NUMBER = /(?:[$₹€]\s?)?\d[\d,]*(?:\.\d+)?\s?(?:%|k|K|lakh|lakhs|crore|cr|L)?/;
const STOP = new Set(["that", "this", "with", "from", "have", "your", "they", "will", "what", "when", "just", "only", "into", "like", "then", "also", "more", "very"]);
