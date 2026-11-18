"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { IconBack } from "@/components/icons";
import { Mark } from "@/components/ui";
import { isApp } from "@/lib/native";
import { createClient } from "@/lib/supabase/client";

export default function SignInPage() {
  return (
    <Suspense>
      <SignIn />
    </Suspense>
  );
}

function SignIn() {
  const search = useSearchParams();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function google() {
    setBusy(true);
    setError(null);
    const next = search.get("next");
    const query = next ? `?next=${encodeURIComponent(next)}` : "";
    if (isApp()) {
      // Google blocks sign-in inside app web views, so it opens in Chrome and comes back through /auth/native
      const { data, error } = await createClient().auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: `${window.location.origin}/auth/native/${query}`, skipBrowserRedirect: true },
      });
      if (!error && data.url) {
        const { Browser } = await import("@capacitor/browser");
        await Browser.open({ url: data.url });
        setBusy(false);
        return;
      }
      setError("Google sign-in didn’t start. Check your connection and try again.");
      setBusy(false);
      return;
    }
    const redirectTo = `${window.location.origin}/auth/callback${query}`;
    const { error } = await createClient().auth.signInWithOAuth({ provider: "google", options: { redirectTo } });
    if (error) {
      setError("Google sign-in didn’t start. Check your connection and try again.");
      setBusy(false);
    }
  }

  const failed = search.has("error");

  return (
    <main className="flex min-h-dvh flex-col pb-8 pt-4">
      <Link href="/" aria-label="Back" className="-ml-1 flex h-10 w-10 items-center justify-center rounded-full hover:bg-white/60">
        <IconBack size={20} />
      </Link>

      <div className="mt-16 flex flex-1 flex-col items-center text-center">
        <Mark size={56} />
        <h1 className="mt-6 text-[1.6rem] font-extrabold leading-tight tracking-[-0.02em]">Sign in to Rupantar</h1>
        <p className="mt-2 max-w-[18rem] text-[14px] text-ink-soft">Your projects, language and plan are saved to your account.</p>

        <button type="button" onClick={google} disabled={busy} className="btn btn-ghost mt-10 w-full !min-h-[54px] text-[15px]">
          <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
            <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
            <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
            <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
            <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
          </svg>
          {busy ? "Opening Google…" : "Continue with Google"}
        </button>

        {(error || failed) && (
          <p role="alert" className="mt-4 rounded-[16px] bg-coral-tint px-4 py-3 text-[13px] font-semibold text-[#b5503b]">
            {error ?? "Sign-in didn’t finish. Try again."}
          </p>
        )}

        <p className="mt-auto pt-10 text-[12px] text-ink-faint">
          By continuing you agree to the <Link href="/terms/" className="font-semibold text-teal">Terms</Link> and{" "}
          <Link href="/privacy/" className="font-semibold text-teal">Privacy policy</Link>.
        </p>
      </div>
    </main>
  );
}
