"use client";

import { useEffect } from "react";
import { isApp } from "@/lib/native";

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
      const back = await App.addListener("backButton", ({ canGoBack }) => {
        if (canGoBack) window.history.back();
        else App.exitApp();
      });
      cleanup = () => {
        open.remove();
        back.remove();
      };
    })();
    return () => cleanup?.();
  }, []);
  return null;
}
