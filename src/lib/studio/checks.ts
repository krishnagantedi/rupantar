/*
  The checks a script and its packaging go through, shared by the Studio screen (live, as you type) and the server.
  Rules from the owner's video editor: hook science, storytelling, dumbify and anti-AI writing. The title score is
  ported from Jake Schincariol's youtube-agent-skill (MIT, https://github.com/Jakeschincariol/youtube-agent-skill).
*/
import { scoreHook } from "@/lib/hooks";
import { claimsIn, saidNumbers, wordsOf } from "@/lib/studio/words";

/** The channel voice reads about 190 words a minute once sped up 1.12x; the app's other voices are close to that */
export const WORDS_PER_SECOND = 2.9;
export const scriptSeconds = (script: string) => Math.round(wordsOf(script.replace(/\.\.\./g, " ")).length / WORDS_PER_SECOND);

const HYPE = /\b(game[- ]?changer|insane|mind[- ]?blowing|revolutionary|unlock(?:s|ed|ing)?|this changes everything|supercharge|cutting[- ]edge|groundbreaking|unbelievable|delve|leverage|seamless|elevate|robust|unparalleled)\b/i;
const FILLER = /\b(in today'?s world|let'?s dive in|at the end of the day|it'?s important to note|without further ado|in this video|furthermore|additionally|moreover)\b/i;
const HOLLOW = /\b(?:it'?s|it was|this is|this isn'?t|it isn'?t) not (?:just |only )?(?:about )?[^.?!]{2,40}[.,;]\s*it'?s\b/i;
const MONEY = /\b(stocks?|shares|share price|invest(?:ing|ment|or|ors)?|mutual funds?|sip|trading|trader|crypto|bitcoin|ipo|dividends?|portfolio|nifty|sensex|returns?|equity|valuation)\b/i;

/** Whether the video talks about investing: it then carries "Not financial advice" */
export const needsNotice = (script: string) => MONEY.test(script);

export type Check = { id: string; ok: boolean; label: string; fix?: string };

// "..." is a pause inside a sentence, not its end
const sentences = (s: string) => s.split(/\n+/).flatMap((l) => l.replace(/\s+/g, " ").trim().split(/(?<=(?<!\.\.)[.!?]["”’)]?)\s+(?=\S)/)).filter(Boolean);
/** A name: a capitalised word that isn't just the start of a sentence, or two capitalised words in a row */
const named = (s: string) => /(?:^|\s)[A-Z][\p{L}'’.-]+\s+[A-Z][\p{L}'’-]+/u.test(s) || s.split(/\s+/).slice(1).some((w) => /^[A-Z][a-z]{2,}/.test(w));

/** What to fix before recording. `facts` is the research the script was written from; numbers outside it are flagged. */
export function checkScript(script: string, facts = "", textHook = ""): Check[] {
  const s = script.trim();
  if (!s) return [];
  const all = sentences(s), first = all.slice(0, 2).join(" "), last = all.slice(-2).join(" ");
  const words = wordsOf(s).length, sec = scriptSeconds(s);
  const out: Check[] = [];
  const hook = scoreOpening(all[0] ?? "");
  out.push({ id: "length", ok: sec >= 25 && sec <= 120, label: `About ${sec} seconds`, fix: sec < 25 ? "Short for a story. Add the twist or a detail." : "Over 2 minutes. Cut a beat, keep the first and last line." });
  out.push({ id: "person", ok: named(first), label: "Opens on a person", fix: "Name the person in the first two lines, and what they stand to lose or win." });
  out.push({ id: "hook", ok: hook >= 45, label: `Opening line scores ${hook}`, fix: "Make the first line more specific: a name, a number, or a question the viewer can't answer yet." });
  const share = s.search(/\b(send|share|forward|tag)\b[^.?!]{0,30}\b(this|to|the|a)\b/i);
  const at = share < 0 ? -1 : wordsOf(s.slice(0, share)).length / Math.max(1, words);
  out.push({ id: "share", ok: at >= 0.4 && at <= 0.8, label: share < 0 ? "No share line" : `Share line at ${Math.round(at * 100)}%`, fix: share < 0 ? "Add one line in the middle: \"Send this to the friend who…\" with a specific belief." : "Move the share line to just after the middle, right after a payoff." });
  out.push({ id: "question", ok: /\?/.test(last), label: "Ends on an open question", fix: "End with an either/or question that points back to the first line." });
  const long = all.filter((x) => wordsOf(x).length > 25);
  out.push({ id: "plain", ok: !long.length, label: "Easy to follow by ear", fix: long[0] ? `Split this one: "${long[0].slice(0, 70)}…"` : undefined });
  const hype = HYPE.exec(s)?.[0] ?? FILLER.exec(s)?.[0] ?? HOLLOW.exec(s)?.[0];
  out.push({ id: "human", ok: !hype && !/[—–]/.test(s), label: "Sounds like a person", fix: hype ? `Cut or rewrite "${hype.slice(0, 50)}".` : "Swap the long dash for a full stop or a comma." });
  if (/\bAl\b/.test(`${s} ${textHook}`)) out.push({ id: "ai", ok: false, label: "\"Al\" typed for \"AI\"", fix: "Type AI with a capital i." });
  if (facts.trim()) {
    const known = new Set(claimsIn(facts));
    const strange = all.find((x) => claimsIn(x).some((n) => n >= 10 && !near(n, known)));
    out.push({ id: "facts", ok: !strange, label: "Numbers match the research", fix: strange ? `Check this number: "${strange.slice(0, 80)}"` : undefined });
  }
  return out;
}

/** "a hundred and fifty billion" said for a researched 152.3 billion is a fair rounding; a year must be exact */
const near = (n: number, known: ReadonlySet<number>) => known.has(n) || (!(Number.isInteger(n) && n >= 1900 && n <= 2100) && [...known].some((k) => k > 0 && Math.abs(k - n) / k <= 0.05));

/**
 * How strong a story's opening line is, out of 100: specific, something at stake, an open question, short enough. Numbers
 * count when they are said in words, and a line about a named person isn't marked down for not saying "you".
 */
export function scoreOpening(t: string): number {
  const p = scoreHook(t).parts, said = /\d/.test(t) ? 0 : claimsIn(t).length;
  const vals = [Math.min(100, p.specificity + said * 22), Math.min(100, p.stakes + (said ? 14 : 0)), p.curiosity, p.brevity];
  return Math.round(0.6 * (vals.reduce((a, b) => a + b, 0) / 4) + 0.4 * Math.min(...vals));
}

/* ---------- title and cover ---------- */

const VAGUE = new Set("amazing incredible insane crazy huge massive ultimate best powerful secret revolutionary mindblowing epic perfect complete everything".split(" "));
const STOP = new Set("the a an of for to in on and or is are with your you my i this that it how what why".split(" "));
const tw = (t: string): string[] => t.toLowerCase().match(/[a-z0-9']+/g) ?? [];

export function scoreTitle(title: string, cover = "") {
  const t = title.trim(), n = t.length;
  const issues: string[] = [], good: string[] = [];
  if (n > 100) issues.push("over YouTube's 100-character limit");
  else if (n > 60) issues.push(`${n} characters: search cuts it near 60`);
  else if (n < 34) issues.push("short: there is room for the twist");
  else good.push("fits in search");
  if (n > 40) issues.push(`phones show about "${t.slice(0, 40).replace(/\s+\S*$/, "")}…"`);
  const caps = t.split(/\s+/).filter((w) => w.length > 2 && /[A-Z]/.test(w) && w === w.toUpperCase());
  if (caps.length > 2) issues.push("too many words in capitals"); else if (caps.length) good.push("one word in capitals");
  const vague = tw(t).filter((w) => VAGUE.has(w));
  if (vague.length) issues.push(`"${vague[0]}" is vague`);
  if (/\d/.test(t)) good.push("has a number"); else issues.push("no number, date or name");
  if (t.endsWith("?")) good.push("asks a question");
  if (!tw(t).slice(0, 3).some((w) => !STOP.has(w))) issues.push("starts with filler words");
  if (cover) {
    const shared = tw(cover).filter((w) => !STOP.has(w) && tw(t).includes(w));
    if (shared.length) issues.push(`repeats the cover ("${shared[0]}")`); else good.push("different words from the cover");
  }
  return { score: Math.max(0, Math.min(100, 100 - 14 * issues.length + 4 * good.length)), issues, good };
}

/** A caption with its numbers at the size the script or the research states them; empty when it states one they don't */
export const captionTrue = (text: string, from: string) => {
  // Hashtags are names, not figures
  const tags = text.match(/#\S+/g) ?? [];
  const t = saidNumbers(text.replace(/#\S+/g, "\u0001"), claimsIn(from));
  return t === null ? "" : t.replace(/\u0001/g, () => tags.shift() ?? "");
};
