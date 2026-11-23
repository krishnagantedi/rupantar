"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { IconHome, IconPlay, IconPlus, IconSliders, IconUser } from "@/components/icons";

const TABS = [
  { href: "/home/", label: "Home", Icon: IconHome },
  { href: "/projects/", label: "Projects", Icon: IconSliders },
  { href: "/videos/", label: "Videos", Icon: IconPlay },
  { href: "/profile/", label: "Profile", Icon: IconUser },
];

export default function TabsLayout({ children }: { children: React.ReactNode }) {
  const raw = usePathname() || "/home/";
  const path = raw.endsWith("/") ? raw : `${raw}/`;

  const tab = (t: (typeof TABS)[number]) => {
    const active = path.startsWith(t.href);
    return (
      <Link
        key={t.href}
        href={t.href}
        aria-current={active ? "page" : undefined}
        className={`relative flex min-h-[52px] flex-1 flex-col items-center justify-center gap-1 text-[10.5px] font-medium tracking-[-0.01em] transition-colors ${
          active ? "text-ink" : "text-ink-faint"
        }`}
      >
        <t.Icon size={21} />
        {t.label}
        {active && <span className="absolute -bottom-0.5 h-1 w-1 rounded-full bg-teal" aria-hidden="true" />}
      </Link>
    );
  };

  return (
    <div className="pb-32 pt-4 lg:pb-12">
      {children}
      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-20 mx-auto max-w-[460px] lg:hidden px-4 pb-[max(14px,env(safe-area-inset-bottom))]">
        <div className="frost flex items-center rounded-[24px] px-1.5 py-1.5">
          {tab(TABS[0])}
          {tab(TABS[1])}
          <Link
            href="/new/"
            aria-label="New video"
            className="mx-1.5 flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-[16px] bg-teal text-on-accent transition-transform active:scale-95"
          >
            <IconPlus size={24} />
          </Link>
          {tab(TABS[2])}
          {tab(TABS[3])}
        </div>
      </nav>
    </div>
  );
}
