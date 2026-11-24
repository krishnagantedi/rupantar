"use client";

import { BASE_PALETTES, FONT_SETS, PALETTES, type FontSpec, type Palette } from "@/lib/styles";
import { LIBRARY_STYLES, STYLE_CATEGORIES } from "@/lib/styleLibrary";
import type { Look } from "@/lib/make";
import { LookMotion } from "@/components/LookMotion";

/* Captions in the preview: words come in one by one, the key word pops, then it loops */
const CAPTION_LOOP = `@keyframes look-word{0%,4%{opacity:0;transform:translateY(40%)}10%,88%{opacity:1;transform:none}96%,100%{opacity:0}}
@keyframes look-key{0%,40%{opacity:0;transform:scale(.6)}48%{opacity:1;transform:scale(1.12)}54%,88%{opacity:1;transform:none}96%,100%{opacity:0}}
.look-word{display:inline-block;animation:look-word 3.6s cubic-bezier(.2,.8,.2,1) infinite both}
.look-key{animation:look-key 3.6s cubic-bezier(.2,.8,.2,1) infinite both}
@media (prefers-reduced-motion:reduce){.look-word,.look-key{animation:none}}`;

/* The same fonts the phone renders AI videos with, as small Latin-only web copies */
const fam = (f: FontSpec) => `look-${f.file.replace(/\.ttf$/, "")}`;
export const FACES = [...new Set(Object.values(FONT_SETS).flatMap(({ set }) => [set.display.file, set.accent.file]))]
  .map((file) => `@font-face{font-family:look-${file.replace(/\.ttf$/, "")};src:url(/fonts/look/${file.replace(/\.ttf$/, ".woff2")}) format("woff2");font-weight:100 900;font-display:swap}`)
  .join("");

export function face(f: FontSpec): React.CSSProperties {
  return {
    // Telugu, Hindi and Tamil letters fall back to Anek (loaded by the app), like the finished video
    fontFamily: `${fam(f)}, "Anek Telugu Variable", "Anek Devanagari Variable", "Anek Tamil Variable", sans-serif`,
    fontWeight: f.wght ?? 400,
    fontVariationSettings: f.axes,
  };
}

/* Where nothing is picked, a stand-in that shows the idea of "chosen for you" */
const AUTO_PALETTE = PALETTES[0];
const AUTO_TYPE = "keynote";

/** A Short's opening frame in one font pairing and palette */
export function LookSample({ type, palette, size = 16, animate = false }: { type: string; palette: Palette; size?: number; animate?: boolean }) {
  const { set } = FONT_SETS[type] ?? FONT_SETS[AUTO_TYPE];
  const caps = type === "poster" || type === "condensed";
  return (
    <span className="flex flex-col items-start gap-0.5">
      <span
        style={{ ...face(set.display), color: palette.ink, letterSpacing: `${set.spacing}em`, lineHeight: 0.98, fontSize: `${size}px` }}
        className={caps ? "uppercase" : ""}
      >
        {animate
          ? ["Nobody", "tells", "you"].map((w, i) => (
              <span key={w} className="look-word" style={{ animationDelay: `${i * 0.18}s`, marginRight: "0.25em" }}>
                {w}
              </span>
            ))
          : "Nobody tells you"}
      </span>
      <span
        style={{
          ...face(set.accent),
          color: set.minimal ? palette.ink : set.highlight ? palette.bg : palette.a1,
          background: set.highlight ? palette.a1 : undefined,
          outline: set.minimal ? `1.5px solid ${palette.a1}` : undefined,
          lineHeight: 1,
          fontSize: `${(set.minimal ? 1 : set.accentScale ?? 1) * size}px`,
        }}
        className={`${set.highlight ? "rounded-[4px] px-1" : ""} ${set.minimal ? "mt-0.5 px-1" : ""} ${caps ? "uppercase" : ""} ${animate ? "look-key inline-block origin-left" : ""}`}
      >
        this part
      </span>
    </span>
  );
}

/** Font pairing and colours for AI videos, with a live preview */
export function LookPicker({ look, onChange, captions }: { look: Look; onChange: (l: Look) => void; captions?: boolean }) {
  const palette = PALETTES.find((p) => p.name === look.preset);
  const shown = palette ?? AUTO_PALETTE;
  const type = look.type || AUTO_TYPE;

  return (
    <div>
      <style>{FACES + CAPTION_LOOP}</style>

      {/* Live preview: a tiny vertical frame that plays the look; it stays in view while the styles below scroll */}
      <div className="sticky top-0 z-10 -mx-5 flex items-stretch gap-4 bg-bg/95 px-5 py-2 backdrop-blur">
        <div
          className="relative flex aspect-[9/16] w-[112px] shrink-0 flex-col justify-end overflow-hidden rounded-[18px] border border-edge p-3 transition-colors duration-300"
          style={{ background: shown.bg }}
          aria-hidden="true"
        >
          <span className="absolute left-3 top-3 h-1.5 w-8 rounded-full opacity-60" style={{ background: shown.a2 }} />
          <span className="absolute right-3 top-8 h-10 w-10 rounded-full opacity-90" style={{ background: shown.a1 }} />
          <span className="absolute right-9 top-14 h-6 w-6 rounded-[6px] opacity-70" style={{ background: shown.a3 }} />
          <LookSample type={type} palette={shown} size={13} animate={captions} />
          <span className="mt-2 h-1 w-full rounded-full opacity-25" style={{ background: shown.ink }}>
            <span className="block h-full w-2/5 rounded-full" style={{ background: shown.a1 }} />
          </span>
          {!captions && <LookMotion type={type} palette={shown} className="absolute inset-0 h-full w-full" />}
        </div>
        <div className="flex min-w-0 flex-1 flex-col justify-center">
          <p className="text-[15px] font-semibold tracking-[-0.01em]">
            {look.type ? FONT_SETS[look.type].label : "Fonts matched for you"}
          </p>
          <p className="text-[13px] text-ink-soft">
            {palette?.style ? <>{palette.style} style</> : palette ? <><span className="capitalize">{palette.name}</span> colours</> : "Any colours"}
          </p>
          <p className="mt-1 text-[12.5px] leading-relaxed text-ink-soft">
            {look.type || look.preset
              ? captions
                ? "Captions use this pairing: the key word in the second font and colour. Telugu, Hindi and Tamil get the matching Indian-script font."
                : "Every AI video you make uses this look. Telugu, Hindi and Tamil get the matching Indian-script font."
              : captions
                ? "Each clip gets a different pairing and colours, so no two look the same."
                : "Each AI video gets a fresh pairing that suits its topic, so no two look the same."}
          </p>
          {(look.type || look.preset) && (
            <button type="button" onClick={() => onChange({ preset: "", type: "" })} className="mt-2 self-start text-[12.5px] font-medium text-teal">
              Let Rupantar choose
            </button>
          )}
        </div>
      </div>

      {/* Styles from the style library: each sets its own colours and font pairing in one tap */}
      <p className="label mt-6">STYLES</p>
      <div
        className="-mx-5 mt-2.5 grid snap-x auto-cols-[42%] grid-flow-col grid-rows-2 gap-2.5 overflow-x-auto px-5 pb-1 [scrollbar-width:none]"
        role="radiogroup"
        aria-label="Styles"
      >
        {LIBRARY_STYLES.map((s) => {
          const on = look.preset === s.slug;
          const p = PALETTES.find((x) => x.name === s.slug) ?? AUTO_PALETTE;
          return (
            <button
              key={s.slug}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={s.en}
              title={s.line}
              onClick={() => onChange({ preset: s.slug, type: s.app_look.type })}
              className={`relative flex h-[96px] snap-start flex-col justify-between rounded-[16px] border p-3 text-left transition-[transform,border-color] active:scale-[0.97] ${
                on ? "border-teal ring-1 ring-teal" : "border-edge"
              }`}
              style={{ background: p.bg }}
            >
              <span className="flex flex-col gap-0.5">
                <span style={{ ...face(FONT_SETS[s.app_look.type]?.set.display ?? FONT_SETS[AUTO_TYPE].set.display), color: p.ink }} className="text-[14px] leading-tight">
                  {s.en}
                </span>
                <span className="text-[11px] leading-snug" style={{ color: p.a1 }}>{s.hi}</span>
              </span>
              <span className="font-mono text-[10px] uppercase tracking-[0.06em]" style={{ color: p.soft }}>
                {STYLE_CATEGORIES[s.category]}
              </span>
              {on && <span className="absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-teal" aria-hidden="true" />}
            </button>
          );
        })}
      </div>

      {/* Fonts: two rows that scroll sideways */}
      <p className="label mt-6">FONTS</p>
      <div
        className="-mx-5 mt-2.5 grid snap-x auto-cols-[42%] grid-flow-col grid-rows-2 gap-2.5 overflow-x-auto px-5 pb-1 [scrollbar-width:none]"
        role="radiogroup"
        aria-label="Fonts"
      >
        {[{ id: "", label: "Auto" }, ...Object.entries(FONT_SETS).map(([id, f]) => ({ id, label: f.label }))].map((t) => {
          const on = look.type === t.id;
          return (
            <button
              key={t.id || "auto"}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={t.label}
              onClick={() => onChange({ ...look, type: t.id })}
              className={`relative flex h-[96px] snap-start flex-col justify-between rounded-[16px] border p-3 text-left transition-[transform,border-color] active:scale-[0.97] ${
                on ? "border-teal ring-1 ring-teal" : "border-edge"
              }`}
              style={{ background: t.id ? shown.bg : "var(--surface)" }}
            >
              {t.id ? (
                <LookSample type={t.id} palette={shown} />
              ) : (
                <span className="flex flex-col gap-1">
                  <span className="text-[15px] font-semibold leading-tight">Auto</span>
                  <span className="text-[11.5px] leading-snug text-ink-faint">A new pairing per video</span>
                </span>
              )}
              <span
                className="font-mono text-[10px] uppercase tracking-[0.06em]"
                style={{ color: t.id ? shown.soft : "var(--ink-faint)" }}
              >
                {t.label}
              </span>
              {on && <span className="absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-teal" aria-hidden="true" />}
            </button>
          );
        })}
      </div>

      {/* Colours */}
      <p className="label mt-6">COLOURS</p>
      <div className="-mx-5 mt-2.5 flex gap-2.5 overflow-x-auto px-5 pb-1 [scrollbar-width:none]" role="radiogroup" aria-label="Colours">
        <button
          type="button"
          role="radio"
          aria-checked={!look.preset}
          aria-label="Any colours"
          onClick={() => onChange({ ...look, preset: "" })}
          className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full border text-[10px] font-semibold ${
            !look.preset ? "border-teal ring-2 ring-teal ring-offset-2 ring-offset-bg" : "border-edge"
          }`}
          style={{ background: "conic-gradient(#F07A2B, #F7C600, #2BB673, #4E8B95, #9b8cff, #F07A2B)" }}
        >
          <span className="rounded-full bg-bg/80 px-1.5 py-0.5 text-ink">Any</span>
        </button>
        {BASE_PALETTES.map((p) => {
          const on = look.preset === p.name;
          return (
            <button
              key={p.name}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={p.name}
              onClick={() => onChange({ ...look, preset: p.name })}
              className={`relative h-12 w-12 shrink-0 overflow-hidden rounded-full border ${on ? "border-teal ring-2 ring-teal ring-offset-2 ring-offset-bg" : "border-edge"}`}
              style={{ background: p.bg }}
            >
              <span className="absolute -bottom-1 -right-1 h-7 w-7 rounded-full" style={{ background: p.a1 }} />
              <span className="absolute bottom-3 left-2 h-2.5 w-2.5 rounded-full" style={{ background: p.a2 }} />
            </button>
          );
        })}
      </div>
    </div>
  );
}
