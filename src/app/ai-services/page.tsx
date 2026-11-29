"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { STEPS, DEFAULTS, type Choices, type Step } from "@/lib/choices";

type Row = { label: string; inr: number; count?: number };
type Data = { choices: Choices; month: string; total: number; byKind: Row[]; byPart: Row[] };
const rs = (n: number) => `₹${n.toLocaleString("en-IN", { maximumFractionDigits: n < 10 ? 2 : 0 })}`;

/** Pick the service for each step of a video, see what each costs, and where this month's money went */
export default function AiServices() {
  const [data, setData] = useState<Data | null>(null);
  const [choices, setChoices] = useState<Choices>(DEFAULTS);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    let on = true;
    fetch("/api/settings/choices/", { cache: "no-store" })
      .then((r) => r.json())
      .then((d: Data) => {
        if (!on) return;
        setData(d);
        if (d.choices) setChoices(d.choices);
      })
      .catch(() => on && setNote("Couldn't load your settings. Check your connection."));
    return () => {
      on = false;
    };
  }, []);

  async function pick(step: Step, id: string) {
    const next = { ...choices, [step]: id };
    setChoices(next);
    setNote(null);
    const r = await fetch("/api/settings/choices/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(next) }).catch(() => null);
    setNote(r?.ok ? "Saved. New videos use this from now on." : "Couldn't save. Try again.");
  }

  const max = Math.max(1, ...(data?.byPart ?? []).map((p) => p.inr));
  return (
    <main className="mx-auto max-w-[640px] px-4 pb-28 pt-6">
      <Link href="/profile/" className="text-[13px] text-ink-faint">← Profile</Link>
      <h1 className="mt-2 text-[30px] font-bold leading-tight">AI services and costs</h1>
      <p className="mt-1 text-[13.5px] text-ink-soft">Choose which service does each step. Costs are approximate. If a chosen service fails, Rupantar falls back so the video still gets made.</p>

      <section className="mt-5 rounded-[20px] border border-edge bg-surface p-4" aria-labelledby="spent">
        <h2 id="spent" className="h-card">This month: {data ? rs(data.total) : "…"}</h2>
        <p className="mt-0.5 text-[12.5px] text-ink-faint">Where the money went, by step</p>
        <ul className="mt-3 space-y-2">
          {(data?.byPart ?? []).map((p) => (
            <li key={p.label}>
              <div className="flex justify-between text-[13.5px]"><span>{p.label}</span><span className="tabular-nums">{rs(p.inr)}</span></div>
              <div className="mt-1 h-2 rounded-full bg-raised"><div className="h-2 rounded-full bg-teal" style={{ width: `${(p.inr / max) * 100}%` }} /></div>
            </li>
          ))}
          {data && !data.byPart.length && <li className="text-[13px] text-ink-soft">Nothing spent yet this month.</li>}
        </ul>
        {data && data.byKind.length > 0 && (
          <>
            <p className="mt-4 text-[12.5px] text-ink-faint">By what you made</p>
            <ul className="mt-1 divide-y divide-edge text-[13.5px]">
              {data.byKind.map((k) => (
                <li key={k.label} className="flex justify-between py-1.5"><span>{k.label} {k.count ? <span className="text-ink-faint">× {k.count}</span> : null}</span><span className="tabular-nums">{rs(k.inr)}</span></li>
              ))}
            </ul>
          </>
        )}
      </section>

      {note && <p role="status" className="mt-4 rounded-[14px] bg-raised px-3.5 py-2.5 text-[13px] text-ink-soft">{note}</p>}

      {STEPS.map((s) => (
        <section key={s.step} className="mt-5" aria-labelledby={`s-${s.step}`}>
          <h2 id={`s-${s.step}`} className="text-[16px] font-semibold">{s.title}</h2>
          <p className="text-[12.5px] text-ink-faint">{s.what}</p>
          <div className="mt-2 space-y-2" role="radiogroup" aria-labelledby={`s-${s.step}`}>
            {s.options.map((o) => {
              const on = choices[s.step] === o.id;
              return (
                <button key={o.id} type="button" role="radio" aria-checked={on} disabled={s.fixed} onClick={() => pick(s.step, o.id)}
                  className={`block w-full rounded-[16px] border p-3 text-left ${on ? "border-teal bg-teal/10" : "border-edge bg-surface"}`}>
                  <span className="flex items-start justify-between gap-3">
                    <span className="text-[14px] font-semibold">{o.label}</span>
                    <span className={`mt-0.5 h-4 w-4 shrink-0 rounded-full border-2 ${on ? "border-teal bg-teal" : "border-edge"}`} aria-hidden />
                  </span>
                  <span className="mt-0.5 block text-[12.5px] text-ink-soft">{o.cost}</span>
                  {o.note && <span className="block text-[12px] text-ink-faint">{o.note}</span>}
                </button>
              );
            })}
          </div>
        </section>
      ))}
    </main>
  );
}
