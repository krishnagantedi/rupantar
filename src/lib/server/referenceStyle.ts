import { z } from "zod";
import { FONT_SETS, PALETTES } from "@/lib/styles";
import { MOODS } from "@/lib/explainerLook";
import { extractJson } from "@/lib/server/llm";
import { addSpend, geminiAllowed } from "@/lib/server/spend";

/*
  "Copy a Short's style": Gemini watches a public YouTube Short and describes how it is edited, in Rupantar's own
  settings (colours, fonts, AI video style, feel, music). The idea of studying a reference edit first comes from
  Ghost Editor (MIT); nothing is downloaded, Gemini reads the public link itself.
*/

export const FEELS = ["Calm", "Bold", "Playful", "Premium", "Techy", "Data-heavy", "Cinematic", "Energetic"];

const Result = z.object({
  summary: z.string().catch(""),
  palette: z.string().catch(""),
  type: z.string().catch(""),
  look: z.enum(["explainer", "motion"]).catch("motion"),
  mood: z.string().catch(""),
  feel: z.array(z.string()).catch([]),
  note: z.string().catch(""),
  music: z.boolean().catch(true),
  sfx: z.boolean().catch(true),
  captionPlace: z.enum(["smart", "bottom"]).catch("smart"),
});
export type ReferenceStyle = z.infer<typeof Result>;

/** A YouTube watch link for any Shorts, youtu.be or watch URL; null when it isn't one */
export function youtubeLink(raw: string): string | null {
  try {
    const u = new URL(raw.trim());
    const host = u.hostname.replace(/^(www\.|m\.)/, "");
    let id = "";
    if (host === "youtu.be") id = u.pathname.slice(1);
    else if (host === "youtube.com" && u.pathname.startsWith("/shorts/")) id = u.pathname.split("/")[2] ?? "";
    else if (host === "youtube.com") id = u.searchParams.get("v") ?? "";
    return /^[\w-]{6,20}$/.test(id) ? `https://www.youtube.com/watch?v=${id}` : null;
  } catch {
    return null;
  }
}

function prompt() {
  const palettes = PALETTES.map((p) => `${p.name} (${p.dark ? "dark" : "light"}, ${p.bg} ${p.a1} ${p.a2})`).join("; ");
  const types = Object.entries(FONT_SETS).map(([id, f]) => `${id} (${f.label}${f.set.minimal ? ", minimal" : ""})`).join("; ");
  const moods = MOODS.map((m) => `${m.name} (${m.label})`).join("; ");
  return `You study a short vertical video's editing so another tool can make new videos in the same style.
Watch the whole video. Look at: caption font weight and case, caption colours and backing, where captions sit,
background colours, how often the picture changes, motion graphics vs pictures, music and sound effects, overall feel.

Answer with JSON only:
{"summary":"","palette":"","type":"","look":"","mood":"","feel":[],"note":"","music":true,"sfx":true,"captionPlace":""}

- summary: 1-2 plain sentences describing the editing style (what someone would notice), no hashtags.
- palette: the closest of these colour sets, by name only: ${palettes}
- type: the closest caption font set, by id only: ${types}
- look: "motion" for animated type, charts, diagrams and kinetic text; "explainer" for an illustrated or 3D picture behind every few words.
- mood: only when look is "explainer", the closest light: ${moods}. Otherwise "".
- feel: up to 3 of: ${FEELS.join(", ")}.
- note: one sentence (max 160 characters) of direction for the editor, e.g. "fast cuts every second, big yellow keywords, numbers shown as charts".
- music: true if there is background music. sfx: true if there are whooshes, pops or clicks on cuts.
- captionPlace: "bottom" if the captions always sit low in the frame, else "smart".
Describe the style only; never copy the video's words, logos or characters.`;
}

/** What a public YouTube Short looks like, as Rupantar settings */
export async function studyReference(link: string): Promise<ReferenceStyle> {
  if (!process.env.GEMINI_API_KEY || !(await geminiAllowed("media"))) throw new Error("Copying a style isn't available right now. Try again later.");
  const model = process.env.GEMINI_MODEL || "gemini-3.8-flash";
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: "POST",
    headers: { "x-goog-api-key": process.env.GEMINI_API_KEY, "Content-Type": "application/json" },
    signal: AbortSignal.timeout(110_000),
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ fileData: { fileUri: link } }, { text: prompt() }] }],
      generationConfig: { temperature: 0.3, responseMimeType: "application/json", maxOutputTokens: 6000, thinkingConfig: { thinkingLevel: "low" } },
    }),
    cache: "no-store",
  });
  if (!res.ok) {
    const t = (await res.text()).slice(0, 400);
    console.error("reference style failed", res.status, t);
    if (res.status === 400 || res.status === 403) throw new Error("Couldn't watch that video. Use a public YouTube Short (not private or unlisted).");
    throw new Error("Couldn't study that video right now. Try again.");
  }
  const data = (await res.json()) as {
    candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[];
    usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; thoughtsTokenCount?: number };
  };
  const tokensIn = data.usageMetadata?.promptTokenCount ?? 0;
  const tokensOut = (data.usageMetadata?.candidatesTokenCount ?? 0) + (data.usageMetadata?.thoughtsTokenCount ?? 0);
  await addSpend((tokensIn * 0.75 + tokensOut * 3.75) / 1e6, "reference");
  const text = (data.candidates?.[0]?.content?.parts ?? []).filter((p) => !p.thought).map((p) => p.text ?? "").join("");
  const r = Result.parse(extractJson(text));
  // Only settings Rupantar has: anything else falls back to "matched for you"
  return {
    ...r,
    summary: r.summary.slice(0, 300),
    palette: PALETTES.some((p) => p.name === r.palette) ? r.palette : "",
    type: r.type in FONT_SETS ? r.type : "",
    mood: r.look === "explainer" && MOODS.some((m) => m.name === r.mood) ? r.mood : "",
    feel: r.feel.filter((f) => FEELS.includes(f)).slice(0, 3),
    note: r.note.slice(0, 200),
  };
}
