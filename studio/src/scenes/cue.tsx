// Animations are tied to spoken words, so a new voiceover re-times every scene by itself.
import React, { useContext } from "react";
import { useCurrentFrame, useVideoConfig } from "remotion";
import type { Word } from "../types";

/** Words spoken during the current scene, with times in seconds from the scene start. */
export const SceneWords = React.createContext<Word[]>([]);

const plain = (s: string) => s.toLowerCase().replace(/[^a-z0-9$]/g, "");

/**
 * cue("budget", 3) = the second at which "budget" is first spoken in this scene, or 3 if it never is.
 * Matches the start of a word; `nth` picks a later occurrence.
 */
export const useCue = () => {
  const words = useContext(SceneWords);
  return (word: string, fallback: number, nth = 1): number => {
    const key = plain(word);
    const hit = words.filter((w) => plain(w.text).startsWith(key))[nth - 1];
    return hit ? hit.start : fallback;
  };
};

export const useTime = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return frame / fps;
};
