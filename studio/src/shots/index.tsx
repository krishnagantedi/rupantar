// Registry of the shot-by-shot rebuilds. In edit.json: {"scene": "ref:noir/price", "duration": 3, "data": {...}}
import React from "react";
import type { FontName } from "../types";
import { ClipStart, type ShotData, type ShotDef } from "./kit";
import { gold } from "./gold";
import { lime } from "./lime";
import { navy } from "./navy";
import { noir } from "./noir";
import { paper } from "./paper";
import { red } from "./red";
import { street } from "./street";

export const SHOTS: Record<string, ShotDef> = { ...noir, ...navy, ...lime, ...red, ...gold, ...street, ...paper };

/** Every font a rebuilt shot may use. */
export const SHOT_FONTS: FontName[] = ["InterTight", "Italianno", "InstrumentSerif", "Montserrat", "Anton", "PixelifySans", "PlayfairDisplay", "Outfit"];

export const RefShot: React.FC<{ name: string; data?: ShotData; frames: number; start: number }> = ({ name, data, frames, start }) => {
  const shot = SHOTS[name.slice(4)];
  if (!shot) throw new Error(`Unknown shot "${name}". Known: ${Object.keys(SHOTS).map((s) => `ref:${s}`).join(", ")}`);
  const C = shot.C;
  return (
    <ClipStart.Provider value={data?.from ?? start}>
      <C data={data ?? {}} frames={frames} />
    </ClipStart.Provider>
  );
};
