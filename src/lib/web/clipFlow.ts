"use client";

import type { CapDoc } from "@/lib/captionDoc";
import { editedLength } from "@/lib/captionDoc";
import type { ShortScript } from "@/lib/mock";
import { FONT_SETS, PALETTES } from "@/lib/styles";
import { posterOf, saveVideo } from "@/lib/web/library";
import { uploadVideo } from "@/lib/sync";

/* The website's side of Make clip and AI video: the same choices as the app, made in this browser */

const CAPTION_TYPES = ["clean", "studio", "light", "book", "keynote", "poster", "heavy", "condensed", "rounded", "editorial", "wide", "art", "grotesk", "soft", "classic", "script"].filter((t) => t in FONT_SETS);
const VIVID = ["ember", "signal", "sunbeam", "crimson", "neon", "saffron", "lime", "electric", "gold", "rose", "berry", "cobalt", "lagoon", "peach"].filter((n) => PALETTES.some((p) => p.name === n));
const pick = <T,>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)];

/* The project's original video, kept while this tab is open so every Short can use it */
const files = new Map<string, File>();
export const webFile = (projectId: string) => files.get(projectId) ?? null;

/** Asks for the project's video; checks it's the same length */
export function pickWebFile(projectId: string, durationMin: number): Promise<{ file?: File; error?: string }> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "video/*";
    input.onchange = async () => {
      const f = input.files?.[0];
      if (!f) return resolve({});
      try {
        const { durationOf } = await import("@/lib/web/media");
        const minutes = (await durationOf(f)) / 60000;
        if (durationMin && Math.abs(minutes - durationMin) > Math.max(1, durationMin * 0.1)) {
          return resolve({ error: `That video is ${Math.round(minutes)} min; this project's is ${durationMin} min. Choose the same video you uploaded.` });
        }
        files.set(projectId, f);
        resolve({ file: f });
      } catch {
        resolve({ error: "This browser can't read that file. Choose an MP4 or MOV video." });
      }
    };
    input.click();
  });
}

const fileName = (projectTitle: string, what: string) => `${projectTitle.replace(/[^\p{L}\p{N} _-]/gu, "").trim().slice(0, 40) || "rupantar"} - ${what}.mp4`;

function deliver(blob: Blob, name: string, keep: { projectId: string; projectTitle: string; index: number; kind: "clip" | "ai"; title: string; durationMs: number }) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  const id = `${keep.projectId}-${keep.kind}${keep.index}-${Date.now().toString(36)}`;
  posterOf(blob)
    .then(async (thumb) => {
      await saveVideo({ id, kind: keep.kind, title: keep.title, projectId: keep.projectId, projectTitle: keep.projectTitle, shortIndex: keep.index, createdAt: Date.now(), durationMs: keep.durationMs, thumb, blob });
      // Also to the account's cloud storage, so the app shows it too
      await uploadVideo(blob, { localId: id, kind: keep.kind, title: keep.title, projectId: keep.projectId, projectTitle: keep.projectTitle, shortIndex: keep.index, durationMs: keep.durationMs, thumb, madeOn: "web" });
    })
    .catch(() => undefined);
  return { url, name };
}

/** Make clip on the website: captions timed (unless edited already), framed, drawn and encoded here */
export async function makeOnWeb(o: {
  projectId: string;
  projectTitle: string;
  index: number;
  short: ShortScript;
  language: string;
  startMs: number;
  endMs: number;
  phrases: { text: string; startMs: number; endMs: number }[];
  doc?: CapDoc;
  framing: "track" | "smart" | "fit";
  place: "smart" | "bottom";
  mix: boolean;
  font: string;
  palette: string;
  onProgress: (p: number, label?: string) => void;
}) {
  const file = webFile(o.projectId);
  if (!file) throw new Error("Choose your video first.");
  const { makeClip, timeCaptions } = await import("@/lib/web/media");
  let doc = o.doc;
  if (!doc) {
    o.onProgress(0.02, "Timing the captions to the voice");
    const caps = await timeCaptions({ file, projectId: o.projectId, startMs: o.startMs, endMs: o.endMs, phrases: o.phrases });
    doc = { v: 1, startMs: o.startMs, endMs: o.endMs, font: o.font || pick(CAPTION_TYPES), palette: o.palette || pick(VIVID), caps, savedAt: Date.now() };
  }
  // Two more pairings that take turns by sentence, of the same kind (minimal with minimal)
  const calm = !!FONT_SETS[doc.font]?.set.minimal;
  const mix = o.mix ? CAPTION_TYPES.filter((t) => t !== doc!.font && !!FONT_SETS[t].set.minimal === calm).sort(() => Math.random() - 0.5).slice(0, 2) : undefined;
  const blob = await makeClip({
    file,
    startMs: o.startMs,
    endMs: o.endMs,
    doc,
    language: o.language,
    framing: { mode: o.framing, x: 0.5 },
    captionPlace: o.place,
    mix,
    onProgress: (p, label) => o.onProgress(Math.min(0.99, p), label),
  });
  return deliver(blob, fileName(o.projectTitle, `short ${o.index + 1}`), { projectId: o.projectId, projectTitle: o.projectTitle, index: o.index, kind: "clip", title: o.short.hook || `Short ${o.index + 1}`, durationMs: editedLength(doc) });
}

/** AI video on the website: explainer or motion graphics, in the chosen voice, look and fonts */
export async function makeAiOnWeb(o: { projectId: string; projectTitle: string; index: number; short: ShortScript; voice: string; look: "explainer" | "motion"; mood: string; brief?: string; music?: boolean; sfx?: boolean; preset: string; type: string; onProgress: (p: number, label: string) => void }) {
  const { makeExplainer } = await import("@/lib/web/aiVideo");
  const r = await makeExplainer({ projectId: o.projectId, index: o.index, voice: o.voice, look: o.look, mood: o.mood, brief: o.brief, music: o.music, sfx: o.sfx, preset: o.preset, type: o.type, onProgress: o.onProgress });
  const out = deliver(r.blob, fileName(o.projectTitle, `AI video ${o.index + 1}`), { projectId: o.projectId, projectTitle: o.projectTitle, index: o.index, kind: "ai", title: r.title || o.short.hook || `Short ${o.index + 1}`, durationMs: r.durationMs });
  return { ...out, note: r.note };
}
