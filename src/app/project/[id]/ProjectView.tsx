"use client";

import { makeBody } from "@/lib/make";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  IconCheck,
  IconChevron,
  IconCopy,
  IconDownload,
  IconPost,
  IconRedo,
  IconScript,
  IconTag,
  IconThread,
  IconUpload,
  IconWave,
} from "@/components/icons";
import { ProjectMenu, shareText } from "@/components/ProjectMenu";
import { ClipMaker } from "./ClipMaker";
import { WeekFormulaButton } from "@/components/formulas/WeekFormulaButton";
import { isApp } from "@/lib/native";
import { IconWell, ScreenHeader, Thumb } from "@/components/ui";
import { createClient } from "@/lib/supabase/client";
import type { Segment } from "@/lib/data";
import { PACKS, type Pack, type Project, type ShortScript } from "@/lib/mock";
import { type LangId, type WritingStyle, languageOf, scriptClass, usePrefs } from "@/lib/prefs";

type Tab = "shorts" | "posts" | "thread" | "hashtags" | "transcript";
const TABS: { id: Tab; label: string }[] = [
  { id: "shorts", label: "Shorts" },
  { id: "posts", label: "Posts" },
  { id: "thread", label: "Thread" },
  { id: "hashtags", label: "Hashtags" },
  { id: "transcript", label: "Transcript" },
];
const STYLE_LABEL: Record<WritingStyle, string> = { mixed: "As spoken", native: "Own script", roman: "Roman" };

async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    /* clipboard can be blocked in embedded views */
  }
}

type ViewProps = { project: Project; pack?: Pack; language?: LangId; sample?: boolean; error?: string | null; segments?: Segment[]; writesLeft?: number };

export function ProjectView(props: ViewProps) {
  const { project } = props;
  if (project.status === "needs-upload") return <NeedsUpload project={project} />;
  if (project.status === "failed") return <Failed project={project} error={props.error ?? null} />;
  if (project.status !== "ready" || (!props.sample && !props.pack)) return <Working project={project} />;
  return <Ready {...props} />;
}

function Ready({ project, pack: realPack, language: projectLanguage, sample, segments, writesLeft }: ViewProps) {
  const { language: prefLanguage, style: savedStyle } = usePrefs();
  const language = projectLanguage ?? prefLanguage;
  const lang = languageOf(language);
  const [pack, setPack] = useState<Pack>(realPack ?? PACKS[language]);
  // Keep the sample in step with the viewer's chosen language
  if (!realPack && pack !== PACKS[language] && sample) setPack(PACKS[language]);

  async function rewrite(kind: "short" | "post", index: number) {
    if (sample) {
      notify("Sign in and bring a video to rewrite your own scripts");
      return;
    }
    const res = await fetch(`/api/projects/${project.id}/rewrite/`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind, index }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      notify(body.error ?? "Couldn't rewrite that one");
      return;
    }
    setPack((prev) => {
      const next = { ...prev, shorts: [...prev.shorts], posts: [...prev.posts] };
      if (kind === "short") next.shorts[index] = body.item;
      else next.posts[index] = body.item;
      return next;
    });
    notify("Rewritten");
  }
  const router = useRouter();
  const [again, setAgain] = useState(false);
  async function writeAgain() {
    setAgain(true);
    const res = await fetch(`/api/projects/${project.id}/generate/`, { method: "POST", headers: { "Content-Type": "application/json" }, body: makeBody() });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      notify(body.error ?? "Couldn't start. Try again.");
      setAgain(false);
      return;
    }
    router.refresh();
  }
  const pieces = pack.shorts.length + pack.posts.length + 1 + pack.hashtags.length;
  const sc = scriptClass(language);
  const [tab, setTab] = useState<Tab>("shorts");
  // "?clip=3" (from Videos, Edit captions) opens that Short with Make clip ready
  const [open, setOpen] = useState<number | null>(() => {
    if (typeof window === "undefined") return 0;
    const n = Number(new URLSearchParams(window.location.search).get("clip"));
    return Number.isInteger(n) && n >= 0 && new URLSearchParams(window.location.search).has("clip") ? n : 0;
  });
  const [style, setStyle] = useState<WritingStyle | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const shownStyle = style ?? savedStyle;

  function notify(msg: string) {
    setToast(msg);
    window.setTimeout(() => setToast(null), 1700);
  }

  function download(name: string, body: string) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([body], { type: "text/plain;charset=utf-8" }));
    a.download = name;
    a.click();
    URL.revokeObjectURL(a.href);
    notify(`Downloaded ${name}`);
  }

  const allText = [
    ...pack.shorts.map((s, i) => `SHORT ${i + 1} (${s.seconds}s, ${s.from})\n${s.hook}\n${s.body}\n${s.cta}\nOn screen: ${s.caption}`),
    ...pack.posts.map((p) => `${p.channel}\n${p.text}`),
    `THREAD\n${pack.thread.join("\n")}`,
    `HASHTAGS\n${pack.hashtags.join("\n")}`,
  ].join("\n\n");

  function exportSrt() {
    const srt = pack.transcript
      .map((l, i) => {
        const end = pack.transcript[i + 1]?.at ?? l.at.replace(/(\d+)$/, (s) => String(Math.min(59, +s + 5)).padStart(2, "0"));
        return `${i + 1}\n00:${l.at},000 --> 00:${end},000\n${l[shownStyle]}\n`;
      })
      .join("\n");
    download(`${project.id}.srt`, srt);
  }

  return (
    <main className="pb-36 pt-4 lg:pb-12">
      <ScreenHeader title={project.title} action={sample ? undefined : <ProjectMenu projectId={project.id} title={project.title} shareAll={allText} />} />

      {/* On a computer: the video and its details on the left, the week's content on the right */}
      <div className="lg:grid lg:grid-cols-[320px_minmax(0,1fr)] lg:items-start lg:gap-10">
      <aside className="lg:sticky lg:top-6">
      <div className="relative">
        <Thumb project={project} size="lg" />
        <span className="absolute bottom-4 right-4 flex h-12 w-12 items-center justify-center rounded-full bg-raised text-teal shadow-lg" aria-hidden="true">
          <svg width="18" height="18" viewBox="0 0 24 24"><path d="M8 5.5v13l10-6.5Z" fill="currentColor" /></svg>
        </span>
      </div>

      <dl className="mt-4 grid grid-cols-3 gap-2 text-[12px]">
        {[
          ["Duration", `${project.durationMin} min`],
          ["Language", lang.mixName && savedStyle === "mixed" ? lang.mixName : lang.name],
          ["Pieces", String(pieces)],
        ].map(([k, v]) => (
          <div key={k}>
            <dt className="text-ink-faint">{k}</dt>
            <dd className="text-[14px] font-bold">{v}</dd>
          </div>
        ))}
      </dl>

      {!sample && (
        <div className="glass mt-4 flex items-center gap-3 p-3">
          <p className="flex-1 pl-1 text-[12px] text-ink-soft">
            {writesLeft === 0
              ? "You've used every full rewrite for this video. Rewrite single pieces below."
              : `Not happy with this week? Write the whole set again${writesLeft !== undefined ? ` (${writesLeft} left)` : ""}.`}
          </p>
          <button type="button" onClick={writeAgain} disabled={again || writesLeft === 0} className="btn btn-ghost btn-sm shrink-0">
            <IconRedo size={16} /> {again ? "Starting…" : "Write again"}
          </button>
        </div>
      )}

      <div className="mt-5 hidden flex-col gap-2 lg:flex">
        <button type="button" onClick={() => { copy(allText); notify("Everything copied"); }} className="btn btn-teal w-full">Copy all</button>
        <div className="flex gap-2">
          <button type="button" onClick={() => download(`${project.id}-week.txt`, allText)} className="btn btn-sm flex-1 border border-edge bg-raised text-ink"><IconDownload size={17} /> .txt</button>
          <button type="button" onClick={exportSrt} className="btn btn-sm flex-1 border border-edge bg-raised text-ink"><IconDownload size={17} /> .srt captions</button>
        </div>
      </div>
      </aside>

      <section className="min-w-0">
      <div role="tablist" aria-label="Content" className="-mx-5 mt-5 flex lg:mx-0 lg:mt-0 lg:px-0 gap-2 overflow-x-auto px-5 pb-1">
        {TABS.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)} className="chip">
            {t.label}
          </button>
        ))}
      </div>

      <div role="tabpanel" aria-label={tab} className="mt-4">
        {tab === "shorts" && !sample && <WeekFormulaButton project={{ id: project.id, title: project.title, durationMin: project.durationMin, language }} shorts={pack.shorts} segments={segments} />}
        {tab === "shorts" && (
          <ul className="flex flex-col gap-3">
            {pack.shorts.map((s, i) => (
              <ShortRow key={i} s={s} index={i} total={pack.shorts.length} open={open === i} onToggle={() => setOpen(open === i ? null : i)} sc={sc} onCopied={() => notify("Copied")} onRewrite={() => rewrite("short", i)}
                clip={sample ? undefined : <><ClipMaker aiOnly={project.source === "prompt"} projectId={project.id} projectTitle={project.title} index={i} short={s} segments={segments} durationMin={project.durationMin} language={language} /><Link href={`/studio/?from=${project.id}&short=${i}`} className="mt-3 flex items-center gap-3 rounded-[16px] border border-edge bg-raised p-3.5"><span className="flex-1"><span className="block text-[14px] font-semibold">Open in Studio</span><span className="block text-[12.5px] text-ink-soft">Your channel voice, your looks, a live preview</span></span><span className="text-ink-faint"><IconChevron size={18} /></span></Link></>} />
            ))}
            {sample && <li className="px-1 text-[12px] text-ink-faint">Sample week. Sign in and bring a video to make your own.</li>}
          </ul>
        )}

        {tab === "posts" && (
          <ul className="flex flex-col gap-3 lg:grid lg:grid-cols-2">
            {pack.posts.map((p, i) => (
              <li key={i} className="glass p-4">
                <div className="flex items-center gap-2">
                  <IconWell tone={p.channel === "X" ? "plum" : "teal"}><IconPost size={18} /></IconWell>
                  <span className="text-[14px] font-semibold">{p.channel} post</span>
                </div>
                <p className={`mt-3 whitespace-pre-line text-[14px] ${sc}`}>{p.text}</p>
                <Actions text={p.text} onCopied={() => notify("Copied")} onRewrite={() => rewrite("post", i)} />
              </li>
            ))}
          </ul>
        )}

        {tab === "thread" && (
          <div className="glass p-4">
            <div className="flex items-center gap-2">
              <IconWell tone="amber"><IconThread size={18} /></IconWell>
              <span className="text-[14px] font-semibold">X thread, {pack.thread.length} posts</span>
            </div>
            <ol className="mt-4">
              {pack.thread.map((t, i) => (
                <li key={i} className="flex gap-3 pb-4 last:pb-0">
                  <span className="flex flex-col items-center">
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-amber-tint text-[11px] font-semibold text-amber">{i + 1}</span>
                    {i < pack.thread.length - 1 && <span className="mt-1 w-px flex-1 bg-ink/10" />}
                  </span>
                  <p className={`pt-0.5 text-[14px] ${sc}`}>{t}</p>
                </li>
              ))}
            </ol>
            <Actions text={pack.thread.join("\n\n")} onCopied={() => notify("Thread copied")} />
          </div>
        )}

        {tab === "hashtags" && (
          <ul className="flex flex-col gap-3">
            {pack.hashtags.map((h, i) => (
              <li key={i} className="glass flex items-center gap-3 p-3">
                <IconWell tone="coral"><IconTag size={18} /></IconWell>
                <span className="flex-1 break-words text-[13px] font-semibold">{h}</span>
                <button type="button" aria-label="Copy hashtags" onClick={() => { copy(h); notify("Hashtags copied"); }} className="flex h-9 w-9 items-center justify-center rounded-full bg-raised text-ink-soft">
                  <IconCopy size={17} />
                </button>
              </li>
            ))}
          </ul>
        )}

        {tab === "transcript" && (
          <div>
            {language !== "en" && sample && (
              <div className="glass flex gap-1 p-1 !rounded-full" role="group" aria-label="Transcript style">
                {(Object.keys(STYLE_LABEL) as WritingStyle[]).map((m) => (
                  <button key={m} type="button" aria-pressed={shownStyle === m} onClick={() => setStyle(m)}
                    className={`flex-1 rounded-full py-2 text-[12px] font-semibold ${shownStyle === m ? "bg-teal text-on-accent" : "text-ink-soft"}`}>
                    {STYLE_LABEL[m]}
                  </button>
                ))}
              </div>
            )}
            {sample || !segments ? (
              <>
                <p className="mt-3 px-1 text-[12px] text-ink-faint">Tap a line to fix a word.</p>
                <ul className="glass mt-3 divide-y divide-hair px-4">
                  {pack.transcript.map((l) => (
                    <li key={l.at} className="grid grid-cols-[3rem_1fr] gap-2 py-3.5">
                      <span className="pt-0.5 text-[12px] font-semibold tabular-nums text-teal">{l.at}</span>
                      <p className={`-mx-1 rounded-[8px] px-1 text-[14px] focus:bg-raised ${shownStyle === "roman" ? "" : sc}`} contentEditable suppressContentEditableWarning spellCheck={false} aria-label={`Transcript line at ${l.at}`}>
                        {l[shownStyle]}
                      </p>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <TranscriptEditor projectId={project.id} segments={segments} sc={sc} notify={notify} />
            )}
          </div>
        )}
      </div>

      </section>
      </div>

      {/* Sticky action bar (phones; on a computer these sit under the video) */}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-10 h-28 lg:hidden bg-gradient-to-t from-bg via-bg/90 to-transparent" aria-hidden="true" />
      <div className="fixed inset-x-0 bottom-4 z-20 mx-auto flex w-[calc(100%-2.5rem)] max-w-[420px] gap-2 lg:hidden">
        <button type="button" onClick={() => download(`${project.id}-week.txt`, allText)} aria-label="Export as .txt" className="btn !px-4 border border-edge bg-raised text-ink">
          <IconDownload size={19} /> .txt
        </button>
        <button type="button" onClick={exportSrt} aria-label="Download captions as .srt" className="btn !px-4 border border-edge bg-raised text-ink">
          <IconDownload size={19} /> .srt
        </button>
        <button type="button" onClick={() => { copy(allText); notify("Everything copied"); }} className="btn btn-teal flex-1">
          Copy all
        </button>
      </div>

      {toast && (
        <div role="status" className="fixed bottom-24 left-1/2 z-30 -translate-x-1/2 rounded-full bg-ink px-4 py-2.5 text-[13px] font-semibold text-bg shadow-lg">
          {toast}
        </div>
      )}
    </main>
  );
}

/* Live progress of the Android app's background upload; on the website, just a note */
function UploadProgress({ projectId }: { projectId: string }) {
  const [state, setState] = useState<{ percent: number; state: string } | null>(null);
  useEffect(() => {
    if (!isApp()) return;
    let handle: { remove: () => void } | undefined;
    (async () => {
      const { Uploads } = await import("@/lib/native/uploads");
      const s = await Uploads.status();
      if (s.projectId === projectId) setState(s);
      handle = await Uploads.addListener("upload", (u) => {
        if (u.projectId === projectId) setState(u);
      });
    })();
    return () => handle?.remove();
  }, [projectId]);

  if (!state || state.state === "idle") {
    return <p className="mt-1 text-[13px] text-ink-soft">If the upload stopped, start again from New video.</p>;
  }
  if (state.state === "failed") {
    return <p className="mt-1 text-[13px] font-semibold text-danger">The upload failed. Check your connection and upload the video again from New video.</p>;
  }
  return (
    <div className="mt-2 w-full">
      <p className="text-[13px] text-ink-soft">
        {state.state === "done" ? "Uploaded. Starting transcription…" : `Uploading… ${state.percent}%. You can close the app; it keeps going.`}
      </p>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-teal-tint" aria-hidden="true">
        <div className="h-full rounded-full bg-teal transition-[width]" style={{ width: `${Math.max(4, state.percent)}%` }} />
      </div>
    </div>
  );
}

/* Fixes to the transcript are saved and used by every later Rewrite and Write again */
function TranscriptEditor({ projectId, segments, sc, notify }: { projectId: string; segments: Segment[]; sc: string; notify: (m: string) => void }) {
  const [lines, setLines] = useState(() => segments.map((s) => s.text));
  const [savedLines, setSavedLines] = useState(lines);
  const [saving, setSaving] = useState(false);
  const dirty = lines.some((l, i) => l !== savedLines[i]);

  async function save() {
    setSaving(true);
    const edited = segments.map((s, i) => ({ ...s, text: lines[i].trim() || s.text }));
    const { error } = await createClient().from("transcripts").update({ edited_segments: edited }).eq("project_id", projectId);
    setSaving(false);
    if (error) {
      notify("Couldn't save. Check your connection.");
      return;
    }
    setSavedLines(lines);
    notify("Transcript saved");
  }

  return (
    <>
      <div className="mt-3 flex items-center gap-3 px-1">
        <p className="flex-1 text-[12px] text-ink-faint">Tap a line to fix a misheard word. Rewrite and Write again use your fixes.</p>
        <button type="button" onClick={save} disabled={!dirty || saving} className="btn btn-teal btn-sm shrink-0 disabled:opacity-40">
          {saving ? "Saving…" : "Save"}
        </button>
      </div>
      <ul className="glass mt-3 divide-y divide-hair px-4">
        {segments.map((seg, i) => (
          <li key={i} className="grid grid-cols-[3rem_1fr] gap-2 py-3.5">
            <span className="pt-0.5 text-[12px] font-semibold tabular-nums text-teal">{seg.at}</span>
            <p
              className={`-mx-1 rounded-[8px] px-1 text-[14px] focus:bg-raised ${sc}`}
              contentEditable
              suppressContentEditableWarning
              spellCheck={false}
              aria-label={`Transcript line at ${seg.at}`}
              onInput={(e) => {
                const text = e.currentTarget.textContent ?? "";
                setLines((prev) => prev.map((l, j) => (j === i ? text : l)));
              }}
            >
              {/* React never re-renders this text, so the cursor stays put while typing */}
              {seg.text}
            </p>
          </li>
        ))}
      </ul>
    </>
  );
}

function ShortRow({
  s,
  index,
  total,
  open,
  onToggle,
  sc,
  onCopied,
  onRewrite,
  clip,
}: {
  clip?: React.ReactNode;
  s: ShortScript;
  index: number;
  total: number;
  open: boolean;
  onToggle: () => void;
  sc: string;
  onCopied: () => void;
  onRewrite: () => Promise<void>;
}) {
  return (
    <li className="glass overflow-hidden">
      <button type="button" onClick={onToggle} aria-expanded={open} className="flex w-full items-center gap-3 p-3 text-left">
        <span className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-[14px] bg-teal-tint text-teal-deep">
          <IconScript size={18} />
          <span className="text-[10px] font-semibold">{s.seconds}s</span>
        </span>
        <span className="min-w-0 flex-1">
          <span className={`block text-[14px] font-semibold leading-snug ${sc}`}>{s.hook}</span>
          <span className="block text-[11.5px] text-ink-faint">Short {index + 1} of {total}, from {s.from}</span>
        </span>
        <span className={`text-ink-faint transition-transform ${open ? "rotate-90" : ""}`}><IconChevron size={18} /></span>
      </button>
      {open && (
        <div className="border-t border-hair px-4 pb-4 pt-3">
          <p className={`text-[14px] ${sc}`}>{s.body}</p>
          <p className={`mt-2 text-[14px] font-semibold text-teal-deep ${sc}`}>{s.cta}</p>
          <div className="mt-3 rounded-[14px] bg-mint-soft px-3 py-2">
            <p className="text-[11px] font-semibold text-ink-faint">On-screen text</p>
            <p className={`text-[14px] font-semibold ${sc}`}>{s.caption}</p>
          </div>
          <p className="mt-3 flex items-center gap-1.5 text-[11.5px] text-ink-faint"><IconWave size={14} /> Written only from your video, {s.from}</p>
          <Actions text={`${s.hook}\n${s.body}\n${s.cta}`} onCopied={onCopied} onRewrite={onRewrite} />
          {clip}
        </div>
      )}
    </li>
  );
}

function Actions({ text, onCopied, onRewrite }: { text: string; onCopied: () => void; onRewrite?: () => Promise<void> }) {
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <div className="mt-3 flex flex-wrap gap-2">
      <button type="button" className="btn btn-ghost btn-sm" onClick={async () => { if ((await shareText(text)) === "copied") onCopied(); }}>
        <IconUpload size={16} /> Share
      </button>
      <button type="button" className="btn btn-ghost btn-sm" onClick={() => { copy(text); setDone(true); onCopied(); window.setTimeout(() => setDone(false), 1400); }}>
        {done ? <IconCheck size={16} /> : <IconCopy size={16} />} {done ? "Copied" : "Copy"}
      </button>
      {onRewrite && (
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            await onRewrite();
            setBusy(false);
          }}
        >
          <IconRedo size={16} /> {busy ? "Rewriting…" : "Rewrite"}
        </button>
      )}
    </div>
  );
}

function Working({ project }: { project: Project }) {
  const router = useRouter();
  // Check back every 10 seconds; the server also checks the job on each refresh
  useEffect(() => {
    const t = window.setInterval(() => router.refresh(), 10000);
    return () => window.clearInterval(t);
  }, [router]);
  const order = ["uploading", "transcribing", "generating"];
  const at = Math.max(0, order.indexOf(project.status));
  const steps = [
    { label: "Video received", state: at > 0 ? "done" : "active" },
    { label: "Transcribing", state: at > 1 ? "done" : at === 1 ? "active" : "todo" },
    { label: "Writing your week", state: at === 2 ? "active" : "todo" },
  ];
  return (
    <main className="pb-10 pt-4">
      <ScreenHeader title={project.title} action={<ProjectMenu projectId={project.id} title={project.title} />} />
      <div className="glass flex flex-col items-center p-6 text-center">
        <div className="relative flex h-28 w-28 items-center justify-center">
          <svg className="absolute inset-0 animate-spin [animation-duration:2.4s]" viewBox="0 0 112 112" aria-hidden="true">
            <circle cx="56" cy="56" r="50" fill="none" stroke="rgba(200,245,96,0.14)" strokeWidth="10" />
            <circle cx="56" cy="56" r="50" fill="none" stroke="var(--teal)" strokeWidth="10" strokeLinecap="round" strokeDasharray="90 400" />
          </svg>
          <span className="text-[13px] font-semibold text-teal">{project.status === "generating" ? "Writing" : "Working"}</span>
        </div>
        <h2 className="mt-4 text-[17px] font-bold">{project.status === "generating" ? "Writing your week" : project.status === "uploading" ? "Waiting for the upload" : "Transcribing your video"}</h2>
        {project.status === "uploading" ? (
          <UploadProgress projectId={project.id} />
        ) : (
          <p className="mt-1 text-[13px] text-ink-soft">Usually a few minutes. You can leave this screen; it keeps going without you.</p>
        )}
        <ol className="mt-5 w-full space-y-3 text-left text-[13px]">
          {steps.map((s) => (
            <li key={s.label} className="flex items-center gap-3">
              <span className={`flex h-6 w-6 items-center justify-center rounded-full ${s.state === "done" ? "bg-teal text-on-accent" : s.state === "active" ? "bg-amber-tint" : "bg-ink/5"}`}>
                {s.state === "done" && <IconCheck size={13} />}
                {s.state === "active" && <span className="h-2 w-2 animate-pulse rounded-full bg-amber" />}
              </span>
              <span className={s.state === "todo" ? "text-ink-faint" : "font-semibold"}>{s.label}</span>
            </li>
          ))}
        </ol>
      </div>
    </main>
  );
}

function Failed({ project, error }: { project: Project; error: string | null }) {
  return (
    <main className="pb-10 pt-4">
      <ScreenHeader title={project.title} action={<ProjectMenu projectId={project.id} title={project.title} />} />
      <div className="glass p-5">
        <IconWell tone="coral"><IconWave size={19} /></IconWell>
        <h2 className="mt-3 text-[16px] font-bold">This video couldn&rsquo;t be transcribed</h2>
        <p className="mt-1 text-[13px] text-ink-soft">{error ?? "Something went wrong."} It doesn&rsquo;t count towards your plan.</p>
        <Link href="/new/" className="btn btn-coral mt-5 w-full">Try again</Link>
      </div>
    </main>
  );
}

function NeedsUpload({ project }: { project: Project }) {
  return (
    <main className="pb-10 pt-4">
      <ScreenHeader title={project.title} action={<ProjectMenu projectId={project.id} title={project.title} />} />
      <div className="glass p-5">
        <IconWell tone="coral"><IconUpload size={19} /></IconWell>
        <h2 className="mt-3 text-[16px] font-bold">This video has no captions we can read</h2>
        <p className="mt-1 text-[13px] text-ink-soft">Upload the audio or video file instead. It stays the same project, so you&rsquo;re not charged twice.</p>
        <Link href="/new/#upload" className="btn btn-coral mt-5 w-full">Upload the audio</Link>
      </div>
    </main>
  );
}
