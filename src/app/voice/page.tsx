"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { IconCheck, IconWave } from "@/components/icons";
import { ScreenHeader } from "@/components/ui";
import { scriptClass, usePrefs, type LangId } from "@/lib/prefs";
import { createClient } from "@/lib/supabase/client";

// About 15 seconds of natural reading, in the creator's language
const PASSAGE: Record<LangId, string> = {
  te: "నమస్కారం! నేను నా videos కోసం Rupantar వాడుతున్నాను. ఒక long video నుంచి ఒక week మొత్తం content తయారవుతుంది. Shorts, posts, captions అన్నీ నా సొంత voice లో వస్తాయి. ఇది నిజంగా చాలా easy గా ఉంది.",
  hi: "नमस्ते! मैं अपने videos के लिए Rupantar use करता हूँ। एक लंबे video से पूरे हफ्ते का content बन जाता है। Shorts, posts और captions, सब कुछ मेरी अपनी आवाज़ में। ये सच में बहुत आसान है।",
  ta: "வணக்கம்! நான் என் videos-க்கு Rupantar use பண்றேன். ஒரு long video-ல இருந்து ஒரு வாரம் முழுக்க content ready ஆகுது. Shorts, posts, captions எல்லாமே என் சொந்த குரல்ல வரும். இது ரொம்ப easy-ஆ இருக்கு.",
  en: "Hi! I use Rupantar for my videos. One long video becomes a whole week of content. Shorts, posts and captions, all in my own voice. It honestly makes posting so much easier.",
};
const MAX_SEC = 20;
const MIN_SEC = 8;

/* Records from the microphone as 16-bit mono WAV (accepted by the voice service everywhere) */
function useWavRecorder() {
  const ctx = useRef<AudioContext | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const node = useRef<ScriptProcessorNode | null>(null);
  const chunks = useRef<Float32Array[]>([]);

  async function start() {
    chunks.current = [];
    stream.current = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } });
    ctx.current = new AudioContext();
    const source = ctx.current.createMediaStreamSource(stream.current);
    node.current = ctx.current.createScriptProcessor(4096, 1, 1);
    node.current.onaudioprocess = (e) => chunks.current.push(new Float32Array(e.inputBuffer.getChannelData(0)));
    source.connect(node.current);
    node.current.connect(ctx.current.destination);
  }

  async function stop(): Promise<Blob> {
    node.current?.disconnect();
    stream.current?.getTracks().forEach((t) => t.stop());
    const rate = ctx.current?.sampleRate ?? 48000;
    await ctx.current?.close();
    const length = chunks.current.reduce((n, c) => n + c.length, 0);
    const pcm = new DataView(new ArrayBuffer(44 + length * 2));
    const write = (o: number, s: string) => [...s].forEach((ch, i) => pcm.setUint8(o + i, ch.charCodeAt(0)));
    write(0, "RIFF");
    pcm.setUint32(4, 36 + length * 2, true);
    write(8, "WAVEfmt ");
    pcm.setUint32(16, 16, true);
    pcm.setUint16(20, 1, true);
    pcm.setUint16(22, 1, true);
    pcm.setUint32(24, rate, true);
    pcm.setUint32(28, rate * 2, true);
    pcm.setUint16(32, 2, true);
    pcm.setUint16(34, 16, true);
    write(36, "data");
    pcm.setUint32(40, length * 2, true);
    let o = 44;
    for (const c of chunks.current)
      for (const v of c) {
        pcm.setInt16(o, Math.max(-1, Math.min(1, v)) * 0x7fff, true);
        o += 2;
      }
    return new Blob([pcm.buffer], { type: "audio/wav" });
  }

  return { start, stop };
}

function VoiceSetup() {
  const router = useRouter();
  const next = useSearchParams().get("next");
  const { language } = usePrefs();
  const rec = useWavRecorder();
  const [has, setHas] = useState<boolean | null>(null);
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [sample, setSample] = useState<{ blob: Blob; url: string; seconds: number } | null>(null);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const startedAt = useRef(0);
  const live = useRef(false);
  // Or: a recording the creator already has (audio or video)
  const picker = useRef<HTMLInputElement>(null);
  const [upload, setUpload] = useState<{ file: File; duration: number; start: number } | null>(null);
  const [reading, setReading] = useState<string | null>(null);

  async function chooseFile(f: File | undefined) {
    if (!f) return;
    setError(null);
    setSample(null);
    setReading("Reading the file…");
    try {
      const { lengthOf, bestStart } = await import("@/lib/web/voiceSample");
      const duration = await lengthOf(f);
      if (duration < MIN_SEC) throw new Error(`That recording is only ${Math.round(duration)} seconds. Use one with at least ${MIN_SEC} seconds of you speaking.`);
      setReading("Finding the clearest part of your voice…");
      const start = await bestStart(f);
      setUpload({ file: f, duration, start });
      await takeSample(f, start);
    } catch (e) {
      setError((e as Error).message || "That file couldn't be read. Try an MP3, M4A, WAV or MP4.");
      setUpload(null);
    } finally {
      setReading(null);
    }
  }

  async function takeSample(f: File, start: number) {
    const { sampleFrom } = await import("@/lib/web/voiceSample");
    const s = await sampleFrom(f, start);
    if (s.seconds < MIN_SEC) throw new Error(`Only ${Math.round(s.seconds)} seconds from there. Pick an earlier start.`);
    setSample({ blob: s.blob, url: URL.createObjectURL(s.blob), seconds: s.seconds });
  }

  useEffect(() => {
    createClient().from("profiles").select("voice_id").single().then(({ data }) => setHas(!!data?.voice_id));
  }, []);

  useEffect(() => {
    if (!recording) return;
    const started = Date.now();
    const t = window.setInterval(() => {
      const s = (Date.now() - started) / 1000;
      setSeconds(s);
      if (s >= MAX_SEC) void stop();
    }, 200);
    return () => window.clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recording]);

  async function begin() {
    setError(null);
    setSample(null);
    setUpload(null);
    try {
      await rec.start();
      startedAt.current = Date.now();
      live.current = true;
      setSeconds(0);
      setRecording(true);
    } catch {
      setError("Allow the microphone to record your voice.");
    }
  }

  async function stop() {
    if (!live.current) return;
    live.current = false;
    setRecording(false);
    const secs = (Date.now() - startedAt.current) / 1000;
    const blob = await rec.stop();
    if (secs < MIN_SEC) {
      setError(`That was only ${Math.round(secs)} seconds. Read the whole passage.`);
      return;
    }
    setSample({ blob, url: URL.createObjectURL(blob), seconds: secs });
  }

  async function save() {
    if (!sample || !consent) return;
    setBusy(true);
    setError(null);
    const form = new FormData();
    form.append("sample", sample.blob, "sample.wav");
    form.append("consent", "yes");
    const res = await fetch("/api/voice/", { method: "POST", body: form });
    const body = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setError(body.error ?? "Couldn't save your voice. Try again.");
      return;
    }
    setSaved(true);
    setHas(true);
    if (next) window.setTimeout(() => router.push(next), 900);
  }

  async function remove() {
    setBusy(true);
    await fetch("/api/voice/", { method: "DELETE" });
    setBusy(false);
    setHas(false);
    setSaved(false);
  }

  return (
    <main className="pb-10 pt-4">
      <ScreenHeader title="Your voice" />
      <p className="px-1 text-[13px] text-ink-soft">
        AI videos can speak in your own voice. Record yourself reading the passage below, about 15 seconds, somewhere quiet, or use a recording you already have.
      </p>

      {has && !sample && (
        <div className="glass mt-4 flex items-center gap-3 p-4">
          <span className="flex h-10 w-10 items-center justify-center rounded-[14px] bg-teal-tint text-teal-deep"><IconCheck size={19} /></span>
          <p className="flex-1 text-[13px] font-semibold">{saved ? "Saved. Your AI videos will use your voice." : "Your voice is set up."}</p>
          <button type="button" onClick={remove} disabled={busy} className="text-[12px] font-semibold text-danger">Remove</button>
        </div>
      )}

      <section className="glass mt-4 p-5">
        <p className="text-[12px] font-semibold text-ink-faint">Read this aloud</p>
        <p className={`mt-2 text-[17px] leading-relaxed ${scriptClass(language)}`}>{PASSAGE[language]}</p>
      </section>

      <div className="mt-5 flex flex-col items-center">
        <button
          type="button"
          onClick={recording ? stop : begin}
          disabled={busy}
          aria-label={recording ? "Stop recording" : "Start recording"}
          className={`flex h-20 w-20 items-center justify-center rounded-full shadow-lg ${recording ? "animate-pulse bg-[#ff6b5b] text-white" : "bg-teal text-on-accent"}`}
        >
          {recording ? <span className="h-6 w-6 rounded-[6px] bg-raised" /> : <IconWave size={30} />}
        </button>
        <p className="mt-3 text-[13px] font-semibold text-ink-soft" role="status">
          {recording ? `Recording… ${Math.floor(seconds)}s (tap to stop)` : sample && !upload ? `Recorded ${Math.round(sample.seconds)} seconds` : has ? "Record again to replace it" : "Tap to record"}
        </p>
      </div>

      {/* A recording you already have */}
      <section className="glass mt-6 p-5">
        <p className="text-[14px] font-semibold">Or use a recording you already have</p>
        <p className="mt-1 text-[12.5px] text-ink-soft">An audio or video file with you speaking: a podcast, a voice note, one of your videos. Rupantar picks the clearest 20 seconds of your voice; you can move it.</p>
        <input ref={picker} type="file" accept="audio/*,video/*" className="hidden" onChange={(e) => { void chooseFile(e.target.files?.[0]); e.target.value = ""; }} />
        <button type="button" onClick={() => picker.current?.click()} disabled={busy || recording || !!reading} className="btn btn-ghost btn-sm mt-3 w-full disabled:opacity-40">
          {upload ? `${upload.file.name.slice(0, 40)} · change` : "Choose audio or video file"}
        </button>
        {reading && <p className="mt-2 text-[12.5px] text-ink-soft" role="status">{reading}</p>}
        {upload && !reading && (
          <label className="mt-4 block">
            <span className="flex justify-between text-[12px] text-ink-soft">
              <span>Use 20 seconds from</span>
              <span className="font-mono">{Math.floor(upload.start / 60)}:{String(Math.floor(upload.start % 60)).padStart(2, "0")}</span>
            </span>
            <input
              type="range"
              min={0}
              max={Math.max(0, upload.duration - MIN_SEC)}
              step={1}
              value={upload.start}
              onChange={(e) => setUpload({ ...upload, start: Number(e.target.value) })}
              onPointerUp={() => void takeSample(upload.file, upload.start).catch((e) => setError((e as Error).message))}
              onKeyUp={() => void takeSample(upload.file, upload.start).catch((e) => setError((e as Error).message))}
              className="mt-2 w-full accent-[var(--teal)]"
            />
            <span className="mt-1 block text-[11.5px] text-ink-faint">Only your voice, no music or other people, works best.</span>
          </label>
        )}
      </section>

      {sample && (
        <section className="glass mt-5 p-4">
          <audio controls src={sample.url} className="w-full" />
          <label className="mt-4 flex items-start gap-3 text-[13px]">
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 h-5 w-5 accent-[#c8f560]" />
            <span>This is my own voice. I agree to Rupantar making an AI copy of it, used only for my videos. I can remove it any time.</span>
          </label>
          <button type="button" onClick={save} disabled={!consent || busy} className="btn btn-teal mt-4 w-full disabled:opacity-40">
            {busy ? "Saving your voice…" : "Use this voice"}
          </button>
        </section>
      )}

      {error && <p role="alert" className="mt-4 rounded-[16px] bg-coral-tint px-4 py-3 text-[13px] font-semibold text-danger">{error}</p>}
    </main>
  );
}

export default function VoicePage() {
  return (
    <Suspense>
      <VoiceSetup />
    </Suspense>
  );
}
