import "server-only";
import { addSpend } from "@/lib/server/spend";

export type Spot = { label: string; x: number; y: number };
export type Located = { subject: { x: number; y: number; w: number; h: number } | null; spots: Spot[] };

/**
 * Where things are in a picture, so the video can point at them: the main subject's box and a point
 * on each named part (0..1 across and down). Uses Gemini's object boxes (0-1000, [ymin, xmin, ymax, xmax]).
 */
export async function locate(image: Buffer, mime: string, labels: string[]): Promise<Located> {
  const none: Located = { subject: null, spots: [] };
  const model = process.env.GEMINI_VISION_MODEL || "gemini-3.1-flash-lite";
  const ask = `Find in this image: "main subject"${labels.map((l) => `, "${l.replace(/"/g, "")}"`).join("")}.
Return JSON only: {"boxes":[{"label":"<the name exactly as given>","box_2d":[ymin,xmin,ymax,xmax]}]} with coordinates 0-1000. Leave out anything not clearly visible.`;
  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "x-goog-api-key": process.env.GEMINI_API_KEY!, "Content-Type": "application/json" },
      signal: AbortSignal.timeout(20_000),
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ inlineData: { mimeType: mime, data: image.toString("base64") } }, { text: ask }] }],
        generationConfig: { responseMimeType: "application/json", temperature: 0 },
      }),
    });
    if (!res.ok) {
      console.warn("locate", res.status, (await res.text()).slice(0, 200));
      return none;
    }
    await addSpend(0.0005, "labels");
    const body = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
    const text = body.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
    const parsed = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1)) as { boxes?: { label?: string; box_2d?: number[] }[] };
    const out: Located = { subject: null, spots: [] };
    for (const b of parsed.boxes ?? []) {
      const [y0, x0, y1, x1] = (b.box_2d ?? []).map((v) => Math.min(1, Math.max(0, Number(v) / 1000)));
      if (![y0, x0, y1, x1].every((v) => Number.isFinite(v)) || x1 <= x0 || y1 <= y0) continue;
      const label = (b.label ?? "").trim();
      if (/^main subject$/i.test(label)) out.subject = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
      else {
        const want = labels.find((l) => l.toLowerCase() === label.toLowerCase());
        if (want && !out.spots.some((s) => s.label === want)) out.spots.push({ label: want, x: (x0 + x1) / 2, y: (y0 + y1) / 2 });
      }
    }
    return out;
  } catch (e) {
    console.warn("locate failed", e);
    return none;
  }
}
