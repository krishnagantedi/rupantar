"use client";

import { useCallback, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { IconPlay } from "@/components/icons";
import { CaptionEditor } from "@/components/CaptionEditor";
import type { Segment } from "@/lib/data";
import type { ShortScript } from "@/lib/mock";
import { editedLength, type CapDoc } from "@/lib/captionDoc";
import { posterOf, saveVideo } from "@/lib/web/library";
import { clipRange, phrasesFor } from "@/lib/runFormula";
import { browserCanMake, durationOf, makeClip, saveFile, timeCaptions } from "@/lib/web/media";

/* The project's original video, kept while this tab is open so every Short can use it */
const files = new Map<string, File>();
const noop = () => () => {};

type Step =
  | { kind: "idle" }
  | { kind: "setup" }
  | { kind: "edit"; startMs: number; endMs: number; phrases: { text: string; startMs: number; endMs: number }[] }
  | { kind: "making"; percent: number }
  | { kind: "done"; url: string; name: string }
  | { kind: "error"; message: string };

/** Make clip on the website: everything happens in this browser tab, nothing is uploaded */
export function WebClipMaker({ projectId, projectTitle, index, short, segments, durationMin, language }: {
  projectId: string;
  projectTitle: string;
  index: number;
  short: ShortScript;
  segments?: Segment[];
  durationMin: number;
  language: string;
}) {
  const can = useSyncExternalStore(noop, browserCanMake, () => true);
  const [step, setStep] = useState<Step>({ kind: "idle" });
  const [file, setFile] = useState<File | null>(() => files.get(projectId) ?? null);
  const [lengthSec, setLengthSec] = useState(0); // 0: the whole part
  const [mode, setMode] = useState<"crop" | "fit">("crop");
  const [x, setX] = useState(0.5);
  const picker = useRef<HTMLInputElement>(null);
  const abort = useRef<AbortController | null>(null);

  const section = clipRange(short, segments, 0);
  const sectionSec = section ? Math.round(section.endSec - section.startSec) : 0;
  const url = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  // Stable between renders, so the editor times the captions once
  const editing = step.kind === "edit" ? step : null;
  const timer = useCallback(async () => {
    if (!file || !editing) return { caps: [], existing: -1 };
    return { caps: await timeCaptions({ file, projectId, startMs: editing.startMs, endMs: editing.endMs, phrases: editing.phrases }), existing: -1 };
  }, [file, projectId, editing]);

  if (!section) return null;
  if (!can) {
    return (
      <p className="mt-3 flex items-center gap-1.5 rounded-[14px] bg-raised px-3 py-2 text-[12px] text-ink-soft">
        <IconPlay size={14} /> To make clips on the web, open Rupantar in Chrome or Edge on a computer, or use the Android app.
      </p>
    );
  }

  async function pick(f: File | undefined) {
    if (!f) return;
    try {
      const ms = await durationOf(f);
      const minutes = ms / 60000;
      if (durationMin && Math.abs(minutes - durationMin) > Math.max(1, durationMin * 0.1)) {
        setStep({ kind: "error", message: `That video is ${Math.round(minutes)} min; this project's is ${durationMin} min. Choose the same video you uploaded.` });
        return;
      }
      files.set(projectId, f);
      setFile(f);
    } catch {
      setStep({ kind: "error", message: "This browser can't read that file. Choose an MP4 or MOV video." });
    }
  }

  function edit() {
    const r = clipRange(short, segments, lengthSec >= sectionSec ? 0 : lengthSec);
    if (r) setStep({ kind: "edit", startMs: Math.round(r.startSec * 1000), endMs: Math.round(r.endSec * 1000), phrases: phrasesFor(segments, r) });
  }

  async function make(doc: CapDoc, startMs: number, endMs: number) {
    if (!file) return;
    setStep({ kind: "making", percent: 0 });
    abort.current = new AbortController();
    try {
      const blob = await makeClip({ file, startMs, endMs, doc, language, framing: { mode, x }, onProgress: (p) => setStep({ kind: "making", percent: Math.round(p * 100) }), signal: abort.current.signal });
      const name = `${projectTitle.replace(/[^\p{L}\p{N} _-]/gu, "").trim().slice(0, 40) || "rupantar"} - short ${index + 1}.mp4`;
      saveFile(blob, name);
      setStep({ kind: "done", url: URL.createObjectURL(blob), name });
      // Also kept in this browser, for the Videos page
      posterOf(blob)
        .then((thumb) => saveVideo({ id: `${projectId}-${index}-${Date.now().toString(36)}`, kind: "clip", title: short.hook || `Short ${index + 1}`, projectId, projectTitle, shortIndex: index, createdAt: Date.now(), durationMs: editedLength(doc), thumb, blob }))
        .catch(() => undefined);
    } catch (e) {
      if (abort.current.signal.aborted) setStep({ kind: "setup" });
      else setStep({ kind: "error", message: (e as Error).message || "The clip couldn't be made in this browser." });
    }
  }

  const chip = (on: boolean) => `h-9 rounded-full border px-3.5 text-[12.5px] font-medium ${on ? "border-teal bg-teal text-on-accent" : "border-edge bg-surface text-ink-soft"}`;

  return (
    <div className="mt-3">
      {step.kind === "idle" && (
        <button type="button" className="btn btn-teal btn-sm w-full" onClick={() => setStep({ kind: "setup" })}>
          <IconPlay size={14} /> Make clip
        </button>
      )}

      {(step.kind === "setup" || step.kind === "error") && (
        <div className="rounded-[18px] border border-edge bg-surface p-4">
          <p className="text-[14px] font-semibold">Make clip in this browser</p>
          <p className="mt-0.5 text-[12px] text-ink-faint">Your video stays on this computer. The finished MP4 downloads here.</p>

          <p className="label mb-2 mt-4">YOUR VIDEO</p>
          <input ref={picker} type="file" accept="video/*" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
          <button type="button" onClick={() => picker.current?.click()} className="w-full rounded-[14px] border border-dashed border-edge-strong px-3 py-3 text-left text-[13px]">
            {file ? <span className="truncate">{file.name} <span className="text-ink-faint">· change</span></span> : "Choose the video you uploaded for this project"}
          </button>

          <p className="label mb-2 mt-4">LENGTH</p>
          <div className="flex flex-wrap gap-1.5">
            {[15, 30, 0].filter((s) => s === 0 || s < sectionSec).map((s) => (
              <button key={s} type="button" className={chip(lengthSec === s)} onClick={() => setLengthSec(s)}>
                {s ? `${s}s` : `Whole part · ${sectionSec}s`}
              </button>
            ))}
          </div>

          <p className="label mb-2 mt-4">FRAMING</p>
          <div className="flex flex-wrap gap-1.5">
            <button type="button" className={chip(mode === "crop")} onClick={() => setMode("crop")}>Fill the screen</button>
            <button type="button" className={chip(mode === "fit")} onClick={() => setMode("fit")}>Whole frame</button>
          </div>
          {mode === "crop" && (
            <label className="mt-3 block">
              <span className="text-[12px] text-ink-soft">Where the speaker is, left to right</span>
              <input type="range" min={0} max={1} step={0.01} value={x} onChange={(e) => setX(Number(e.target.value))} className="mt-1 w-full accent-[var(--teal)]" />
            </label>
          )}

          {step.kind === "error" && <p role="alert" className="mt-3 rounded-[12px] bg-coral-tint px-3 py-2 text-[12.5px] text-danger">{step.message}</p>}
          <div className="mt-4 flex gap-2">
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setStep({ kind: "idle" })}>Cancel</button>
            <button type="button" className="btn btn-teal btn-sm flex-1" disabled={!file} onClick={edit}>Edit captions and make</button>
          </div>
        </div>
      )}

      {step.kind === "edit" && url && file && (
        <CaptionEditor
          projectId={projectId}
          index={index}
          uri={url}
          startMs={step.startMs}
          endMs={step.endMs}
          phrases={step.phrases}
          framing={mode === "fit" ? "fit" : "smart"}
          frameX={x}
          initialFont=""
          initialPalette=""
          makeLabel="Download"
          timeline
          timer={timer}
          onClose={() => setStep({ kind: "setup" })}
          onMake={(doc) => make(doc, step.startMs, step.endMs)}
        />
      )}

      {step.kind === "making" && (
        <div className="rounded-[18px] border border-edge bg-surface p-4" role="status">
          <p className="text-[13px] font-medium">Making the clip… {step.percent}%</p>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-ink/15">
            <div className="h-full rounded-full bg-teal transition-[width]" style={{ width: `${Math.max(3, step.percent)}%` }} />
          </div>
          <p className="mt-2 text-[11.5px] text-ink-faint">Keep this tab open.</p>
          <button type="button" className="btn btn-ghost btn-sm mt-3" onClick={() => abort.current?.abort()}>Stop</button>
        </div>
      )}

      {step.kind === "done" && (
        <div className="rounded-[18px] border border-edge bg-surface p-4">
          <video src={step.url} controls playsInline className="mx-auto aspect-[9/16] max-h-[60vh] rounded-[14px] bg-black" />
          <p className="mt-3 text-[13px]">Saved to your downloads as “{step.name}”. It&rsquo;s also on the Videos page.</p>
          <div className="mt-3 flex gap-2">
            <a href={step.url} download={step.name} className="btn btn-ghost btn-sm">Download again</a>
            <button type="button" className="btn btn-teal btn-sm flex-1" onClick={() => setStep({ kind: "setup" })}>Make another version</button>
          </div>
        </div>
      )}
    </div>
  );
}
