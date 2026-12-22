"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { IconChart, IconHome, IconMix, IconPlay, IconPlus, IconRupee, IconSliders, IconSpark, IconUser, IconWave } from "@/components/icons";
import { Mark } from "@/components/ui";

/*
  The page frame. On a phone (and in the Android app) every page is one column, with the tab bar at the bottom.
  On a computer the site gets a sidebar with the navigation and the page uses the width of the screen.
*/

const NAV = [
  { href: "/home/", label: "Home", Icon: IconHome },
  { href: "/studio/", label: "Studio", Icon: IconSpark },
  { href: "/projects/", label: "Projects", Icon: IconSliders },
  { href: "/videos/", label: "Videos", Icon: IconPlay },
  { href: "/formulas/", label: "Formulas", Icon: IconMix },
  { href: "/voice/", label: "Your voice", Icon: IconWave },
  { href: "/usage/", label: "Usage", Icon: IconChart },
  { href: "/plan/", label: "Plans", Icon: IconRupee },
  { href: "/profile/", label: "Profile", Icon: IconUser },
];

// Pages without the sidebar: the front page and signing in
const BARE = ["/", "/sign-in/", "/language/", "/auth/", "/privacy/", "/terms/"];
// Pages that use the full width; the rest sit in a readable column
const WIDE = ["/home/", "/projects/", "/videos/", "/project/"];

export function SiteFrame({ children }: { children: React.ReactNode }) {
  const raw = usePathname() || "/";
  const path = raw.endsWith("/") ? raw : `${raw}/`;
  const bare = BARE.some((p) => (p === "/" ? path === "/" : path.startsWith(p)));
  const wide = WIDE.some((p) => path.startsWith(p));

  if (bare) return <div className="mx-auto min-h-dvh w-full max-w-[460px] px-5 lg:max-w-[1180px] lg:px-10">{children}</div>;

  return (
    <div className="lg:flex lg:min-h-dvh">
      <aside className="sticky top-0 hidden h-dvh w-[240px] shrink-0 flex-col border-r border-edge px-4 py-6 lg:flex" aria-label="Site">
        <Link href="/home/" className="flex items-center gap-2.5 px-2">
          <Mark size={28} />
          <span className="text-[18px] font-semibold tracking-[-0.03em]">rupantar</span>
        </Link>
        <Link href="/new/" className="btn btn-teal btn-sm mt-7 w-full">
          <IconPlus size={16} /> New video
        </Link>
        <nav className="mt-6 flex flex-col gap-0.5" aria-label="Main">
          {NAV.map(({ href, label, Icon }) => {
            const active = path.startsWith(href) || (href === "/projects/" && path.startsWith("/project/"));
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={`flex items-center gap-3 rounded-[12px] px-3 py-2.5 text-[14px] font-medium transition-colors ${active ? "bg-surface text-ink" : "text-ink-soft hover:bg-surface/60 hover:text-ink"}`}
              >
                <Icon size={18} /> {label}
              </Link>
            );
          })}
        </nav>
        <p className="mt-auto px-2 text-[11.5px] leading-relaxed text-ink-faint">Also on Android, with clips made on your phone.</p>
      </aside>
      <div className="min-w-0 flex-1">
        <div className={`mx-auto min-h-dvh w-full max-w-[460px] px-5 lg:px-10 lg:pt-6 ${wide ? "lg:max-w-[1180px]" : "lg:max-w-[760px]"}`}>{children}</div>
      </div>
    </div>
  );
}
