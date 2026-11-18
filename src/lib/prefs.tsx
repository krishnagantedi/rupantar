"use client";

import { createContext, useCallback, useContext, useSyncExternalStore } from "react";

export type LangId = "te" | "hi" | "ta" | "en";
export type WritingStyle = "mixed" | "native" | "roman";

export type Language = {
  id: LangId | "kn" | "ml" | "mr" | "bn";
  name: string;        // English name, used in the interface
  native: string;      // the language's own name, shown as a glyph
  glyph: string;       // short mark for tiles
  available: boolean;
  mixName?: string;    // what the code-mixed form is called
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

type Prefs = { language: LangId; style: WritingStyle; onboarded: boolean };
const DEFAULTS: Prefs = { language: "te", style: "mixed", onboarded: false };
const KEY = "rupantar.prefs.v1";

type Ctx = Prefs & { ready: boolean; update: (p: Partial<Prefs>) => void };
const PrefsContext = createContext<Ctx | null>(null);

// A tiny store over localStorage. Module 2 saves these to the user's profile row instead.
let cache: Prefs | null = null;
const listeners = new Set<() => void>();

function read(): Prefs {
  if (cache) return cache;
  let stored: Partial<Prefs> = {};
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) stored = JSON.parse(raw);
  } catch {
    /* storage can be unavailable; defaults are fine */
  }
  cache = { ...DEFAULTS, ...stored };
  return cache;
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

function write(p: Partial<Prefs>) {
  cache = { ...read(), ...p };
  try {
    localStorage.setItem(KEY, JSON.stringify(cache));
  } catch {
    /* ignore */
  }
  listeners.forEach((l) => l());
}

const serverPrefs = () => DEFAULTS;

export function PrefsProvider({ children }: { children: React.ReactNode }) {
  const prefs = useSyncExternalStore(subscribe, read, serverPrefs);
  const ready = useSyncExternalStore(subscribe, () => true, () => false);
  const update = useCallback((p: Partial<Prefs>) => write(p), []);
  return <PrefsContext.Provider value={{ ...prefs, ready, update }}>{children}</PrefsContext.Provider>;
}

export function usePrefs() {
  const ctx = useContext(PrefsContext);
  if (!ctx) throw new Error("usePrefs must be used inside PrefsProvider");
  return ctx;
}
