"use client";

import { useEffect } from "react";
import { isApp } from "@/lib/native";

const syncing = new Set<string>();
const failedAt = new Map<string, number>();

/* Inside the Android app: brings sign-in back from Chrome and makes the back button go back a screen */
export function NativeBridge() {
  useEffect(() => {
    if (!isApp()) return;
    let cleanup: (() => void) | undefined;
    (async () => {
      const [{ App }, { Browser }, { Clips }] = await Promise.all([
        import("@capacitor/app"),
        import("@capacitor/browser"),
        import("@/lib/native/clips"),
      ]);
      // Send the last crash (if any) so it can be fixed
      Clips.lastCrash()
        .then(async ({ report }) => {
          if (!report) return;
          const info = await App.getInfo().catch(() => null);
          await fetch("/api/crash/", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ report, build: info?.build }),
          });
        })
        .catch(() => {});
      const open = await App.addListener("appUrlOpen", async ({ url }) => {
        const u = new URL(url);
        if (u.host === "youtube") {
          await Browser.close().catch(() => {});
          window.location.href = `/profile/?youtube=${encodeURIComponent(u.searchParams.get("result") ?? "error")}`;
          return;
        }
        if (u.host === "videos") {
          window.location.href = "/videos/";
          return;
        }
        if (u.host !== "auth") return;
        await Browser.close().catch(() => {});
        const code = u.searchParams.get("code");
        const next = u.searchParams.get("next");
        window.location.href = code
          ? `/auth/callback/?code=${encodeURIComponent(code)}${next ? `&next=${encodeURIComponent(next)}` : ""}`
          : "/sign-in/?error=1";
      });
      // Finished videos go to the account's cloud storage too, so the website shows them
      // One upload at a time (every progress update used to start another round, so dozens ran at once and the
      // connections were reset), and a video that failed waits 10 minutes before it's tried again
      let latest: import("@/lib/native/clips").VideoJob[] = [];
      let running = false;
      const syncJobs = async (jobs: import("@/lib/native/clips").VideoJob[]) => {
        latest = jobs;
        if (running) return;
        running = true;
        try {
          await syncRound();
        } finally {
          running = false;
        }
      };
      const syncRound = async () => {
        const { uploadVideo, uploadFromPhone, isSynced } = await import("@/lib/sync");
        const { Capacitor } = await import("@capacitor/core");
        for (const j of latest) {
          const localId = `app-${j.id}`;
          if (j.stage !== "ready" || !j.path || isSynced(localId) || syncing.has(localId) || (failedAt.get(localId) ?? 0) > Date.now() - 600_000) continue;
          syncing.add(localId);
          const meta = { localId, kind: j.kind, title: j.title, projectId: j.projectId || null, projectTitle: j.projectTitle, shortIndex: j.shortIndex, durationMs: j.durationMs ?? 0, thumb: j.thumb ?? "", madeOn: "app" as const };
          try {
            // Newer apps upload the file natively; older ones read it through the page (which can fail across origins)
            try {
              await uploadFromPhone(j.path, meta);
            } catch (e) {
              if (!/not implemented|unimplemented/i.test((e as Error).message || "")) throw e;
              const blob = await (await fetch(Capacitor.convertFileSrc(j.path))).blob();
              await uploadVideo(new Blob([blob], { type: "video/mp4" }), meta);
            }
          } catch (e) {
            failedAt.set(localId, Date.now());
            // Tried again in 10 minutes; reported so a failing upload shows in the server logs
            fetch("/api/crash/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ report: `VIDEO UPLOAD FAILED (${j.kind}): ${(e as Error)?.message ?? e}`, build: "sync" }) }).catch(() => {});
          } finally {
            syncing.delete(localId);
          }
        }
      };
      Clips.listJobs().then(({ jobs }) => syncJobs(jobs)).catch(() => {});
      const jobsHandle = await Clips.addListener("jobs", ({ jobs }) => {
        void syncJobs(jobs);
      });
      const back = await App.addListener("backButton", ({ canGoBack }) => {
        if (canGoBack) window.history.back();
        else App.exitApp();
      });
      cleanup = () => {
        jobsHandle.remove();
        open.remove();
        back.remove();
      };
    })();
    return () => cleanup?.();
  }, []);
  return null;
}
