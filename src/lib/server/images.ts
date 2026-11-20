import "server-only";
import { addSpend, geminiAllowed } from "@/lib/server/spend";
import type { Palette } from "@/lib/styles";
import { premiumNow } from "@/lib/server/premium";

/*
  Topic illustrations for AI videos, drawn by Gemini's image model in the video's own colours.
  The app asks for each picture separately and hands it straight to the phone's renderer (nothing is stored).
*/

// One drawing style per video, so its illustrations match each other but differ from other videos
export const ILLUSTRATION_STYLES = [
  "flat vector illustration, bold simple shapes, minimal detail",
  "isometric 3D illustration, clean geometric forms, soft shadows",
  "paper cut-out collage illustration, layered paper with subtle drop shadows",
  "line-art illustration with flat colour fills, confident strokes",
  "soft 3D clay render, rounded friendly forms, studio lighting",
  "risograph print style illustration, grainy texture, two-tone overlaps",
] as const;

const COST_USD = 0.045; // per 0.5K image (estimate used for the daily cap)

function prompt(topic: string, visual: string, palette: Palette, style: string) {
  return [
    `An illustration for a short vertical video about: ${topic}.`,
    `Show: ${visual}.`,
    `Style: ${style}. Modern, premium, editorial quality.`,
    `Colours: use only ${palette.a1}, ${palette.a2}, ${palette.a3}, ${palette.ink} and ${palette.surface}, on a plain solid ${palette.bg} background that fills the whole image edge to edge.`,
    "One clear centred subject with generous empty margin around it.",
    "Absolutely no text, letters, numbers, words, captions, logos, brand names or watermarks anywhere.",
    "Every product must be generic and unbranded: no company emblems of any kind (no fruit logo, no camera-brand marks), and no copy of a real product's recognisable design.",
    "No real people's faces.",
  ].join(" ");
}

async function generate(model: string, text: string, sized: boolean) {
  return fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: "POST",
    headers: { "x-goog-api-key": process.env.GEMINI_API_KEY!, "Content-Type": "application/json" },
    signal: AbortSignal.timeout(model.includes("pro") ? 90_000 : 45_000),
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text }] }],
      generationConfig: {
        responseModalities: ["IMAGE"],
        imageConfig: sized ? { aspectRatio: "1:1", imageSize: model.includes("pro") ? "1K" : "512" } : { aspectRatio: "1:1" },
      },
    }),
  });
}

/** Draws one illustration; null if it couldn't be made */
export async function illustrate(topic: string, visual: string, palette: Palette, style: string): Promise<{ data: Buffer; mime: string } | null> {
  if (!(await geminiAllowed())) return null;
  const text = prompt(topic, visual, palette, style);
  const flash = [process.env.GEMINI_IMAGE_MODEL || "gemini-3.1-flash-lite-image", "gemini-3.1-flash-image"];
  const premium = premiumNow();
  const models = premium ? [process.env.GEMINI_PREMIUM_IMAGE_MODEL || "gemini-3-pro-image-preview", ...flash] : flash;
  for (const model of models) {
    try {
      let res = await generate(model, text, true);
      if (res.status === 400) res = await generate(model, text, false); // size option not supported
      if (!res.ok) {
        console.warn(`illustration ${model} ${res.status}`, (await res.text()).slice(0, 200));
        continue;
      }
      const body = (await res.json()) as { candidates?: { content?: { parts?: { inlineData?: { data?: string; mimeType?: string } }[] } }[] };
      const img = body.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data)?.inlineData;
      if (!img?.data) {
        console.warn(`illustration ${model}: no image`);
        continue;
      }
      await addSpend(model.includes("pro") ? 0.134 : COST_USD);
      console.log("illustration", model, visual.slice(0, 60));
      return { data: Buffer.from(img.data, "base64"), mime: img.mimeType || "image/png" };
    } catch (e) {
      console.warn(`illustration ${model} failed`, e);
    }
  }
  return null;
}
