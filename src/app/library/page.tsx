"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import catalog from "@/lib/hyperframes-catalog.json";

type Item = { name: string; type: string; title: string; description: string; tags: string[]; w: number | null; h: number | null; duration: number | null; entry: string | null; preview: { video?: string; poster?: string }; gpu: boolean };
const ITEMS = catalog.items as Item[];
const FILTERS = [
  ["all", "All"], ["transition", "Transitions"], ["typography", "Text"], ["data", "Charts and data"], ["captions", "Captions"],
  ["background", "Backgrounds"], ["overlay", "Overlays"], ["map", "Maps"], ["mock-ui", "App screens"], ["3d", "3D"],
] as const;

/** Every HyperFrames scene and animation Rupantar can use, with its preview */
export default function Library() {
  const [tag, setTag] = useState<string>("all");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<Item | null>(null);
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return ITEMS.filter((i) => (tag === "all" || i.tags.includes(tag) || (tag === "map" && /map/.test(i.name))) && (!s || `${i.title} ${i.description} ${i.tags.join(" ")}`.toLowerCase().includes(s)));
  }, [tag, q]);

  return (
    <main className="mx-auto max-w-[760px] px-4 pb-28 pt-6">
      <Link href="/profile/" className="text-[13px] text-ink-faint">← Profile</Link>
      <h1 className="mt-2 text-[30px] font-bold leading-tight">Scene library</h1>
      <p className="mt-1 text-[13.5px] text-ink-soft">
        {ITEMS.length} animated scenes, transitions and effects from HyperFrames (Apache-2.0), ready for your videos. {ITEMS.filter((i) => i.gpu).length} use 3D graphics and may not draw on every phone.
      </p>
      <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search, e.g. chart, map, glitch" aria-label="Search the scene library" className="mt-4 w-full rounded-[14px] border border-edge bg-surface px-4 py-3 text-[16px]" />
      <div className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1">
        {FILTERS.map(([k, label]) => (
          <button key={k} type="button" onClick={() => setTag(k)} className={`shrink-0 rounded-full border px-3.5 py-2 text-[13px] font-semibold ${tag === k ? "border-teal bg-teal text-bg" : "border-edge bg-surface"}`}>
            {label}
          </button>
        ))}
      </div>
      <p className="mt-3 text-[12.5px] text-ink-faint">{shown.length} shown</p>
      <ul className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {shown.map((i) => (
          <li key={i.name}>
            <button type="button" onClick={() => setOpen(i)} className="block w-full overflow-hidden rounded-[16px] border border-edge bg-surface text-left">
              {i.preview.poster ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={i.preview.poster} alt="" loading="lazy" className="aspect-video w-full bg-raised object-cover" />
              ) : (
                <div className="flex aspect-video w-full items-center justify-center bg-raised text-[12px] text-ink-faint">{i.type === "component" ? "Building block" : "No preview"}</div>
              )}
              <div className="p-2.5">
                <p className="line-clamp-1 text-[13px] font-semibold">{i.title}</p>
                <p className="mt-0.5 text-[11.5px] text-ink-faint">{i.type === "block" ? `Scene${i.duration ? ` · ${Math.round(i.duration)} s` : ""}` : "Building block"}{i.w && i.h ? ` · ${i.w > i.h ? "landscape" : i.w < i.h ? "vertical" : "square"}` : ""}</p>
              </div>
            </button>
          </li>
        ))}
      </ul>
      {open && (
        <div role="dialog" aria-modal="true" aria-label={open.title} className="fixed inset-0 z-50 overflow-y-auto bg-bg/95 p-4" onClick={() => setOpen(null)}>
          <div className="mx-auto max-w-[560px]" onClick={(e) => e.stopPropagation()}>
            <button type="button" onClick={() => setOpen(null)} className="btn btn-ghost btn-sm">Close</button>
            {open.preview.video ? (
              <video src={open.preview.video} poster={open.preview.poster} autoPlay loop muted playsInline className="mt-3 w-full rounded-[16px] bg-black" />
            ) : open.preview.poster ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={open.preview.poster} alt="" className="mt-3 w-full rounded-[16px]" />
            ) : null}
            <h2 className="mt-3 text-[20px] font-bold">{open.title}</h2>
            <p className="mt-1 text-[14px] text-ink-soft">{open.description}</p>
            <p className="mt-2 text-[12px] text-ink-faint">{open.tags.join(", ")}{open.gpu ? " · uses 3D graphics" : ""}</p>
          </div>
        </div>
      )}
    </main>
  );
}
