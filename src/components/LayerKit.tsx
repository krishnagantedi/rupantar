"use client";

import { useEffect, useRef, useState } from "react";
import { type CapDoc, type Layer, type LayerFit, newId } from "@/lib/captionDoc";
import { getAsset, putAsset } from "@/lib/web/library";

/* B-roll pictures and videos, text and music over a clip (website editor) */

/** An object URL for a stored picture, video or song */
export function useAssetUrl(id: string | undefined) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!id) return;
    let u: string | null = null;
    let alive = true;
    getAsset(id).then((a) => {
      if (!a || !alive) return;
      u = URL.createObjectURL(a.blob);
      setUrl(u);
    });
    return () => {
      alive = false;
      if (u) URL.revokeObjectURL(u);
      setUrl(null);
    };
  }, [id]);
  return url;
}

const mediaLength = (file: File) =>
  new Promise<number>((resolve) => {
    const v = document.createElement("video");
    v.preload = "metadata";
    v.src = URL.createObjectURL(file);
    v.onloadedmetadata = () => {
      resolve(Math.round((v.duration || 4) * 1000));
      URL.revokeObjectURL(v.src);
    };
    v.onerror = () => resolve(4000);
  });

/** Buttons that add a layer at the playhead */
export function AddLayers({ doc, t, onChange, onSelect }: { doc: CapDoc; t: number; onChange: (d: CapDoc) => void; onSelect: (id: string | null) => void }) {
  const pic = useRef<HTMLInputElement>(null);
  const song = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const len = doc.endMs - doc.startMs;
  const add = (l: Layer) => {
    onChange({ ...doc, layers: [...(doc.layers ?? []), l] });
    onSelect(l.id);
  };
  const btn = "h-9 rounded-full border border-edge bg-surface px-3.5 text-[12.5px] font-medium disabled:opacity-40";
  return (
    <div className="mt-3 flex flex-wrap gap-1.5">
      <input ref={pic} type="file" accept="image/*,video/*" className="hidden" onChange={async (e) => {
        const f = e.target.files?.[0];
        e.target.value = "";
        if (!f) return;
        setBusy(true);
        const video = f.type.startsWith("video");
        const a = await putAsset(f);
        const dur = video ? Math.min(6000, await mediaLength(f)) : 3000;
        const start = Math.min(t, Math.max(0, len - 1000));
        add({ id: newId(), kind: "media", asset: a.id, name: f.name, video, startMs: start, endMs: Math.min(len, start + dur), fit: video ? "full" : "card" });
        setBusy(false);
      }} />
      <input ref={song} type="file" accept="audio/*" className="hidden" onChange={async (e) => {
        const f = e.target.files?.[0];
        e.target.value = "";
        if (!f) return;
        const a = await putAsset(f);
        onChange({ ...doc, music: { asset: a.id, name: f.name, volume: 0.25, duck: true } });
        onSelect("music");
      }} />
      <button type="button" className={btn} disabled={busy} onClick={() => pic.current?.click()}>+ Picture or video</button>
      <button type="button" className={btn} onClick={() => add({ id: newId(), kind: "text", text: "Your text", startMs: Math.min(t, Math.max(0, len - 1000)), endMs: Math.min(len, t + 2500), x: 0.5, y: 0.2, size: 1, style: "title" })}>+ Text</button>
      <button type="button" className={btn} onClick={() => (doc.music ? onSelect("music") : song.current?.click())}>{doc.music ? "Music" : "+ Music"}</button>
    </div>
  );
}

/** One row per layer under the clip's track: drag to move, drag the ends to change when it shows */
export function LayerLanes({ doc, sel, onSelect, onChange, onSeek }: { doc: CapDoc; sel: string | null; onSelect: (id: string | null) => void; onChange: (d: CapDoc) => void; onSeek: (ms: number) => void }) {
  const len = doc.endMs - doc.startMs;
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: string; mode: "move" | "start" | "end"; at: number; a: number; b: number } | null>(null);
  const layers = doc.layers ?? [];
  if (!layers.length && !doc.music) return null;
  const ms = (x: number) => {
    const r = box.current!.getBoundingClientRect();
    return ((x - r.left) / r.width) * len;
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dt = Math.round((ms(e.clientX) - d.at) / 50) * 50;
    let a = d.a, b = d.b;
    if (d.mode === "move") {
      const shift = Math.max(-a, Math.min(len - b, dt));
      a += shift;
      b += shift;
    } else if (d.mode === "start") a = Math.max(0, Math.min(b - 400, a + dt));
    else b = Math.min(len, Math.max(a + 400, b + dt));
    onChange({ ...doc, layers: layers.map((l) => (l.id === d.id ? { ...l, startMs: a, endMs: b } : l)) });
    onSeek(d.mode === "end" ? b - 50 : a);
  };
  const tone = (l: Layer) => (l.kind === "text" ? "border-amber bg-amber-tint text-amber" : "border-plum bg-plum-tint text-plum");
  return (
    <div ref={box} className="mt-2 flex flex-col gap-1 touch-none select-none" onPointerMove={move} onPointerUp={() => (drag.current = null)} onPointerCancel={() => (drag.current = null)}>
      {layers.map((l) => (
        <div key={l.id} className="relative h-7 rounded-[8px] bg-raised/60">
          <div
            role="button"
            tabIndex={0}
            aria-label={`${l.kind === "text" ? "Text" : l.video ? "Video" : "Picture"}: ${l.kind === "text" ? l.text : l.name}`}
            onPointerDown={(e) => {
              e.currentTarget.parentElement!.parentElement!.setPointerCapture(e.pointerId);
              const r = e.currentTarget.getBoundingClientRect();
              const mode = e.clientX - r.left < 12 ? "start" : r.right - e.clientX < 12 ? "end" : "move";
              drag.current = { id: l.id, mode, at: ms(e.clientX), a: l.startMs, b: l.endMs };
              onSelect(l.id);
            }}
            className={`absolute inset-y-0 flex cursor-grab items-center overflow-hidden rounded-[8px] border px-3 text-[11px] font-medium ${tone(l)} ${sel === l.id ? "ring-2 ring-ink" : ""}`}
            style={{ left: `${(l.startMs / len) * 100}%`, width: `${((l.endMs - l.startMs) / len) * 100}%` }}
          >
            <span className="truncate">{l.kind === "text" ? `T  ${l.text}` : `${l.video ? "▶" : "▣"}  ${l.name}`}</span>
            <span className="absolute inset-y-1 left-0.5 w-1 rounded bg-current opacity-50" />
            <span className="absolute inset-y-1 right-0.5 w-1 rounded bg-current opacity-50" />
          </div>
        </div>
      ))}
      {doc.music && (
        <button type="button" onClick={() => onSelect("music")} className={`h-7 truncate rounded-[8px] border border-teal bg-teal-tint px-3 text-left text-[11px] font-medium text-teal ${sel === "music" ? "ring-2 ring-ink" : ""}`}>
          ♫  {doc.music.name}
        </button>
      )}
    </div>
  );
}

const FITS: { id: LayerFit; label: string }[] = [
  { id: "full", label: "Full screen" },
  { id: "top", label: "Top half" },
  { id: "card", label: "Card" },
];

/** Settings for the chosen layer or the music */
export function LayerInspector({ doc, id, onChange, onClose }: { doc: CapDoc; id: string; onChange: (d: CapDoc) => void; onClose: () => void }) {
  const chip = (on: boolean) => `h-8 rounded-full border px-3 text-[12px] font-medium ${on ? "border-teal bg-teal text-on-accent" : "border-edge bg-surface text-ink-soft"}`;
  const head = (title: string) => (
    <div className="flex items-center justify-between">
      <span className="text-[15px] font-semibold">{title}</span>
      <button type="button" onClick={onClose} className="text-[12.5px] text-ink-soft">Done</button>
    </div>
  );
  if (id === "music") {
    const m = doc.music;
    if (!m) return null;
    const set = (ch: Partial<typeof m>) => onChange({ ...doc, music: { ...m, ...ch } });
    return (
      <section className="mt-5 rounded-[20px] border border-edge bg-surface p-4" aria-label="Music">
        {head("Music")}
        <p className="mt-1 truncate text-[12.5px] text-ink-faint">{m.name}</p>
        <label className="mt-4 block">
          <span className="label">VOLUME</span>
          <input type="range" min={0} max={1} step={0.05} value={m.volume} onChange={(e) => set({ volume: Number(e.target.value) })} className="mt-2 w-full accent-[var(--teal)]" />
        </label>
        <label className="mt-4 flex items-center gap-3">
          <input type="checkbox" checked={m.duck} onChange={(e) => set({ duck: e.target.checked })} className="h-4 w-4 accent-[var(--teal)]" />
          <span className="text-[13px]">Quieter while you speak</span>
        </label>
        <button type="button" onClick={() => { onChange({ ...doc, music: undefined }); onClose(); }} className="btn btn-ghost btn-sm mt-5">Remove music</button>
      </section>
    );
  }
  const l = (doc.layers ?? []).find((x) => x.id === id);
  if (!l) return null;
  const set = (ch: Partial<Layer>) => onChange({ ...doc, layers: (doc.layers ?? []).map((x) => (x.id === id ? ({ ...x, ...ch } as Layer) : x)) });
  const remove = () => {
    onChange({ ...doc, layers: (doc.layers ?? []).filter((x) => x.id !== id) });
    onClose();
  };
  return (
    <section className="mt-5 rounded-[20px] border border-edge bg-surface p-4" aria-label="Layer">
      {head(l.kind === "text" ? "Text" : l.video ? "Video" : "Picture")}
      {l.kind === "media" ? (
        <>
          <p className="mt-1 truncate text-[12.5px] text-ink-faint">{l.name}</p>
          <p className="label mb-2 mt-4">HOW IT SHOWS</p>
          <div className="flex flex-wrap gap-1.5">
            {FITS.map((f) => (
              <button key={f.id} type="button" className={chip(l.fit === f.id)} onClick={() => set({ fit: f.id })}>{f.label}</button>
            ))}
          </div>
        </>
      ) : (
        <>
          <label className="mt-3 block">
            <span className="label">WORDS</span>
            <textarea className="field mt-1.5 min-h-[70px]" value={l.text} onChange={(e) => set({ text: e.target.value })} />
          </label>
          <p className="label mb-2 mt-4">STYLE</p>
          <div className="flex flex-wrap gap-1.5">
            {(["title", "box", "plain"] as const).map((s) => (
              <button key={s} type="button" className={chip(l.style === s)} onClick={() => set({ style: s })}>{s === "title" ? "Big title" : s === "box" ? "White box" : "Plain"}</button>
            ))}
          </div>
          <label className="mt-4 block">
            <span className="label">SIZE</span>
            <input type="range" min={0.6} max={1.6} step={0.05} value={l.size} onChange={(e) => set({ size: Number(e.target.value) })} className="mt-2 w-full accent-[var(--teal)]" />
          </label>
          <p className="mt-2 text-[12px] text-ink-faint">Drag the text on the video to place it.</p>
        </>
      )}
      <p className="mt-4 font-mono text-[11.5px] text-ink-faint">Shows {(l.startMs / 1000).toFixed(1)}s to {(l.endMs / 1000).toFixed(1)}s. Drag it on the timeline.</p>
      <button type="button" onClick={remove} className="btn btn-ghost btn-sm mt-4">Remove</button>
    </section>
  );
}

/** Whole-video edits: how parts join and zooms on key words */
export function VideoLook({ doc, onChange }: { doc: CapDoc; onChange: (d: CapDoc) => void }) {
  const chip = (on: boolean) => `h-8 rounded-full border px-3 text-[12px] font-medium ${on ? "border-teal bg-teal text-on-accent" : "border-edge bg-surface text-ink-soft"}`;
  return (
    <section className="mt-5 rounded-[20px] border border-edge bg-surface p-4" aria-label="Video">
      <p className="text-[15px] font-semibold">Video</p>
      <p className="label mb-2 mt-4">WHERE PARTS MEET</p>
      <div className="flex flex-wrap gap-1.5">
        {([["cut", "Cut"], ["fade", "Fade"], ["flash", "Flash"], ["zoom", "Zoom"]] as const).map(([id, label]) => (
          <button key={id} type="button" className={chip((doc.transition ?? "cut") === id)} onClick={() => onChange({ ...doc, transition: id })}>{label}</button>
        ))}
      </div>
      <p className="label mb-2 mt-4">ZOOM IN ON KEY WORDS</p>
      <div className="flex flex-wrap gap-1.5">
        {([["off", "Off"], ["subtle", "Subtle"], ["strong", "Strong"]] as const).map(([id, label]) => (
          <button key={id} type="button" className={chip((doc.zoom ?? "off") === id)} onClick={() => onChange({ ...doc, zoom: id })}>{label}</button>
        ))}
      </div>
    </section>
  );
}

/** The layers drawn over the preview, as the finished clip will show them */
export function PreviewLayers({ layers, t, playing, u, onDragText }: { layers: Layer[]; t: number; playing: boolean; u: number; onDragText: (id: string, e: React.PointerEvent) => void }) {
  return (
    <>
      {layers.map((l) => {
        if (t < l.startMs || t >= l.endMs) return null;
        return l.kind === "text" ? (
          <div
            key={l.id}
            onPointerDown={(e) => onDragText(l.id, e)}
            className="absolute z-10 max-w-[88%] -translate-x-1/2 -translate-y-1/2 cursor-grab whitespace-pre-line text-center font-extrabold leading-[1.15]"
            style={{
              left: `${l.x * 100}%`,
              top: `${l.y * 100}%`,
              fontSize: `${(l.style === "title" ? 88 : l.style === "box" ? 70 : 60) * l.size * u}px`,
              fontWeight: l.style === "plain" ? 600 : 800,
              color: l.style === "box" ? "#0d0d11" : "#fff",
              background: l.style === "box" ? "#fff" : undefined,
              borderRadius: l.style === "box" ? `${24 * u}px` : undefined,
              padding: l.style === "box" ? `${18 * u}px ${30 * u}px` : undefined,
              textShadow: l.style === "box" ? undefined : "0 2px 10px rgba(0,0,0,.7)",
            }}
          >
            {l.text}
          </div>
        ) : (
          <PreviewMedia key={l.id} l={l} t={t} playing={playing} />
        );
      })}
    </>
  );
}

function PreviewMedia({ l, t, playing }: { l: Extract<Layer, { kind: "media" }>; t: number; playing: boolean }) {
  const url = useAssetUrl(l.asset);
  const v = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const el = v.current;
    if (!el) return;
    const want = (t - l.startMs) / 1000;
    if (playing) {
      if (Math.abs(el.currentTime - want) > 0.3) el.currentTime = want;
      if (el.paused) el.play().catch(() => {});
    } else {
      el.pause();
      el.currentTime = want;
    }
  }, [t, playing, l.startMs]);
  if (!url) return null;
  const media = l.video ? <video ref={v} src={url} muted playsInline className="h-full w-full object-cover" /> : (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt="" className="h-full w-full object-cover" />
  );
  if (l.fit === "full") return <div className="pointer-events-none absolute inset-0 z-[5]">{media}</div>;
  if (l.fit === "top") return <div className="pointer-events-none absolute inset-x-0 top-0 z-[5] h-1/2">{media}</div>;
  return <div className="pointer-events-none absolute left-[8%] top-[12%] z-[5] aspect-[4/3] w-[84%] overflow-hidden rounded-[10px] border-[3px] border-white shadow-xl">{media}</div>;
}
