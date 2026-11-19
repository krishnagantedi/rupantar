"use client";

import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { IconCheck, IconPlay, IconWave } from "@/components/icons";
import type { Segment } from "@/lib/data";
import type { ShortScript } from "@/lib/mock";
import { isApp } from "@/lib/native";
import { PALETTES, TYPE_STYLES } from "@/lib/styles";

const LOOK_KEY = "rupantar.look";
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
  | { kind: "error"; message: string };

type Voice = "male" | "female" | "xmale" | "xfemale" | "mine";
const noop = () => () => {};

/** Make clip (cut from the creator's video) or AI video (AI voice over the clip), made on the phone */
export function ClipMaker({ projectId, projectTitle, index, short, segments, durationMin }: {
  projectId: string;
  projectTitle: string;
  index: number;
  short: ShortScript;
  segments?: Segment[];
  durationMin: number;
}) {
  const router = useRouter();
  const [stage, setStage] = useState<Stage>({ kind: "idle" });
  const [smartCrop, setSmartCrop] = useState(false);
  const [presenter, setPresenter] = useState(false);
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

  if (!app) {
    return (
      <p className="mt-3 flex items-center gap-1.5 rounded-[14px] bg-white/70 px-3 py-2 text-[12px] text-ink-soft">
        <IconPlay size={14} /> Make this into a video clip in the Rupantar Android app.
      </p>
    );
  }
  if (!segments || !short.fromLine || !short.toLine) return null;

  const first = segments[short.fromLine - 1];
  const last = segments[short.toLine - 1];
  if (!first || !last) return null;

  /* The original video, if this phone already has access to it */
  async function knownVideo(): Promise<string | null> {
    const { Clips, savedVideo, forgetVideo } = await import("@/lib/native/clips");
    const saved = savedVideo(projectId);
    if (!saved) return null;
    const { ok } = await Clips.check({ uri: saved });
    if (ok) return saved;
    forgetVideo(projectId);
    return null;
  }

  async function chooseVideo(): Promise<string | null> {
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

  /* Make clip: the chosen length of the creator's own video, from where this Short starts */
  async function makeClip(seconds: number, pick = false) {
    const framing = smartCrop ? "smart" : "fit";
    const { Clips, captionsFor } = await import("@/lib/native/clips");
    const uri = pick ? await chooseVideo() : await knownVideo();
    if (!uri) {
      if (!pick) setStage({ kind: "need-video", seconds });
      return;
    }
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
        framing,
        captions: captionsFor(lines, startSec).filter((c) => c.startMs < seconds * 1000),
      });
      setStage({ kind: "queued", ai: false });
    } catch (e) {
      setStage({ kind: "error", message: (e as Error).message || "The clip couldn't be started." });
    }
  }

  /* AI video: made only from this Short's script and an AI voice. No video file needed. */
  async function makeAi(voice: Voice) {
    const { Clips } = await import("@/lib/native/clips");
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
    <div className="mt-3 rounded-[18px] bg-white/70 p-3">
      {stage.kind === "idle" && (
        <div className="flex gap-2">
          <button type="button" className="btn btn-teal btn-sm flex-1" onClick={() => setStage({ kind: "length" })}>
            <IconPlay size={16} /> Make clip
          </button>
          <button type="button" className="btn btn-ghost btn-sm flex-1" onClick={() => setStage({ kind: "choose" })}>
            <IconWave size={16} /> AI video
          </button>
        </div>
      )}

      {stage.kind === "choose" && (
        <div>
          <p className="text-[13px] font-bold">AI video</p>
          <p className="mt-0.5 text-[12px] text-ink-soft">Made from this script: animated scenes and a voice reading it.</p>

          <p className="mt-3 text-[12px] font-bold">Look</p>
          <div className="-mx-1 mt-1.5 flex gap-2 overflow-x-auto px-1 pb-1" role="radiogroup" aria-label="Look">
            <button
              type="button"
              role="radio"
              aria-checked={!look.preset}
              onClick={() => setLook({ ...look, preset: "" })}
              className={`flex h-[74px] w-[64px] shrink-0 flex-col items-center justify-center rounded-[16px] border-2 bg-gradient-to-br from-[#F07A2B] via-[#2BB673] to-[#4E8B95] text-[11px] font-bold text-white ${!look.preset ? "border-ink" : "border-transparent"}`}
            >
              Surprise
              <span className="text-[10px] font-semibold opacity-80">me</span>
            </button>
            {PALETTES.map((p) => (
              <button
                key={p.name}
                type="button"
                role="radio"
                aria-checked={look.preset === p.name}
                aria-label={p.name}
                onClick={() => setLook({ ...look, preset: p.name })}
                className={`flex h-[74px] w-[64px] shrink-0 flex-col justify-between rounded-[16px] border-2 p-2 ${look.preset === p.name ? "border-ink" : "border-transparent"}`}
                style={{ background: p.bg }}
              >
                <span className="flex gap-1">
                  <span className="h-3 w-3 rounded-full" style={{ background: p.a1 }} />
                  <span className="h-3 w-3 rounded-full" style={{ background: p.a2 }} />
                  <span className="h-3 w-3 rounded-full" style={{ background: p.a3 }} />
                </span>
                <span className="text-left text-[10.5px] font-bold capitalize" style={{ color: p.ink }}>{p.name}</span>
              </button>
            ))}
          </div>

          <p className="mt-3 text-[12px] font-bold">Fonts</p>
          <div className="-mx-1 mt-1.5 flex gap-1.5 overflow-x-auto px-1 pb-1" role="radiogroup" aria-label="Fonts">
            {[{ id: "", label: "Auto" }, ...TYPE_STYLES].map((t) => (
              <button
                key={t.id || "auto"}
                type="button"
                role="radio"
                aria-checked={look.type === t.id}
                onClick={() => setLook({ ...look, type: t.id })}
                className={`shrink-0 whitespace-nowrap rounded-full px-3 py-1.5 text-[12px] font-bold ${look.type === t.id ? "bg-teal text-white" : "bg-white text-ink-soft"} ${
                  t.id === "poster" ? "uppercase tracking-wide" : t.id === "editorial" ? "font-serif italic" : t.id === "script" ? "italic" : t.id === "hud" ? "font-mono" : ""
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <p className="mt-3 text-[12px] font-bold">Voice</p>
          <button type="button" className="btn btn-teal btn-sm mt-1.5 w-full" onClick={() => makeAi("mine")}>My voice</button>
          <div className="mt-2 flex gap-2">
            <button type="button" className="btn btn-ghost btn-sm flex-1" onClick={() => makeAi("male")}>AI male voice</button>
            <button type="button" className="btn btn-ghost btn-sm flex-1" onClick={() => makeAi("female")}>AI female voice</button>
          </div>
          <p className="mt-2 text-[11px] text-ink-soft">Expressive (new, more emotion and pitch)</p>
          <div className="mt-1 flex gap-2">
            <button type="button" className="btn btn-ghost btn-sm flex-1" onClick={() => makeAi("xmale")}>Expressive male</button>
            <button type="button" className="btn btn-ghost btn-sm flex-1" onClick={() => makeAi("xfemale")}>Expressive female</button>
          </div>
          <label className="mt-3 flex items-start gap-2 rounded-xl bg-plum-tint/60 p-2.5 text-[12px]">
            <input type="checkbox" className="mt-0.5" checked={presenter} onChange={(e) => setPresenter(e.target.checked)} />
            <span>
              <span className="font-bold">Add an AI presenter</span> (Pro). A presenter speaks your script in a circle under the graphics. Takes a few extra minutes.
            </span>
          </label>
          <button type="button" className="btn btn-sm mt-1 w-full text-ink-soft" onClick={() => setStage({ kind: "idle" })}>Cancel</button>
        </div>
      )}

      {stage.kind === "length" && (
        <div>
          <p className="text-[13px] font-bold">How long should the clip be?</p>
          <p className="mt-0.5 text-[12px] text-ink-soft">Cut from your video, starting at {first.at}, with captions.</p>
          <div className="mt-3 flex gap-1 rounded-full bg-white p-1" role="group" aria-label="Framing">
            {(
              [
                [false, "Full frame", "Nothing cut"],
                [true, "Follow speaker", "AI crop"],
              ] as const
            ).map(([v, label, hint]) => (
              <button
                key={label}
                type="button"
                aria-pressed={smartCrop === v}
                onClick={() => setSmartCrop(v)}
                className={`flex-1 rounded-full px-2 py-1.5 text-[12px] font-bold leading-tight ${smartCrop === v ? "bg-teal text-white" : "text-ink-soft"}`}
              >
                {label}
                <span className={`block text-[10.5px] font-semibold ${smartCrop === v ? "text-white/80" : "text-ink-faint"}`}>{hint}</span>
              </button>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {lengths.map((n) => (
              <button key={n} type="button" className="btn btn-ghost btn-sm" onClick={() => makeClip(n)}>{n}s</button>
            ))}
            <button type="button" className="btn btn-teal btn-sm" onClick={() => makeClip(sectionSec)}>Whole part ({sectionSec}s)</button>
          </div>
          <button type="button" className="btn btn-sm mt-1 w-full text-ink-soft" onClick={() => setStage({ kind: "idle" })}>Cancel</button>
        </div>
      )}

      {stage.kind === "need-video" && (
        <div>
          <p className="text-[13px] font-bold">Choose the original video</p>
          <p className="mt-0.5 text-[12px] text-ink-soft">
            Clips are cut from your video file on this phone. Pick the same video you uploaded; Rupantar remembers it for the rest of this project.
          </p>
          <div className="mt-3 flex gap-2">
            <button type="button" className="btn btn-teal btn-sm flex-1" onClick={() => makeClip(stage.seconds, true)}>Choose video</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setStage({ kind: "idle" })}>Cancel</button>
          </div>
        </div>
      )}

      {stage.kind === "working" && (
        <div role="status">
          <p className="text-[13px] font-semibold">{stage.label}… {stage.percent > 0 ? `${stage.percent}%` : ""}</p>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-ink/10">
            <div className="h-full rounded-full bg-teal transition-[width]" style={{ width: `${Math.max(4, stage.percent)}%` }} />
          </div>
          <p className="mt-2 text-[11.5px] text-ink-faint">Keep the app open. This runs on your phone.</p>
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
          <p role="alert" className="text-[13px] font-semibold text-[#b4462f]">{stage.message}</p>
          <div className="mt-2 flex gap-2">
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setStage({ kind: "idle" })}>Try again</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setStage({ kind: "need-video", seconds: sectionSec })}>Choose a different video</button>
          </div>
        </div>
      )}
    </div>
  );
}
