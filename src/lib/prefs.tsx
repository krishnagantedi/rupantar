"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

export type LangId = "te" | "hi" | "ta" | "en";
export type WritingStyle = "mixed" | "native" | "roman";

export type Language = {
  id: LangId | "kn" | "ml" | "mr" | "bn";
  name: string; // English name, used in the interface
  native: string; // the language's own name
  glyph: string; // short mark for tiles
  available: boolean;
  mixName?: string; // what the code-mixed form is called
};

export const LANGUAGES: Language[] = [
  { id: "te", name: "Telugu", native: "తెలుగు", glyph: "తె", available: true, mixName: "Tenglish" },
  { id: "hi", name: "Hindi", native: "हिन्दी", glyph: "हि", available: true, mixName: "Hinglish" },
  { id: "ta", name: "Tamil", native: "தமிழ்", glyph: "த", available: true, mixName: "Tanglish" },
  { id: "en", name: "English", native: "English", glyph: "En", available: true },
  { id: "kn", name: "Kannada", native: "ಕನ್ನಡ", glyph: "ಕ", available: false },
  { id: "ml", name: "Malayalam", native: "മലയാളം", glyph: "മ", available: false },
  { id: "mr", name: "Marathi", native: "मराठी", glyph: "म", available: false },
  { id: "bn", name: "Bengali", native: "বাংলা", glyph: "বা", available: false },
];

export function languageOf(id: LangId) {
  return LANGUAGES.find((l) => l.id === id)!;
}

/* CSS class for text written in a language's own script */
export function scriptClass(id: LangId) {
  return id === "en" ? "" : `script-${id}`;
}

type Prefs = { language: LangId; style: WritingStyle; onboarded: boolean; name: string | null; email: string | null };
const DEFAULTS: Prefs = { language: "te", style: "mixed", onboarded: false, name: null, email: null };

type Ctx = Prefs & {
  ready: boolean;
  signedIn: boolean;
  update: (p: Partial<Pick<Prefs, "language" | "style" | "onboarded">>) => Promise<void>;
};
const PrefsContext = createContext<Ctx | null>(null);

// Language and writing style live on the creator's profile row in Supabase,
// so they follow the creator across devices.
export function PrefsProvider({ children }: { children: React.ReactNode }) {
  const [prefs, setPrefs] = useState<Prefs>(DEFAULTS);
  const [ready, setReady] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);

  useEffect(() => {
    const supabase = createClient();
    let alive = true;

    async function load() {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!alive) return;
      if (!user) {
        setUserId(null);
        setPrefs(DEFAULTS);
        setReady(true);
        return;
      }
      const { data } = await supabase
        .from("profiles")
        .select("display_name, content_language, writing_style, onboarded")
        .eq("id", user.id)
        .single();
      if (!alive) return;
      setUserId(user.id);
      setPrefs({
        language: (data?.content_language as LangId) ?? "te",
        style: (data?.writing_style as WritingStyle) ?? "mixed",
        onboarded: data?.onboarded ?? false,
        name: data?.display_name ?? null,
        email: user.email ?? null,
      });
      setReady(true);
    }

    load();
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN" || event === "SIGNED_OUT") load();
    });
    return () => {
      alive = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  const update = useCallback<Ctx["update"]>(
    async (p) => {
      setPrefs((prev) => ({ ...prev, ...p }));
      if (!userId) return;
      const row: Record<string, unknown> = {};
      if (p.language) row.content_language = p.language;
      if (p.style) row.writing_style = p.style;
      if (p.onboarded !== undefined) row.onboarded = p.onboarded;
      await createClient().from("profiles").update(row).eq("id", userId);
    },
    [userId],
  );

  return (
    <PrefsContext.Provider value={{ ...prefs, ready, signedIn: !!userId, update }}>{children}</PrefsContext.Provider>
  );
}

export function usePrefs() {
  const ctx = useContext(PrefsContext);
  if (!ctx) throw new Error("usePrefs must be used inside PrefsProvider");
  return ctx;
}
