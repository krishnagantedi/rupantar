"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { IconArrow } from "@/components/icons";
import { Mark } from "@/components/ui";
import { LANGUAGES, usePrefs } from "@/lib/prefs";

export default function Welcome() {
  const router = useRouter();
  const { onboarded, ready, signedIn } = usePrefs();
  const dest = !signedIn ? "/sign-in/" : onboarded ? "/home/" : "/language/";

  return (
    <main className="flex min-h-dvh flex-col pb-8 pt-6 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:content-center lg:gap-x-20 lg:py-10">
      <div className="flex items-center gap-2.5 lg:fixed lg:left-1/2 lg:top-6 lg:w-full lg:max-w-[1100px] lg:-translate-x-1/2">
        <Mark size={30} />
        <span className="text-[19px] font-semibold tracking-[-0.03em]">rupantar</span>
      </div>

      <div className="lg:col-start-2 lg:row-span-4 lg:row-start-1 lg:self-center"><HeroArt /></div>

      <h1 className="rise mt-2 text-[38px] lg:mt-0 lg:text-[60px] font-semibold leading-[1.04] tracking-[-0.045em] [animation-delay:200ms]">
        One long video.
        <span className="block text-teal">A week of Shorts.</span>
      </h1>
      <p className="rise mt-4 text-[15px] leading-relaxed text-ink-soft lg:max-w-[520px] lg:text-[17px] [animation-delay:280ms]">
        Rupantar writes Shorts, posts and captions from your video, then turns them into finished vertical videos, in the language you speak.
      </p>

      <div className="rise mt-5 flex items-center gap-2 [animation-delay:340ms]">
        {LANGUAGES.filter((l) => l.available).map((l) => (
          <span
            key={l.id}
            title={l.name}
            className={`flex h-8 min-w-8 items-center justify-center rounded-full border border-edge bg-surface px-2.5 text-[13px] font-semibold text-ink-soft ${
              l.id === "en" ? "" : `script-${l.id}`
            }`}
          >
            {l.glyph}
          </span>
        ))}
        <span className="font-mono text-[11px] text-ink-faint">+4 soon</span>
      </div>

      <div className="mt-auto flex flex-col gap-3 pt-10 lg:mt-0 lg:flex-row lg:pt-8">
        <button type="button" onClick={() => router.push(dest)} className="btn btn-teal w-full lg:w-auto lg:px-7">
          {ready && signedIn ? "Continue" : "Get started"} <IconArrow size={18} />
        </button>
        <Link href="/project/sample/" className="btn btn-ghost w-full lg:w-auto lg:px-7">
          See a sample week
        </Link>
      </div>
    </main>
  );
}

/* One long timeline becoming three vertical Shorts, each with a hook in a different language */
function HeroArt() {
  const cards = [
    { tilt: "-rotate-[7deg]", top: "top-6", left: "left-0", ring: "border-teal", tint: "bg-teal", hook: <>ఇది <span className="text-teal">ఎవరూ</span> చెప్పరు</>, script: "script-te", score: "96" },
    { tilt: "", top: "top-0", left: "left-1/2 -translate-x-1/2", ring: "border-plum", tint: "bg-plum", hook: <>The <span className="text-plum">real</span> reason</>, script: "", score: "91" },
    { tilt: "rotate-[7deg]", top: "top-6", left: "right-0", ring: "border-coral", tint: "bg-coral", hook: <>यह <span className="text-coral">गलती</span> मत करो</>, script: "script-hi", score: "88" },
  ];
  return (
    <div className="relative mt-8 h-[330px] lg:mt-0 lg:scale-[1.15]" aria-hidden="true">
      <p className="rise font-mono text-[11px] tracking-[0.06em] text-ink-faint">YOUR 1 HR 12 MIN PODCAST</p>
      {/* The long video as a timeline with three highlighted moments */}
      <div className="rise mt-2 flex h-12 items-center gap-[3px] rounded-[14px] border border-edge bg-surface px-3 [animation-delay:60ms]">
        {[1, 1.3, 2, 1, 1.6, 1.1, 1.2].map((f, i) => (
          <span
            key={i}
            style={{ flex: f }}
            className={`rounded-[4px] ${i === 1 ? "h-7 bg-teal" : i === 3 ? "h-7 bg-plum" : i === 5 ? "h-7 bg-coral" : "h-3 bg-edge"}`}
          />
        ))}
      </div>
      <div className="relative mt-5 h-[220px]">
        {cards.map((c, i) => (
          <div
            key={i}
            style={{ animationDelay: `${120 + i * 90}ms` }}
            className={`rise absolute ${c.top} ${c.left} h-[196px] w-[31%] overflow-hidden rounded-[18px] border-2 ${c.ring} bg-surface ${c.tilt}`}
          >
            <span className={`absolute left-2 top-2 rounded-[6px] ${c.tint} px-1.5 font-mono text-[10px] font-semibold text-on-accent`}>{c.score}</span>
            <span className="absolute left-1/2 top-12 h-9 w-9 -translate-x-1/2 rounded-full bg-raised" />
            <span className="absolute -bottom-10 left-1/2 h-28 w-[88%] -translate-x-1/2 rounded-full bg-raised" />
            <span className={`absolute inset-x-2 bottom-9 text-center text-[11px] font-semibold leading-tight ${c.script}`}>{c.hook}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
