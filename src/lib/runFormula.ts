"use client";

import type { Segment } from "@/lib/data";
import type { Formula } from "@/lib/formulas";
import type { ShortScript } from "@/lib/mock";
import { FONT_SETS, PALETTES, pickStyle } from "@/lib/styles";
import { BRIEF_DEFAULTS, type Brief } from "@/lib/brief";
import { earlierTakes } from "@/lib/retakes";

/* Runs a formula on one Short: hands everything to the phone, which works in the background */

export type ShortRef = { index: number; short: ShortScript };
export type ProjectRef = { id: string; title: string; durationMin?: number; segments?: Segment[]; language?: string };

/** Where a Short sits in the source video, and how long its clip runs */
export function clipRange(short: ShortScript, segments: Segment[] | undefined, lengthSec: number) {
  if (!segments || !short.fromLine || !short.toLine) return null;
  const first = segments[short.fromLine - 1];
  const last = segments[short.toLine - 1];
  if (!first || !last) return null;
  const section = Math.max(5, (last.end || last.start + 10) - first.start);
  const seconds = lengthSec > 0 ? Math.min(lengthSec, section) : section;
  return { startSec: first.start, endSec: first.start + seconds };
}

/** The original video on this phone, if it's still there */
export async function knownVideo(projectId: string): Promise<string | null> {
  const { Clips, savedVideo, forgetVideo } = await import("@/lib/native/clips");
  const saved = savedVideo(projectId);
  if (!saved) return null;
  const { ok } = await Clips.check({ uri: saved }).catch(() => ({ ok: false }));
  if (ok) return saved;
  forgetVideo(projectId);
  return null;
}

/** Asks for the original video; checks it's the same length as the project's */
export async function chooseVideo(project: ProjectRef): Promise<string> {
  const { Clips, rememberVideo } = await import("@/lib/native/clips");
  const picked = await Clips.pickVideo();
  const minutes = picked.durationMs / 60000;
  if (project.durationMin && Math.abs(minutes - project.durationMin) > Math.max(1, project.durationMin * 0.1)) {
    throw new Error(`That video is ${Math.round(minutes)} min; this project's is ${project.durationMin} min. Pick the same video you uploaded.`);
  }
  rememberVideo(project.id, picked.uri);
  return picked.uri;
}

/* Pairings that work as captions over video; others (mono, handwriting) stay available when picked by hand */
const CAPTION_TYPES = ["clean", "studio", "light", "book", "keynote", "poster", "heavy", "condensed", "rounded", "editorial", "wide", "art", "grotesk", "soft", "classic", "script"];
const CAPTION_PALETTES = ["ember", "signal", "sunbeam", "crimson", "neon", "saffron", "lime", "electric", "gold", "rose", "berry", "cobalt", "lagoon", "peach"];

function captionLook(palette: string, type: string, language: string, mix = false) {
  const types = CAPTION_TYPES.filter((t) => t in FONT_SETS);
  const t = type || types[Math.floor(Math.random() * types.length)];
  const pals = CAPTION_PALETTES.filter((n) => PALETTES.some((p) => p.name === n));
  const p = palette || pals[Math.floor(Math.random() * pals.length)] || "";
  const main = pickStyle(p, t, language);
  if (!mix) return main;
  // Two more pairings in the same colours, taking turns by sentence
  // Minimal pairings only mix with other minimal ones, so a clip keeps one character
  const calm = !!FONT_SETS[main.type].set.minimal;
  const others = types.filter((x) => x !== main.type && !!FONT_SETS[x].set.minimal === calm).sort(() => Math.random() - 0.5).slice(0, 2);
  return { ...main, mix: others.map((x) => pickStyle(main.palette.name, x, language)) };
}

/** The transcript phrases around a clip, in ms from its start (whole phrases, even past its end) */
export function phrasesFor(segments: Segment[] | undefined, range: { startSec: number; endSec: number }) {
  return (segments ?? [])
    .filter((x) => x.end > range.startSec && x.start < range.endSec)
    .map((l) => ({ text: l.text, startMs: Math.round((l.start - range.startSec) * 1000), endMs: Math.round((l.end - range.startSec) * 1000) }));
}

/** Starts one Short with the formula. uri is needed for clip formulas; captionDoc carries captions edited by hand. */

export async function runFormula(formula: Formula, project: ProjectRef, ref: ShortRef, uri: string | null, captionDoc?: unknown, scenePlan?: unknown) {
  const { Clips, captionsFor, startAi, keepClip } = await import("@/lib/native/clips");
  const info = { projectId: project.id, projectTitle: project.title, shortIndex: ref.index, title: ref.short.hook };

  if (formula.kind === "ai") {
    const s = formula.steps;
    return startAi({
      ...info,
      baseUrl: window.location.origin,
      body: {
        index: ref.index,
        voice: s.voice,
        preset: s.preset || null,
        type: s.type || null,
        presenter: false,
        pictures: s.pictures,
        camera: s.cameraMotion,
        transitions: s.transitions,
      },
    });
  }

  if (!uri) throw new Error("Pick your original video first.");
  const range = clipRange(ref.short, project.segments, formula.steps.length);
  if (!range) throw new Error("This Short doesn't have a matching part of your video.");
  const lines = (project.segments ?? [])
    .filter((x) => x.end > range.startSec && x.start < range.endSec)
    .map((x) => ({ ...x, end: Math.min(x.end, range.endSec) }));
  const seconds = range.endSec - range.startSec;
  // The creator's standing brief: tight pauses, later take wins, even loudness, caption length
  const brief = await fetch("/api/settings/brief/", { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : null))
    .then((d: { brief?: Brief } | null) => d?.brief ?? BRIEF_DEFAULTS)
    .catch(() => BRIEF_DEFAULTS);
  const startMs = Math.round(range.startSec * 1000);
  const retakes = brief.laterTakeWins ? earlierTakes(phrasesFor(project.segments, range)).map(([a, b]) => [startMs + a, startMs + b]) : [];
  const args = {
    ...info,
    uri,
    startMs: Math.round(range.startSec * 1000),
    endMs: Math.round(range.endSec * 1000),
    // Spread over each whole phrase (not squeezed into the clip), then cut at the clip's end
    captions: captionsFor(
      (project.segments ?? []).filter((x) => x.end > range.startSec && x.start < range.endSec),
      range.startSec,
      brief.wordsPerCaption,
    ).filter((c) => c.startMs < seconds * 1000),
    speech: lines.map((l) => l.text).join(" "),
    // Phrases with their times: the phone times each word to the voice
    // Whole phrases, even past the clip's end: the words are timed against the full phrase, then cut at the end
    phrases: phrasesFor(project.segments, range),
    captionDoc,
    // Scenes reviewed in the timeline; without them the phone plans them itself when the formula asks
    scenePlan: scenePlan ?? undefined,
    baseUrl: window.location.origin,
    // The brief wins over the formula for these (newer app builds also cut the earlier takes)
    steps: { ...formula.steps, trimPauses: brief.tightPauses, evenVolume: true, dropRanges: retakes },
    // Styled captions: the chosen (or a fresh) font pairing and colours, with the Indian-script font for this language
    captionLook: formula.steps.captionStyle === "styled" ? captionLook(formula.steps.captionPalette, formula.steps.captionFont, project.language ?? "en", formula.steps.captionMix) : undefined,
  };
  const job = await Clips.makeFormula(args);
  // Kept on the phone, so the clip can be changed by typing and made again exactly the same way
  keepClip(job.id, args);
  return job;
}
