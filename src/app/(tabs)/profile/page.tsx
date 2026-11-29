"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { IconChevron, IconDoor, IconGlobe, IconRupee, IconScript, IconWave, IconChart, IconSliders } from "@/components/icons";
import { IconWell } from "@/components/ui";
import { YouTubeCard } from "@/components/YouTubeCard";
import { languageOf, usePrefs } from "@/lib/prefs";

const STYLE_LABEL = { mixed: "As I speak", native: "Own script only", roman: "Roman letters" };

export default function Profile() {
  const { language, style, name, email } = usePrefs();
  const lang = languageOf(language);
  const router = useRouter();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const initials = (name ?? email ?? "?").split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("");

  async function deleteAccount() {
    setDeleting(true);
    setError(null);
    const res = await fetch("/api/account", { method: "DELETE" });
    if (res.ok) {
      router.replace("/");
      router.refresh();
    } else {
      const body = await res.json().catch(() => ({}));
      setError(body.error ?? "Could not delete the account. Try again.");
      setDeleting(false);
    }
  }

  const rows = [
    { href: "/language/", tone: "teal", Icon: IconGlobe, label: "Language", value: lang.name },
    { href: "/language/", tone: "plum", Icon: IconScript, label: "Writing style", value: language === "en" ? "English" : STYLE_LABEL[style] },
    { href: "/formulas/", tone: "teal", Icon: IconSliders, label: "Formulas", value: "Your edits, saved" },
    { href: "/library/", tone: "plum", Icon: IconSliders, label: "Scene library", value: "448 animations" },
    { href: "/voice/", tone: "coral", Icon: IconWave, label: "Your voice", value: "For AI videos" },
    { href: "/brief/", tone: "teal", Icon: IconChart, label: "Video brief", value: "Style, captions, audio" },
    { href: "/ai-services/", tone: "amber", Icon: IconChart, label: "AI services and costs", value: "Choose and track" },
    { href: "/usage/", tone: "teal", Icon: IconChart, label: "Usage", value: "This month" },
    { href: "/plan/", tone: "amber", Icon: IconRupee, label: "Plan & billing", value: "" },
  ] as const;

  return (
    <main>
      <header className="pt-1">
        <h1 className="h-screen-title">Profile</h1>
      </header>

      <section className="glass mt-4 flex items-center gap-4 p-5">
        <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-teal to-plum text-[18px] font-semibold text-on-accent">{initials}</span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[16px] font-bold">{name ?? "Creator"}</p>
          <p className="truncate text-[12px] text-ink-faint">{email}</p>
        </div>
      </section>

      <ul className="glass mt-4 divide-y divide-hair px-2">
        {rows.map(({ href, tone, Icon, label, value }) => (
          <li key={label}>
            <Link href={href} className="flex items-center gap-3 px-2 py-3.5">
              <IconWell tone={tone}><Icon size={19} /></IconWell>
              <span className="flex-1 text-[14px] font-semibold">{label}</span>
              <span className="text-[13px] text-ink-faint">{value}</span>
              <span className="text-ink-faint"><IconChevron size={16} /></span>
            </Link>
          </li>
        ))}
      </ul>

      <YouTubeCard />

      <div className="mt-6 flex flex-col gap-2 px-1">
        <form action="/auth/sign-out" method="post">
          <button type="submit" className="flex items-center gap-2 py-2 text-[14px] font-semibold text-ink-soft">
            <IconDoor size={18} /> Sign out
          </button>
        </form>
        {!confirmDelete ? (
          <button type="button" onClick={() => setConfirmDelete(true)} className="py-2 text-left text-[13px] font-semibold text-danger">
            Delete account and all projects
          </button>
        ) : (
          <div className="glass mt-2 p-4">
            <p className="text-[13px]">Delete your account? Your projects, transcripts and uploads are removed for good. This can’t be undone.</p>
            <div className="mt-3 flex gap-2">
              <button type="button" onClick={deleteAccount} disabled={deleting} className="btn btn-sm btn-coral">
                {deleting ? "Deleting…" : "Delete account"}
              </button>
              <button type="button" onClick={() => setConfirmDelete(false)} className="btn btn-sm btn-ghost">Keep my account</button>
            </div>
            {error && <p role="alert" className="mt-3 text-[13px] font-semibold text-danger">{error}</p>}
          </div>
        )}
      </div>
    </main>
  );
}
