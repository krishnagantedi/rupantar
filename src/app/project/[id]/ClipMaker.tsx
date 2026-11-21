"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { IconCheck, IconPlay, IconWave } from "@/components/icons";
import type { Segment } from "@/lib/data";
import type { ShortScript } from "@/lib/mock";
import { isApp } from "@/lib/native";
import { WaitCard } from "@/components/WaitCard";
import { FONT_SETS } from "@/lib/styles";
import { LookPicker } from "@/components/LookPicker";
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
  | { kind: "error"; message: string };

type Voice = "male" | "female" | "xmale" | "xfemale" | "mine";
const VOICE_KEY = "rupantar.voice";
const VOICES: { id: Voice; label: string; hint: string; tag?: string; wave: number[] }[] = [
  { id: "mine", label: "My voice", hint: "Your recorded voice sample reads the script", wave: [40, 75, 55, 95, 60, 80, 35] },
  { id: "xfemale", label: "Expressive female", hint: "More emotion and pitch", tag: "New", wave: [30, 90, 50, 100, 40, 70] },
  { id: "xmale", label: "Expressive male", hint: "More emotion and pitch", tag: "New", wave: [45, 100, 35, 85, 60, 90] },
  { id: "female", label: "Standard female", hint: "Clear, steady narration", wave: [50, 60, 55, 65, 50, 60] },
  { id: "male", label: "Standard male", hint: "Clear, steady narration", wave: [55, 65, 50, 60, 55, 62] },
];

/** A full-screen step with a pinned action at the bottom */
function Sheet({ title, sub, onClose, footer, children }: { title: string; sub?: string; onClose: () => void; footer: React.ReactNode; children: React.ReactNode }) {
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);
  // On document.body, so no animated parent can trap the fixed layer
  return createPortal(
    <div className="fixed inset-0 z-50 overflow-y-auto bg-bg animate-[sheet_.34s_cubic-bezier(.2,.9,.25,1)]" role="dialog" aria-modal="true" aria-label={title}>
      <div className="mx-auto max-w-[460px] px-5 pb-44 pt-[max(14px,env(safe-area-inset-top))]">
        <div className="flex items-center justify-between">
          <button type="button" onClick={onClose} className="rounded-full border border-edge bg-surface px-4 py-2 text-[13px] font-medium">Cancel</button>
        </div>
        <h2 className="h-large mt-5">{title}</h2>
        {sub && <p className="mt-1.5 line-clamp-2 text-[14px] text-ink-soft">{sub}</p>}
        <div className="mt-7">{children}</div>
      </div>
      <div className="fixed inset-x-0 bottom-0 mx-auto max-w-[460px] px-4 pb-[max(14px,env(safe-area-inset-bottom))]">
        <div className="frost rounded-[26px] p-3">{footer}</div>
      </div>
    </div>,
    document.body,
  );
}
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
  const [voice, setVoiceState] = useState<Voice>(() => {
    if (typeof window === "undefined") return "xfemale";
    const v = localStorage.getItem(VOICE_KEY) as Voice | null;
    return v && VOICES.some((x) => x.id === v) ? v : "xfemale";
  });
  const setVoice = (v: Voice) => {
    setVoiceState(v);
    try {
      localStorage.setItem(VOICE_KEY, v);
    } catch {}
  };
  const [clipPick, setClipSec] = useState<number | null>(null);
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
      <p className="mt-3 flex items-center gap-1.5 rounded-[14px] bg-raised px-3 py-2 text-[12px] text-ink-soft">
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
  const clipSec = clipPick ?? sectionSec;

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
    // Newer app builds do every step on the phone's side, so locking the screen doesn't stop it
    try {
      await Clips.makeAiFromServer({
        baseUrl: window.location.origin,
        body: { index, voice, preset: look.preset || null, type: look.type || null, presenter: false },
        title: short.hook,
        projectId,
        projectTitle,
        shortIndex: index,
      });
      setStage({ kind: "queued", ai: true, note: "It keeps going if you lock the phone or switch apps. We'll notify you when it's ready." });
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
          <button type="button" className="btn btn-teal btn-sm flex-1" onClick={() => setStage({ kind: "length" })}>
            <IconPlay size={16} /> Make clip
          </button>
          <button type="button" className="btn btn-ghost btn-sm flex-1" onClick={openAi}>
            <IconWave size={16} /> AI video
          </button>
        </div>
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
                  {VOICES.find((v) => v.id === voice)?.label} · {look.type ? FONT_SETS[look.type].label : "fonts matched"}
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

          <h3 className="mt-9 text-[19px] font-semibold tracking-[-0.025em]">Look</h3>
          <p className="mb-4 mt-1 text-[13px] text-ink-soft">Fonts and colours for every scene.</p>
          <LookPicker look={look} onChange={setLook} />
        </Sheet>
      )}

      {stage.kind === "length" && (
        <Sheet
          title="Make clip"
          sub={`Cut from your video at ${first.at}, with captions`}
          onClose={() => setStage({ kind: "idle" })}
          footer={
            <button type="button" className="btn btn-teal w-full" onClick={() => makeClip(clipSec)}>
              <IconPlay size={18} /> Make {clipSec}s clip
            </button>
          }
        >
          <h3 className="text-[19px] font-semibold tracking-[-0.025em]">Framing</h3>
          <div className="mt-3 grid grid-cols-2 gap-2.5" role="radiogroup" aria-label="Framing">
            {(
              [
                [false, "Full frame", "Your whole video, fitted to vertical"],
                [true, "Follow speaker", "AI keeps the face in the middle"],
              ] as const
            ).map(([v, label, hint]) => {
              const on = smartCrop === v;
              return (
                <button
                  key={label}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => setSmartCrop(v)}
                  className={`flex flex-col gap-3 rounded-[18px] border p-3.5 text-left ${on ? "border-teal bg-teal-tint" : "border-edge bg-surface"}`}
                >
                  {/* A 9:16 frame with the 16:9 video inside it, or a cropped one */}
                  <span className="relative flex h-[84px] w-[48px] items-center justify-center overflow-hidden rounded-[8px] border border-edge-strong bg-bg" aria-hidden="true">
                    {v ? (
                      <span className={`h-full w-full ${on ? "bg-teal/30" : "bg-raised"}`}>
                        <span className={`absolute left-1/2 top-[30%] h-4 w-4 -translate-x-1/2 rounded-full ${on ? "bg-teal" : "bg-ink-faint"}`} />
                        <span className={`absolute -bottom-2 left-1/2 h-8 w-9 -translate-x-1/2 rounded-t-full ${on ? "bg-teal" : "bg-ink-faint"}`} />
                      </span>
                    ) : (
                      <span className={`h-[27px] w-full ${on ? "bg-teal/50" : "bg-raised"}`} />
                    )}
                  </span>
                  <span>
                    <span className="block text-[14px] font-semibold">{label}</span>
                    <span className="mt-0.5 block text-[12px] leading-snug text-ink-faint">{hint}</span>
                  </span>
                </button>
              );
            })}
          </div>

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

      {stage.kind === "need-video" && (
        <div>
          <p className="text-[13px] font-semibold">Choose the original video</p>
          <p className="mt-0.5 text-[12px] text-ink-soft">
            Clips are cut from your video file on this phone. Pick the same video you uploaded; Rupantar remembers it for the rest of this project.
          </p>
          <div className="mt-3 flex gap-2">
            <button type="button" className="btn btn-teal btn-sm flex-1" onClick={() => makeClip(stage.seconds, true)}>Choose video</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setStage({ kind: "idle" })}>Cancel</button>
          </div>
        </div>
      )}

      {stage.kind === "working" && <WaitCard label={stage.label} percent={stage.percent} />}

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
