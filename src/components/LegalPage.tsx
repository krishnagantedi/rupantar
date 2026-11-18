import Link from "next/link";
import { IconBack } from "./icons";

export function LegalPage({ title, updated, children }: { title: string; updated: string; children: React.ReactNode }) {
  return (
    <main className="pb-16 pt-4">
      <Link href="/" aria-label="Back" className="-ml-1 flex h-10 w-10 items-center justify-center rounded-full hover:bg-white/60">
        <IconBack size={20} />
      </Link>
      <h1 className="mt-4 text-[1.6rem] font-extrabold tracking-[-0.02em]">{title}</h1>
      <p className="mt-1 text-[12px] text-ink-faint">Last updated {updated}</p>
      <div className="glass mt-6 space-y-4 p-5 text-[14px] leading-relaxed [&_h2]:mt-2 [&_h2]:text-[15px] [&_h2]:font-extrabold [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-5">
        {children}
      </div>
    </main>
  );
}
