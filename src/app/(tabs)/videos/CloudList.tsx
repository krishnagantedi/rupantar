"use client";

import { useEffect, useState } from "react";
import { IconPlay } from "@/components/icons";
import { cloudVideos, deleteCloud, type CloudVideo } from "@/lib/sync";

const len = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.round((ms % 60000) / 1000)).padStart(2, "0")}`;

/** In the app: videos kept in this account that aren't on this phone (made on the website, another phone, or before a reinstall) */
export function CloudList({ hereIds }: { hereIds: string[] }) {
  const [list, setList] = useState<CloudVideo[] | null>(null);
  const [open, setOpen] = useState<CloudVideo | null>(null);
  useEffect(() => {
    const load = () => cloudVideos().then(setList);
    load();
    window.addEventListener("rupantar-cloud", load);
    return () => window.removeEventListener("rupantar-cloud", load);
  }, []);
  const here = new Set(hereIds.map((id) => `app-${id}`));
  const shown = (list ?? []).filter((v) => !here.has(v.local_id));
  if (!shown.length) return null;
  return (
    <section className="mt-9" aria-labelledby="elsewhere">
      <h2 id="elsewhere" className="h-card">Saved in your account</h2>
      <p className="mt-0.5 text-[12.5px] text-ink-faint">Made on the website, another phone, or before you reinstalled</p>
      <ul className="mt-3 grid grid-cols-2 gap-x-3 gap-y-5">
        {shown.map((v) => (
          <li key={v.id}>
            <button type="button" onClick={() => setOpen(v)} className="group block w-full text-left" aria-label={`Open ${v.title}`}>
              <div className="relative aspect-[9/16] overflow-hidden rounded-[18px] border border-edge bg-raised">
                {v.thumb && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={v.thumb} alt="" className="h-full w-full object-cover" />
                )}
                <span className={`absolute left-2 top-2 rounded-full px-2 py-0.5 text-[10.5px] font-medium text-on-accent ${v.kind === "ai" ? "bg-plum" : "bg-teal"}`}>{v.kind === "ai" ? "AI video" : "Clip"}</span>
                <span className="absolute bottom-3 right-3 flex h-9 w-9 items-center justify-center rounded-full bg-bg/70 text-ink backdrop-blur"><IconPlay size={15} /></span>
              </div>
              <p className="mt-2 line-clamp-2 text-[13.5px] font-semibold leading-snug">{v.title}</p>
              <p className="mt-0.5 truncate text-[12px] text-ink-faint">{v.project_title} · {len(v.duration_ms)}</p>
            </button>
          </li>
        ))}
      </ul>
      {open && (
        <div className="fixed inset-0 z-50 flex flex-col bg-bg px-4 pb-[max(16px,env(safe-area-inset-bottom))] pt-[max(12px,env(safe-area-inset-top))]" role="dialog" aria-modal="true" aria-label={open.title}>
          <div className="flex justify-end">
            <button type="button" onClick={() => setOpen(null)} aria-label="Close" className="flex h-10 w-10 items-center justify-center rounded-full bg-surface text-[20px] leading-none">×</button>
          </div>
          <video src={open.url} controls autoPlay playsInline className="mx-auto mt-3 aspect-[9/16] min-h-0 flex-1 rounded-[22px] bg-black" />
          <p className="mt-4 line-clamp-2 text-[17px] font-semibold">{open.title}</p>
          <div className="mt-3 flex gap-2">
            <a href={open.url} download className="btn btn-teal btn-sm flex-1">Save</a>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => { deleteCloud(open.id); setOpen(null); }}>Delete</button>
          </div>
        </div>
      )}
    </section>
  );
}
