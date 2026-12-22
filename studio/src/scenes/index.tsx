// Drawn scenes a segment can ask for by name: "shk" (myth-kit), "shg" (glow-split), "swiss", "pack" (style packs) and
// "ref:<style>/<shot>" (the rebuilt reference shots). Everything on screen comes from the segment's data.
import React from "react";
import { Sequence, useVideoConfig } from "remotion";
import { RefShot } from "../shots";
import { PackScene } from "../stylepacks/PackScene";
import { themeOf, type PackName } from "../stylepacks/themes";
import type { PlacedSegment } from "../timeline";
import type { Word } from "../types";
import { SceneWords } from "./cue";
import { endScenes } from "./endcard";
import { glowsplitScenes } from "./glowsplit";
import { mythkitScenes, mythkitThumb } from "./mythkit";
import { swissScenes } from "./swiss";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const SCENES: Record<string, React.FC<any>> = { ...mythkitScenes, ...mythkitThumb, ...glowsplitScenes, ...swissScenes, ...endScenes };

/** A scene that can't be drawn is replaced by its words, never by a black screen; the page reports what went wrong. */
class Safe extends React.Component<{ words: Word[]; children: React.ReactNode }, { broken: boolean }> {
  state = { broken: false };
  static getDerivedStateFromError() {
    return { broken: true };
  }
  componentDidCatch(e: Error) {
    ((window as unknown as { __hfErrors?: string[] }).__hfErrors ??= []).push(String(e.message).slice(0, 200));
  }
  render() {
    if (!this.state.broken) return this.props.children;
    const Plain = mythkitScenes.shk;
    return <Plain data={{ tone: "dark", noBrand: true, words: this.props.words.map((w) => ({ w: w.text, at: w.start })), presenter: { poses: [{ pose: "point", at: 0 }], w: 500 } }} />;
  }
}

export const Scenes: React.FC<{ placed: PlacedSegment[]; words?: Word[]; pack?: PackName }> = ({ placed, words = [], pack }) => {
  const { fps } = useVideoConfig();
  return (
    <>
      {placed.map((segment) => {
        if (!segment.scene) return null;
        const from = segment.fromFrame / fps;
        const to = (segment.fromFrame + segment.frames) / fps;
        const spoken = words.filter((w) => w.start >= from - 0.02 && w.start < to - 0.02).map((w) => ({ ...w, start: w.start - from, end: w.end - from }));
        let body: React.ReactNode = null;
        if (segment.scene === "pack") {
          const theme = themeOf(segment.pack ?? pack);
          const isPack = (i: number) => placed[i]?.scene === "pack";
          if (theme) body = <PackScene theme={theme} data={segment.data!} frames={segment.frames} enter={isPack(segment.index - 1)} exit={isPack(segment.index + 1)} />;
        } else if (segment.scene.startsWith("ref:")) {
          body = <RefShot name={segment.scene} data={segment.data as never} frames={segment.frames} start={from} />;
        } else {
          const Scene = SCENES[segment.scene];
          if (Scene) body = <SceneWords.Provider value={spoken}><Scene from={0} data={segment.data} /></SceneWords.Provider>;
        }
        return <Sequence key={segment.index} from={segment.fromFrame} durationInFrames={segment.frames} name={segment.scene}><Safe words={spoken}>{body}</Safe></Sequence>;
      })}
    </>
  );
};
