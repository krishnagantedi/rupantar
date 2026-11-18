"use client";

import { useEffect } from "react";
import { isApp } from "@/lib/native";

/* Inside the Android app: brings sign-in back from Chrome and makes the back button go back a screen */
export function NativeBridge() {
  useEffect(() => {
    if (!isApp()) return;
    let cleanup: (() => void) | undefined;
    (async () => {
      const [{ App }, { Browser }] = await Promise.all([import("@capacitor/app"), import("@capacitor/browser")]);
      const open = await App.addListener("appUrlOpen", async ({ url }) => {
        const u = new URL(url);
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
