import "server-only";
import { choice } from "@/lib/server/choices";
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

type Ref = { data: string; mime: string };

async function generate(model: string, text: string, sized: boolean, aspect = "1:1", ref?: Ref) {
  const parts: object[] = ref ? [{ inlineData: { mimeType: ref.mime, data: ref.data } }, { text }] : [{ text }];
  const big = model.includes("pro") || aspect !== "1:1";
  return fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: "POST",
    headers: { "x-goog-api-key": process.env.GEMINI_API_KEY!, "Content-Type": "application/json" },
    signal: AbortSignal.timeout(model.includes("pro") ? 90_000 : big ? 40_000 : 45_000),
    body: JSON.stringify({
      contents: [{ role: "user", parts }],
      generationConfig: {
        responseModalities: ["IMAGE"],
        imageConfig: sized ? { aspectRatio: aspect, imageSize: big ? "1K" : "512" } : { aspectRatio: aspect },
      },
    }),
  });
}

/** Draws one illustration; null if it couldn't be made */
export async function illustrate(topic: string, visual: string, palette: Palette, style: string): Promise<{ data: Buffer; mime: string } | null> {
  if ((await choice("pictures").catch(() => "on")) === "off") return null; // switched off in Settings
  return draw(prompt(topic, visual, palette, style));
}

/**
 * One shot of an explainer: a full-frame vertical 3D picture in the video's own world and light.
 * With a reference (the video's first picture), the new one matches its look.
 */
export async function drawScene(o: { world: string; light: string; visual: string; topic: string; ref?: Ref }) {
  const text = [
    o.ref ? "The attached image is an earlier shot from the same video: match its rendering style, lighting, colours, materials and level of detail exactly, but show a NEW subject." : "",
    `A vertical 9:16 frame from a premium 3D explainer video about: ${o.topic}.`,
    `Show: ${o.visual}.`,
    `World shared by every shot: ${o.world}.`,
    `Look: cinematic stylised 3D render, ${o.light}, soft rim light, matte realistic materials, gentle depth of field, subtle film grain, high detail, calm and premium.`,
    "Compose for a vertical phone video: the subject sits in the middle and lower-middle of the frame, the top fifth is quiet dark space (captions go there), and the background fills the frame edge to edge in the same dark tones.",
    "Absolutely no text, letters, numbers, words, labels, UI text, logos, brand names or watermarks anywhere (screens show only simple shapes).",
    "Products are generic and unbranded, no copy of a real product's recognisable design. People appear only from behind, as stylised faceless figures, or as hands. No real people's faces.",
  ].filter(Boolean).join(" ");
  return draw(text, "9:16", o.ref);
}

async function draw(text: string, aspect = "1:1", ref?: Ref): Promise<{ data: Buffer; mime: string } | null> {
  if (!(await geminiAllowed())) return null;
  const flash = [process.env.GEMINI_IMAGE_MODEL || "gemini-3.1-flash-lite-image", "gemini-3.1-flash-image"];
  const premium = premiumNow();
  const models = premium ? [process.env.GEMINI_PREMIUM_IMAGE_MODEL || "gemini-3-pro-image-preview", ...flash] : flash;
  // Image models are sometimes overloaded (503): try each model, then go round once more after a pause
  const tries = [...models, ...models.slice(0, 1)];
  for (let n = 0; n < tries.length; n++) {
    const model = tries[n];
    if (n === models.length) await new Promise((r) => setTimeout(r, 4000));
    try {
      let res = await generate(model, text, true, aspect, ref);
      if (res.status === 400) res = await generate(model, text, false, aspect, ref); // size option not supported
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
      await addSpend(model.includes("pro") ? 0.134 : model.includes("lite") ? 0.0336 : 0.0672, "pictures");
      console.log("illustration", model, aspect, text.slice(0, 60));
      return { data: Buffer.from(img.data, "base64"), mime: img.mimeType || "image/png" };
    } catch (e) {
      console.warn(`illustration ${model} failed`, e);
    }
  }
  return null;
}
