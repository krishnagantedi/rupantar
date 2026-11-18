"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, useSyncExternalStore } from "react";
import { IconGlobe, IconLink, IconUpload } from "@/components/icons";
import { ScreenHeader } from "@/components/ui";
import { languageOf, usePrefs } from "@/lib/prefs";

const YT = /^(https?:\/\/)?(www\.|m\.)?(youtube\.com\/(watch\?v=|shorts\/|live\/)|youtu\.be\/)[\w-]{6,}/i;
const STYLE_LABEL = { mixed: "as you speak", native: "in its own script", roman: "in Roman letters" };

export default function NewVideo() {
  const router = useRouter();
  const { language, style } = usePrefs();
  const lang = languageOf(language);
  const hashIsUpload = useSyncExternalStore(
    (cb) => {
      window.addEventListener("hashchange", cb);
      return () => window.removeEventListener("hashchange", cb);
    },
    () => window.location.hash === "#upload",
    () => false,
  );
  const [choice, setSource] = useState<"link" | "upload" | null>(null);
  const source = choice ?? (hashIsUpload ? "upload" : "link");
  const [url, setUrl] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  function start(e: React.FormEvent) {
    e.preventDefault();
    if (source === "link" && !YT.test(url.trim())) {
      setError("That doesn’t look like a YouTube link. Copy it from YouTube’s Share button and paste it here.");
      return;
    }
    if (source === "upload" && !file) {
      setError("Choose an audio or video file to upload.");
      return;
    }
    setError(null);
    // Phase 2 creates the project, uploads the file and queues transcription.
    setNotice(true);
  }

  return (
    <main className="pb-10 pt-4">
      <ScreenHeader title="New video" />
      <form onSubmit={start} noValidate>
        <div className="glass flex gap-1 p-1 !rounded-full" role="group" aria-label="Source">
          {(
            [
              ["link", "YouTube link", IconLink],
              ["upload", "Upload file", IconUpload],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              aria-pressed={source === id}
              onClick={() => { setSource(id); setError(null); }}
              className={`flex flex-1 items-center justify-center gap-2 rounded-full py-2.5 text-[13px] font-bold ${source === id ? "bg-teal text-white" : "text-ink-soft"}`}
            >
              <Icon size={17} /> {label}
            </button>
          ))}
        </div>

        {source === "link" ? (
          <div className="mt-5">
            <label htmlFor="url" className="text-[13px] font-bold">Paste the video link</label>
            <input
              id="url"
              className="field mt-2"
              inputMode="url"
              autoComplete="off"
              placeholder="youtube.com/watch?v=…"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              aria-invalid={!!error}
              aria-describedby="url-hint"
            />
            <p id="url-hint" className="mt-2 text-[12px] text-ink-faint">
              We read the video&rsquo;s captions. If it has none, we&rsquo;ll ask you to upload the audio.
            </p>
          </div>
        ) : (
          <div className="mt-5">
            <button
              type="button"
              onClick={() => fileInput.current?.click()}
              className="glass flex w-full flex-col items-center gap-2 border-2 !border-dashed !border-teal/40 px-6 py-9 text-center hover:bg-white/80"
            >
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-teal-tint text-teal-deep"><IconUpload size={22} /></span>
              <span className="text-[14px] font-bold">{file ? file.name : "Choose a file"}</span>
              <span className="text-[12px] text-ink-faint">mp3, m4a, wav or mp4, up to 2 hours (500 MB)</span>
            </button>
            <input ref={fileInput} type="file" accept=".mp3,.m4a,.wav,.mp4,audio/*,video/mp4" className="sr-only" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          </div>
        )}

        <div className="glass mt-5 flex items-center gap-3 p-4">
          <span className="flex h-10 w-10 items-center justify-center rounded-[14px] bg-plum-tint text-plum"><IconGlobe size={19} /></span>
          <p className="flex-1 text-[13px]">
            <span className="block font-bold">Writing in {lang.name}</span>
            <span className="text-ink-faint">{language === "en" ? "Indian English" : STYLE_LABEL[style]}</span>
          </p>
          <Link href="/language/" className="text-[12px] font-bold text-teal">Change</Link>
        </div>

        {error && (
          <p role="alert" className="mt-5 rounded-[16px] bg-coral-tint px-4 py-3 text-[13px] font-semibold text-[#b5503b]">{error}</p>
        )}

        <div className="glass mt-5 p-4">
          <p className="text-[13px] font-bold">You&rsquo;ll get</p>
          <ul className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1.5 text-[13px] text-ink-soft">
            <li>10 Shorts scripts</li>
            <li>3 LinkedIn posts</li>
            <li>3 X posts</li>
            <li>1 thread</li>
            <li>10 hashtag sets</li>
            <li>Captions file</li>
          </ul>
        </div>

        {notice && (
          <div role="status" className="glass mt-5 p-4 text-[13px]">
            <p className="font-bold">Transcription switches on in the next update</p>
            <p className="mt-1 text-ink-soft">Your account and language are saved. Until then, you can see what a finished week looks like.</p>
            <button type="button" onClick={() => router.push("/project/sample/")} className="btn btn-ghost btn-sm mt-3">See the sample week</button>
          </div>
        )}

        <button type="submit" className="btn btn-teal mt-6 w-full">Make my week of content</button>
        <p className="mt-3 text-center text-[12px] text-ink-faint">You&rsquo;ll check the transcript before anything is written.</p>
      </form>
    </main>
  );
}
