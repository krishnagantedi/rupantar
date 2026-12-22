"use client";

import { useState } from "react";
import { Sheet } from "@/components/Sheet";

export type Eleven = { ready: boolean; voices: { id: string; name: string; mine: boolean }[]; left: number | null; resets: number | null; problem: string; limited?: boolean };
type Profile = { voice_profile: string; eleven_voice_id: string; eleven_voice_name: string };

/** How the creator writes and sounds: read before every script, and used for the channel voice */
export function StudioSettings({ profile, eleven, onClose, onSaved }: { profile: Profile; eleven: Eleven | null; onClose: () => void; onSaved: (p: Profile) => void }) {
  const [p, setP] = useState(profile);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function save() {
    setSaving(true);
    setError("");
    try {
      const res = await fetch("/api/studio/profile/", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(p) });
      if (!res.ok) throw new Error(((await res.json().catch(() => ({}))) as { error?: string }).error || "Couldn't save. Try again.");
      onSaved(p);
    } catch (e) {
      setError(e instanceof TypeError ? "The internet connection dropped. Try again." : (e as Error).message);
      setSaving(false);
    }
  }

  return (
    <Sheet
      title="Your voice"
      onClose={onClose}
      footer={<>{error && <p role="alert" className="mb-2.5 rounded-[14px] bg-coral-tint px-3.5 py-2.5 text-[12.5px] font-medium text-danger">{error}</p>}<button type="button" className="btn btn-teal w-full" disabled={saving} onClick={save}>{saving ? "Saving…" : "Save"}</button></>}
    >
      <label className="block">
        <span className="text-[17px] font-semibold tracking-[-0.02em]">ElevenLabs voice</span>
        {eleven?.voices.length ? (
          <select className="field mt-3" value={p.eleven_voice_id} onChange={(e) => setP({ ...p, eleven_voice_id: e.target.value, eleven_voice_name: eleven.voices.find((v) => v.id === e.target.value)?.name ?? p.eleven_voice_name })}>
            {!eleven.voices.some((v) => v.id === p.eleven_voice_id) && <option value={p.eleven_voice_id}>{p.eleven_voice_name || "Pick a voice"}{p.eleven_voice_name ? " (not in this account)" : ""}</option>}
            {eleven.voices.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
          </select>
        ) : <span className="mt-2 block text-[13.5px] text-ink-soft">{!eleven ? "Checking ElevenLabs…" : eleven.limited ? `${p.eleven_voice_name ? `Using "${p.eleven_voice_name}". ` : ""}Rupantar's ElevenLabs key isn't allowed to list voices or show your balance. In ElevenLabs, turn on Voices (read) and User (read) for the key to see them here.` : eleven.problem || "This ElevenLabs account has no voices."}</span>}
        {eleven?.voices.length && eleven.problem ? <span className="mt-2 block text-[12.5px] text-amber">{eleven.problem}</span> : null}
      </label>
      <label className="mt-8 block">
        <span className="text-[17px] font-semibold tracking-[-0.02em]">How you write</span>
        <span className="mt-1 block text-[13px] text-ink-soft">Read before every script. Add lines you like and words you never use.</span>
        <textarea className="field mt-3 min-h-[46vh] resize-y py-3.5 text-[13.5px] leading-relaxed" value={p.voice_profile} maxLength={12000} onChange={(e) => setP({ ...p, voice_profile: e.target.value })} placeholder="e.g. Calm, talks to one friend, short lines, dry humour on the twist. Never says game-changer." />
      </label>
    </Sheet>
  );
}
