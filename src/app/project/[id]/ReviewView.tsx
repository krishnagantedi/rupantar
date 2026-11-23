"use client";

import { makeBody } from "@/lib/make";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { IconCheck, IconSpark } from "@/components/icons";
import { ScreenHeader, StatusPill } from "@/components/ui";
import type { Segment } from "@/lib/data";
import type { Project } from "@/lib/mock";
import { type LangId, type WritingStyle, languageOf, scriptClass } from "@/lib/prefs";
import { ProjectMenu } from "@/components/ProjectMenu";
import { createClient } from "@/lib/supabase/client";

const STYLE_LABEL: Record<WritingStyle, string> = { mixed: "as spoken", native: "own script", roman: "Roman letters" };

/* Step between transcription and writing: the creator checks and fixes the transcript */
export function ReviewView({
  project,
  language,
  style,
  segments,
  error: lastError,
}: {
  project: Project;
  language: LangId;
  style: WritingStyle;
  segments: Segment[];
  error: string | null;
}) {
  const router = useRouter();
  const [lines, setLines] = useState(segments);
  const [starting, setStarting] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(lastError);
  const sc = style === "roman" ? "" : scriptClass(language);
  const lang = languageOf(language);

  function edit(i: number, text: string) {
    setLines((prev) => prev.map((l, j) => (j === i ? { ...l, text } : l)));
    setDirty(true);
    setSaved(false);
  }

  async function save() {
    setSaving(true);
    setError(null);
    const { error } = await createClient().from("transcripts").update({ edited_segments: lines }).eq("project_id", project.id);
    setSaving(false);
    if (error) {
      setError("Couldn't save your changes. Check your connection and try again.");
      return false;
    }
    setDirty(false);
    setSaved(true);
    return true;
  }

  async function writeWeek() {
    setStarting(true);
    setError(null);
    if (dirty && !(await save())) {
      setStarting(false);
      return;
    }
    const res = await fetch(`/api/projects/${project.id}/generate/`, { method: "POST", headers: { "Content-Type": "application/json" }, body: makeBody() });
    if (!res.ok) {
      const b = await res.json().catch(() => ({}));
      setError(b.error ?? "Couldn't start writing. Try again.");
      setStarting(false);
      return;
    }
    router.refresh();
  }

  return (
    <main className="pb-36 pt-4">
      <ScreenHeader title={project.title} action={<ProjectMenu projectId={project.id} title={project.title} />} />

      <div className="glass flex items-center gap-3 p-4">
        <StatusPill status="review" />
        <p className="flex-1 text-[12px] text-ink-soft">
          {project.durationMin} min in {lang.name}, {language === "en" ? "English" : STYLE_LABEL[style]}
        </p>
      </div>

      {error && <p role="alert" className="mt-4 rounded-[16px] bg-coral-tint px-4 py-3 text-[13px] font-semibold text-danger">{error}</p>}
      <h2 className="mt-6 text-[15px] font-bold">Check your transcript</h2>
      <p className="mt-1 text-[13px] text-ink-soft">Tap any line to fix a word or a name. Your scripts and posts are written from this text, so fixes here carry through.</p>

      {lines.length === 0 ? (
        <div className="glass mt-4 p-5 text-[13px] text-ink-soft">No speech was found in this file. Check that it has someone talking, then try another upload.</div>
      ) : (
        <ul className="glass mt-4 divide-y divide-hair px-4">
          {lines.map((l, i) => (
            <li key={`${l.start}-${i}`} className="grid grid-cols-[3.25rem_1fr] gap-2 py-3">
              <span className="pt-2 text-[12px] font-semibold tabular-nums text-teal">{l.at}</span>
              <textarea
                value={l.text}
                onChange={(e) => edit(i, e.target.value)}
                rows={Math.max(1, Math.ceil(l.text.length / 34))}
                aria-label={`Transcript line at ${l.at}`}
                className={`w-full resize-none rounded-[10px] bg-transparent px-2 py-1.5 text-[14px] leading-relaxed focus:bg-raised focus:outline-none focus:ring-2 focus:ring-teal/30 ${sc}`}
              />
            </li>
          ))}
        </ul>
      )}

      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-10 h-28 lg:left-[240px] bg-gradient-to-t from-bg via-bg/90 to-transparent" aria-hidden="true" />
      <div className="fixed inset-x-0 bottom-4 z-20 mx-auto flex w-[calc(100%-2.5rem)] max-w-[420px] gap-2 lg:left-[240px] lg:w-[420px]">
        <button type="button" onClick={save} disabled={!dirty || saving} className="btn !px-5 border border-edge bg-raised text-ink shadow-[0_10px_30px_-12px_rgba(0,0,0,0.8)] disabled:!opacity-100 disabled:text-ink-faint">
          {saved && !dirty ? <IconCheck size={18} /> : null}
          {saving ? "Saving…" : saved && !dirty ? "Saved" : "Save changes"}
        </button>
        <button type="button" onClick={writeWeek} disabled={starting || lines.length === 0} className="btn btn-teal flex-1">
          <IconSpark size={18} /> {starting ? "Starting…" : "Write my week"}
        </button>
      </div>
    </main>
  );
}
