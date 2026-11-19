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
        className={`flex flex-1 flex-col items-center gap-1 py-1 text-[10.5px] font-semibold ${active ? "text-teal" : "text-ink-faint"}`}
      >
        <t.Icon size={21} />
        {t.label}
      </Link>
    );
  };

  return (
    <div className="pb-32 pt-4">
      {children}
      <nav aria-label="Main" className="fixed inset-x-0 bottom-4 z-20 mx-auto w-[calc(100%-2.5rem)] max-w-[420px]">
        <div className="glass glass-strong flex items-center px-2 py-2 !rounded-[26px]">
          {tab(TABS[0])}
          {tab(TABS[1])}
          <Link
            href="/new/"
            aria-label="New video"
            className="-mt-7 mx-1 flex h-14 w-14 items-center justify-center rounded-full bg-teal text-white shadow-[0_12px_24px_-10px_rgba(42,157,128,0.9)]"
          >
            <IconPlus size={26} />
          </Link>
          {tab(TABS[2])}
          {tab(TABS[3])}
        </div>
      </nav>
    </div>
  );
}
