"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { IconBack, IconCheck } from "@/components/icons";
import { LANGUAGES, type LangId, type WritingStyle, languageOf, usePrefs } from "@/lib/prefs";

const STYLE_EXAMPLES: Record<Exclude<LangId, "en">, Record<WritingStyle, string>> = {
  te: { mixed: "Market పడితే భయపడకండి", native: "మార్కెట్ పడితే భయపడకండి", roman: "Market padithe bhayapadakandi" },
  hi: { mixed: "Market गिरे तो डरिए मत", native: "बाज़ार गिरे तो डरिए मत", roman: "Market gire to dariye mat" },
  ta: { mixed: "Market விழுந்தா பயப்படாதீங்க", native: "சந்தை விழுந்தா பயப்படாதீங்க", roman: "Market vizhundhaa bayappadaatheenga" },
};

export default function LanguagePage() {
  const prefs = usePrefs();
  // Wait for saved preferences so the picker opens on the creator's current choice
  if (!prefs.ready) return null;
  return <LanguagePicker initialLang={prefs.language} initialStyle={prefs.style} />;
}

function LanguagePicker({ initialLang, initialStyle }: { initialLang: LangId; initialStyle: WritingStyle }) {
  const router = useRouter();
  const prefs = usePrefs();
  const [step, setStep] = useState<1 | 2>(1);
  const [lang, setLang] = useState<LangId>(initialLang);
  const [style, setStyle] = useState<WritingStyle>(initialStyle);

  const [saving, setSaving] = useState(false);

  async function finish(l: LangId, s: WritingStyle) {
    setSaving(true);
    await prefs.update({ language: l, style: s, onboarded: true });
    router.push("/home/");
    router.refresh();
  }

  function next() {
    if (lang === "en") finish("en", "native");
    else setStep(2);
  }

  const chosen = languageOf(lang);

  return (
    <main className="flex min-h-dvh flex-col pb-8 pt-4">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => (step === 2 ? setStep(1) : router.back())}
          aria-label="Back"
          className="-ml-1 flex h-10 w-10 items-center justify-center rounded-full hover:bg-raised"
        >
          <IconBack size={20} />
        </button>
        <div className="flex flex-1 gap-1.5" aria-label={`Step ${step} of 2`}>
          <span className="h-1.5 flex-1 rounded-full bg-teal" />
          <span className={`h-1.5 flex-1 rounded-full ${step === 2 ? "bg-teal" : "bg-ink/10"}`} />
        </div>
      </div>

      {step === 1 ? (
        <>
          <h1 className="mt-8 text-[1.6rem] font-bold leading-tight tracking-[-0.02em]">Which language do you create in?</h1>
          <p className="mt-2 text-[14px] text-ink-soft">Your scripts and posts will be written in this language. You can change it any time.</p>

          <div className="mt-7 grid grid-cols-2 gap-3" role="radiogroup" aria-label="Language">
            {LANGUAGES.map((l) => {
              const selected = lang === l.id;
              return (
                <button
                  key={l.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  disabled={!l.available}
                  onClick={() => setLang(l.id as LangId)}
                  className={`glass relative flex flex-col items-start p-4 text-left transition-colors ${
                    selected ? "!border-teal !bg-raised ring-2 ring-teal/25" : ""
                  } ${l.available ? "" : "opacity-55"}`}
                >
                  <span
                    className={`flex h-11 w-11 items-center justify-center rounded-[14px] text-[18px] font-semibold ${
                      selected ? "bg-teal text-on-accent" : "bg-teal-tint text-teal-deep"
                    } ${l.id === "en" ? "" : `script-${l.id}`}`}
                  >
                    {l.glyph}
                  </span>
                  <span className="mt-3 text-[15px] font-semibold">{l.name}</span>
                  <span className="text-[12px] text-ink-faint">{l.available ? (l.mixName ? `Includes ${l.mixName}` : "Indian English") : "Coming soon"}</span>
                  {selected && (
                    <span className="absolute right-3 top-3 flex h-6 w-6 items-center justify-center rounded-full bg-teal text-on-accent">
                      <IconCheck size={14} />
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <button type="button" onClick={next} className="btn btn-teal mt-8 w-full">
            Continue with {chosen.name}
          </button>
        </>
      ) : (
        <>
          <h1 className="mt-8 text-[1.6rem] font-bold leading-tight tracking-[-0.02em]">How should your {chosen.name} read?</h1>
          <p className="mt-2 text-[14px] text-ink-soft">Most creators mix English words in as they speak. Pick what looks right to your viewers.</p>

          <div className="mt-7 flex flex-col gap-3" role="radiogroup" aria-label="Writing style">
            {(
              [
                ["mixed", "As I speak", `${chosen.name} script, English words stay English`],
                ["native", `${chosen.name} script only`, "Everything in the language's own script"],
                ["roman", "Roman letters", `${chosen.name} typed in English letters`],
              ] as [WritingStyle, string, string][]
            ).map(([id, title, sub]) => {
              const selected = style === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setStyle(id)}
                  className={`glass flex items-start gap-3 p-4 text-left ${selected ? "!border-teal !bg-raised ring-2 ring-teal/25" : ""}`}
                >
                  <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${selected ? "border-teal bg-teal text-on-accent" : "border-ink/20"}`}>
                    {selected && <IconCheck size={12} />}
                  </span>
                  <span className="flex-1">
                    <span className="block text-[15px] font-semibold">{title}</span>
                    <span className="block text-[12px] text-ink-faint">{sub}</span>
                    <span className={`mt-2 block rounded-[12px] bg-mint-soft px-3 py-2 text-[14px] ${id === "roman" ? "" : `script-${lang}`}`}>
                      {STYLE_EXAMPLES[lang as Exclude<LangId, "en">][id]}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>

          <button type="button" onClick={() => finish(lang, style)} disabled={saving} className="btn btn-teal mt-8 w-full">
            {saving ? "Saving…" : "Start creating"}
          </button>
        </>
      )}
    </main>
  );
}
