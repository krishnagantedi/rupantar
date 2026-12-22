// Runs one video as a page the phone can film: window.__EDIT holds the video, and the page answers the same calls as a
// HyperFrames page (window.gsap, window.__timelines.main.seek(seconds)), so the phone needs nothing new to draw it.
// Frames are drawn at the exact time asked for: movements timed at 30 a second stay correct and are smooth at 60.
import { Thumbnail } from "@remotion/player";
import type { ComponentType } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { Edit, fontsOf } from "./Edit";
import { fontFamily, needScripts } from "./fonts";
import { totalFrames } from "./timeline";
import type { EditProps } from "./types";

const w = window as unknown as { __EDIT: EditProps; __hfErrors?: string[]; gsap?: object; __timelines?: object };
const edit = w.__EDIT;
const total = totalFrames(edit);
const errors = (w.__hfErrors ??= []);
window.addEventListener("error", (e) => errors.push(String(e.message)));

needScripts(JSON.stringify(edit));
fontsOf(edit).forEach((f) => fontFamily(f));

let now = 0;
const root = createRoot(document.getElementById("root")!, { onUncaughtError: (e) => errors.push(String(e)) });
const draw = (t: number) => {
  now = t;
  const frame = Math.max(0, Math.min(total - 0.001, t * edit.fps));
  flushSync(() =>
    root.render(
      <Thumbnail
        component={Edit as unknown as ComponentType<Record<string, unknown>>}
        inputProps={edit as unknown as Record<string, unknown>}
        compositionWidth={1080}
        compositionHeight={1920}
        durationInFrames={total}
        fps={edit.fps}
        frameToDisplay={frame}
        noSuspense
        style={{ width: 1080, height: 1920 }}
        errorFallback={({ error }) => {
          errors.push(String(error?.stack ?? error).slice(0, 400));
          return null;
        }}
      />,
    ),
  );
};

// Text is measured to fit its space, so nothing is drawn until every font is in
document.fonts.forEach((f) => void f.load().catch(() => errors.push(`font ${f.family}`)));
void document.fonts.ready.then(() => {
  draw(0);
  w.gsap ??= {};
  w.__timelines = { main: { seek: (t: number) => draw(t), time: () => now } };
});
