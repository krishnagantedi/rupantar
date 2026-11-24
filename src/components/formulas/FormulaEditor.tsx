"use client";

import { useState } from "react";
import { LookPicker } from "@/components/LookPicker";
import { Sheet, Switch } from "@/components/Sheet";
import { FormulaArt } from "@/components/formulas/FormulaArt";
import { useFormulas } from "@/components/formulas/useFormulas";
import {
  AI_STEP_INFO,
  BUILT_IN,
  ART_CHOICES,
  CAPTION_STYLES,
  CLIP_STEP_INFO,
  DUB_LANGUAGES,
  type AiSteps,
  type CaptionStyle,
  type ClipSteps,
  type DubLanguage,
  type Formula,
  type FormulaVoice,
  summary,
  usesAi,
  VOICE_LABEL,
} from "@/lib/formulas";

type Mode = "library" | "apply";

/**
 * One formula, opened: every edit it makes, each switchable, with its options.
 * In the library it saves; when applying, it can be used as-is (changes apply to this run only) or saved.
 */
export function FormulaEditor({
  initial,
  mode,
  onClose,
  onUse,
  useLabel = "Use this formula",
}: {
  initial: Formula;
  mode: Mode;
  onClose: () => void;
  onUse?: (f: Formula) => void;
  useLabel?: string;
}) {
  const { save } = useFormulas();
  const [f, setF] = useState<Formula>(initial);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const editableName = !initial.builtIn;
  const changed = JSON.stringify(f) !== JSON.stringify(initial);

  const setClip = (p: Partial<ClipSteps>) => f.kind === "clip" && setF({ ...f, steps: { ...f.steps, ...p } });
  const setAi = (p: Partial<AiSteps>) => f.kind === "ai" && setF({ ...f, steps: { ...f.steps, ...p } });

  async function saveIt(asCopy: boolean) {
    setBusy(true);
    setNote(null);
    try {
      const name = asCopy && initial.builtIn && f.name === initial.name ? `My ${initial.name.toLowerCase()}` : f.name;
      const saved = await save({ ...f, name, id: asCopy ? "" : f.id, builtIn: undefined });
      setF(saved);
      setNote(asCopy ? `Saved as "${saved.name}" in Mine.` : "Saved.");
      if (mode === "library") onClose();
    } catch (e) {
      setNote((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const footer = (
    <>
      {note && (
        <p role="status" className="mb-2.5 rounded-[14px] bg-raised px-3.5 py-2.5 text-[12.5px] text-ink-soft">
          {note}
        </p>
      )}
      {mode === "apply" ? (
        <div className="flex gap-2">
          <button type="button" disabled={busy} onClick={() => saveIt(!!initial.builtIn || !initial.id)} className="btn btn-ghost shrink-0 px-4">
            {initial.builtIn || !initial.id ? "Save as mine" : "Save"}
          </button>
          <button type="button" disabled={busy || !f.name.trim()} onClick={() => onUse?.(f)} className="btn btn-teal flex-1">
            {useLabel}
          </button>
        </div>
      ) : (
        <button type="button" disabled={busy || !f.name.trim() || (!changed && !!initial.id && !initial.builtIn)} onClick={() => saveIt(!!initial.builtIn || !initial.id)} className="btn btn-teal w-full">
          {initial.builtIn ? "Save a copy to Mine" : initial.id ? "Save changes" : "Save formula"}
        </button>
      )}
    </>
  );

  return (
    <Sheet title={initial.id ? f.name || "Formula" : "New formula"} sub={initial.builtIn ? "A Rupantar formula. Change anything; save a copy to keep your version." : undefined} onClose={onClose} footer={footer}>
      {/* Preview and name */}
      <div className="flex gap-4">
        <FormulaArt formula={f} />
        <div className="min-w-0 flex-1">
          {editableName ? (
            <label className="block">
              <span className="label">NAME</span>
              <input className="field mt-1.5" value={f.name} maxLength={40} placeholder="e.g. My Monday clips" onChange={(e) => setF({ ...f, name: e.target.value })} />
            </label>
          ) : (
            <p className="text-[13px] leading-relaxed text-ink-soft">{f.blurb}</p>
          )}
          <div className="mt-2.5 flex flex-wrap gap-1">
            {summary(f).map((s) => (
              <span key={s} className="rounded-full bg-raised px-2 py-0.5 text-[11px] text-ink-soft">{s}</span>
            ))}
          </div>
        </div>
      </div>

      {editableName && (
        <>
          <label className="mt-4 block">
            <span className="label">WHAT IT&rsquo;S FOR</span>
            <input className="field mt-1.5" value={f.blurb} maxLength={140} placeholder="One line to remember it by" onChange={(e) => setF({ ...f, blurb: e.target.value })} />
          </label>
          <p className="label mt-4">CARD COLOUR</p>
          <div className="mt-2 flex gap-2" role="radiogroup" aria-label="Card colour">
            {ART_CHOICES.map((a) => {
              const on = a.bg === f.art.bg;
              return (
                <button key={a.bg} type="button" role="radio" aria-checked={on} aria-label={a.accent} onClick={() => setF({ ...f, art: a })}
                  className={`h-9 w-9 rounded-full border ${on ? "border-teal ring-2 ring-teal ring-offset-2 ring-offset-bg" : "border-edge"}`}
                  style={{ background: `linear-gradient(135deg, ${a.bg} 50%, ${a.accent} 50%)` }} />
              );
            })}
          </div>
        </>
      )}

      {!initial.id && (
        <>
          <p className="label mt-6">MAKES</p>
          <div className="mt-2 grid grid-cols-2 gap-2" role="radiogroup" aria-label="Makes">
            {(
              [
                ["clip", "Clips", "Cut from your own video"],
                ["ai", "AI videos", "Made from the script, no camera"],
              ] as const
            ).map(([k, label, hint]) => (
              <button key={k} type="button" role="radio" aria-checked={f.kind === k}
                onClick={() => setF(k === "clip" ? { ...f, kind: "clip", steps: { ...(f.kind === "clip" ? f.steps : CLIP_DEFAULT) } } as Formula : { ...f, kind: "ai", steps: { ...(f.kind === "ai" ? f.steps : AI_DEFAULT) } } as Formula)}
                className={`rounded-[16px] border p-3 text-left ${f.kind === k ? "border-teal bg-teal-tint" : "border-edge bg-surface"}`}>
                <span className="block text-[14px] font-semibold">{label}</span>
                <span className="mt-0.5 block text-[12px] text-ink-faint">{hint}</span>
              </button>
            ))}
          </div>
        </>
      )}

      <h3 className="mt-8 text-[19px] font-semibold tracking-[-0.025em]">Edits</h3>
      <p className="mb-3 mt-1 text-[13px] text-ink-soft">
        Switch off anything you don&rsquo;t want.{usesAi(f) ? " Steps marked AI use your AI allowance." : " Everything here runs on your phone, free."}
      </p>
      {f.kind === "clip" ? <ClipEdits s={f.steps} set={setClip} /> : <AiEdits s={f.steps} set={setAi} />}
    </Sheet>
  );
}

const CLIP_DEFAULT: ClipSteps = { ...(BUILT_IN[0].steps as ClipSteps) };
const AI_DEFAULT: AiSteps = { voice: "female", preset: "", type: "", pictures: true, cameraMotion: true, transitions: "lively" };

/* ---------- rows ---------- */

function Cost({ ai }: { ai: boolean }) {
  return ai ? (
    <span className="rounded-full bg-plum-tint px-1.5 py-0.5 text-[10px] font-medium text-plum">AI</span>
  ) : (
    <span className="font-mono text-[10px] text-ink-faint">FREE</span>
  );
}

function Row({ label, hint, ai, on, onChange, disabled, why, children }: {
  label: string; hint: string; ai: boolean; on?: boolean; onChange?: (v: boolean) => void; disabled?: boolean; why?: string; children?: React.ReactNode;
}) {
  return (
    <li className={`border-b border-edge py-3.5 last:border-b-0 ${disabled ? "opacity-45" : ""}`}>
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 text-[14.5px] font-medium">
            {label} <Cost ai={ai} />
          </p>
          <p className="mt-0.5 text-[12.5px] leading-snug text-ink-faint">{disabled && why ? why : hint}</p>
        </div>
        {onChange && <Switch on={!!on && !disabled} onChange={(v) => !disabled && onChange(v)} label={label} />}
      </div>
      {children && (on === undefined || (on && !disabled)) && <div className="mt-3">{children}</div>}
    </li>
  );
}

function Chips<T extends string | number>({ value, options, onChange, label }: { value: T; options: [T, string][]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={label}>
      {options.map(([v, l]) => (
        <button key={String(v)} type="button" role="radio" aria-checked={value === v} onClick={() => onChange(v)}
          className={`h-9 rounded-full border px-3.5 text-[12.5px] font-medium transition-colors ${value === v ? "border-teal bg-teal text-on-accent" : "border-edge bg-surface text-ink-soft"}`}>
          {l}
        </button>
      ))}
    </div>
  );
}

const VOICE_OPTIONS = (Object.keys(VOICE_LABEL) as FormulaVoice[]).map((v) => [v, VOICE_LABEL[v]] as [FormulaVoice, string]);

function ClipEdits({ s, set }: { s: ClipSteps; set: (p: Partial<ClipSteps>) => void }) {
  const I = CLIP_STEP_INFO;
  const dubbing = s.dub;
  return (
    <ul className="rounded-[20px] border border-edge bg-surface px-4">
      <Row label={I.framing.label} hint={I.framing.hint} ai={false}>
        <Chips label="Framing" value={s.framing} onChange={(v) => set({ framing: v })} options={[["track", "Track face"], ["smart", "Follow speaker"], ["fit", "Whole frame"]]} />
        <p className="mt-2 text-[12px] leading-snug text-ink-faint">
          {s.framing === "track"
            ? "Always vertical: the frame pans smoothly to keep the face centred, every half second."
            : s.framing === "smart"
              ? "Crops to the speaker, but shows the whole frame for slides, text or people far apart."
              : "The whole wide frame, with a headline above and captions below."}
        </p>
      </Row>
      <Row label={I.trimPauses.label} hint={I.trimPauses.hint} ai={false} on={s.trimPauses} onChange={(v) => set({ trimPauses: v })}
        disabled={dubbing} why="Skipped when dubbing: the new voice sets the timing" />
      <Row label={I.punchIn.label} hint={I.punchIn.hint} ai={false} on={s.punchIn} onChange={(v) => set({ punchIn: v })}
        disabled={s.framing === "fit"} why="Works with Follow speaker framing" />
      <Row label={I.captions.label} hint={I.captions.hint} ai={false} on={s.captions} onChange={(v) => set({ captions: v })}>
        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Caption style">
          {(Object.keys(CAPTION_STYLES) as CaptionStyle[]).map((k) => (
            <button key={k} type="button" role="radio" aria-checked={s.captionStyle === k} onClick={() => set({ captionStyle: k })}
              className={`flex h-[74px] flex-col items-center justify-center gap-1 rounded-[14px] border bg-[#1f2a33] ${k === "styled" ? "col-span-2 h-[88px]" : ""} ${s.captionStyle === k ? "border-teal ring-1 ring-teal" : "border-edge"}`}>
              <CaptionSample style={k} />
              <span className="text-[11px] text-white/70">{CAPTION_STYLES[k].label}</span>
            </button>
          ))}
        </div>
        {s.captionStyle === "styled" && (
          <div className="mt-5">
            <p className="label mb-2">WHERE THEY SIT</p>
            <Chips label="Caption placement" value={s.captionPlace} onChange={(v) => set({ captionPlace: v })} options={[["smart", "Around the face"], ["bottom", "Always bottom"]]} />
            <p className="mt-2 text-[12px] leading-snug text-ink-faint">
              {s.captionPlace === "smart"
                ? "Each caption moves to where it fits: bottom, top, left, right or middle, never over the face."
                : "Every caption sits low in the frame, in the same place."}
            </p>
            <div className="mt-4 flex items-center gap-3">
              <span className="min-w-0 flex-1">
                <span className="block text-[14px] font-medium">Light up the word being said</span>
                <span className="block text-[12px] text-ink-faint">The whole caption shows at once; the spoken word glows</span>
              </span>
              <Switch on={s.captionAnimate} onChange={(v) => set({ captionAnimate: v })} label="Light up the word being said" />
            </div>
            <div className="mt-4 flex items-center gap-3">
              <span className="min-w-0 flex-1">
                <span className="block text-[14px] font-medium">Mix fonts within the video</span>
                <span className="block text-[12px] text-ink-faint">Two or three pairings that suit each other, changing at each new sentence, in one set of colours</span>
              </span>
              <Switch on={s.captionMix} onChange={(v) => set({ captionMix: v })} label="Mix fonts within the video" />
            </div>
            <p className="label mb-3 mt-6">FONTS AND COLOURS</p>
            <LookPicker captions look={{ preset: s.captionPalette, type: s.captionFont }} onChange={(l) => set({ captionPalette: l.preset, captionFont: l.type })} />
          </div>
        )}
      </Row>
      {s.captions && (
        <Row label="If the video already has captions" hint="Rupantar checks a few frames for captions burned into your video" ai={false}>
          <Chips label="If the video already has captions" value={s.ifCaptioned} onChange={(v) => set({ ifCaptioned: v })} options={[["skip", "Skip mine"], ["top", "Put mine at the top"]]} />
        </Row>
      )}
      <Row label={I.hook.label} hint={I.hook.hint} ai={false} on={s.hook} onChange={(v) => set({ hook: v })} />
      <Row label={I.progressBar.label} hint={I.progressBar.hint} ai={false} on={s.progressBar} onChange={(v) => set({ progressBar: v })} />
      <Row label={I.evenVolume.label} hint={I.evenVolume.hint} ai={false} on={s.evenVolume} onChange={(v) => set({ evenVolume: v })}
        disabled={dubbing} why="Skipped when dubbing: the AI voice is already even" />
      <Row label={I.pictures.label} hint={I.pictures.hint} ai on={s.pictures} onChange={(v) => set({ pictures: v })} />
      <Row label={I.scenes.label} hint={I.scenes.hint} ai on={!!s.scenes} onChange={(v) => set({ scenes: v })} disabled={dubbing} why="Not with dubbing yet: the graphics follow your own voice" />
      <Row label={I.dub.label} hint={I.dub.hint} ai on={s.dub} onChange={(v) => set({ dub: v })}>
        <p className="label mb-2">LANGUAGE</p>
        <Chips label="Dub language" value={s.dubLanguage} onChange={(v) => set({ dubLanguage: v })} options={(Object.keys(DUB_LANGUAGES) as DubLanguage[]).map((k) => [k, DUB_LANGUAGES[k]])} />
        <p className="label mb-2 mt-4">VOICE</p>
        <Chips label="Dub voice" value={s.dubVoice} onChange={(v) => set({ dubVoice: v })} options={VOICE_OPTIONS} />
      </Row>
      <Row label="Clip length" hint="From where the Short starts. Whole part uses everything the Short was written from." ai={false}>
        <Chips label="Clip length" value={s.length} onChange={(v) => set({ length: v })} options={[[0, "Whole part"], [15, "15s"], [30, "30s"], [45, "45s"], [60, "60s"]]} />
      </Row>
    </ul>
  );
}

/* The caption styles as they'll actually look (a web approximation of what the phone draws) */
function CaptionSample({ style }: { style: CaptionStyle }) {
  if (style === "styled")
    return (
      <span className="flex items-baseline gap-1.5 leading-none">
        <span className="text-[17px] font-black tracking-[-0.03em] text-white">Nobody tells</span>
        <span className="font-serif text-[20px] italic text-[#ff6b5b]">you</span>
      </span>
    );
  if (style === "pop")
    return (
      <span className="text-[15px] font-black leading-none text-white [-webkit-text-stroke:1.2px_#0b0b0b] [paint-order:stroke_fill]">
        THE <span className="text-[#ffd84d]">SECRET</span>
      </span>
    );
  if (style === "box") return <span className="rounded-[6px] bg-black/80 px-2 py-1 text-[12px] font-bold text-white">the secret</span>;
  if (style === "clean") return <span className="text-[12px] font-semibold text-white [text-shadow:0_2px_6px_rgba(0,0,0,.7)]">the secret</span>;
  return <span className="rounded-[4px] bg-[#c8f560] px-1.5 py-0.5 text-[12.5px] font-extrabold text-[#0d0d11]">the secret</span>;
}

function AiEdits({ s, set }: { s: AiSteps; set: (p: Partial<AiSteps>) => void }) {
  const I = AI_STEP_INFO;
  return (
    <>
      <ul className="rounded-[20px] border border-edge bg-surface px-4">
        <Row label={I.voice.label} hint={I.voice.hint} ai>
          <Chips label="Voice" value={s.voice} onChange={(v) => set({ voice: v })} options={VOICE_OPTIONS} />
        </Row>
        <Row label={I.pictures.label} hint={I.pictures.hint} ai on={s.pictures} onChange={(v) => set({ pictures: v })} />
        <Row label={I.cameraMotion.label} hint={I.cameraMotion.hint} ai={false} on={s.cameraMotion} onChange={(v) => set({ cameraMotion: v })} />
        <Row label={I.transitions.label} hint={I.transitions.hint} ai={false}>
          <Chips label="Scene changes" value={s.transitions} onChange={(v) => set({ transitions: v })} options={[["lively", "Lively"], ["simple", "Simple fades"]]} />
        </Row>
      </ul>
      <h3 className="mt-8 text-[17px] font-semibold tracking-[-0.02em]">{I.look.label}</h3>
      <p className="mb-4 mt-1 text-[13px] text-ink-soft">{I.look.hint}</p>
      <LookPicker look={{ preset: s.preset, type: s.type }} onChange={(l) => set({ preset: l.preset, type: l.type })} />
    </>
  );
}
