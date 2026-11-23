# video-shotcraft

Some motion in Rupantar's AI videos is ported from **video-shotcraft**
(https://github.com/Vincentwei1021/video-shotcraft), licensed under the Apache License 2.0 (see `LICENSE` in this folder).

The original shots are Remotion (React) components for 16:9 video. Rupantar's versions were rewritten for 9:16
in `src/lib/web/motionPaint.ts` (website) and `android/app/src/main/java/in/rupantar/app/KeynoteRenderer.java` (app),
redesigned for Rupantar's content and colours, without the original copy, branding, sounds or music.

| video-shotcraft shot | Rupantar |
|---|---|
| transition/tear-streak-transitions (GlitchDisplace) | scene transition 5 (tear) |
| transition/wipe-transitions (BlindsSlice) | scene transition 6 (blinds) |
| transition/card-flip-reveal | scene transition 7 (flip) |
| transition/line-carry-transition | scene transition 8 (line wipe) |
| typography/outline-word-fill | layout `outline_fill` |
| typography/gradient-word-sweep | layout `gradient_sweep` |
| typography/glitch-cycle | layout `glitch_cycle` |
| typography/vertical-word-roll-blur-cycle | layout `word_roll` |
| opening/text-as-mask | layout `text_mask` |
| rhythm/speed-ramp-freeze (FreezeAnnotateReal) | layout `freeze_frame` |
