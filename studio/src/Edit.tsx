// The whole video, from its data. Trimmed from the Claude video editor's Edit.tsx: drawn scenes, talk-style
// backdrops with their graphics, and captions. Footage and sound are handled by the app itself.
import React, { useMemo } from "react";
import { AbsoluteFill, Sequence, useCurrentFrame, useVideoConfig } from "remotion";
import { Captions } from "./components/Captions";
import { computeLayout } from "./layout";
import { Scenes } from "./scenes";
import { applyPack } from "./stylepacks/apply";
import { themeOf } from "./stylepacks/themes";
import { SHOT_FONTS } from "./shots";
import { MomentLayer } from "./talk/Moments";
import { applyTalk, Backdrop, Cuts } from "./talk/Stage";
import { talkFonts, talkOf } from "./talk/styles";
import type { PlacedSegment } from "./timeline";
import type { EditProps, FontName } from "./types";

/** Talk-style backdrops, with the graphics that sit behind everything. */
const Backdrops: React.FC<{ props: EditProps; placed: PlacedSegment[] }> = ({ props, placed }) => (
  <>
    {placed.map((s) => {
      const style = s.backdrop ? talkOf(s.talk ?? props.theme?.talk) : undefined;
      if (!style) return null;
      return (
        <Sequence key={s.index} from={s.fromFrame} durationInFrames={s.frames}>
          <Backdrop style={style} />
          <MomentLayer props={props} placed={placed} behind offset={s.fromFrame} />
        </Sequence>
      );
    })}
  </>
);

/** A small box that stays for the whole video (investing topics: "Not financial advice"). */
const Notice: React.FC<{ text: string }> = ({ text }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (frame / fps > 6) return null;
  return (
    <div style={{ position: "absolute", left: 0, right: 0, bottom: 150, textAlign: "center" }}>
      <span style={{ background: "rgba(10,10,12,0.78)", color: "#fff", fontFamily: "sans-serif", fontSize: 32, padding: "10px 22px", borderRadius: 8 }}>{text}</span>
    </div>
  );
};

export const fontsOf = (input: EditProps): FontName[] => {
  const props = applyTalk(applyPack(input));
  const looks = [props.theme?.talk, ...props.segments.map((s) => s.talk)].map((n) => talkOf(n)).filter((x) => x !== undefined);
  const packs = [props.theme?.pack, ...props.segments.map((s) => s.pack)].map((n) => themeOf(n)).filter((x) => x !== undefined);
  const has = (name: string) => props.segments.some((s) => s.scene === name);
  return [
    ...new Set<FontName>([
      props.captions?.style?.font ?? props.theme?.font ?? "InterTight",
      ...packs.flatMap((p) => [p.headingFont, p.bodyFont, p.captionFont]),
      ...looks.flatMap((t) => talkFonts(t)),
      ...((props.moments?.length ?? 0) > 0 ? (["InterTight", "Gloock"] as FontName[]) : []),
      ...(props.segments.some((s) => s.scene?.startsWith("ref:")) ? SHOT_FONTS : []),
      ...(has("shk") || has("cover") ? (["InterTight", "InstrumentSerif", "SpaceMono", "Gloock"] as FontName[]) : []),
      ...(has("shg") ? (["Inter", "InstrumentSerif", "PlayfairDisplay", "SpaceMono", "Oswald"] as FontName[]) : []),
      ...(has("end") ? (["InterTight"] as FontName[]) : []),
      ...(has("swiss") ? (["Archivo"] as FontName[]) : []),
    ]),
  ];
};

export const Edit: React.FC<EditProps> = (input) => {
  const props = useMemo(() => applyTalk(applyPack(input)), [input]);
  const { placed, pages } = useMemo(() => computeLayout(props), [props]);
  return (
    <AbsoluteFill style={{ backgroundColor: "#000" }}>
      <Cuts props={props} placed={placed}>
        <Backdrops props={props} placed={placed} />
        <Scenes placed={placed} words={props.captions?.words} pack={props.theme?.pack} />
        <MomentLayer props={props} placed={placed} behind={false} />
        <Captions props={props} pages={pages} />
      </Cuts>
      {props.notice ? <Notice text={props.notice} /> : null}
    </AbsoluteFill>
  );
};
