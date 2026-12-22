"use client";

import { useState } from "react";
import { IconCheck, IconCopy, IconDownload, IconRedo } from "@/components/icons";
import { coverPage } from "@/lib/studio/page";
import type { StudioState } from "@/lib/studio/state";
import { StudioStill } from "./StudioPlayer";

const H2 = "text-[19px] font-semibold tracking-[-0.025em]";
const POSES = [["shocked", "Shocked"], ["think", "Thinking"], ["point", "Pointing"], ["sad", "Worried"], ["cheer", "Cheering"]] as const;
const TONES = [["dark", "Black"], ["paper", "Paper"], ["red", "Red"]] as const;

function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" className="btn btn-ghost btn-sm" onClick={async () => { try { await navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 1400); } catch {} }}>
      {done ? <IconCheck size={15} /> : <IconCopy size={15} />} {done ? "Copied" : label}
    </button>
  );
}

function Block({ title, text, onChange, rows = 4 }: { title: string; text: string; onChange: (t: string) => void; rows?: number }) {
  return (
    <section className="mt-8">
      <div className="flex items-center justify-between"><h2 className={H2}>{title}</h2><CopyButton text={text} /></div>
      <textarea aria-label={title} className="field mt-3 resize-y py-3 text-[14px] leading-relaxed" rows={rows} value={text} onChange={(e) => onChange(e.target.value)} />
    </section>
  );
}

/** Titles, cover, description, comment and captions for a finished Short */
export function StudioKitView({ state, set, app, onAgain }: { state: StudioState; set: (p: Partial<StudioState>) => void; app: boolean; onAgain: () => void }) {
  const kit = state.kit!;
  const words = [...new Set([...kit.covers, ...state.textHooks])].filter((c) => c.split(/\s+/).length <= 5).slice(0, 5);
  const [cover, setCover] = useState(words[0] ?? "WAIT, WHAT?");
  const [pose, setPose] = useState<string>("shocked");
  const [tone, setTone] = useState<"dark" | "paper" | "red">("dark");
  const [saved, setSaved] = useState("");
  const html = coverPage(cover, { tone, pose });
  const edit = (p: Partial<typeof kit>) => set({ kit: { ...kit, ...p } });

  async function saveCover() {
    setSaved("Saving…");
    try {
      const { Clips } = await import("@/lib/native/clips");
      await Clips.savePicture({ baseUrl: window.location.origin, html, name: `cover-${cover.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "short"}` });
      setSaved("Saved to your gallery, in Pictures, Rupantar.");
    } catch (e) {
      setSaved((e as { code?: string }).code === "UNIMPLEMENTED" ? "Install the newest Rupantar app to save covers." : (e as Error).message || "The cover couldn't be saved. Try again.");
    }
  }

  return (
    <div className="mt-6">
      <section>
        <h2 className={H2}>Title</h2>
        <p className="mt-1 text-[13px] text-ink-soft">The one you pick is used when you post to YouTube.</p>
        <div className="mt-3 space-y-2" role="radiogroup" aria-label="Title">
          {kit.titles.map((t) => {
            const on = state.title === t.text;
            return (
              <button key={t.text} type="button" role="radio" aria-checked={on} onClick={() => set({ title: t.text })} className={`flex w-full items-start gap-3 rounded-[18px] border p-3.5 text-left ${on ? "border-teal bg-teal-tint" : "border-edge bg-surface"}`}>
                <span className="min-w-0 flex-1"><span className="block text-[14.5px] font-semibold leading-snug">{t.text}</span>{on && t.issues.length > 0 && <span className="mt-1 block text-[12.5px] text-ink-soft">{t.issues.join(". ")}</span>}</span>
                <span className="font-mono text-[12px] text-ink-faint" title="Title score out of 100">{t.score}</span>
              </button>
            );
          })}
        </div>
        <input aria-label="Title" className="field mt-2" value={state.title ?? ""} maxLength={100} onChange={(e) => set({ title: e.target.value })} />
      </section>

      <section className="mt-9">
        <h2 className={H2}>Cover</h2>
        <div className="mt-3 grid grid-cols-[132px_1fr] gap-4">
          <StudioStill html={html} at={1.5} label={`Cover: ${cover}`} className="rounded-[14px] border border-edge" />
          <div className="min-w-0 space-y-4">
            <div className="flex flex-wrap gap-2" role="group" aria-label="Cover colour">{TONES.map(([id, l]) => <button key={id} type="button" className="chip" aria-pressed={tone === id} onClick={() => setTone(id)}>{l}</button>)}</div>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Expression">{POSES.map(([id, l]) => <button key={id} type="button" className="chip" aria-pressed={pose === id} onClick={() => setPose(id)}>{l}</button>)}</div>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Cover words">{words.map((w) => <button key={w} type="button" className="chip" aria-pressed={cover === w} onClick={() => setCover(w)}>{w}</button>)}</div>
        <input aria-label="Cover words" className="field mt-2" value={cover} maxLength={36} onChange={(e) => setCover(e.target.value.toUpperCase())} />
        {app ? <button type="button" className="btn btn-ghost btn-sm mt-3" onClick={saveCover} disabled={!cover.trim() || saved === "Saving…"}><IconDownload size={15} /> Save the cover</button> : <p className="mt-2 text-[12.5px] text-ink-faint">Save it from the Rupantar app on your phone.</p>}
        {saved && <p role="status" className="mt-2 text-[12.5px] text-ink-soft">{saved}</p>}
      </section>

      <Block title="Description" text={kit.description} rows={9} onChange={(description) => edit({ description })} />
      <Block title="Pinned comment" text={kit.pinned} rows={2} onChange={(pinned) => edit({ pinned })} />
      <Block title="Search tags" text={kit.tags.join(", ")} rows={3} onChange={(t) => edit({ tags: t.split(",").map((x) => x.trimStart()) })} />
      <Block title="Instagram caption" text={kit.instagram} rows={7} onChange={(instagram) => edit({ instagram })} />
      {kit.x && <Block title="Post for X" text={kit.x} rows={4} onChange={(x) => edit({ x })} />}
      <button type="button" className="btn btn-ghost btn-sm mt-8" onClick={onAgain}><IconRedo size={15} /> Write all of it again</button>
    </div>
  );
}
