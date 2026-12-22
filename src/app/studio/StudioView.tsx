"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { IconCheck, IconChevron, IconPlay, IconRedo, IconSliders, IconSpark } from "@/components/icons";
import { ScreenHeader } from "@/components/ui";
import { WaitCard } from "@/components/WaitCard";
import { isApp } from "@/lib/native";
import { checkScript, scriptSeconds } from "@/lib/studio/checks";
import { LOOKS, lookOf } from "@/lib/studio/looks";
import { STUDIO_MOODS, type StudioState } from "@/lib/studio/state";
import { StudioKitView } from "./StudioKitView";
import { StudioPlayer } from "./StudioPlayer";
import { type Eleven, StudioSettings } from "./StudioSettings";

type Step = "script" | "look" | "video" | "post";
type Busy = { label: string } | null;
const STEPS: { id: Step; label: string }[] = [{ id: "script", label: "Script" }, { id: "look", label: "Look" }, { id: "video", label: "Video" }, { id: "post", label: "Post" }];
const LENGTHS = [30, 45, 60, 90];
const DRAFT = "rupantar.studio.draft";
/** The slow step under way, kept on this phone: leaving Studio and coming back shows it instead of offering it again */
const RUNNING = "rupantar.studio.running";
type Running = { id: string; label: string; url: string; script: string; videoId?: string; at: number };
const LONGEST = 5 * 60_000;
const finished = (r: Running, st: StudioState) => (r.url.includes("/build/") ? Boolean(st.videoId) && st.videoId !== r.videoId : r.url.includes("/write/") ? Boolean(st.script) && st.script !== r.script : Boolean(st.kit));
/** Asks the server until the step is done; null when it takes longer than any step can */
async function waitFor(r: Running, stop: () => boolean): Promise<StudioState | null> {
  while (Date.now() - r.at < LONGEST && !stop()) {
    const kept = (await fetch(`/api/studio/build/?id=${r.id}`, { cache: "no-store" }).then((x) => x.json()).catch(() => null)) as { state?: StudioState } | null;
    if (kept?.state && finished(r, kept.state)) return kept.state;
    await pause(5000);
  }
  return null;
}
const noop = () => () => {};

const H2 = "text-[19px] font-semibold tracking-[-0.025em]";
const card = (on: boolean) => `rounded-[18px] border text-left transition-colors ${on ? "border-teal bg-teal-tint" : "border-edge bg-surface"}`;

/** The first spoken line of a script, and the script with another one in its place */
const opening = (script: string) => /^[^\n]*?(?<!\.\.)[.!?]["”’)]?(?=\s|$)|^[^\n]*/.exec(script.trimStart())?.[0].trim() ?? "";
const reopen = (script: string, hook: string) => `${hook}${script.trimStart().slice(opening(script).length)}`;

async function call<T>(url: string, method: "POST" | "PUT", body: unknown): Promise<T & { error?: string; status: number }> {
  const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const d = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok && !d.error) d.error = "Something went wrong. Try again.";
  return { ...d, status: res.status };
}
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function StudioView({ id, initial, profile: firstProfile, hasClone }: { id: string | null; initial: StudioState; profile: { voice_profile: string; eleven_voice_id: string; eleven_voice_name: string }; hasClone: boolean }) {
  const router = useRouter();
  const app = useSyncExternalStore(noop, isApp, () => false);
  const [projectId, setProjectId] = useState(id);
  const [s, setS] = useState<StudioState>(initial);
  const [step, setStep] = useState<Step>(initial.videoId ? "video" : "script");
  const [own, setOwn] = useState(false);
  const [seconds, setSeconds] = useState(60);
  const [facts, setFacts] = useState(true);
  const [ask, setAsk] = useState("");
  const [busy, setBusy] = useState<Busy>(null);
  const [error, setError] = useState("");
  const [settings, setSettings] = useState(false);
  const [profile, setProfile] = useState(firstProfile);
  const [eleven, setEleven] = useState<Eleven | null>(null);
  const [allChecks, setAllChecks] = useState(false);
  // Another Short that is still being made
  const [other, setOther] = useState("");
  // How many edits wait to be saved
  const [edits, setEdits] = useState(0);

  const set = (patch: Partial<StudioState>) => {
    setEdits((n) => n + 1);
    setS((v) => ({ ...v, ...patch }));
  };

  // An unsaved Short survives leaving the screen
  useEffect(() => {
    if (id || initial.script) return;
    try {
      const d = JSON.parse(localStorage.getItem(DRAFT) || "null") as StudioState | null;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- read once from this phone's storage
      if (d && (d.topic || d.script)) setS((v) => ({ ...v, ...d, videoId: undefined, kit: undefined }));
    } catch {}
  }, [id, initial.script]);

  // Keeps what's on the screen: in the project once there is one, on this phone before that
  useEffect(() => {
    if (!edits || busy) return;
    const t = setTimeout(() => {
      setEdits(0);
      if (projectId) void call("/api/studio/kit/", "PUT", { projectId, state: s }).catch(() => {});
      else try { localStorage.setItem(DRAFT, JSON.stringify(s)); } catch {}
    }, 1200);
    return () => clearTimeout(t);
  }, [s, edits, projectId, busy]);

  useEffect(() => {
    let gone = false;
    fetch("/api/studio/profile/", { cache: "no-store" }).then((r) => r.json()).then((d) => { if (!gone && d.eleven) setEleven(d.eleven as Eleven); }).catch(() => {});
    return () => { gone = true; };
  }, [profile]);

  const script = s.script.trim();
  // Notes without a source behind them prove nothing
  const checks = checkScript(script, s.sources.length ? s.notes : "");
  const wrong = checks.filter((c) => !c.ok);
  const secs = scriptSeconds(script);
  const look = lookOf(s.look);
  const spoken = (t: string) => t.replace(/\s+/g, " ").trim();
  const changed = Boolean(s.videoId) && (spoken(s.builtScript ?? "") !== spoken(script) || !s.built || s.built.look !== s.look || s.built.voice !== s.voice || s.built.music !== s.music || s.built.sfx !== s.sfx || s.built.end !== s.end);
  // The voice is paid for again only when the words or the voice itself change
  const newVoice = !s.videoId || spoken(s.builtScript ?? "") !== spoken(script) || s.built?.voice !== s.voice;
  const chars = Math.round(script.length * 1.12);
  const channelBlocked = s.voice === "channel" && newVoice && Boolean(eleven && !eleven.ready);
  const short = eleven?.left != null && s.voice === "channel" && newVoice && chars > eleven.left;

  function go(to: Step) {
    setStep(to);
    setError("");
    window.scrollTo({ top: 0 });
  }

  /** Makes sure the Short is kept before slow work starts, so a dropped connection can pick it up again */
  async function keep(): Promise<string | null> {
    const d = await call<{ projectId?: string }>("/api/studio/kit/", "PUT", { projectId, state: s });
    if (!d.projectId) { setError(d.error ?? "Couldn't save. Try again."); return null; }
    if (d.projectId !== projectId) {
      setProjectId(d.projectId);
      try { localStorage.removeItem(DRAFT); } catch {}
      window.history.replaceState(window.history.state, "", `/studio/?id=${d.projectId}`);
    }
    return d.projectId;
  }

  /** Runs one slow step. If the phone loses the connection meanwhile, the server still finishes: its result is fetched. */
  async function run(label: string, url: string, extra: object, then: (st: StudioState) => void) {
    setError("");
    setBusy({ label });
    try {
      const pid = await keep();
      if (!pid) return;
      const r: Running = { id: pid, label, url, script: s.script, videoId: s.videoId, at: Date.now() };
      try { localStorage.setItem(RUNNING, JSON.stringify(r)); } catch {}
      let d: { state?: StudioState; error?: string; needsPlan?: boolean };
      try {
        d = await call<{ state?: StudioState }>(url, "POST", { projectId: pid, state: s, ...extra });
      } catch {
        const st = await waitFor(r, () => false);
        d = st ? { state: st } : { error: "The connection dropped before it finished. Try again." };
      }
      if (d.state) { setEdits(0); setS(d.state); then(d.state); } else setError(d.error ?? "Something went wrong. Try again.");
    } catch {
      setError("The internet connection dropped. Try again.");
    } finally {
      try { localStorage.removeItem(RUNNING); } catch {}
      setBusy(null);
    }
  }

  // Back in Studio while a step is still under way: wait for it here
  useEffect(() => {
    let gone = false;
    void (async () => {
      let r: Running | null = null;
      try { r = JSON.parse(localStorage.getItem(RUNNING) || "null") as Running | null; } catch {}
      if (!r || Date.now() - r.at > LONGEST) return;
      await Promise.resolve();
      if (r.id !== id) return setOther(r.id);
      if (finished(r, initial)) return;
      setBusy({ label: r.label });
      const st = await waitFor(r, () => gone);
      if (gone) return;
      if (st) { setEdits(0); setS(st); if (r.url.includes("/build/")) setStep("video"); }
      else setError("The last step didn't finish. Try it again.");
      setBusy(null);
    })();
    return () => { gone = true; };
  }, [id, initial]);

  const write = () => run(facts ? "Reading the web, then writing" : "Writing your Short", "/api/studio/write/", { seconds, facts }, () => { setOwn(false); window.scrollTo({ top: 0 }); });
  const build = (o: { ask?: string } = {}) => run(newVoice ? "Recording the voice and building scenes" : "Building the scenes", "/api/studio/build/", { reuse: Boolean(s.videoId), ask: o.ask ?? ask }, () => { setAsk(""); go("video"); });
  const writeKit = () => run("Writing titles and captions", "/api/studio/kit/", {}, () => {});

  async function make() {
    if (!s.videoId || !projectId) return;
    setError("");
    try {
      const { startAi } = await import("@/lib/native/clips");
      const title = s.title || opening(script) || s.topic;
      const job = await startAi({ projectId, projectTitle: s.topic || title, shortIndex: 0, title: title.slice(0, 100), baseUrl: window.location.origin, replay: s.videoId });
      router.push(`/videos/?open=${encodeURIComponent(job.id)}`);
    } catch (e) {
      setError((e as { code?: string }).code === "UNIMPLEMENTED" ? "This version of the Rupantar app is too old for Studio. Install the newest one, then try again." : (e as Error).message || "The video couldn't be started. Try again.");
    }
  }

  const VOICES: { id: string; name: string; hint: string; off?: boolean }[] = [
    { id: "channel", name: profile.eleven_voice_name || "Channel voice", hint: eleven?.problem || (eleven?.left != null ? `ElevenLabs, ${eleven.left.toLocaleString("en-IN")} characters left` : eleven?.limited ? "ElevenLabs. Your key doesn't show the balance" : eleven ? "ElevenLabs, your channel's voice" : "Checking ElevenLabs…") },
    { id: "mine", name: "My recorded voice", hint: hasClone ? "Your own voice from Profile" : "Record it once in Profile, My voice", off: !hasClone },
    { id: "xmale", name: "Expressive male", hint: "Good for trying things out" },
    { id: "xfemale", name: "Expressive female", hint: "Good for trying things out" },
    { id: "male", name: "Plain male", hint: "Fastest" },
    { id: "female", name: "Plain female", hint: "Fastest" },
  ];

  const main: { label: string; run: () => void; off?: boolean; icon?: React.ReactNode } | null =
    step === "script"
      ? script
        ? { label: "Choose the look", run: () => go("look"), off: scriptSeconds(script) < 5 }
        : own ? null : { label: "Write my Short", run: write, off: s.topic.trim().length < 8, icon: <IconSpark size={16} /> }
      : step === "look"
        ? { label: s.videoId && !changed ? "See the video" : newVoice ? "Record the voice and build" : "Build with the same voice", run: () => (s.videoId && !changed ? go("video") : build()), off: !script || channelBlocked || short }
        : step === "video"
          ? !s.videoId ? { label: "Choose the look", run: () => go("look") }
            : changed ? { label: "Build again with your changes", run: () => build(), off: channelBlocked || short, icon: <IconRedo size={16} /> }
            : app ? { label: "Make the video on my phone", run: make, icon: <IconPlay size={16} /> }
            : null
          : s.kit ? null : { label: "Write titles and captions", run: writeKit, off: !script, icon: <IconSpark size={16} /> };

  return (
    <main className="pb-52 pt-4">
      <ScreenHeader
        title="Studio"
        action={<button type="button" onClick={() => setSettings(true)} aria-label="Your voice and writing style" className="flex h-10 w-10 items-center justify-center rounded-full text-ink-soft hover:bg-raised"><IconSliders size={20} /></button>}
      />

      <nav className="flex gap-1 rounded-full border border-edge bg-surface p-1" aria-label="Steps">
        {STEPS.map(({ id: k, label }) => {
          const done = k === "script" ? Boolean(script) : k === "look" || k === "video" ? Boolean(s.videoId) && !changed : Boolean(s.kit);
          return (
            <button
              key={k} type="button" aria-current={step === k ? "step" : undefined} disabled={Boolean(busy) || (k !== "script" && !script)} onClick={() => go(k)}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-full py-2.5 text-[13px] font-medium transition-colors disabled:opacity-40 ${step === k ? "bg-ink text-bg" : "text-ink-soft"}`}
            >
              {done && <IconCheck size={13} />} {label}
            </button>
          );
        })}
      </nav>

      {other && !busy && (
        <Link href={`/studio/?id=${other}`} className="mt-4 flex items-center gap-3 rounded-[18px] border border-edge bg-surface p-4 text-[14px]">
          <span className="flex-1">Your last Short is still being made. <span className="font-medium text-teal">Open it</span></span>
          <span className="text-ink-faint"><IconChevron size={16} /></span>
        </Link>
      )}

      <fieldset disabled={Boolean(busy)} className={`min-w-0 transition-opacity ${busy ? "opacity-50" : ""}`}>
        {step === "script" && !script && !own && (
          <section className="mt-6">
            <label className="block">
              <span className={H2}>What&rsquo;s the Short about?</span>
              <textarea className="field mt-3 min-h-32 resize-y py-3.5 leading-relaxed" value={s.topic} maxLength={2000} onChange={(e) => set({ topic: e.target.value })} placeholder="e.g. Jensen Huang's new one dollar salary, and what he really earns" />
            </label>
            <div className="mt-5 flex items-center justify-between rounded-[18px] border border-edge bg-surface p-2 pl-4">
              <span className="text-[14px] font-medium">Seconds</span>
              <div className="flex gap-1" role="radiogroup" aria-label="Length in seconds">
                {LENGTHS.map((n) => (
                  <button key={n} type="button" role="radio" aria-checked={seconds === n} onClick={() => setSeconds(n)} className={`h-10 w-12 rounded-[12px] font-mono text-[14px] ${seconds === n ? "bg-teal text-on-accent" : "text-ink-soft hover:bg-raised"}`}>{n}</button>
                ))}
              </div>
            </div>
            <Switch on={facts} onChange={setFacts} title="Look up the facts first" hint="Searches the web and keeps the sources. Numbers it can't find stay out." />
            <button type="button" onClick={() => setOwn(true)} className="mt-5 text-[14px] font-medium text-teal">I already have a script</button>
          </section>
        )}

        {step === "script" && (script || own) && (
          <section className="mt-6">
            {s.lens && <p className="mb-5 text-[14px] text-ink-soft">The angle: {s.lens}</p>}
            {s.hooks.length > 0 && (
              <div className="mb-6">
                <h2 className={H2}>Opening line</h2>
                <p className="mt-1 text-[13px] text-ink-soft">Tap one to start your script with it.</p>
                <div className="mt-3 space-y-2" role="radiogroup" aria-label="Opening line">
                  {s.hooks.map((h) => {
                    const on = opening(s.script) === h.text;
                    return (
                      <button key={h.text} type="button" role="radio" aria-checked={on} onClick={() => set({ script: reopen(s.script, h.text) })} className={`flex w-full items-start gap-3 p-3.5 ${card(on)}`}>
                        <span className="flex-1 text-[14px] leading-snug">{h.text}</span>
                        <span className="font-mono text-[12px] text-ink-faint" title="Hook score out of 100">{h.score}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
            <label className="block">
              <span className="flex items-baseline justify-between">
                <span className={H2}>Script</span>
                {script && <span className="font-mono text-[12px] text-ink-faint">about {secs} seconds</span>}
              </span>
              <textarea className="field mt-3 min-h-80 resize-y py-3.5 text-[15px] leading-[1.65] [field-sizing:content]" value={s.script} maxLength={4000} onChange={(e) => set({ script: e.target.value })} placeholder="Paste or type what the voice should say" />
            </label>
            {checks.length > 0 && (
              <div className="mt-4">
                <div className="flex items-baseline justify-between">
                  <h3 className="h-card">{wrong.length ? `${wrong.length} ${wrong.length === 1 ? "thing" : "things"} to look at` : "Ready to record"}</h3>
                  <button type="button" onClick={() => setAllChecks((v) => !v)} className="text-[13px] font-medium text-teal">{allChecks ? "Show less" : "All checks"}</button>
                </div>
                <ul className="mt-2.5 space-y-2">
                  {(allChecks ? checks : wrong).map((c) => (
                    <li key={c.id} className="flex gap-2.5 text-[13.5px] leading-snug">
                      <span className={`mt-[3px] h-3.5 w-3.5 shrink-0 ${c.ok ? "text-teal" : "text-amber"}`}>{c.ok ? <IconCheck size={14} /> : <span className="mt-1 block h-2 w-2 rounded-full bg-current" />}</span>
                      <span><span className="font-medium">{c.label}</span>{!c.ok && c.fix && <span className="block text-ink-soft">{c.fix}</span>}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {script && (s.unchecked || (s.notes && !s.sources.length)) && (
              <p className="mt-5 rounded-[18px] border border-edge bg-surface p-4 text-[13.5px] text-ink-soft"><span className="font-semibold text-amber">The facts here weren&rsquo;t checked on the web.</span> Check the names, dates and numbers yourself before you post, or turn on &ldquo;Look up the facts first&rdquo; and write it again.</p>
            )}
            {s.sources.length > 0 && (
              <details className="mt-5 rounded-[18px] border border-edge bg-surface px-4 py-3.5">
                <summary className="cursor-pointer text-[14px] font-medium">Facts and sources</summary>
                <p className="mt-3 whitespace-pre-line text-[13px] leading-relaxed text-ink-soft">{s.notes}</p>
                <ul className="mt-3 space-y-1.5">{s.sources.map((x) => <li key={x.url}><a href={x.url} target="_blank" rel="noreferrer" className="break-words text-[13px] font-medium text-teal">{x.title}</a></li>)}</ul>
              </details>
            )}
            <div className="mt-6 flex flex-wrap gap-2.5">
              {s.topic.trim().length >= 8 && script && <button type="button" className="btn btn-ghost btn-sm" onClick={write}><IconRedo size={15} /> Write it again</button>}
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => { set({ script: "", hooks: [], lens: "", notes: "", sources: [], textHooks: [], unchecked: false }); setOwn(false); }}>{script ? "Change the topic" : "Let Rupantar write it"}</button>
            </div>
          </section>
        )}

        {step === "look" && (
          <section className="mt-6">
            <h2 className={H2}>{look.name}</h2>
            <p className="mt-1 min-h-10 text-[13px] text-ink-soft">{look.blurb}</p>
            <div className="mt-3 grid grid-cols-3 gap-2.5 sm:grid-cols-5" role="radiogroup" aria-label="Look">
              {LOOKS.map((l) => {
                const on = l.id === look.id;
                return (
                  <button key={l.id} type="button" role="radio" aria-checked={on} aria-label={l.name} onClick={() => set({ look: l.id })} className={`overflow-hidden rounded-[14px] border-2 transition-colors ${on ? "border-teal" : "border-transparent"}`}>
                    {/* eslint-disable-next-line @next/next/no-img-element -- small fixed pictures of each look */}
                    <img src={`/studio/looks/${l.id}.jpg`} alt="" width={270} height={480} className="block w-full rounded-[11px]" />
                  </button>
                );
              })}
            </div>

            <h2 className={`${H2} mt-9`}>Voice</h2>
            <div className="mt-3 space-y-2" role="radiogroup" aria-label="Voice">
              {VOICES.map((v) => (
                <button key={v.id} type="button" role="radio" aria-checked={s.voice === v.id} disabled={v.off} onClick={() => set({ voice: v.id })} className={`block w-full px-4 py-3 disabled:opacity-45 ${card(s.voice === v.id)}`}>
                  <span className="block text-[14px] font-semibold">{v.name}</span>
                  <span className={`block text-[12.5px] ${v.id === "channel" && eleven?.problem ? "text-amber" : "text-ink-soft"}`}>{v.hint}</span>
                </button>
              ))}
            </div>
            {s.voice === "channel" && newVoice && script && !channelBlocked && (
              <p className={`mt-2.5 text-[12.5px] ${short ? "text-amber" : "text-ink-soft"}`}>
                {short ? `This script needs about ${chars.toLocaleString("en-IN")} characters, more than you have left. Pick another voice for now.` : `Reading this script uses about ${chars.toLocaleString("en-IN")} characters. Changing the look or music later uses none.`}
              </p>
            )}

            <h2 className={`${H2} mt-9`}>Music and sound</h2>
            <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Music">
              {STUDIO_MOODS.map((m) => <button key={m.id} type="button" className="chip" aria-pressed={s.music === m.id} onClick={() => set({ music: m.id })}>{m.label}</button>)}
            </div>
            <Switch on={s.sfx} onChange={(v) => set({ sfx: v })} title="Sound effects" hint="On the moments where something lands, never on every cut." />
            <Switch on={s.end} onChange={(v) => set({ end: v })} title="End card" hint="Like, subscribe and share, for the last two seconds." />

            <label className="mt-9 block">
              <span className={H2}>Anything special?</span>
              <input className="field mt-3" value={ask} maxLength={400} onChange={(e) => setAsk(e.target.value)} placeholder="e.g. make the $49 million the biggest moment" />
            </label>
          </section>
        )}

        {step === "video" && (
          <section className="mt-6">
            {s.videoId ? (
              <>
                <StudioPlayer key={s.videoId} videoId={s.videoId} />
                <p className="mt-2 text-center text-[12.5px] text-ink-faint">{app ? "A live preview. Your phone draws the real video at 60 frames a second." : "A live preview of the video."}</p>
                {!app && !changed && <p className="mt-4 rounded-[16px] border border-edge bg-surface p-4 text-[13.5px] text-ink-soft">The finished video is made in the Rupantar app on your phone. Open Projects there and this Short is waiting.</p>}
                <dl className="glass mt-6 divide-y divide-hair px-4">
                  <Row k="Look" v={lookOf(s.built?.look).name} />
                  <Row k="Length" v={`${Math.round((s.durationMs ?? 0) / 1000)} seconds`} />
                  <Row k="Music" v={s.built?.music === "off" ? "None" : s.musicTitle ? `${s.musicTitle}${/MacLeod/.test(s.credit ?? "") ? ", Kevin MacLeod" : ""}` : "It couldn't be fetched this time. Tap New scenes to try again."} />
                  <Row k="Sound check" v={s.check?.ok ? "Loudness and voice are right" : s.check?.notes?.join(" ") || "Not checked"} />
                  {s.note && <Row k="Note" v={s.note} />}
                </dl>
                <label className="mt-7 block">
                  <span className={H2}>Change the scenes</span>
                  <span className="mt-1 block text-[13px] text-ink-soft">Say what you want. The voice stays as it is.</span>
                  <input className="field mt-3" value={ask} maxLength={400} onChange={(e) => setAsk(e.target.value)} placeholder="e.g. show a chart for the salary, less text" />
                </label>
                <div className="mt-3 flex flex-wrap gap-2.5">
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => build()} disabled={channelBlocked && newVoice}><IconRedo size={15} /> New scenes</button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => go("look")}>Change the look</button>
                </div>
                <button type="button" onClick={() => go("post")} className="glass mt-7 flex w-full items-center gap-3 p-4 text-left">
                  <span className="flex-1"><span className="block text-[14px] font-semibold">Titles, captions and cover</span><span className="block text-[12.5px] text-ink-soft">{s.kit ? "Ready to copy" : "Written from your script"}</span></span>
                  <span className="text-ink-faint"><IconChevron size={18} /></span>
                </button>
              </>
            ) : (
              <div className="glass p-6 text-center"><p className="text-[15px] font-semibold">Nothing built yet</p><p className="mt-1 text-[13px] text-ink-soft">Pick a look and a voice, then build it to watch it here.</p></div>
            )}
          </section>
        )}

        {step === "post" && (s.kit
          ? <StudioKitView state={s} set={set} app={app} onAgain={writeKit} />
          : <section className="mt-6"><h2 className={H2}>Everything you need to post</h2><p className="mt-1 text-[14px] text-ink-soft">Scored titles, a cover, the description with sources and credits, tags, a pinned comment, and captions for Instagram and X.</p></section>)}
      </fieldset>

      {(main || busy || error) && (
        <div className="fixed inset-x-0 bottom-0 z-30 mx-auto max-w-[460px] px-4 pb-[max(14px,env(safe-area-inset-bottom))] lg:left-[240px] lg:max-w-[720px]">
          <div className="frost rounded-[24px] p-3">
            {error && (
              <div role="alert" className="mb-2.5 rounded-[14px] bg-coral-tint px-3.5 py-2.5 text-[12.5px] font-medium text-danger">
                {error} {/plan|credits/i.test(error) && !/ElevenLabs/.test(error) && <Link href="/plan/" className="underline">See plans</Link>}
              </div>
            )}
            {busy ? <div className="p-1.5"><WaitCard label={busy.label} percent={0} /></div> : main && <button type="button" className="btn btn-teal w-full" disabled={main.off} onClick={main.run}>{main.icon} {main.label}</button>}
          </div>
        </div>
      )}

      {settings && <StudioSettings profile={profile} eleven={eleven} onClose={() => setSettings(false)} onSaved={(p) => { setProfile(p); setSettings(false); }} />}
    </main>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return <div className="flex gap-4 py-3 text-[13.5px]"><dt className="w-24 shrink-0 text-ink-faint">{k}</dt><dd className="min-w-0 flex-1">{v}</dd></div>;
}

function Switch({ on, onChange, title, hint }: { on: boolean; onChange: (v: boolean) => void; title: string; hint: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)} className="mt-2.5 flex w-full items-center gap-4 rounded-[18px] border border-edge bg-surface p-4 text-left">
      <span className="flex-1"><span className="block text-[14px] font-medium">{title}</span><span className="block text-[12.5px] text-ink-soft">{hint}</span></span>
      <span className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${on ? "bg-teal" : "bg-raised"}`} aria-hidden="true"><span className={`absolute top-1 h-5 w-5 rounded-full transition-[left] ${on ? "left-6 bg-on-accent" : "left-1 bg-ink-faint"}`} /></span>
    </button>
  );
}
