// Turns "theme": {"pack": ...} into caption and theme defaults. Anything set in edit.json still wins.
import type { EditProps } from "../types";
import { themeOf } from "./themes";

export const applyPack = (props: EditProps): EditProps => {
  const theme = themeOf(props.theme?.pack);
  if (!theme) return props;
  if (props.format !== "9:16") throw new Error("Style packs are designed for 9:16 only.");
  return {
    ...props,
    theme: { font: theme.captionFont, accent: theme.main.accent, ...props.theme },
    captions: props.captions && {
      ...props.captions,
      style: {
        mode: "phrase",
        font: theme.captionFont,
        fontSize: theme.captionSize,
        color: theme.main.ink,
        highlightColor: theme.main.accentText,
        strokeColor: "transparent",
        maxWords: 3,
        maxChars: 24,
        y: 0.76,
        ...props.captions.style,
      },
    },
  };
};
