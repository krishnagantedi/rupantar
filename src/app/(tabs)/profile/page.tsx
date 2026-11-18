"use client";

import Link from "next/link";
import { IconBell, IconChevron, IconDoor, IconGlobe, IconRupee, IconScript } from "@/components/icons";
import { IconWell } from "@/components/ui";
import { languageOf, usePrefs } from "@/lib/prefs";

const STYLE_LABEL = { mixed: "As I speak", native: "Own script only", roman: "Roman letters" };

export default function Profile() {
  const { language, style } = usePrefs();
  const lang = languageOf(language);

  const rows = [
    { href: "/language/", tone: "teal", Icon: IconGlobe, label: "Language", value: lang.name },
    { href: "/language/", tone: "plum", Icon: IconScript, label: "Writing style", value: language === "en" ? "English" : STYLE_LABEL[style] },
    { href: "/plan/", tone: "amber", Icon: IconRupee, label: "Plan & billing", value: "Basic" },
    { href: "/profile/", tone: "coral", Icon: IconBell, label: "Notifications", value: "On" },
  ] as const;

  return (
    <main>
      <header className="pt-1">
        <h1 className="h-screen-title">Profile</h1>
      </header>

      <section className="glass mt-4 flex items-center gap-4 p-5">
        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-teal to-[#5cc3a5] text-[18px] font-extrabold text-white">MM</span>
        <div className="flex-1">
          <p className="text-[16px] font-extrabold">Money Matters</p>
          <p className="text-[12px] text-ink-faint">creator@example.com</p>
        </div>
        <button type="button" className="btn btn-ghost btn-sm">Edit</button>
      </section>

      <ul className="glass mt-4 divide-y divide-hair px-2">
        {rows.map(({ href, tone, Icon, label, value }) => (
          <li key={label}>
            <Link href={href} className="flex items-center gap-3 px-2 py-3.5">
              <IconWell tone={tone}><Icon size={19} /></IconWell>
              <span className="flex-1 text-[14px] font-bold">{label}</span>
              <span className="text-[13px] text-ink-faint">{value}</span>
              <span className="text-ink-faint"><IconChevron size={16} /></span>
            </Link>
          </li>
        ))}
      </ul>

      <div className="mt-6 flex flex-col gap-2 px-1">
        <button type="button" className="flex items-center gap-2 py-2 text-[14px] font-bold text-ink-soft">
          <IconDoor size={18} /> Sign out
        </button>
        <button type="button" className="py-2 text-left text-[13px] font-semibold text-[#c9573f]">
          Delete account and all projects
        </button>
      </div>
    </main>
  );
}
