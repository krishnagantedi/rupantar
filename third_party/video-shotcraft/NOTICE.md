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
| transition/page-turn-transitions (barn door) | scene transition 9 |
| transition/mosaic-reframe | scene transition 10 (mosaic) |
| transition/print-texture-transitions (ink bleed) | scene transition 11 |
| transition/gradient-transition | scene transition 12 (gradient band) |
| transition/white-flash-logo-simplify-cut | scene transition 13 (white flash) |
| transition/bottom-push-stack-wipe | scene transition 14 (push up) |
| opening/letterspace-materialize | layout `letterspace` |
| opening/orbit-ring-title-open | layout `orbit_ring` |
| opening/stroke-segment-build | layout `neon_build` |
| opening/spotlight-hero-card | layout `spotlight_card` |
| camera/crash-zoom-punch | layout `crash_zoom` |
| outro/grain-dissolve | layout `grain_dissolve` |
| outro/neon-triple-marquee | layout `neon_marquee` |
