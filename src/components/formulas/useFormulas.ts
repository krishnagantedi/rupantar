"use client";

import { useCallback, useEffect, useState } from "react";
import { BUILT_IN, type Formula } from "@/lib/formulas";

/* Rupantar's formulas and the creator's own, kept in step with the server */

let cache: Formula[] | null = null;
const listeners = new Set<(mine: Formula[]) => void>();
const publish = (mine: Formula[]) => {
  cache = mine;
  listeners.forEach((l) => l(mine));
};

export function useFormulas() {
  const [mine, setMine] = useState<Formula[] | null>(cache);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    listeners.add(setMine);
    if (cache === null) {
      fetch("/api/formulas/")
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error("load"))))
        .then((d: { mine: Formula[] }) => publish(d.mine))
        .catch(() => {
          setError("Your saved formulas couldn't load. Rupantar's still work.");
          publish([]);
        });
    }
    return () => {
      listeners.delete(setMine);
    };
  }, []);

  const save = useCallback(async (f: Formula): Promise<Formula> => {
    const isNew = !f.id || BUILT_IN.some((b) => b.id === f.id);
    const res = await fetch(isNew ? "/api/formulas/" : `/api/formulas/${f.id}/`, {
      method: isNew ? "POST" : "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...f, builtIn: undefined }),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok || !d.formula) throw new Error(d.error || "Couldn't save the formula. Try again.");
    const saved = d.formula as Formula;
    const list = cache ?? [];
    publish(isNew ? [saved, ...list] : list.map((x) => (x.id === saved.id ? saved : x)));
    return saved;
  }, []);

  const remove = useCallback(async (id: string) => {
    const res = await fetch(`/api/formulas/${id}/`, { method: "DELETE" });
    if (!res.ok) throw new Error("Couldn't delete it. Try again.");
    publish((cache ?? []).filter((x) => x.id !== id));
  }, []);

  return { builtIn: BUILT_IN, mine, error, save, remove };
}
