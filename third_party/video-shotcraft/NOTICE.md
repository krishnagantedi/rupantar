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
| data/gauge-readout-moves | layout `gauge_trio` |
| data/before-after-slider-scrub | layout `before_after` |
| data/timeline-travel | layout `timeline_travel` |
| data/chart-live-moves | layout `chart_burst` |
| typography/marker-underline-title | layout `marker_underline` |
| typography/blur-slide | layout `blur_slide` |
| typography/flying-words | layout `flying_words` |
| typography/brace-expand | layout `brace_expand` |
| typography/countdown-arc-scatter | layout `countdown_arc` |
| typography/pill-slot-cycle | layout `pill_slot` |
| typography/paper-title-card | layout `paper_title` |
| ui-entrance/deck-deal-flyin | layout `deck_deal` |
| ui-entrance/list-stack-press | layout `list_press` |
| ui-entrance/radial-wave | layout `radial_wave` |
| ui-entrance/document-typewriter-reveal | layout `doc_typewriter` |
| effects/slam-entrance-moves | layout `score_slam` |
| effects/scan-bracket-sweep | layout `scan_bracket` |
| effects/spotlight-sweep-moves | layout `spotlight_reveal` |
| effects/riso-print-hits | layout `riso_hit` |
| effects/fui-hud-moves | layout `reticle_lock` |
| effects/impact-feedback | layout `hit_combo` |
| effects/aurora-bloom-bg-flip | layout `aurora_flip` |
| interaction/chip-grid-single-select-blackout | layout `chip_select` |
| interaction/type-and-filter | layout `filter_grid` |
| interaction/voice-waveform-live | layout `voice_wave` |
| interaction/theme-switch-moves | layout `theme_sweep` |
| interaction/picker-carousel-feature-cycle | layout `picker_wheel` |
| interaction/hashtag-to-pill-materialize | layout `hashtag_pill` |
| opening/icon-field-colorize | layout `icon_field` |
| opening/fracture | layout `fracture` |
| typography/lead-word-zoom-assemble | layout `lead_zoom` |
| typography/text-column-converge | layout `column_converge` |
| typography/title-demote-to-label | layout `title_demote` |
| typography/word-relay-filmstrip | layout `word_relay` |
| typography/word-relay-geometry | layout `relay_geometry` |
| ui-entrance/carousel-3d | layout `carousel_3d` |
| ui-entrance/card-stack | layout `card_fan` |
| ui-entrance/draw-svg-trace | layout `trace_draw` |
| ui-entrance/wall-reveal-moves | layout `bento_light` |
| rhythm/quad-split-parallel-scenes | layout `quad_split` |
| rhythm/beat-cut-moves | layout `flash_crops` |
| rhythm/panel-grid-moves | layout `comic_panels` |
| transition/circle-match-iris | layout `rank_iris` |
| outro/logo-shrink-wordmark-lockup | layout `wordmark_lockup` |
| outro/ui-strip-away-outro | layout `strip_away` |
| typography/type-assembly-moves (SplitTextStagger) | layout `split_rise` |
| typography/type-assembly-moves (LetterformDriftAssembly) | layout `letter_drift` |
| typography/type-assembly-moves (TextOnPath) | layout `text_on_path` |
| typography/type-entrance-moves (LetterDropPhysics) | layout `letter_drop` |
| typography/type-rhythm-sync (FontWeightPump) | layout `weight_pump` |
| typography/type-rhythm-sync (KaraokeFillSync) | layout `karaoke_fill` |
| typography/typewriter-moves | layout `typo_retype` |
| typography/brand-ink-open | layout `brand_ink` |
| effects/light-play-moves (SpotlightSweepReveal) | layout `sweep_light` |
| effects/light-play-moves (SheenSweepRetry) | layout `sheen_card` |
| effects/icon-performance-moves | layout `attention_bounce` |
| effects/glow-flyline-moves (FlylineArc) | layout `flyline` |
| effects/glow-flyline-moves (GlowOrbAmbient) | layout `glow_orbs` |
| effects/radial-ripple-phone-chips | layout `phone_ripple` |
| effects/scanline-assemble-flyin | layout `scan_assemble` |
| data/scroll-brake-moves | layout `scroll_brake` |
| interaction/canvas-materialize-moves (DiagramCascadeBuild) | layout `diagram_build` |
| interaction/collab-cursor-moves | layout `collab_cursors` |
| interaction/segmented-thumb-hero | layout `segmented_thumb` |
| interaction/autolayout-gap-dial | layout `gap_dial` |
| opening/magician-card-flourish | layout `magician_card` |
| rhythm/beat-step-list-theme-cycle | layout `beat_list` |
| rhythm/rhythm-interrupt-moves (JumpCutPunchIn) | layout `jump_punch` |
| transition/transition-hidden-cut (VersusSlam) | layout `versus_slam` |
| transition/transition-travel (LetterformZoom) | layout `letterform_zoom` |
| ui-entrance/avatar-bracket-carousel | layout `avatar_bracket` |
| ui-entrance/bezier-source-converge-merge | layout `bezier_merge` |
| ui-entrance/cloner-depth-echo | layout `cloner_echo` |
| ui-entrance/product-card-progressive-assemble | layout `product_assemble` |
| outro/outro-group-photo-launch | layout `group_photo` |
| camera/basic-3d-scene | layout `space_steps` |
| camera/cursor-flyover | layout `cursor_tour` |
| camera/depth-layer-moves (MultiplaneReal) | layout `parallax_layers` |
| camera/overhead-camera-moves (TiltReveal) | layout `tilt_reveal` |
| camera/space-camera-moves (ExplodedView) | layout `exploded_view` |
| camera/tension-camera-moves (PullBackIsolation) | layout `pull_back` |
| camera/terminal-3d | layout `terminal_hop` |
| effects/assemble-then-type-flyin | layout `skeleton_type` |
| effects/brand-frame-snap | layout `brand_frame` |
| effects/scanline-annotate-focus | layout `scan_annotate` |
| interaction/canvas-materialize-moves (PanelToCanvasMaterialize) | layout `panel_to_canvas` |
| opening/crane-rise-reveal | layout `crane_rise` |
| opening/dataviz-landscape-open | layout `dataviz_landscape` |
| outro/ui-to-brand-morph (IconFlipBloomLogo) | layout `icon_bloom` |
| outro/ui-to-brand-morph (InputMorphsIntoLogo) | layout `input_morph` |
| rhythm/trailer-grammar-moves (TrailerBumper) | layout `trailer_bumper` |
| transition/card-flock-tumble | layout `card_tumble` |
| transition/page-turn-transitions (BarnDoorSplit) | layout `barn_door` |
| transition/print-texture-transitions (InkBleedReveal) | layout `ink_bleed` |
| transition/shot-transitions (PortalWipeV2) | layout `portal_wipe` |
| transition/shot-transitions (WhipBrakeReal) | layout `whip_brake` |
| transition/transition-hidden-cut (LightLeakBurn) | layout `light_leak` |
| ui-entrance/doc-park-left-pill-deal | layout `doc_park` |
| ui-entrance/research-card-stack-scroll | layout `research_stack` |
| ui-entrance/row-embed | layout `row_embed` |
| ui-entrance/value-stagger-gradient | layout `value_bars` |
| ui-entrance/integration-hub-map | layout `hub_map` |
| ui-entrance/neon-frame-forerun | layout `neon_forerun` |
| ui-entrance/page-waterfall-wall (PageWaterfallWall) | layout `waterfall_wall` |
| ui-entrance/list-reveal | layout `list_drift` |
| camera/overhead-camera-moves (OverheadTabletopDrop) | layout `tabletop_drop` |
| camera/space-camera-moves (DroneDiveLanding) | layout `drone_dive` |
| camera/tension-camera-moves (BulletTimeFreezeOrbit) | layout `bullet_time` |
| data/chart-live-moves (OscilloscopeStreamV2) | layout `oscilloscope` |
| data/chart-live-moves (UnitDotSwarmRegroupV2) | layout `dot_swarm` |
| data/gauge-readout-moves (TapeScrollFixedPointer) | layout `tape_pointer` |
| effects/impact-feedback (AnimeImpact) | layout `anime_impact` |
| effects/slam-entrance-moves (ImpactBurstKit) | layout `impact_burst` |
| effects/slam-entrance-moves (KanadaPerspectiveSnap) | layout `kanada_snap` |
| effects/spotlight-sweep-moves (GlowWakeSleepPanel) | layout `glow_wake` |
| effects/spotlight-sweep-moves (SlideSpotlightPan) | layout `slide_spotlight` |
| interaction/theme-switch-moves (PaletteThemeRipple) | layout `palette_ripple` |
| transition/transition-hidden-cut (InvisibleCut) | layout `invisible_cut` |
| ui-entrance/wall-reveal-moves (WireframeDrawOn) | layout `wireframe_draw` |
| camera/graze-face-tour | layout `graze_tour` |
| camera/steep-tilt-glide | layout `steep_glide` |
| rhythm/sakuga-timing-shift | layout `sakuga_cut` |
| ui-entrance/element-body-moves (ContactShadowLift) | layout `shadow_lift` |
| interaction/glass-pill-dictation-typing | layout `dictation_pill` |
| typography/pill-chip-slot-cycle-handled | layout `chip_handled` |
| camera/crash-zoom-punch (CrashImpactReal) | layout `crash_stop` |
| ui-entrance/page-waterfall-wall (VerticalTicker; itself from vibe-motion/skills) | layout `word_ticker` |
