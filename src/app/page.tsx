"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { IconArrow, IconPost, IconScript, IconTag } from "@/components/icons";
import { Mark } from "@/components/ui";
import { LANGUAGES, usePrefs } from "@/lib/prefs";

export default function Welcome() {
  const router = useRouter();
  const { onboarded, ready, signedIn } = usePrefs();
  const dest = !signedIn ? "/sign-in/" : onboarded ? "/home/" : "/language/";

  return (
    <main className="flex min-h-dvh flex-col pb-8 pt-4">
      <div className="flex items-center justify-between">
        <Mark size={30} />
        <Link href="/project/sample/" className="rounded-full px-3 py-2 text-[13px] font-semibold text-ink-soft">
          See a sample
        </Link>
      </div>

      <section className="relative mt-6 flex-1">
        {/* The soft circle the hero figure stands in, as on the reference */}
        <div className="absolute -right-24 top-8 h-[340px] w-[340px] rounded-full bg-white/45" aria-hidden="true" />
        <div className="absolute -right-10 top-28 h-[230px] w-[230px] rounded-full bg-teal-tint/70" aria-hidden="true" />

        <div className="relative z-10 max-w-[56%] pt-6">
          <h1 className="text-[2.15rem] font-extrabold leading-[1.12] tracking-[-0.02em]">
            Your <span className="text-teal">content</span> week starts here
          </h1>
          <p className="mt-4 max-w-[92%] text-[14px] leading-relaxed text-ink-soft">
            Turn one long video into Shorts scripts, posts and captions in the language you speak.
          </p>
        </div>

        <HeroArt />

        <button
          type="button"
          onClick={() => router.push(dest)}
          className="btn btn-teal relative z-10 mt-10 !pl-6 !pr-2"
        >
          {ready && signedIn ? "Continue" : "Get started"}
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/25">
            <IconArrow size={18} />
          </span>
        </button>
      </section>

      <div className="glass mt-10 flex items-center gap-4 px-5 py-4">
        <p className="flex-1 text-[13px] font-semibold leading-snug">
          Writes in 4 languages
          <span className="block font-medium text-ink-faint">4 more coming soon</span>
        </p>
        <div className="flex -space-x-2">
          {LANGUAGES.filter((l) => l.available).map((l) => (
            <span
              key={l.id}
              className={`flex h-9 w-9 items-center justify-center rounded-full border-2 border-white bg-teal-tint text-[13px] font-bold text-teal-deep ${
                l.id === "en" ? "" : `script-${l.id}`
              }`}
              title={l.name}
            >
              {l.glyph}
            </span>
          ))}
        </div>
      </div>
    </main>
  );
}

/* Drawn illustration (no stock photos): a video card fanning out into content pieces */
function HeroArt() {
  return (
    <div className="pointer-events-none absolute -right-3 top-40 z-0 w-[46%]" aria-hidden="true">
      <div className="rise glass glass-strong ml-auto w-[88%] rotate-[4deg] p-3">
        <div className="relative h-24 rounded-[14px] bg-gradient-to-br from-[#2a9d80] to-[#5cc3a5]">
          <span className="absolute left-1/2 top-1/2 flex h-10 w-10 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white/90">
            <svg width="16" height="16" viewBox="0 0 24 24"><path d="M8 5.5v13l10-6.5Z" fill="#2a9d80" /></svg>
          </span>
          <span className="absolute bottom-2 right-2 rounded-full bg-black/25 px-2 py-0.5 text-[10px] font-semibold text-white">28:04</span>
        </div>
        <div className="mt-2.5 h-2 w-3/4 rounded-full bg-ink/10" />
        <div className="mt-1.5 h-2 w-1/2 rounded-full bg-ink/10" />
      </div>
      <div className="rise glass glass-strong -mt-3 flex w-[78%] -rotate-[5deg] items-center gap-2 p-2.5 [animation-delay:250ms]">
        <span className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-coral-tint text-coral"><IconScript size={16} /></span>
        <span className="flex-1">
          <span className="block h-1.5 w-full rounded-full bg-ink/15" />
          <span className="mt-1.5 block h-1.5 w-2/3 rounded-full bg-ink/10" />
        </span>
      </div>
      <div className="rise glass glass-strong ml-auto mt-2 flex w-[74%] rotate-[3deg] items-center gap-2 p-2.5 [animation-delay:450ms]">
        <span className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-plum-tint text-plum"><IconPost size={16} /></span>
        <span className="flex-1">
          <span className="block h-1.5 w-full rounded-full bg-ink/15" />
          <span className="mt-1.5 block h-1.5 w-1/2 rounded-full bg-ink/10" />
        </span>
      </div>
      <div className="rise ml-4 mt-2 inline-flex -rotate-[4deg] items-center gap-1.5 rounded-full bg-amber-tint px-3 py-1.5 text-[11px] font-bold text-[#8a5a0e] [animation-delay:650ms]">
        <IconTag size={13} /> #TeluguShorts
      </div>
    </div>
  );
}
