"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BRIEF_DEFAULTS, type Brief, type GraphicRule } from "@/lib/brief";

function Toggle({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <label className="flex items-start justify-between gap-3 py-2">
      <span>
        <span className="block text-[14px]">{label}</span>
        {hint && <span className="block text-[12px] text-ink-faint">{hint}</span>}
      </span>
      <input type="checkbox" className="mt-1 h-5 w-5 accent-teal" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}

/** The standing video brief: how every video is cut, captioned, voiced and finished */
export default function BriefScreen() {
  const [b, setB] = useState<Brief>(BRIEF_DEFAULTS);
  const [loaded, setLoaded] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [spell, setSpell] = useState("");

  useEffect(() => {
    let on = true;
    fetch("/api/settings/brief/", { cache: "no-store" })
      .then((r) => r.json())
      .then((d: { brief?: Brief }) => {
        if (!on) return;
        if (d.brief) {
          setB(d.brief);
          setSpell(d.brief.spellings.join(", "));
        }
        setLoaded(true);
      })
      .catch(() => on && setNote("Couldn't load your brief. Check your connection."));
    return () => {
      on = false;
    };
  }, []);

  const set = <K extends keyof Brief>(k: K, v: Brief[K]) => setB((x) => ({ ...x, [k]: v }));
  const setRule = (i: number, r: Partial<GraphicRule>) => set("graphics", b.graphics.map((g, k) => (k === i ? { ...g, ...r } : g)));

  async function save() {
    setBusy(true);
    setNote(null);
    const body = { ...b, spellings: spell.split(/[,\n]/).map((s) => s.trim()).filter(Boolean) };
    const r = await fetch("/api/settings/brief/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    const d = r?.ok ? ((await r.json()) as { brief: Brief }) : null;
    if (d) {
      setB(d.brief);
      setSpell(d.brief.spellings.join(", "));
    }
    setNote(d ? "Saved. Every new video follows this brief." : "Couldn't save. Try again.");
    setBusy(false);
  }

  const chip = (on: boolean) => `rounded-full border px-3.5 py-1.5 text-[13px] ${on ? "border-teal bg-teal/10 font-semibold" : "border-edge bg-surface"}`;
  const field = "mt-1.5 w-full rounded-[14px] border border-edge bg-surface px-3 py-2.5 text-[14px]";

  return (
    <main className="mx-auto max-w-[640px] px-4 pb-32 pt-6">
      <Link href="/profile/" className="text-[13px] text-ink-faint">← Profile</Link>
      <h1 className="mt-2 text-[30px] font-bold leading-tight">Video brief</h1>
      <p className="mt-1 text-[13.5px] text-ink-soft">How every video is cut, captioned, voiced and finished. The hook and script come with each video; everything here applies to all of them.</p>

      <section className="mt-6" aria-labelledby="b-format">
        <h2 id="b-format" className="text-[16px] font-semibold">Format</h2>
        <div className="mt-2 flex flex-wrap gap-2">
          <button type="button" className={chip(b.format === "short")} onClick={() => set("format", "short")}>YouTube Short 9:16, about 45 s</button>
          <button type="button" className={chip(b.format === "long")} onClick={() => set("format", "long")}>Long-form 16:9</button>
        </div>
        {b.format === "long" && <p className="mt-1.5 text-[12px] text-ink-faint">Long-form isn&apos;t drawn yet; videos are still made as Shorts.</p>}
      </section>

      <section className="mt-6" aria-labelledby="b-style">
        <h2 id="b-style" className="text-[16px] font-semibold">Style</h2>
        <p className="text-[12.5px] text-ink-faint">&quot;my-style&quot;, or a reference and what to copy from it (captions, pacing, colour).</p>
        <textarea className={field} rows={2} value={b.style} onChange={(e) => set("style", e.target.value)} />
        <Toggle checked={b.stillFrame} onChange={(v) => set("stillFrame", v)} label="Still frame" hint="No camera zoom, pan or drifting background; only the content animates" />
      </section>

      <section className="mt-6" aria-labelledby="b-cut">
        <h2 id="b-cut" className="text-[16px] font-semibold">Cut</h2>
        <div className="mt-2 flex flex-wrap gap-2">
          {[1, 1.1, 1.15, 1.2, 1.3].map((v) => (
            <button key={v} type="button" className={chip(b.speed === v)} onClick={() => set("speed", v)}>{v === 1 ? "Normal speed" : `${v}x`}</button>
          ))}
        </div>
        <Toggle checked={b.tightPauses} onChange={(v) => set("tightPauses", v)} label="Tight pauses" hint="Long silences in your own recordings are trimmed" />
        <Toggle checked={b.laterTakeWins} onChange={(v) => set("laterTakeWins", v)} label="Later take wins" hint="When you say a line twice in a recording, the second one is kept" />
      </section>

      <section className="mt-6" aria-labelledby="b-graphics">
        <h2 id="b-graphics" className="text-[16px] font-semibold">Graphics</h2>
        <p className="text-[12.5px] text-ink-faint">When I say a word or phrase, show something.</p>
        {b.graphics.map((g, i) => (
          <div key={i} className="mt-2 rounded-[16px] border border-edge bg-surface p-3">
            <label className="block text-[12px] text-ink-faint">When I say
              <input className={field} value={g.when} onChange={(e) => setRule(i, { when: e.target.value })} placeholder="e.g. 10 reels" />
            </label>
            <label className="mt-2 block text-[12px] text-ink-faint">Show
              <input className={field} value={g.show} onChange={(e) => setRule(i, { show: e.target.value })} placeholder="e.g. a grid of 10 phone screens filling in" />
            </label>
            <button type="button" className="mt-2 text-[12.5px] text-danger" onClick={() => set("graphics", b.graphics.filter((_, k) => k !== i))}>Remove</button>
          </div>
        ))}
        <button type="button" className="btn btn-ghost btn-sm mt-2" onClick={() => set("graphics", [...b.graphics, { when: "", show: "" }])}>Add a rule</button>
        <Toggle checked={b.numbersBig} onChange={(v) => set("numbersBig", v)} label="Numbers as big animated text" />
      </section>

      <section className="mt-6" aria-labelledby="b-captions">
        <h2 id="b-captions" className="text-[16px] font-semibold">Captions</h2>
        <div className="mt-2 flex gap-2">
          {([3, 4] as const).map((n) => (
            <button key={n} type="button" className={chip(b.wordsPerCaption === n)} onClick={() => set("wordsPerCaption", n)}>{n} words per line</button>
          ))}
        </div>
        <Toggle checked={b.highlightKeyWords} onChange={(v) => set("highlightKeyWords", v)} label="Highlight key words" />
        <Toggle checked={b.teluguCaptions} onChange={(v) => set("teluguCaptions", v)} label="Telugu captions" hint="Captions use the Telugu script text exactly as written" />
      </section>

      <section className="mt-6" aria-labelledby="b-audio">
        <h2 id="b-audio" className="text-[16px] font-semibold">Audio</h2>
        <p className="text-[12.5px] text-ink-faint">Clean voice, music under it (pick music in AI services and costs), finished at a set loudness.</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {[-16, -14, -12].map((v) => (
            <button key={v} type="button" className={chip(b.lufs === v)} onClick={() => set("lufs", v)}>{v} LUFS{v === -14 ? " (YouTube)" : ""}</button>
          ))}
        </div>
        <div className="mt-2 flex flex-wrap gap-2">
          {(["none", "few", "normal"] as const).map((v) => (
            <button key={v} type="button" className={chip(b.sfx === v)} onClick={() => set("sfx", v)}>{v === "none" ? "No sound effects" : v === "few" ? "Few sound effects" : "Sound effect on every scene"}</button>
          ))}
        </div>
      </section>

      <section className="mt-6" aria-labelledby="b-spell">
        <h2 id="b-spell" className="text-[16px] font-semibold">Spellings</h2>
        <p className="text-[12.5px] text-ink-faint">Brand, tool and people names, separated by commas.</p>
        <textarea className={field} rows={2} value={spell} onChange={(e) => setSpell(e.target.value)} placeholder="e.g. Rupantar, HyperFrames, Mohan Krishna" />
      </section>

      <section className="mt-6" aria-labelledby="b-cta">
        <h2 id="b-cta" className="text-[16px] font-semibold">Call to action</h2>
        <input className={field} value={b.cta} onChange={(e) => set("cta", e.target.value)} placeholder="Follow for more" />
      </section>

      <section className="mt-6" aria-labelledby="b-process">
        <h2 id="b-process" className="text-[16px] font-semibold">Process</h2>
        <Toggle checked={b.approveStyleFrames} onChange={(v) => set("approveStyleFrames", v)} label="Show me the plan and 3 style frames first" hint="The full video is drawn only after you OK them. A QA sheet comes with the final video." />
      </section>

      {note && <p role="status" className="mt-5 rounded-[14px] bg-raised px-3.5 py-2.5 text-[13px] text-ink-soft">{note}</p>}
      <button type="button" className="btn btn-teal mt-5 w-full" disabled={busy || !loaded} onClick={save}>{busy ? "Saving…" : "Save brief"}</button>
    </main>
  );
}
