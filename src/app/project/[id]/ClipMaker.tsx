"use client";

import { CopyStyle } from "./CopyStyle";
import { useRouter } from "next/navigation";
import { useMemo, useState, useSyncExternalStore } from "react";
import { IconCheck, IconPlay, IconWave, IconSliders } from "@/components/icons";
import type { Segment } from "@/lib/data";
import type { ShortScript } from "@/lib/mock";
import { isApp } from "@/lib/native";
import { WaitCard } from "@/components/WaitCard";
import { MOODS, type Mood } from "@/lib/explainerLook";
import { FONT_SETS } from "@/lib/styles";
import { LookPicker } from "@/components/LookPicker";
import { SceneTimeline, type ScenePlan } from "@/components/SceneTimeline";
import { Sheet, Switch } from "@/components/Sheet";
import { ApplySheet } from "@/components/formulas/ApplySheet";
import { BUILT_IN, type Formula } from "@/lib/formulas";
import { clipRange, phrasesFor, runFormula } from "@/lib/runFormula";
import { CaptionEditor } from "@/components/CaptionEditor";
import { webFile, pickWebFile, makeOnWeb, makeAiOnWeb } from "@/lib/web/clipFlow";
import { type CapDoc, hasDoc, loadDoc, renderDoc } from "@/lib/captionDoc";
import { LOOK_KEY } from "@/lib/make";

function savedLook(): { preset: string; type: string } {
  try {
    return JSON.parse(localStorage.getItem(LOOK_KEY) ?? "") as { preset: string; type: string };
  } catch {
    return { preset: "", type: "" };
  }
}

type Stage =
  | { kind: "idle" }
  | { kind: "choose" }
  | { kind: "length" }
  | { kind: "need-video"; seconds: number }
  | { kind: "working"; label: string; percent: number }
  | { kind: "queued"; ai: boolean; note?: string }
  | { kind: "done"; ai: boolean; url: string; name: string; note?: string }
  | { kind: "error"; message: string };

type Voice = "male" | "female" | "xmale" | "xfemale" | "mine";
const VOICE_KEY = "rupantar.voice.v2";
const VOICES: { id: Voice; label: string; hint: string; tag?: string; wave: number[] }[] = [
  { id: "female", label: "Standard female", hint: "Clear, natural Indian-language narration", wave: [50, 60, 55, 65, 50, 60] },
  { id: "male", label: "Standard male", hint: "Clear, natural Indian-language narration", wave: [55, 65, 50, 60, 55, 62] },
  { id: "mine", label: "My voice", hint: "Your recorded voice sample reads the script", wave: [40, 75, 55, 95, 60, 80, 35] },
  { id: "xfemale", label: "Expressive female", hint: "More emotion and pitch", tag: "New", wave: [30, 90, 50, 100, 40, 70] },
  { id: "xmale", label: "Expressive male", hint: "More emotion and pitch", tag: "New", wave: [45, 100, 35, 85, 60, 90] },
];


const noop = () => () => {};

/** Make clip (cut from the creator's video) or AI video (AI voice over the clip), made on the phone */
export function ClipMaker({ projectId, projectTitle, index, short, segments, durationMin, language, aiOnly = false }: {
  /** Written from a prompt: there is no video to cut clips from */
  aiOnly?: boolean;
  projectId: string;
  projectTitle: string;
  index: number;
  short: ShortScript;
  segments?: Segment[];
  language?: string;
  durationMin: number;
}) {
  const router = useRouter();
  const [stage, setStage] = useState<Stage>(() => {
    if (typeof window === "undefined") return { kind: "idle" };
    const q = new URLSearchParams(window.location.search);
    return q.has("clip") && Number(q.get("clip")) === index ? { kind: "length" } : { kind: "idle" };
  });
  // Framing and caption look for Make clip, remembered on this phone
  const [framing, setFramingState] = useState<"track" | "smart" | "fit">(() => {
    if (typeof window === "undefined") return "track";
    const v = localStorage.getItem("rupantar.framing");
    return v === "fit" || v === "smart" ? v : "track";
  });
  const setFraming = (v: "track" | "smart" | "fit") => {
    setFramingState(v);
    try {
      localStorage.setItem("rupantar.framing", v);
    } catch {}
  };
  const [capLook, setCapLookState] = useState<{ preset: string; type: string; place: "smart" | "bottom"; ifCaptioned: "skip" | "top"; mix: boolean; scenes: boolean }>(() => {
    try {
      return { preset: "", type: "", place: "smart", ifCaptioned: "skip", mix: false, scenes: true, ...JSON.parse(localStorage.getItem("rupantar.captionLook") ?? "{}") };
    } catch {
      return { preset: "", type: "", place: "smart", ifCaptioned: "skip", mix: false, scenes: true };
    }
  });
  // Scene builder: graphics planned for one clip length, reviewed in the timeline before making (optional)
  const [scenes, setScenes] = useState<{ sec: number; plan: ScenePlan } | null>(null);
  const [sceneView, setSceneView] = useState(false);
  const [sceneBusy, setSceneBusy] = useState(false);
  const [sceneError, setSceneError] = useState("");
  const setCapLook = (v: typeof capLook) => {
    setCapLookState(v);
    try {
      localStorage.setItem("rupantar.captionLook", JSON.stringify(v));
    } catch {}
  };
  const [voice, setVoiceState] = useState<Voice>(() => {
    if (typeof window === "undefined") return "female";
    const v = localStorage.getItem(VOICE_KEY) as Voice | null;
    return v && VOICES.some((x) => x.id === v) ? v : "female";
  });
  const setVoice = (v: Voice) => {
    setVoiceState(v);
    try {
      localStorage.setItem(VOICE_KEY, v);
    } catch {}
  };
  const [clipPick, setClipSec] = useState<number | null>(null);
  const [formulaOpen, setFormulaOpen] = useState(false);
  const [editor, setEditor] = useState<{ uri: string; startMs: number; endMs: number; phrases: { text: string; startMs: number; endMs: number }[] } | null>(null);
  const [edited, setEdited] = useState(() => typeof window !== "undefined" && hasDoc(projectId, index));
  // What's left before making one: shown on the Make AI video screen
  const [allow, setAllow] = useState<{ aiLeft: number; aiLimit: number; expressive: boolean } | null>(null);
  function openAi() {
    setAllow(null);
    setStage({ kind: "choose" });
    fetch(`/api/projects/${projectId}/voice/`)
      .then((r) => (r.ok ? r.json() : null))
      .then((a) => a && setAllow(a))
      .catch(() => {});
  }
  const presenter = false;
  // AI video style: an explainer (a 3D picture for every few words) or motion graphics
  const [aiStyle, setAiStyleState] = useState<AiStyle>(() => {
    try {
      const v = JSON.parse(localStorage.getItem("rupantar.aiStyle") ?? "");
      if (v && (v.look === "explainer" || v.look === "motion"))
        return { look: v.look, mood: typeof v.mood === "string" ? v.mood : "", feel: Array.isArray(v.feel) ? v.feel.filter((f: unknown) => typeof f === "string") : [], note: typeof v.note === "string" ? v.note : "", music: v.music !== false, sfx: v.sfx !== false };
    } catch {}
    return { look: "explainer", mood: "", feel: [], note: "", music: true, sfx: true };
  });
  // What the creator wants this video to feel like, in words the director reads
  const brief = [aiStyle.feel.length ? `Feel: ${aiStyle.feel.join(", ")}.` : "", aiStyle.note.trim()].filter(Boolean).join(" ");
  const setAiStyle = (v: AiStyle) => {
    setAiStyleState(v);
    try {
      localStorage.setItem("rupantar.aiStyle", JSON.stringify(v));
    } catch {}
  };
  const [look, setLookState] = useState<{ preset: string; type: string }>(() => (typeof window === "undefined" ? { preset: "", type: "" } : savedLook()));
  const setLook = (l: { preset: string; type: string }) => {
    setLookState(l);
    try {
      localStorage.setItem(LOOK_KEY, JSON.stringify(l));
    } catch {
      /* remembered for this session only */
    }
  };
  // false while rendering on the server, true on the phone app once it loads
  const app = useSyncExternalStore(noop, isApp, () => false);
  // On the website the captions are timed in the browser (stable per editor opening)
  const webTimer = useMemo(() => {
    if (app || !editor) return undefined;
    const { startMs, endMs, phrases } = editor;
    return async () => {
      const f = webFile(projectId);
      const { timeCaptions } = await import("@/lib/web/media");
      return { caps: f ? await timeCaptions({ file: f, projectId, startMs, endMs, phrases }) : [], existing: -1 };
    };
  }, [app, editor, projectId]);

  if (!segments || !short.fromLine || !short.toLine) return null;

  const first = segments[short.fromLine - 1];
  const last = segments[short.toLine - 1];
  if (!first || !last) return null;

  /* The original video, if this phone already has access to it */
  async function knownVideo(): Promise<string | null> {
    if (!app) {
      const f = webFile(projectId);
      return f ? URL.createObjectURL(f) : null;
    }
    const { Clips, savedVideo, forgetVideo } = await import("@/lib/native/clips");
    const saved = savedVideo(projectId);
    if (!saved) return null;
    const { ok } = await Clips.check({ uri: saved });
    if (ok) return saved;
    forgetVideo(projectId);
    return null;
  }

  async function chooseVideo(): Promise<string | null> {
    if (!app) {
      const r = await pickWebFile(projectId, durationMin);
      if (r.error) setStage({ kind: "error", message: r.error });
      return r.file ? URL.createObjectURL(r.file) : null;
    }
    const { Clips, rememberVideo } = await import("@/lib/native/clips");
    try {
      const picked = await Clips.pickVideo();
      const minutes = picked.durationMs / 60000;
      if (durationMin && Math.abs(minutes - durationMin) > Math.max(1, durationMin * 0.1)) {
        setStage({ kind: "error", message: `That video is ${Math.round(minutes)} min; this project's is ${durationMin} min. Pick the same video you uploaded.` });
        return null;
      }
      rememberVideo(projectId, picked.uri);
      return picked.uri;
    } catch (e) {
      if ((e as { code?: string }).code === "CANCELLED") setStage({ kind: "idle" });
      else setStage({ kind: "error", message: (e as Error).message || "That file can't be used." });
      return null;
    }
  }

  const sectionSec = Math.max(5, Math.round((last.end || last.start + 10) - first.start));
  const lengths = [15, 30, 45, 60].filter((n) => n < sectionSec - 2);
  const clipSec = clipPick ?? sectionSec;

  /* Make clip: the chosen length of the creator's own video, from where this Short starts */
  /* Opens the caption editor for this Short, at the chosen length */
  async function openEditor() {
    const uri0 = (await knownVideo()) ?? (await chooseVideo());
    if (!uri0) return;
    const range = clipRange(short, segments, clipSec >= sectionSec ? 0 : clipSec);
    if (!range) return;
    setEditor({ uri: uri0, startMs: Math.round(range.startSec * 1000), endMs: Math.round(range.endSec * 1000), phrases: phrasesFor(segments, range) });
  }

  /** Plans the scene graphics for this clip and opens the timeline */
  async function reviewScenes() {
    const range = clipRange(short, segments, clipSec >= sectionSec ? 0 : clipSec);
    if (!range) return;
    setSceneBusy(true);
    setSceneError("");
    try {
      const res = await fetch(`/api/projects/${projectId}/scenes/`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ index, phrases: phrasesFor(segments, range), clipMs: Math.round((range.endSec - range.startSec) * 1000) }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error ?? "Couldn't plan the scenes. Try again.");
      setScenes({ sec: clipSec, plan: body as ScenePlan });
      setSceneView(true);
    } catch (e) {
      setSceneError((e as Error).message);
    } finally {
      setSceneBusy(false);
    }
  }

  async function makeClip(seconds: number, pick = false, doc?: CapDoc) {
    const uri0 = pick ? await chooseVideo() : await knownVideo();
    if (!uri0) {
      if (!pick) setStage({ kind: "need-video", seconds });
      return;
    }
    if (!app) {
      // The website: made right here in the browser
      const range = clipRange(short, segments, seconds >= sectionSec ? 0 : seconds);
      if (!range) return;
      if (!webFile(projectId)) {
        const r = await pickWebFile(projectId, durationMin);
        if (!r.file) {
          if (r.error) setStage({ kind: "error", message: r.error });
          return;
        }
      }
      setStage({ kind: "working", label: "Getting ready", percent: 0 });
      try {
        const r = await makeOnWeb({
          projectId, projectTitle, index, short, language: language ?? "en",
          startMs: Math.round(range.startSec * 1000), endMs: Math.round(range.endSec * 1000), phrases: phrasesFor(segments, range),
          doc, framing, place: capLook.place, mix: capLook.mix, font: capLook.type, palette: capLook.preset,
          onProgress: (p, label) => setStage({ kind: "working", label: label ?? "Making the clip", percent: Math.round(p * 100) }),
        });
        setStage({ kind: "done", ai: false, url: r.url, name: r.name });
      } catch (e) {
        setStage({ kind: "error", message: (e as Error).message || "The clip couldn't be made in this browser." });
      }
      return;
    }
    // Newer app builds: styled captions in the chosen fonts, placed around the face
    try {
      const base = BUILT_IN[0] as Extract<Formula, { kind: "clip" }>;
      await runFormula(
        {
          ...base,
          steps: {
            ...base.steps,
            framing,
            trimPauses: false,
            punchIn: false,
            progressBar: false,
            evenVolume: false,
            pictures: false,
            dub: false,
            captionStyle: "styled",
            captionFont: doc?.font ?? capLook.type,
            captionPalette: doc?.palette ?? capLook.preset,
            captionPlace: capLook.place,
            ifCaptioned: capLook.ifCaptioned,
            captionMix: capLook.mix,
            scenes: capLook.scenes,
            length: seconds >= sectionSec ? 0 : (seconds as 15 | 30 | 45 | 60),
          },
        },
        { id: projectId, title: projectTitle, durationMin, segments, language },
        { index, short },
        uri0,
        doc ? renderDoc(doc, language ?? "en") : undefined,
        // Scenes reviewed for this length go as they are; otherwise the phone plans them
        capLook.scenes && scenes?.sec === seconds ? scenes.plan : undefined,
      );
      setStage({ kind: "queued", ai: false });
      return;
    } catch (e) {
      if ((e as { code?: string }).code !== "UNIMPLEMENTED") {
        setStage({ kind: "error", message: (e as Error).message || "The clip couldn't be started." });
        return;
      }
    }
    const legacyFraming = framing === "fit" ? "fit" : "smart";
    const { Clips, captionsFor } = await import("@/lib/native/clips");
    const uri = uri0;
    const startSec = first.start;
    const endSec = startSec + seconds;
    // Transcript lines inside the clip, trimmed to its end
    const lines = segments!
      .filter((x) => x.end > startSec && x.start < endSec)
      .map((x) => ({ ...x, end: Math.min(x.end, endSec) }));
    try {
      await Clips.make({
        uri,
        startMs: Math.round(startSec * 1000),
        endMs: Math.round(endSec * 1000),
        title: short.hook,
        projectId,
        projectTitle,
        shortIndex: index,
        framing: legacyFraming,
        captions: captionsFor(lines, startSec).filter((c) => c.startMs < seconds * 1000),
      });
      setStage({ kind: "queued", ai: false });
    } catch (e) {
      setStage({ kind: "error", message: (e as Error).message || "The clip couldn't be started." });
    }
  }

  /* AI video: made only from this Short's script and an AI voice. No video file needed. */
  async function makeAi(voice: Voice) {
    if (!app) {
      setStage({ kind: "working", label: "Starting", percent: 0 });
      try {
        const r = await makeAiOnWeb({
          projectId, projectTitle, index, short, voice, look: aiStyle.look, mood: aiStyle.mood, brief, music: aiStyle.music, sfx: aiStyle.sfx, preset: look.preset, type: look.type,
          onProgress: (p, label) => setStage({ kind: "working", label, percent: Math.round(p * 100) }),
        });
        setStage({ kind: "done", ai: true, url: r.url, name: r.name, note: r.note });
      } catch (e) {
        const err = e as Error & { needsVoice?: boolean };
        if (err.needsVoice) router.push(`/voice/?next=${encodeURIComponent(window.location.pathname)}`);
        else setStage({ kind: "error", message: err.message || "The AI video couldn't be made. Try again." });
      }
      return;
    }
    const { Clips, startAi } = await import("@/lib/native/clips");
    // Newer app builds do every step on the phone's side, so locking the screen doesn't stop it
    try {
      const job = await startAi({
        baseUrl: window.location.origin,
        body: { index, voice, preset: look.preset || null, type: look.type || null, presenter: false, look: aiStyle.look, mood: aiStyle.mood || null, brief: brief || null, music: aiStyle.music, sfx: aiStyle.sfx },
        title: short.hook,
        projectId,
        projectTitle,
        shortIndex: index,
      });
      setStage({ kind: "queued", ai: true, note: "It keeps going if you lock the phone or switch apps. We'll notify you when it's ready." });
      // Straight to Videos with this one open, so you can see it being made
      router.push(`/videos/?open=${encodeURIComponent(job.id)}`);
      return;
    } catch (e) {
      if ((e as { code?: string }).code !== "UNIMPLEMENTED") {
        setStage({ kind: "error", message: (e as Error).message || "The AI video couldn't be started." });
        return;
      }
    }
    setStage({ kind: "working", label: "Directing scenes and recording the voice", percent: 0 });
    const res = await fetch(`/api/projects/${projectId}/voice/`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ index, voice, preset: look.preset || null, type: look.type || null, presenter }),
      signal: AbortSignal.timeout(190_000),
    }).catch(() => null);
    if (!res) {
      setStage({ kind: "error", message: "That took too long. Try again." });
      return;
    }
    const body = await res.json().catch(() => ({}));
    if (body.needsVoice) {
      router.push(`/voice/?next=${encodeURIComponent(window.location.pathname)}`);
      return;
    }
    if (!res.ok) {
      setStage({ kind: "error", message: body.error ?? "The AI voice didn't work. Try again." });
      return;
    }
    // Topic illustrations, drawn in parallel; a line keeps its normal layout if its picture fails
    if (Array.isArray(body.illustrations) && body.illustrations.length) {
      setStage({ kind: "working", label: "Drawing illustrations for this video", percent: 0 });
      await Promise.all(
        (body.illustrations as { index: number; visual: string }[]).map(async ({ index: li, visual }) => {
          const line = body.lines?.[li];
          if (!line?.scene) return;
          try {
            const r = await fetch(`/api/projects/${projectId}/illustration/`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ visual, topic: body.topic, palette: body.style?.palette?.name, style: body.style?.variants?.illusStyle ?? 0 }),
              signal: AbortSignal.timeout(60_000),
            });
            if (!r.ok) throw new Error(String(r.status));
            const blob = await r.blob();
            line.scene.image = await new Promise<string>((resolve, reject) => {
              const fr = new FileReader();
              fr.onload = () => resolve(String(fr.result).split(",")[1] ?? "");
              fr.onerror = reject;
              fr.readAsDataURL(blob);
            });
          } catch {
            line.scene.template = line.scene.alt || "statement";
          }
        }),
      );
    }
    // The AI presenter renders on HeyGen; wait for it, then the phone puts it under the motion graphics
    let presenterUrl: string | undefined;
    let note = typeof body.voiceNote === "string" ? body.voiceNote : "";
    if (body.presenter?.error) note = `${body.presenter.error} The video was made without it.`;
    if (body.presenter?.id) {
      const started = Date.now();
      while (Date.now() - started < 9 * 60_000) {
        const mins = Math.floor((Date.now() - started) / 60_000);
        setStage({ kind: "working", label: `Recording your AI presenter (usually 1–4 minutes${mins ? `, ${mins} min so far` : ""})`, percent: Math.min(95, ((Date.now() - started) / 240_000) * 100) });
        await new Promise((r) => setTimeout(r, 6000));
        const r = await fetch(`/api/presenter/${body.presenter.id}/`, { cache: "no-store" }).catch(() => null);
        const st = r?.ok ? await r.json().catch(() => null) : null;
        if (st?.status === "ready") {
          presenterUrl = st.url;
          break;
        }
        if (st?.status === "failed") {
          note = "The presenter didn't render, so the video was made without it.";
          break;
        }
      }
      if (!presenterUrl && !note) note = "The presenter took too long, so the video was made without it.";
    }
    try {
      await Clips.makeAi({
        presenterUrl,
        audioBase64: body.audio,
        format: body.format,
        durationMs: body.durationMs,
        hook: body.hook,
        theme: body.theme,
        style: presenterUrl ? { ...body.style, presenter: true } : body.style,
        lines: body.lines,
        title: short.hook,
        projectId,
        projectTitle,
        shortIndex: index,
      });
      setStage({ kind: "queued", ai: true, note });
    } catch (e) {
      setStage({ kind: "error", message: (e as Error).message || "The AI video couldn't be started." });
    }
  }

  return (
    <div className="mt-3 rounded-[18px] bg-raised p-3">
      {stage.kind === "idle" && (
        <div className="flex gap-2">
          {!aiOnly && (
            <button type="button" className="btn btn-teal btn-sm flex-1" onClick={() => setStage({ kind: "length" })}>
              <IconPlay size={16} /> Make clip
            </button>
          )}
          <button type="button" className={`btn btn-sm flex-1 ${aiOnly ? "btn-teal" : "btn-ghost"}`} onClick={openAi}>
            <IconWave size={16} /> AI video
          </button>
          {app && (
            <button type="button" className="btn btn-ghost btn-sm shrink-0 px-3" onClick={() => setFormulaOpen(true)} aria-label="Make with a formula">
              <IconSliders size={16} />
            </button>
          )}
        </div>
      )}
      {editor && (
        <CaptionEditor
          projectId={projectId}
          index={index}
          uri={editor.uri}
          startMs={editor.startMs}
          endMs={editor.endMs}
          phrases={editor.phrases}
          framing={framing}
          initialFont={capLook.type}
          initialPalette={capLook.preset}
          timer={webTimer}
          timeline={!app}
          makeLabel={app ? undefined : "Make clip"}
          onClose={() => {
            setEditor(null);
            setEdited(hasDoc(projectId, index));
          }}
          onMake={(doc) => {
            setEditor(null);
            setEdited(true);
            makeClip(Math.round((doc.endMs - doc.startMs) / 1000), false, doc);
          }}
        />
      )}
      {formulaOpen && (
        <ApplySheet
          project={{ id: projectId, title: projectTitle, durationMin, segments, language }}
          shorts={[{ index, short }]}
          only
          onClose={() => setFormulaOpen(false)}
        />
      )}

      {stage.kind === "choose" && (
        <Sheet
          title="Make AI video"
          sub={short.hook}
          onClose={() => setStage({ kind: "idle" })}
          footer={
            <>
              <div className="flex items-baseline justify-between gap-3 px-1.5 pb-2.5 text-[12px]">
                <span className="truncate text-ink-soft">
                  {VOICES.find((v) => v.id === voice)?.label} · {aiStyle.look === "explainer" ? `Explainer${aiStyle.mood ? `, ${MOODS.find((m) => m.name === aiStyle.mood)?.label}` : ""}` : look.type ? FONT_SETS[look.type].label : "fonts matched"}
                </span>
                {allow && (
                  <span className={`shrink-0 font-mono ${allow.aiLeft === 0 ? "text-danger" : allow.aiLeft <= 5 ? "text-amber" : "text-ink-faint"}`}>
                    {allow.aiLeft} of {allow.aiLimit} left
                  </span>
                )}
              </div>
              {allow?.aiLeft === 0 ? (
                <p className="rounded-[16px] bg-raised px-4 py-3 text-[13px] leading-snug text-ink-soft" role="status">
                  You&rsquo;ve made all {allow.aiLimit} AI videos for this week&rsquo;s Shorts. Write a new week from your next video to make more.
                </p>
              ) : (
                <button type="button" className="btn btn-teal w-full" onClick={() => makeAi(voice)}>
                  <IconWave size={18} /> Make AI video
                </button>
              )}
            </>
          }
        >
          <CopyStyle
            onCopy={(c) => {
              setLook({ preset: c.palette, type: c.type });
              setAiStyle({ look: c.look, mood: c.mood, feel: c.feel, note: c.note, music: c.music, sfx: c.sfx });
              setCapLook({ ...capLook, preset: c.palette, type: c.type, place: c.captionPlace });
            }}
          />
          <h3 className="text-[19px] font-semibold tracking-[-0.025em]">Style</h3>
          <div className="mb-9 mt-3 grid grid-cols-2 gap-2.5" role="radiogroup" aria-label="Style">
            {(
              [
                ["explainer", "Explainer", "A 3D picture for every few words, with labels"],
                ["motion", "Motion graphics", "Animated type, charts and diagrams"],
              ] as const
            ).map(([id, label, hint]) => {
              const on = aiStyle.look === id;
              return (
                <button key={id} type="button" role="radio" aria-checked={on} onClick={() => setAiStyle({ ...aiStyle, look: id })}
                  className={`overflow-hidden rounded-[18px] border text-left transition-colors ${on ? "border-teal bg-teal-tint" : "border-edge bg-surface"}`}>
                  <StylePreview kind={id} mood={MOODS.find((m) => m.name === aiStyle.mood) ?? MOODS[0]} />
                  <span className="block px-3 pb-3 pt-2.5">
                    <span className="block text-[14px] font-semibold">{label}</span>
                    <span className="mt-0.5 block text-[12px] leading-snug text-ink-faint">{hint}</span>
                  </span>
                </button>
              );
            })}
          </div>
          {aiStyle.look === "explainer" && (
            <div className="-mt-5 mb-9">
              <p className="mb-2 text-[13px] text-ink-soft">Light</p>
              <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Light">
                {[{ name: "", label: "Surprise me", accent: "" }, ...MOODS].map((m) => (
                  <button key={m.name} type="button" role="radio" aria-checked={aiStyle.mood === m.name} onClick={() => setAiStyle({ ...aiStyle, mood: m.name })}
                    className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12.5px] ${aiStyle.mood === m.name ? "border-teal bg-teal-tint text-ink" : "border-edge bg-surface text-ink-soft"}`}>
                    {m.accent && <span className="h-2.5 w-2.5 rounded-full" style={{ background: m.accent }} aria-hidden="true" />}
                    {m.label}
                  </button>
                ))}
              </div>
              <p className="mt-2.5 text-[12px] text-ink-faint">{app ? "Pictures take a minute or two to draw; it keeps going with the phone locked." : "Pictures take a minute or two to draw. Keep this tab open."}</p>
            </div>
          )}

          {aiStyle.look === "motion" && (
            <div className="-mt-5 mb-9">
              <p className="mb-2 text-[13px] text-ink-soft">How should it feel? The scenes are chosen to match.</p>
              <div className="flex flex-wrap gap-2" role="group" aria-label="Feel">
                {FEELS.map((f) => {
                  const on = aiStyle.feel.includes(f);
                  return (
                    <button key={f} type="button" aria-pressed={on}
                      onClick={() => setAiStyle({ ...aiStyle, feel: on ? aiStyle.feel.filter((x) => x !== f) : [...aiStyle.feel, f].slice(-3) })}
                      className={`rounded-full border px-3 py-1.5 text-[12.5px] ${on ? "border-teal bg-teal-tint text-ink" : "border-edge bg-surface text-ink-soft"}`}>
                      {f}
                    </button>
                  );
                })}
              </div>
              <label className="mt-3 block">
                <span className="sr-only">Anything else about how it should look</span>
                <input
                  value={aiStyle.note}
                  maxLength={200}
                  onChange={(e) => setAiStyle({ ...aiStyle, note: e.target.value })}
                  placeholder="Anything else? e.g. like a product launch, show the numbers as charts"
                  className="w-full rounded-[14px] border border-edge bg-surface px-3.5 py-2.5 text-[13.5px] placeholder:text-ink-faint focus:border-teal focus:outline-none"
                />
              </label>
            </div>
          )}

          <label className="-mt-4 mb-2 flex cursor-pointer items-center justify-between gap-3 rounded-[16px] border border-edge bg-surface px-3.5 py-3">
            <span>
              <span className="block text-[14px] font-semibold">Background music</span>
              <span className="mt-0.5 block text-[12px] text-ink-faint">Soft music under the voice, matched to the video&apos;s feel</span>
            </span>
            <input type="checkbox" role="switch" checked={aiStyle.music} onChange={(e) => setAiStyle({ ...aiStyle, music: e.target.checked })} className="h-5 w-5 accent-teal" />
          </label>
          <label className="mb-9 flex cursor-pointer items-center justify-between gap-3 rounded-[16px] border border-edge bg-surface px-3.5 py-3">
            <span>
              <span className="block text-[14px] font-semibold">Sound effects</span>
              <span className="mt-0.5 block text-[12px] text-ink-faint">Soft whooshes and pops as scenes change</span>
            </span>
            <input type="checkbox" role="switch" checked={aiStyle.sfx} onChange={(e) => setAiStyle({ ...aiStyle, sfx: e.target.checked })} className="h-5 w-5 accent-teal" />
          </label>

          <h3 className="text-[19px] font-semibold tracking-[-0.025em]">Voice</h3>
          <p className="mb-3 mt-1 text-[13px] text-ink-soft">Reads this script out, scene by scene.</p>
          <div className="grid grid-cols-2 gap-2.5" role="radiogroup" aria-label="Voice">
            {VOICES.map((v) => {
              const on = voice === v.id;
              return (
                <button
                  key={v.id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => setVoice(v.id)}
                  className={`relative flex flex-col gap-3 rounded-[18px] border p-3.5 text-left transition-colors ${v.id === "mine" ? "col-span-2 flex-row items-center" : ""} ${
                    on ? "border-teal bg-teal-tint" : "border-edge bg-surface"
                  }`}
                >
                  <span className={`flex h-9 items-end gap-[3px] ${v.id === "mine" ? "w-12 justify-center" : ""}`} aria-hidden="true">
                    {v.wave.map((h, i) => (
                      <span key={i} className={`w-[4px] rounded-full ${on ? "bg-teal" : "bg-ink-faint"}`} style={{ height: `${h}%` }} />
                    ))}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5 text-[14px] font-semibold">
                      {v.label}
                      {v.tag && (allow?.expressive === false && v.tag === "New" ? (
                        <span className="rounded-full bg-amber/15 px-1.5 py-0.5 text-[10px] font-medium text-amber">Back tomorrow</span>
                      ) : (
                        <span className="rounded-full bg-plum-tint px-1.5 py-0.5 text-[10px] font-medium text-plum">{v.tag}</span>
                      ))}
                    </span>
                    <span className="mt-0.5 block text-[12px] leading-snug text-ink-faint">
                      {allow?.expressive === false && v.tag === "New" ? "Today's limit is used; the standard voice reads it instead" : v.hint}
                    </span>
                  </span>
                  {on && <span className="absolute right-3 top-3 h-2 w-2 rounded-full bg-teal" aria-hidden="true" />}
                </button>
              );
            })}
          </div>

          {aiStyle.look === "motion" && (
            <>
              <h3 className="mt-9 text-[19px] font-semibold tracking-[-0.025em]">Look</h3>
              <p className="mb-4 mt-1 text-[13px] text-ink-soft">Fonts and colours for every scene.</p>
              <LookPicker look={look} onChange={setLook} />
            </>
          )}
        </Sheet>
      )}

      {stage.kind === "length" && (
        <Sheet
          title="Make clip"
          sub={`Cut from your video at ${first.at}, with captions`}
          onClose={() => setStage({ kind: "idle" })}
          footer={
            <div className="flex gap-2">
              <button type="button" className="btn btn-ghost shrink-0 px-4" onClick={openEditor}>
                {edited ? "Edit captions" : "Edit captions first"}
              </button>
              <button
                type="button"
                className="btn btn-teal flex-1"
                onClick={() => {
                  // Captions edited for this length are used as they are
                  const range = clipRange(short, segments, clipSec >= sectionSec ? 0 : clipSec);
                  const doc = range ? loadDoc(projectId, index, Math.round(range.startSec * 1000), Math.round(range.endSec * 1000), { font: capLook.type, palette: capLook.preset }) : null;
                  makeClip(clipSec, false, doc ?? undefined);
                }}
              >
                <IconPlay size={18} /> Make {clipSec}s clip
              </button>
            </div>
          }
        >
          <h3 className="text-[19px] font-semibold tracking-[-0.025em]">Framing</h3>
          <div className="mt-3 grid grid-cols-3 gap-2" role="radiogroup" aria-label="Framing">
            {(
              [
                ["track", "Track face", "Always vertical; glides with the face"],
                ["smart", "Follow speaker", "Crops, but keeps slides whole"],
                ["fit", "Full frame", "The whole video, fitted"],
              ] as const
            ).map(([v, label, hint]) => {
              const on = framing === v;
              return (
                <button
                  key={v}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => setFraming(v)}
                  className={`flex flex-col gap-2.5 rounded-[18px] border p-3 text-left ${on ? "border-teal bg-teal-tint" : "border-edge bg-surface"}`}
                >
                  <span className="relative flex h-[72px] w-[41px] items-center justify-center overflow-hidden rounded-[8px] border border-edge-strong bg-bg" aria-hidden="true">
                    {v === "fit" ? (
                      <span className={`h-[23px] w-full ${on ? "bg-teal/50" : "bg-raised"}`} />
                    ) : (
                      <span className={`h-full w-full ${on ? "bg-teal/30" : "bg-raised"}`}>
                        <span className={`absolute left-1/2 top-[30%] h-3.5 w-3.5 -translate-x-1/2 rounded-full ${on ? "bg-teal" : "bg-ink-faint"}`} />
                        <span className={`absolute -bottom-2 left-1/2 h-7 w-8 -translate-x-1/2 rounded-t-full ${on ? "bg-teal" : "bg-ink-faint"}`} />
                        {v === "track" && <span className={`absolute inset-x-1 top-[22%] h-[30%] rounded-[4px] border ${on ? "border-teal" : "border-ink-faint"}`} />}
                      </span>
                    )}
                  </span>
                  <span>
                    <span className="block text-[13px] font-semibold leading-tight">{label}</span>
                    <span className="mt-0.5 block text-[11px] leading-snug text-ink-faint">{hint}</span>
                  </span>
                </button>
              );
            })}
          </div>

          <h3 className="mt-9 text-[19px] font-semibold tracking-[-0.025em]">Captions</h3>
          <p className="mb-3 mt-1 text-[13px] text-ink-soft">Your font pairing: the key word in a second font and colour, the word being said lighting up.</p>
          <div className="mb-4 flex flex-wrap gap-1.5" role="radiogroup" aria-label="Caption placement">
            {(
              [
                ["smart", "Around the face"],
                ["bottom", "Always bottom"],
              ] as const
            ).map(([v, l]) => (
              <button key={v} type="button" role="radio" aria-checked={capLook.place === v} onClick={() => setCapLook({ ...capLook, place: v })}
                className={`h-9 rounded-full border px-3.5 text-[12.5px] font-medium ${capLook.place === v ? "border-teal bg-teal text-on-accent" : "border-edge bg-surface text-ink-soft"}`}>
                {l}
              </button>
            ))}
          </div>
          {app && (
            <div className="mb-5 rounded-[18px] border border-edge bg-surface p-3.5">
              <div className="flex items-center gap-3">
                <span className="min-w-0 flex-1">
                  <span className="block text-[14px] font-semibold">Scene graphics</span>
                  <span className="block text-[12px] text-ink-faint">Motion graphics cut in on what you say (numbers, lists, A to B), and app logos when you name them</span>
                </span>
                <Switch on={capLook.scenes} onChange={(v) => setCapLook({ ...capLook, scenes: v })} label="Scene graphics" />
              </div>
              {capLook.scenes && (
                <button type="button" className="mt-3 h-9 rounded-full border border-edge px-3.5 text-[12.5px] font-medium" disabled={sceneBusy} onClick={() => (scenes?.sec === clipSec ? setSceneView(true) : reviewScenes())}>
                  {sceneBusy ? "Placing scenes… (up to a minute)" : scenes?.sec === clipSec ? `Review scenes (${scenes.plan.lines.length + (scenes.plan.person?.length ?? 0)})` : "Review scenes first (optional)"}
                </button>
              )}
              {sceneError && <p className="mt-2 text-[12px] text-danger">{sceneError}</p>}
            </div>
          )}
          <div className="mb-5 flex items-center gap-3">
            <span className="min-w-0 flex-1">
              <span className="block text-[14px] font-medium">Mix fonts within the video</span>
              <span className="block text-[12px] text-ink-faint">Pairings take turns by sentence, same colours</span>
            </span>
            <Switch on={capLook.mix} onChange={(v) => setCapLook({ ...capLook, mix: v })} label="Mix fonts within the video" />
          </div>
          {app && <>
          <p className="label mb-2 mt-1">IF THE VIDEO ALREADY HAS CAPTIONS</p>
          <div className="mb-5 flex flex-wrap gap-1.5" role="radiogroup" aria-label="If the video already has captions">
            {(
              [
                ["skip", "Skip mine"],
                ["top", "Put mine at the top"],
              ] as const
            ).map(([v, l]) => (
              <button key={v} type="button" role="radio" aria-checked={capLook.ifCaptioned === v} onClick={() => setCapLook({ ...capLook, ifCaptioned: v })}
                className={`h-9 rounded-full border px-3.5 text-[12.5px] font-medium ${capLook.ifCaptioned === v ? "border-teal bg-teal text-on-accent" : "border-edge bg-surface text-ink-soft"}`}>
                {l}
              </button>
            ))}
          </div>
          </>}
          <LookPicker captions look={{ preset: capLook.preset, type: capLook.type }} onChange={(l) => setCapLook({ ...capLook, preset: l.preset, type: l.type })} />

          <h3 className="mt-9 text-[19px] font-semibold tracking-[-0.025em]">Length</h3>
          <div className="mt-3 flex flex-wrap gap-2" role="radiogroup" aria-label="Length">
            {[...lengths, sectionSec].map((n) => (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={clipSec === n}
                onClick={() => setClipSec(n)}
                className={`h-11 rounded-full border px-4 font-mono text-[13px] transition-colors ${clipSec === n ? "border-teal bg-teal text-on-accent" : "border-edge bg-surface text-ink-soft"}`}
              >
                {n === sectionSec ? `Whole part · ${n}s` : `${n}s`}
              </button>
            ))}
          </div>
        </Sheet>
      )}

      {sceneView && scenes && (
        <SceneTimeline
          plan={scenes.plan}
          onChange={(plan) => setScenes({ ...scenes, plan })}
          onClose={() => setSceneView(false)}
          makeLabel={`Make ${scenes.sec}s clip with these scenes`}
          onMake={() => {
            setSceneView(false);
            const range = clipRange(short, segments, scenes.sec >= sectionSec ? 0 : scenes.sec);
            const doc = range ? loadDoc(projectId, index, Math.round(range.startSec * 1000), Math.round(range.endSec * 1000), { font: capLook.type, palette: capLook.preset }) : null;
            makeClip(scenes.sec, false, doc ?? undefined);
          }}
        />
      )}

      {stage.kind === "need-video" && (
        <div>
          <p className="text-[13px] font-semibold">Choose the original video</p>
          <p className="mt-0.5 text-[12px] text-ink-soft">
            {app ? "Clips are cut from your video file on this phone. Pick the same video you uploaded; Rupantar remembers it for the rest of this project." : "Clips are made from your video file on this computer, without uploading it again. Pick the same video you uploaded."}
          </p>
          <div className="mt-3 flex gap-2">
            <button type="button" className="btn btn-teal btn-sm flex-1" onClick={() => makeClip(stage.seconds, true)}>Choose video</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setStage({ kind: "idle" })}>Cancel</button>
          </div>
        </div>
      )}

      {stage.kind === "working" && <WaitCard label={stage.label} percent={stage.percent} />}

      {stage.kind === "done" && (
        <div>
          <video src={stage.url} controls playsInline className="mx-auto aspect-[9/16] max-h-[60vh] rounded-[14px] bg-black" />
          <p className="mt-3 flex items-center gap-1.5 text-[13px] font-semibold text-teal-deep">
            <IconCheck size={16} /> {stage.ai ? "AI video" : "Clip"} saved to your downloads and your Videos
          </p>
          {stage.note ? <p className="mt-1 text-[12px] text-ink-soft">{stage.note}</p> : null}
          <div className="mt-2 flex flex-wrap gap-2">
            <a href={stage.url} download={stage.name} className="btn btn-ghost btn-sm">Download again</a>
            <button type="button" className="btn btn-teal btn-sm flex-1" onClick={() => router.push("/videos/")}><IconPlay size={16} /> Open Videos</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setStage({ kind: "idle" })}>Make another</button>
          </div>
        </div>
      )}

      {stage.kind === "queued" && (
        <div>
          <p className="flex items-center gap-1.5 text-[13px] font-semibold text-teal-deep">
            <IconCheck size={16} /> {stage.ai ? "AI video" : "Clip"} added to your Videos
          </p>
          <p className="mt-0.5 text-[12px] text-ink-soft">It&rsquo;s being made in the background. Track it, play it and share it from Videos.</p>
          {stage.note ? <p className="mt-1 text-[12px] font-semibold text-ink">{stage.note}</p> : null}
          <div className="mt-2 flex gap-2">
            <button type="button" className="btn btn-teal btn-sm flex-1" onClick={() => router.push("/videos/")}>
              <IconPlay size={16} /> Open Videos
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setStage({ kind: "idle" })}>Make another</button>
          </div>
        </div>
      )}

      {stage.kind === "error" && (
        <div>
          <p role="alert" className="text-[13px] font-semibold text-danger">{stage.message}</p>
          <div className="mt-2 flex gap-2">
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setStage({ kind: "idle" })}>Try again</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setStage({ kind: "need-video", seconds: sectionSec })}>Choose a different video</button>
          </div>
        </div>
      )}
    </div>
  );
}

/** Small pictures of the two AI video styles */
type AiStyle = { look: "explainer" | "motion"; mood: string; feel: string[]; note: string; music: boolean; sfx: boolean };
const FEELS = ["Calm", "Bold", "Playful", "Premium", "Techy", "Data-heavy", "Cinematic", "Energetic"];

function StylePreview({ kind, mood }: { kind: "explainer" | "motion"; mood: Mood }) {
  if (kind === "explainer") {
    return (
      <span className="relative block h-[92px] overflow-hidden" style={{ background: mood.bg }} aria-hidden="true">
        <span className="absolute inset-x-0 top-2.5 text-center text-[11px] font-semibold text-white">
          <span className="text-white/55">how it </span>
          <span className="relative px-0.5" style={{ outline: `1.5px solid ${mood.select}` }}>
            works
            <span className="absolute -left-[3px] -top-[3px] h-[5px] w-[5px] rounded-full border border-white" style={{ background: mood.select }} />
            <span className="absolute -bottom-[3px] -right-[3px] h-[5px] w-[5px] rounded-full border border-white" style={{ background: mood.select }} />
          </span>
        </span>
        <span className="absolute left-1/2 top-[44px] h-[30px] w-[84px] -translate-x-1/2 rounded-[50%] border" style={{ borderColor: mood.accent, opacity: 0.6 }} />
        <span className="absolute left-1/2 top-[38px] h-[30px] w-[30px] -translate-x-1/2 rounded-full" style={{ background: `radial-gradient(circle at 35% 30%, #f2f2f2, #9a9a9a)` }} />
        <span className="absolute left-[calc(50%+16px)] top-[46px] h-px w-[26px] -rotate-[28deg] bg-white/80" />
        <span className="absolute left-[calc(50%+40px)] top-[33px] text-[8px] font-medium text-white">battery</span>
      </span>
    );
  }
  return (
    <span className="relative block h-[92px] overflow-hidden bg-[#0b0d0c]" aria-hidden="true">
      <span className="absolute left-3 top-3 text-[15px] font-extrabold leading-none tracking-[-0.03em] text-white">
        3x <span className="font-serif italic text-[#9BE15D]">growth</span>
      </span>
      <span className="absolute bottom-3 left-3 right-3 flex h-[42px] items-end gap-1.5">
        {[30, 48, 40, 70, 100].map((h, i) => (
          <span key={i} className="flex-1 rounded-t-[3px]" style={{ height: `${h}%`, background: i === 4 ? "#9BE15D" : "#2BB673" }} />
        ))}
      </span>
    </span>
  );
}
