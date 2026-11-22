"use client";

import type { Formula } from "@/lib/formulas";
import { DUB_LANGUAGES } from "@/lib/formulas";

const GLYPH: Record<string, string> = { hi: "हि", te: "తె", ta: "த", en: "En" };

/**
 * A tiny vertical frame showing what the formula produces: framing, hook, captions in their style,
 * pictures, progress bar, dub language. Drawn from the formula itself, so edits show up instantly.
 */
export function FormulaArt({ formula, size = "md" }: { formula: Formula; size?: "sm" | "md" }) {
  const { bg, accent } = formula.art;
  const small = size === "sm";
  const w = small ? "w-[54px]" : "w-[92px]";

  if (formula.kind === "ai") {
    const s = formula.steps;
    return (
      <div className={`relative aspect-[9/16] ${w} shrink-0 overflow-hidden rounded-[14px] border border-white/10`} style={{ background: bg }} aria-hidden="true">
        <span className="absolute inset-x-[14%] top-[16%] h-[6%] rounded-full opacity-90" style={{ background: accent }} />
        <span className="absolute inset-x-[14%] top-[26%] h-[4%] w-[46%] rounded-full bg-white/80" />
        <span className="absolute inset-x-[14%] top-[33%] h-[4%] w-[60%] rounded-full bg-white/40" />
        {s.pictures && (
          <span className="absolute left-[18%] right-[18%] top-[44%] aspect-square rounded-[18%] border-2 border-white/90" style={{ background: `linear-gradient(140deg, ${accent}, ${bg})` }} />
        )}
        {/* the voice, as a waveform */}
        <span className="absolute inset-x-[14%] bottom-[9%] flex h-[9%] items-end gap-[6%]">
          {[40, 90, 60, 100, 45, 75, 35].map((h, i) => (
            <span key={i} className="flex-1 rounded-full" style={{ height: `${h}%`, background: accent, opacity: 0.85 }} />
          ))}
        </span>
      </div>
    );
  }

  const s = formula.steps;
  const fit = s.framing === "fit";
  return (
    <div className={`relative aspect-[9/16] ${w} shrink-0 overflow-hidden rounded-[14px] border border-white/10`} style={{ background: fit ? "#0b0b0e" : bg }} aria-hidden="true">
      {/* the speaker: filling the frame, or a wide shot in the middle */}
      {fit ? (
        <span className="absolute inset-x-0 top-[36%] h-[22%]" style={{ background: bg }}>
          <span className="absolute left-[22%] top-[22%] h-[38%] w-[16%] rounded-full" style={{ background: accent, opacity: 0.55 }} />
          <span className="absolute right-[22%] top-[22%] h-[38%] w-[16%] rounded-full" style={{ background: accent, opacity: 0.55 }} />
        </span>
      ) : (
        <>
          <span className="absolute left-1/2 top-[30%] h-[18%] w-[34%] -translate-x-1/2 rounded-full" style={{ background: accent, opacity: 0.5 }} />
          <span className="absolute -bottom-[6%] left-1/2 h-[34%] w-[74%] -translate-x-1/2 rounded-t-full" style={{ background: accent, opacity: 0.35 }} />
        </>
      )}
      {s.progressBar && (
        <span className="absolute inset-x-0 top-0 h-[1.6%] bg-white/25">
          <span className="block h-full w-[46%] bg-[#c8f560]" />
        </span>
      )}
      {s.hook && <span className={`absolute left-[14%] right-[14%] ${fit ? "top-[14%]" : "top-[9%]"} h-[7%] rounded-[4px] bg-white`} />}
      {s.pictures && (
        <span className="absolute right-[10%] top-[20%] h-[20%] w-[44%] rounded-[12%] border-2 border-white" style={{ background: `linear-gradient(140deg, #ffc857, ${accent})` }} />
      )}
      {s.captions && <CaptionMark style={s.captionStyle} small={small} />}
      {s.dub && (
        <span className="absolute left-[8%] top-[6%] rounded-[4px] bg-black/60 px-[5%] py-[2%] text-[8px] font-semibold leading-none text-white" title={DUB_LANGUAGES[s.dubLanguage]}>
          {GLYPH[s.dubLanguage]}
        </span>
      )}
    </div>
  );
}

/* The caption style, as two short bars in the right look */
function CaptionMark({ style, small }: { style: string; small: boolean }) {
  const h = small ? "h-[3.5%]" : "h-[4%]";
  const row = (w: string, extra = "") => <span className={`mx-auto block ${h} ${w} rounded-[3px] ${extra}`} />;
  return (
    <span className="absolute inset-x-[10%] bottom-[15%] flex flex-col gap-[6%]">
      {style === "pop" && (
        <>
          {row("w-[80%]", "bg-white shadow-[0_0_0_1.5px_#0b0b0b]")}
          {row("w-[52%]", "bg-[#ffd84d] shadow-[0_0_0_1.5px_#0b0b0b]")}
        </>
      )}
      {style === "box" && (
        <span className="mx-auto flex w-[90%] flex-col gap-[14%] rounded-[6px] bg-black/75 px-[8%] py-[8%]">
          {row("w-full", "bg-white")}
          {row("w-[60%]", "bg-white")}
        </span>
      )}
      {style === "clean" && (
        <>
          {row("w-[64%]", "bg-white/90 shadow")}
          {row("w-[40%]", "bg-white/90 shadow")}
        </>
      )}
      {style === "marker" && (
        <>
          {row("w-[76%]", "bg-[#c8f560]")}
          {row("w-[48%]", "bg-[#c8f560]")}
        </>
      )}
    </span>
  );
}
