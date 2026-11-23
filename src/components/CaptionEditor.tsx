"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useBackClose } from "@/lib/useBackClose";
import { createPortal } from "react-dom";
import { IconPlay } from "@/components/icons";
import { Timeline } from "@/components/Timeline";
import { AddLayers, LayerInspector, LayerLanes, PreviewLayers, VideoLook } from "@/components/LayerKit";
import { zoomer } from "@/lib/web/compose";
import { FACES, face } from "@/components/LookPicker";
import { autoKey, joinsOf, keptOf, throughCuts, toFinal, type CapDoc, type CapEdit, type CapMotion, type CapPos, loadDoc, merge, retext, saveDoc, shift, split } from "@/lib/captionDoc";
import { BASE_PALETTES, FONT_SETS, PALETTES, type Palette } from "@/lib/styles";

/* Places a caption can snap to; "Auto" leaves it to the phone, which moves captions around the face */
const SPOTS: { id: string; label: string; pos?: CapPos }[] = [
  { id: "auto", label: "Auto" },
  { id: "top", label: "Top", pos: { x: 0.5, y: 0.22, align: "center" } },
  { id: "middle", label: "Middle", pos: { x: 0.5, y: 0.5, align: "center" } },
  { id: "lower", label: "Lower third", pos: { x: 0.5, y: 0.72, align: "center" } },
  { id: "left", label: "Left", pos: { x: 0.06, y: 0.66, align: "left" } },
  { id: "right", label: "Right", pos: { x: 0.94, y: 0.66, align: "right" } },
];
const MOTIONS: { id: CapMotion | "auto"; label: string }[] = [
  { id: "auto", label: "Auto" },
  { id: "pop", label: "Pop" },
  { id: "rise", label: "Rise" },
  { id: "stamp", label: "Stamp" },
  { id: "none", label: "None" },
];
const CAPTION_TYPES = ["clean", "studio", "light", "book", "keynote", "poster", "heavy", "condensed", "rounded", "editorial", "wide", "art", "grotesk", "soft", "classic", "script"].filter((t) => t in FONT_SETS);
const VIVID = ["ember", "signal", "sunbeam", "crimson", "neon", "saffron", "lime", "electric", "gold", "rose", "berry", "cobalt", "lagoon", "peach"].filter((n) => PALETTES.some((p) => p.name === n));

/** The accent the phone will use: the palette's most colourful readable colour (same rule as the renderer) */
function accentOf(p?: Palette) {
  let pick = "#FFD84D";
  let best = 0.35;
  for (const hex of p ? [p.a1, p.a2, p.a3] : []) {
    const n = parseInt(hex.slice(1), 16);
    const r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    if (lum < 0.22) continue;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    const sat = max === 0 ? 0 : (max - min) / max;
    const score = sat * (0.6 + 0.4 * max);
    if (score > best) {
      best = score;
      pick = hex;
    }
  }
  return pick;
}

const clock = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, "0")}.${Math.floor((ms % 1000) / 100)}`;

/**
 * The caption editor: the clip plays with its captions drawn on top. Tap a caption to change its words,
 * key word, place (drag it on the video), font, colours, size, entrance and timing; split, merge or hide it.
 * Edits are saved for this Short on this phone, and "Make clip" renders them exactly.
 */
export function CaptionEditor({ projectId, index, uri, startMs, endMs, phrases, framing, initialFont, initialPalette, onClose, onMake, timer, frameX, makeLabel, timeline }: {
  projectId: string;
  index: number;
  uri: string;
  startMs: number;
  endMs: number;
  phrases: { text: string; startMs: number; endMs: number }[];
  framing: "track" | "smart" | "fit";
  initialFont: string;
  initialPalette: string;
  onClose: () => void;
  onMake: (doc: CapDoc) => void;
  /** On the website: times the captions in the browser instead of on the phone */
  timer?: () => Promise<{ caps: { text: string; startMs: number; endMs: number; words: string[]; wordMs: number[]; sentence?: boolean }[]; existing: number }>;
  /** Where the 9:16 window sits across a wide frame, 0..1 (website) */
  frameX?: number;
  makeLabel?: string;
  /** Trim, split and delete parts of the clip (website) */
  timeline?: boolean;
}) {
  const [doc, setDoc] = useState<CapDoc | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [existing, setExisting] = useState(-1);
  const [sel, setSel] = useState<number | null>(null);
  const [t, setT] = useState(0); // ms from the clip start
  const [playing, setPlaying] = useState(false);
  const [src, setSrc] = useState<string | null>(null);
  const video = useRef<HTMLVideoElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  const [boxW, setBoxW] = useState(300);
  const lenMs = endMs - startMs;

  // Lock the page behind
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  const docRef = useRef<CapDoc | null>(null);
  useBackClose(onClose);
  // The captions: saved edits for this Short, or freshly timed to the voice on the phone
  const prepare = useCallback(async (fresh: boolean) => {
    setError(null);
    const saved = fresh ? null : loadDoc(projectId, index, startMs, endMs, { font: initialFont, palette: initialPalette });
    if (saved) {
      setDoc(saved);
      return;
    }
    setDoc(null);
    try {
      const r = timer
        ? await timer()
        : await (await import("@/lib/native/clips")).Clips.prepareCaptions({ uri, startMs, endMs, phrases, baseUrl: window.location.origin, projectId });
      setExisting(r.existing);
      // Auto look resolved now, so the preview matches the finished clip
      const font = initialFont || CAPTION_TYPES[Math.floor(Math.random() * CAPTION_TYPES.length)];
      const palette = initialPalette || VIVID[Math.floor(Math.random() * VIVID.length)] || "";
      // Starting the captions over keeps the timeline edits, layers and music
      const prev = fresh ? docRef.current : null;
      const d: CapDoc = { v: 1, startMs, endMs, font, palette, caps: r.caps.map((c) => ({ ...c })), savedAt: Date.now(), keep: prev?.keep, layers: prev?.layers, music: prev?.music, transition: prev?.transition, zoom: prev?.zoom };
      // Captions already in the video: ours are placed automatically at the top, clear of the face (no fixed spot)
      setDoc(d);
    } catch (e) {
      setError((e as Error).message || "The captions couldn't be timed.");
    }
  }, [projectId, index, uri, startMs, endMs, phrases, initialFont, initialPalette, timer]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- first load of this Short's captions
    prepare(false);
    import("@capacitor/core").then(({ Capacitor }) => setSrc(Capacitor.convertFileSrc(uri))).catch(() => setSrc(uri));
  }, [prepare, uri]);

  // The latest doc for the playback loop, and timeline undo
  useEffect(() => {
    docRef.current = doc;
  }, [doc]);
  const [cutHistory, setCutHistory] = useState<CapDoc["keep"][]>([]);
  const editCuts = (d: CapDoc) => {
    setCutHistory((h) => [...h.slice(-30), doc?.keep]);
    setDoc(d);
  };
  const undoCuts = () => {
    const prev = cutHistory[cutHistory.length - 1];
    setCutHistory((h) => h.slice(0, -1));
    setDoc((d) => (d ? { ...d, keep: prev } : d));
  };

  // Keep edits saved as they happen
  useEffect(() => {
    if (doc) saveDoc(projectId, index, doc);
  }, [doc, projectId, index]);

  // Size of the preview, for scaling caption sizes like the 1080-wide video
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setBoxW(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, [src]);

  // Smooth time while playing; loop within the clip
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    const tick = () => {
      const v = video.current;
      if (v) {
        const now = v.currentTime * 1000 - startMs;
        // With timeline cuts, playback jumps over removed parts and loops from the first kept one
        const keep = timeline && docRef.current ? keptOf(docRef.current) : [[0, lenMs] as [number, number]];
        const inside = keep.some(([a, b]) => now >= a - 30 && now < b);
        if (now >= keep[keep.length - 1][1] || now >= lenMs) {
          v.currentTime = (startMs + keep[0][0]) / 1000;
          setT(keep[0][0]);
        } else if (!inside) {
          const next = keep.find(([a]) => a > now) ?? keep[0];
          v.currentTime = (startMs + next[0]) / 1000;
          setT(next[0]);
        } else setT(Math.max(0, now));
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, startMs, lenMs, timeline]);

  const seek = (ms: number) => {
    const v = video.current;
    const clamped = Math.max(0, Math.min(lenMs - 50, ms));
    if (v) v.currentTime = (startMs + clamped) / 1000;
    setT(clamped);
  };
  const toggle = () => {
    const v = video.current;
    if (!v) return;
    if (v.paused) {
      v.play().catch(() => {});
      setPlaying(true);
    } else {
      v.pause();
      setPlaying(false);
    }
  };

  const caps = doc?.caps ?? [];
  const at = caps.findIndex((c) => !c.hidden && t >= c.startMs && t < c.endMs);
  const shown = sel !== null && caps[sel] && !(t >= caps[sel].startMs && t < caps[sel].endMs) && !playing ? sel : at;

  // Keep the strip on the caption being said
  useEffect(() => {
    if (!playing || at < 0) return;
    strip.current?.querySelector<HTMLElement>(`[data-cap="${at}"]`)?.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
  }, [at, playing]);

  const update = (i: number, change: Partial<CapEdit> | ((c: CapEdit) => CapEdit)) =>
    setDoc((d) => (d ? { ...d, caps: d.caps.map((c, j) => (j === i ? (typeof change === "function" ? change(c) : { ...c, ...change }) : c)) } : d));
  const applyLook = (from: number, to: number, c: CapEdit) =>
    setDoc((d) => (d ? { ...d, caps: d.caps.map((x, j) => (j >= from && j <= to ? { ...x, pos: c.pos, font: c.font, palette: c.palette, size: c.size, motion: c.motion } : x)) } : d));

  // A picture, video, text or the music chosen for editing (website)
  const [layerSel, setLayerSel] = useState<string | null>(null);
  const pickLayer = (id: string | null) => {
    setLayerSel(id);
    if (id) setSel(null);
  };
  const textDrag = useRef<string | null>(null);

  // Zooms and transitions in the preview, on the finished clip's clock
  const finalT = doc && timeline ? toFinal(doc, t) : null;
  const zoomAt = useMemo(() => (doc && timeline && (doc.zoom && doc.zoom !== "off" || doc.transition === "zoom") ? zoomer(throughCuts(doc), joinsOf(doc)) : null), [doc, timeline]);
  const joins = useMemo(() => (doc && timeline ? joinsOf(doc) : []), [doc, timeline]);
  const z = zoomAt && finalT !== null ? zoomAt(finalT) : 1;
  const flash = doc && finalT !== null ? joins.reduce((m, j) => (doc.transition === "flash" && finalT >= j && finalT < j + 200 ? Math.max(m, 0.85 * (1 - (finalT - j) / 200)) : doc.transition === "fade" && Math.abs(finalT - j) < 160 ? Math.max(m, 1 - Math.abs(finalT - j) / 160) : m), 0) : 0;

  // Dragging a caption on the video places it there
  const drag = useRef<{ i: number } | null>(null);
  const onPointerDown = (e: React.PointerEvent, i: number) => {
    e.preventDefault();
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { i };
    setSel(i);
    setLayerSel(null);
    if (playing) toggle();
  };
  const onPointerMove = (e: React.PointerEvent) => {
    if (textDrag.current && box.current) {
      const r = box.current.getBoundingClientRect();
      const x = Math.max(0.1, Math.min(0.9, (e.clientX - r.left) / r.width));
      const y = Math.max(0.06, Math.min(0.94, (e.clientY - r.top) / r.height));
      const id = textDrag.current;
      setDoc((d) => (d ? { ...d, layers: (d.layers ?? []).map((l) => (l.id === id && l.kind === "text" ? { ...l, x, y } : l)) } : d));
      return;
    }
    if (!drag.current || !box.current) return;
    const r = box.current.getBoundingClientRect();
    const x = Math.max(0.08, Math.min(0.92, (e.clientX - r.left) / r.width));
    const y = Math.max(0.06, Math.min(0.94, (e.clientY - r.top) / r.height));
    update(drag.current.i, { pos: { x, y, align: "center" } });
  };
  const onPointerUp = () => {
    drag.current = null;
    textDrag.current = null;
  };

  const u = boxW / 1080;
  if (typeof document === "undefined") return null;
  const c = shown >= 0 ? caps[shown] : null;
  const selected = sel !== null ? caps[sel] : null;

  return createPortal(
    <div className="fixed inset-0 z-[60] flex flex-col bg-bg" role="dialog" aria-modal="true" aria-label="Edit captions">
      <style>{FACES}</style>
      <style>{`@keyframes capPop{0%{transform:var(--tr) scale(.62);opacity:0}60%{transform:var(--tr) scale(1.06);opacity:1}100%{transform:var(--tr) scale(1)}}@keyframes capRise{0%{transform:var(--tr) translateY(40px);opacity:0}100%{transform:var(--tr);opacity:1}}@keyframes capStamp{0%{transform:var(--tr) scale(1.45);opacity:0}100%{transform:var(--tr) scale(1);opacity:1}}`}</style>

      {/* Top bar */}
      <div className="mx-auto flex w-full max-w-[460px] items-center gap-2 px-4 pb-2 pt-[max(12px,env(safe-area-inset-top))] lg:max-w-[1040px]">
        <button type="button" onClick={onClose} className="rounded-full border border-edge bg-surface px-4 py-2 text-[13px] font-medium">Close</button>
        <span className="flex-1 whitespace-nowrap text-center text-[15px] font-semibold tracking-[-0.01em]">Edit captions</span>
        <button type="button" disabled={!doc} onClick={() => doc && onMake(doc)} className="rounded-full bg-teal px-4 py-2 text-[13px] font-semibold text-on-accent disabled:opacity-40">{makeLabel ?? "Make clip"}</button>
      </div>

      {/* The player, scrubber and caption strip stay put; only the settings scroll (beside them on a wide screen) */}
      <div className="mx-auto flex min-h-0 w-full max-w-[460px] flex-1 flex-col max-lg:overflow-y-auto lg:max-w-[1040px] lg:flex-row lg:gap-6">
      {/* On a phone the video and play bar stick to the top and everything else scrolls under them */}
      <div className="max-lg:contents lg:w-[460px] lg:shrink-0 lg:overflow-y-auto lg:px-4 lg:pb-6">
      <div className="sticky top-0 z-20 bg-bg px-4 pb-2 shadow-[0_10px_14px_-12px_rgba(0,0,0,.9)] lg:static lg:px-0 lg:shadow-none">
        {/* Player */}
        <div className="flex justify-center">
          <div
            ref={box}
            className={`relative aspect-[9/16] h-[34vh] max-w-full touch-none lg:h-[60vh] overflow-hidden rounded-[18px] border border-edge bg-black`}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
          >
            {src && (
              <video
                ref={video}
                src={src}
                playsInline
                preload="auto"
                onLoadedMetadata={() => seek(0)}
                onPause={() => setPlaying(false)}
                onClick={toggle}
                style={{ ...(frameX !== undefined && framing !== "fit" ? { objectPosition: `${frameX * 100}% 50%` } : {}), ...(z !== 1 ? { transform: `scale(${z})`, transformOrigin: "50% 40%" } : {}) }}
                className={`absolute inset-0 h-full w-full ${framing === "fit" ? "object-contain" : "object-cover"}`}
              />
            )}
            {timeline && doc && (
              <PreviewLayers
                layers={doc.layers ?? []}
                t={t}
                playing={playing}
                u={u}
                onDragText={(id, e) => {
                  e.preventDefault();
                  (e.target as HTMLElement).setPointerCapture(e.pointerId);
                  textDrag.current = id;
                  pickLayer(id);
                  if (playing) toggle();
                }}
              />
            )}
            {flash > 0 && <div className="pointer-events-none absolute inset-0 z-[6]" style={{ background: doc?.transition === "flash" ? `rgba(255,255,255,${flash})` : `rgba(0,0,0,${flash})` }} />}
            {c && doc && <CaptionPreview key={`${shown}-${c.motion}`} c={c} doc={doc} t={t} u={u} selected={sel === shown} hideHint={frameX !== undefined} onPointerDown={(e) => onPointerDown(e, shown)} />}
            {!playing && (
              <button type="button" onClick={toggle} aria-label="Play" className="absolute bottom-3 right-3 flex h-11 w-11 items-center justify-center rounded-full bg-bg/70 text-ink backdrop-blur">
                <IconPlay size={18} />
              </button>
            )}
            {!doc && !error && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-bg/70 text-center" role="status">
                <span className="h-9 w-9 animate-spin rounded-full border-2 border-teal border-t-transparent" />
                <span className="px-6 text-[13px] text-ink-soft">Timing the captions to the voice…</span>
              </div>
            )}
          </div>
        </div>
        {framing !== "fit" && <p className="mt-1.5 hidden text-center text-[11px] leading-tight text-ink-faint lg:block">{frameX !== undefined ? "Preview shows your framing." : <>Preview shows the centre of the frame{framing === "track" ? "; the clip follows the face" : ""}.</>}</p>}
        {error && <p role="alert" className="mt-3 rounded-[14px] bg-coral-tint px-4 py-3 text-[13px] text-danger">{error}</p>}
        {existing >= 0 && <p className="mt-2 rounded-[14px] bg-raised px-3.5 py-2.5 text-[12.5px] text-ink-soft">This video already has captions in it, so yours start near the top. Move them anywhere.</p>}

        {/* Scrubber */}
        <div className="mt-3 flex items-center gap-3">
          <button type="button" onClick={toggle} aria-label={playing ? "Pause" : "Play"} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface text-ink">
            {playing ? <span className="flex gap-1"><span className="h-3.5 w-1 rounded bg-ink" /><span className="h-3.5 w-1 rounded bg-ink" /></span> : <IconPlay size={16} />}
          </button>
          {timeline ? (
            <span className="flex-1 text-[12px] text-ink-faint"><span className="hidden lg:inline">Tap the track to move. Drag a part&rsquo;s edges to trim.</span></span>
          ) : (
            <input type="range" min={0} max={lenMs} step={50} value={t} onChange={(e) => seek(Number(e.target.value))} aria-label="Position" className="h-1 flex-1 accent-[var(--teal)]" />
          )}
          <span className="whitespace-nowrap text-right font-mono text-[11.5px] text-ink-faint">{clock(t)} / {clock(lenMs)}</span>
        </div>

      </div>
      <div className="px-4 lg:px-0">
        {timeline && doc && <Timeline doc={doc} t={t} onSeek={seek} onChange={editCuts} onUndo={undoCuts} canUndo={cutHistory.length > 0} />}
        {timeline && doc && <LayerLanes doc={doc} sel={layerSel} onSelect={pickLayer} onChange={(d) => setDoc(d)} onSeek={seek} />}
        {timeline && doc && <AddLayers doc={doc} t={t} onChange={(d) => setDoc(d)} onSelect={pickLayer} />}

        {/* Caption strip */}
        <div ref={strip} className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
          {caps.map((x, i) => (
            <button
              key={i}
              data-cap={i}
              type="button"
              onClick={() => {
                setSel(i);
                seek(x.startMs + 10);
              }}
              className={`max-w-[170px] shrink-0 rounded-[14px] border px-3 py-2 text-left transition-colors ${sel === i ? "border-teal bg-teal-tint" : at === i ? "border-edge-strong bg-raised" : "border-edge bg-surface"} ${x.hidden ? "opacity-40 line-through" : ""}`}
            >
              <span className="block truncate text-[12.5px] font-medium">{x.text}</span>
              <span className="block font-mono text-[10px] text-ink-faint">{clock(x.startMs)}{x.pos || x.font || x.palette ? " · edited" : ""}</span>
            </button>
          ))}
        </div>

      </div>

      </div>
      <div className="mt-3 w-full border-t border-edge px-4 pb-[max(16px,env(safe-area-inset-bottom))] lg:mt-0 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:border-l lg:border-t-0">
        {/* Inspector */}
        {layerSel && doc ? (
          <LayerInspector doc={doc} id={layerSel} onChange={(d) => setDoc(d)} onClose={() => setLayerSel(null)} />
        ) : selected && sel !== null && doc ? (
          <Inspector
            key={sel}
            c={selected}
            doc={doc}
            t={t}
            onChange={(ch) => update(sel, ch)}
            onSplit={() => {
              const parts = split(selected, t);
              if (!parts) return;
              setDoc((d) => (d ? { ...d, caps: [...d.caps.slice(0, sel), ...parts, ...d.caps.slice(sel + 1)] } : d));
            }}
            canMerge={sel + 1 < caps.length}
            onMerge={() => setDoc((d) => (d ? { ...d, caps: [...d.caps.slice(0, sel), merge(d.caps[sel], d.caps[sel + 1]), ...d.caps.slice(sel + 2)] } : d))}
            onApplyAll={() => applyLook(0, caps.length - 1, selected)}
            onApplyRest={() => applyLook(sel, caps.length - 1, selected)}
            onSyncHere={() => setDoc((d) => (d ? { ...d, caps: shift(d.caps, sel, t - d.caps[sel].startMs, lenMs) } : d))}
          />
        ) : (
          doc && (
            <>
            {timeline && <VideoLook doc={doc} onChange={(d) => setDoc(d)} />}
            <ClipLook
              doc={doc}
              onChange={(d) => setDoc(d)}
              onReset={() => {
                setSel(null);
                prepare(true);
              }}
            />
            </>
          )
        )}
      </div>
      </div>
    </div>,
    document.body,
  );
}

/* ---------- the caption drawn over the video, as the phone will draw it ---------- */

function CaptionPreview({ c, doc, t, u, selected, onPointerDown, hideHint }: { c: CapEdit; doc: CapDoc; t: number; u: number; selected: boolean; onPointerDown: (e: React.PointerEvent) => void; hideHint?: boolean }) {
  const type = c.font && c.font in FONT_SETS ? c.font : doc.font in FONT_SETS ? doc.font : "keynote";
  const set = FONT_SETS[type].set;
  const accent = accentOf(PALETTES.find((p) => p.name === (c.palette || doc.palette)));
  const key = c.key === undefined ? autoKey(c.words) : c.key;
  const calm = !!set.minimal;
  const size = (calm ? 80 : 104) * (c.size ?? 1) * u;
  const accentScale = calm ? 1 : Math.max(1.1, Math.min(1.4, (set.accentScale ?? 1.12) + 0.12));
  const pos = c.pos ?? { x: 0.5, y: 0.72, align: "center" as const };
  const tr = pos.align === "left" ? "translate(0,-50%)" : pos.align === "right" ? "translate(-100%,-50%)" : "translate(-50%,-50%)";
  const motion = c.motion ?? (calm ? "rise" : "pop");
  const anim = motion === "none" ? undefined : `${motion === "rise" ? "capRise" : motion === "stamp" ? "capStamp" : "capPop"} 180ms ease-out both`;
  return (
    <div
      onPointerDown={onPointerDown}
      className={`absolute max-w-[86%] cursor-grab select-none ${selected ? "rounded-[8px] outline outline-2 outline-offset-4 outline-teal" : ""}`}
      style={{ left: `${pos.x * 100}%`, top: `${pos.y * 100}%`, transform: tr, animation: anim, ["--tr" as string]: tr, textAlign: pos.align === "left" ? "left" : pos.align === "right" ? "right" : "center", lineHeight: 1.04 }}
    >
      {c.words.map((w, i) => {
        const isKey = i === key;
        const active = t >= (c.wordMs[i] ?? c.startMs) - 60 && t < (c.wordMs[i + 1] ?? c.endMs) - 30;
        const boxed = set.highlight && active;
        if (calm) {
          // Minimal: clean type on a soft shadow, unsaid words half-lit, the key word in a thin frame
          const said = t >= (c.wordMs[i] ?? c.startMs) - 60;
          return (
            <span
              key={i}
              style={{
                ...face(isKey ? set.accent : set.display),
                fontSize: `${size}px`,
                color: "#fff",
                opacity: said ? 1 : 0.55,
                textShadow: `0 ${size * 0.04}px ${size * 0.22}px rgba(0,0,0,.67)`,
                letterSpacing: isKey ? 0 : `${set.spacing}em`,
                display: "inline-block",
                position: "relative",
                outline: isKey ? `${Math.max(1.5, size * 0.035)}px solid ${accent}` : undefined,
                padding: isKey ? `0 ${size * 0.15}px` : undefined,
                marginRight: `${size * 0.24}px`,
                transition: "opacity 80ms",
              }}
            >
              {w}
            </span>
          );
        }
        return (
          <span
            key={i}
            style={{
              ...face(isKey ? set.accent : set.display),
              fontSize: `${isKey ? size * accentScale : size}px`,
              color: boxed ? "#0d0d11" : isKey || active ? accent : "#fff",
              background: boxed ? accent : undefined,
              borderRadius: boxed ? `${size * 0.16}px` : undefined,
              padding: boxed ? `0 ${size * 0.12}px` : undefined,
              WebkitTextStroke: boxed ? undefined : `${size * 0.15}px #060608`,
              paintOrder: "stroke fill",
              textShadow: `0 ${size * 0.05}px ${size * 0.14}px rgba(0,0,0,.6)`,
              letterSpacing: isKey ? 0 : `${set.spacing}em`,
              display: "inline-block",
              transform: active ? "scale(1.05)" : undefined,
              transition: "transform 80ms, color 80ms",
              marginRight: `${size * 0.24}px`,
              textTransform: type === "poster" || type === "condensed" ? "uppercase" : undefined,
            }}
          >
            {w}
          </span>
        );
      })}
      {!c.pos && selected && !hideHint && <span className="absolute left-1/2 top-full mt-3 -translate-x-1/2 whitespace-nowrap rounded-full bg-bg/80 px-2 py-0.5 text-[10px] text-ink-soft" style={{ WebkitTextStroke: 0 }}>Auto: moves around the face</span>}
    </div>
  );
}

/* ---------- editing one caption ---------- */

function Chips<T extends string>({ value, options, onChange, label }: { value: T; options: { id: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={o.id} type="button" role="radio" aria-checked={value === o.id} onClick={() => onChange(o.id)}
          className={`h-8 rounded-full border px-3 text-[12px] font-medium ${value === o.id ? "border-teal bg-teal text-on-accent" : "border-edge bg-surface text-ink-soft"}`}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

function Inspector({ c, doc, t, onChange, onSplit, canMerge, onMerge, onApplyAll, onApplyRest, onSyncHere }: {
  c: CapEdit;
  doc: CapDoc;
  t: number;
  onChange: (ch: Partial<CapEdit> | ((c: CapEdit) => CapEdit)) => void;
  onSplit: () => void;
  canMerge: boolean;
  onMerge: () => void;
  onApplyAll: () => void;
  onApplyRest: () => void;
  onSyncHere: () => void;
}) {
  const [text, setText] = useState(c.text);
  const key = c.key === undefined ? autoKey(c.words) : c.key;
  const spot = c.pos ? SPOTS.find((s) => s.pos && Math.abs(s.pos.x - c.pos!.x) < 0.02 && Math.abs(s.pos.y - c.pos!.y) < 0.02)?.id ?? "custom" : "auto";
  const canSplit = c.wordMs.some((w, i) => i > 0 && w >= t) && t > c.startMs;
  const row = "mt-5";
  return (
    <section className="mt-5 rounded-[20px] border border-edge bg-surface p-4" aria-label="This caption">
      <label className="block">
        <span className="label">WORDS</span>
        <input className="field mt-1.5" value={text} onChange={(e) => setText(e.target.value)} onBlur={() => text.trim() && text !== c.text && onChange((x) => retext(x, text))} />
      </label>

      <div className={row}>
        <p className="label mb-2">KEY WORD</p>
        <div className="flex flex-wrap gap-1.5">
          {c.words.map((w, i) => (
            <button key={i} type="button" aria-pressed={key === i} onClick={() => onChange({ key: i })}
              className={`h-8 rounded-full border px-3 text-[12px] ${key === i ? "border-teal bg-teal text-on-accent" : "border-edge bg-raised text-ink-soft"}`}>
              {w}
            </button>
          ))}
          <button type="button" aria-pressed={key === -1} onClick={() => onChange({ key: -1 })} className={`h-8 rounded-full border px-3 text-[12px] ${key === -1 ? "border-teal bg-teal text-on-accent" : "border-edge text-ink-faint"}`}>None</button>
          {c.key !== undefined && <button type="button" onClick={() => onChange({ key: undefined })} className="h-8 px-2 text-[12px] text-teal">Auto</button>}
        </div>
      </div>

      <div className={row}>
        <p className="label mb-2">PLACE</p>
        <Chips label="Place" value={spot} onChange={(id) => onChange({ pos: SPOTS.find((s) => s.id === id)?.pos })}
          options={[...SPOTS.map((s) => ({ id: s.id, label: s.label })), ...(spot === "custom" ? [{ id: "custom", label: "Custom" }] : [])]} />
        <p className="mt-2 text-[12px] text-ink-faint">Or drag the caption on the video to put it anywhere.</p>
      </div>

      <div className={row}>
        <p className="label mb-2">FONT</p>
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
          {["", ...Object.keys(FONT_SETS)].map((k) => {
            const on = (c.font ?? "") === k;
            const set = FONT_SETS[k || (doc.font in FONT_SETS ? doc.font : "keynote")].set;
            return (
              <button key={k || "clip"} type="button" aria-pressed={on} onClick={() => onChange({ font: k || undefined })}
                className={`flex h-[64px] w-[92px] shrink-0 flex-col justify-between rounded-[12px] border bg-[#1f2a33] p-2 text-left ${on ? "border-teal ring-1 ring-teal" : "border-edge"}`}>
                <span className="truncate text-[15px] leading-none text-white" style={face(set.display)}>
                  Aa <span style={{ ...face(set.accent), color: accentOf(PALETTES.find((p) => p.name === (c.palette || doc.palette))) }}>bc</span>
                </span>
                <span className="font-mono text-[9.5px] uppercase tracking-[0.05em] text-white/60">{k ? FONT_SETS[k].label : "Clip's"}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className={row}>
        <p className="label mb-2">COLOURS</p>
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
          {["", ...BASE_PALETTES.map((p) => p.name)].map((n) => {
            const on = (c.palette ?? "") === n;
            const p = PALETTES.find((x) => x.name === (n || doc.palette));
            return (
              <button key={n || "clip"} type="button" aria-pressed={on} aria-label={n || "Clip's colours"} onClick={() => onChange({ palette: n || undefined })}
                className={`relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full border ${on ? "border-teal ring-2 ring-teal ring-offset-2 ring-offset-surface" : "border-edge"}`}
                style={{ background: accentOf(p) }}>
                {!n && <span className="rounded-full bg-bg/75 px-1 text-[8.5px] font-semibold">CLIP</span>}
              </button>
            );
          })}
        </div>
      </div>

      <div className={row}>
        <p className="label mb-2">SIZE</p>
        <div className="flex items-center gap-3">
          <input type="range" min={0.6} max={1.6} step={0.05} value={c.size ?? 1} onChange={(e) => onChange({ size: Number(e.target.value) })} aria-label="Size" className="flex-1 accent-[var(--teal)]" />
          <span className="w-11 text-right font-mono text-[12px] text-ink-soft">{Math.round((c.size ?? 1) * 100)}%</span>
        </div>
      </div>

      <div className={row}>
        <p className="label mb-2">ENTRANCE</p>
        <Chips label="Entrance" value={c.motion ?? "auto"} onChange={(m) => onChange({ motion: m === "auto" ? undefined : m })} options={MOTIONS} />
      </div>

      <div className={row}>
        <p className="label mb-2">TIMING</p>
        <div className="grid grid-cols-2 gap-2 text-[12px]">
          {(["startMs", "endMs"] as const).map((k) => (
            <div key={k} className="flex items-center justify-between rounded-[12px] bg-raised px-2 py-1.5">
              <button type="button" aria-label={`${k === "startMs" ? "Start" : "End"} earlier`} onClick={() => onChange((x) => (k === "startMs" ? { ...x, startMs: Math.max(0, x.startMs - 100), wordMs: x.wordMs.map((w) => Math.max(0, w - 100)) } : { ...x, endMs: Math.max(x.startMs + 200, x.endMs - 100) }))} className="h-8 w-8 rounded-full text-[16px]">−</button>
              <span className="font-mono">{k === "startMs" ? "In" : "Out"} {clock(c[k])}</span>
              <button type="button" aria-label={`${k === "startMs" ? "Start" : "End"} later`} onClick={() => onChange((x) => (k === "startMs" ? { ...x, startMs: Math.min(x.endMs - 200, x.startMs + 100), wordMs: x.wordMs.map((w) => Math.min(x.endMs - 200, w + 100)) } : { ...x, endMs: x.endMs + 100 }))} className="h-8 w-8 rounded-full text-[16px]">+</button>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-3 rounded-[14px] border border-edge bg-raised p-3">
        <p className="text-[13px] font-medium">Out of sync?</p>
        <p className="mt-0.5 text-[12px] text-ink-soft">Play the video, pause the moment &ldquo;{c.words[0]}&rdquo; is said, then tap below. This caption and every one after it move to match.</p>
        <button type="button" onClick={onSyncHere} disabled={Math.abs(t - c.startMs) < 50} className="btn btn-sm mt-2.5 w-full border border-teal/50 bg-teal-tint text-teal">
          Start here at {clock(t)}{Math.abs(t - c.startMs) >= 50 ? ` (${t > c.startMs ? "+" : "−"}${(Math.abs(t - c.startMs) / 1000).toFixed(1)}s)` : ""}
        </button>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-2">
        <button type="button" disabled={!canSplit} onClick={onSplit} className="btn btn-ghost btn-sm">Split at playhead</button>
        <button type="button" disabled={!canMerge} onClick={onMerge} className="btn btn-ghost btn-sm">Merge with next</button>
        <button type="button" onClick={() => onChange({ hidden: !c.hidden })} className="btn btn-ghost btn-sm">{c.hidden ? "Show caption" : "Hide caption"}</button>
        <button type="button" onClick={() => onChange({ pos: undefined, font: undefined, palette: undefined, key: undefined, size: undefined, motion: undefined })} className="btn btn-ghost btn-sm">Reset look</button>
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <button type="button" onClick={onApplyRest} className="btn btn-sm border border-teal/50 bg-teal-tint text-teal">Apply look to the rest</button>
        <button type="button" onClick={onApplyAll} className="btn btn-sm border border-teal/50 bg-teal-tint text-teal">Apply look to all</button>
      </div>
    </section>
  );
}

/* ---------- the clip's own look, when no caption is selected ---------- */

function ClipLook({ doc, onChange, onReset }: { doc: CapDoc; onChange: (d: CapDoc) => void; onReset: () => void }) {
  const [confirm, setConfirm] = useState(false);
  const pal = useMemo(() => PALETTES.find((p) => p.name === doc.palette), [doc.palette]);
  return (
    <section className="mt-5 rounded-[20px] border border-edge bg-surface p-4" aria-label="Whole clip">
      <p className="text-[14px] font-semibold">Whole clip</p>
      <p className="mt-0.5 text-[12.5px] text-ink-soft">Tap a caption above (or on the video) to change just that one.</p>
      <p className="label mb-2 mt-4">MOVE ALL CAPTIONS</p>
      <div className="flex items-center justify-between rounded-[12px] bg-raised px-2 py-1.5 text-[12.5px]">
        <button type="button" onClick={() => onChange({ ...doc, caps: shift(doc.caps, 0, -250, doc.endMs - doc.startMs) })} className="h-9 rounded-full px-3">− Earlier</button>
        <span className="text-ink-soft">0.25s a tap</span>
        <button type="button" onClick={() => onChange({ ...doc, caps: shift(doc.caps, 0, 250, doc.endMs - doc.startMs) })} className="h-9 rounded-full px-3">Later +</button>
      </div>
      <p className="label mb-2 mt-4">FONT FOR EVERY CAPTION</p>
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
        {Object.keys(FONT_SETS).map((k) => {
          const set = FONT_SETS[k].set;
          return (
            <button key={k} type="button" aria-pressed={doc.font === k} onClick={() => onChange({ ...doc, font: k })}
              className={`flex h-[64px] w-[92px] shrink-0 flex-col justify-between rounded-[12px] border bg-[#1f2a33] p-2 text-left ${doc.font === k ? "border-teal ring-1 ring-teal" : "border-edge"}`}>
              <span className="truncate text-[15px] leading-none text-white" style={face(set.display)}>
                Aa <span style={{ ...face(set.accent), color: accentOf(pal) }}>bc</span>
              </span>
              <span className="font-mono text-[9.5px] uppercase tracking-[0.05em] text-white/60">{FONT_SETS[k].label}</span>
            </button>
          );
        })}
      </div>
      <p className="label mb-2 mt-4">COLOURS FOR EVERY CAPTION</p>
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
        {BASE_PALETTES.map((p) => (
          <button key={p.name} type="button" aria-pressed={doc.palette === p.name} aria-label={p.name} onClick={() => onChange({ ...doc, palette: p.name })}
            className={`h-10 w-10 shrink-0 rounded-full border ${doc.palette === p.name ? "border-teal ring-2 ring-teal ring-offset-2 ring-offset-surface" : "border-edge"}`}
            style={{ background: accentOf(p) }} />
        ))}
      </div>
      {confirm ? (
        <div className="mt-5 rounded-[16px] border border-danger/30 bg-coral-tint p-3.5" role="alertdialog" aria-label="Start over">
          <p className="text-[13px] font-medium">Drop all your caption edits and re-time them to the voice?</p>
          <div className="mt-3 flex gap-2">
            <button type="button" onClick={() => setConfirm(false)} className="btn btn-ghost btn-sm flex-1">Keep my edits</button>
            <button type="button" onClick={onReset} className="btn btn-sm flex-1 bg-danger text-white">Start over</button>
          </div>
        </div>
      ) : (
        <button type="button" onClick={() => setConfirm(true)} className="mt-5 text-[13px] text-ink-faint underline">Start over from the voice</button>
      )}
    </section>
  );
}
