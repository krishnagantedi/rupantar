import "server-only";
import { z } from "zod";
import { jsonrepair } from "jsonrepair";
import { KINDS } from "@/prompts/director.v3";
import { extractJson } from "@/lib/server/llm";
import { cueShots, moodScore, SHOTS } from "@/lib/shots";

// Scene layouts shared by AI videos and talking-head clips: what each shot needs, and how a planned line
// becomes a scene the renderers draw

/* ---------- the director ---------- */

export const SceneSchema = z.object({
  template: z.string(),
  alt: z.string().optional(), // layout to use if the illustration can't be drawn
  icon: z.string().optional().default(""),
  kicker: z.string().optional().default(""),
  main: z.string().optional().default(""),
  sub: z.string().optional().default(""),
  number: z.coerce.string().optional().default(""),
  label: z.string().optional().default(""),
  value: z.coerce.number().optional().default(0.5),
  good: z.boolean().optional().default(true),
  count: z.coerce.number().optional().default(0),
  notify: z.string().optional().default(""),
  // The model sometimes gives items as plain strings; accept both
  items: z
    .array(
      z.preprocess(
        (v) => (typeof v === "string" ? { label: v } : v),
        z.object({ icon: z.string().optional().default(""), label: z.coerce.string().optional().default(""), sub: z.coerce.string().optional().default(""), number: z.coerce.string().optional().default("") }),
      ),
    )
    .catch([])
    .optional()
    .default([]),
});
// Flat line from the director; older nested "scene" replies are flattened too
export const LineSchema = z.preprocess(
  (v) => (v && typeof v === "object" && "scene" in (v as object) ? { ...(v as { scene: object }).scene, ...(v as object) } : v),
  z.object({
    say: z.string().min(2),
    pace: z.coerce.number().catch(1),
    pause: z.coerce.number().catch(300),
    kind: z.string().catch("idea").default("idea"),
    icon: z.string().catch("").default(""),
    kicker: z.coerce.string().catch("").default(""),
    main: z.coerce.string().catch("").default(""),
    sub: z.coerce.string().catch("").default(""),
    number: z.coerce.string().catch("").default(""),
    label: z.coerce.string().catch("").default(""),
    visual: z.coerce.string().catch("").default(""),
    // The director's storyboard: the best shots for this line, best first
    shots: z.array(z.coerce.string()).catch([]).default([]),
    items: SceneSchema.shape.items,
  }),
);
export type DirectedLine = z.infer<typeof LineSchema>;
// Bad lines are dropped rather than failing the whole plan
export const PlanSchema = z.object({
  theme: z.enum(["dark", "light"]).catch("dark"),
  topic: z.coerce.string().catch("").default(""),
  moods: z.array(z.coerce.string()).catch([]).default([]),
  lines: z
    .array(z.unknown())
    .transform((ls) => ls.map((l) => LineSchema.safeParse(l)).filter((r) => r.success).map((r) => r.data as DirectedLine))
    .refine((ls) => ls.length >= 2, "too few usable lines"),
});
export type PlannedLine = { say: string; pace: number; pause: number; style: string; kind: string; visual: string; scene: z.infer<typeof SceneSchema> };

// How each kind of line should sound (used by the expressive voices)
export const DELIVERY: Record<string, string> = {
  hook: "excited and intriguing, grabs attention, rising energy",
  number: "impressed, emphasise the number",
  percent: "surprised, lean on the figure",
  compare: "contrasting, slightly sceptical then confident",
  trend: "building momentum",
  list: "crisp and rhythmic",
  process: "clear and encouraging",
  hierarchy: "explanatory, calm authority",
  idea: "warm, conversational, a little playful",
  question: "curious, genuinely asking",
  cta: "warm and persuasive, a friendly push",
};
/* ---------- layouts: the app picks them, so every video mixes many ---------- */

export const PHOTO_LAYOUTS = ["illustration", "photo_mask", "photo_split", "photo_strip"];

// Layouts that can show each kind of content, best first
export const POOLS: Record<string, string[]> = {
  hook: ["kinetic", "stack", "glow", "frame", "poster", "quote", "statement", "typewriter", "big_split", "word_pile", "marquee", "highlight", "burst", "shapes", "character", "beat_words", "equalizer", "outline_fill", "gradient_sweep", "text_mask", "letterspace", "neon_build", "marker_underline", "blur_slide", "flying_words", "brace_expand", "radial_wave", "spotlight_reveal", "riso_hit", "aurora_flip", "icon_field", "fracture", "lead_zoom", "column_converge", "split_rise", "letter_drift", "letter_drop", "weight_pump", "sweep_light", "brand_ink", "letterform_zoom", "magician_card", "parallax_layers", "trailer_bumper", "barn_door", "ink_bleed", "light_leak", "kanada_snap", "invisible_cut", "anime_impact"],
  number: ["big_number", "dots", "gauge", "tiles", "big_number", "burst", "notifications", "pulse_rings", "character", "text_mask", "countdown_arc", "radial_wave", "score_slam", "flash_crops", "trace_draw", "cloner_echo", "pull_back", "value_bars", "dot_swarm", "tape_pointer", "oscilloscope"],
  percent: ["donut", "gauge", "bento", "big_number", "waffle", "pulse_rings", "gauge_trio", "rank_iris", "trace_draw"],
  compare: ["bars", "bento", "donut", "numbered", "bar_race", "venn", "before_after", "gauge_trio", "hit_combo", "bento_light", "versus_slam"],
  trend: ["area_chart", "line_chart", "bars", "bar_race", "chart_burst", "dataviz_landscape", "value_bars", "bullet_time", "oscilloscope"],
  list: ["numbered", "checklist", "hub", "radial", "rules", "bento", "search", "notifications", "venn", "character_board", "glitch_cycle", "freeze_frame", "orbit_ring", "spotlight_card", "crash_zoom", "deck_deal", "list_press", "pill_slot", "doc_typewriter", "scan_bracket", "reticle_lock", "hit_combo", "filter_grid", "picker_wheel", "carousel_3d", "card_fan", "bento_light", "comic_panels", "word_relay", "relay_geometry", "attention_bounce", "phone_ripple", "scroll_brake", "segmented_thumb", "jump_punch", "bezier_merge", "beat_list", "avatar_bracket", "space_steps", "cursor_tour", "tilt_reveal", "scan_annotate", "crane_rise", "portal_wipe", "whip_brake", "doc_park", "research_stack", "row_embed", "hub_map", "neon_forerun", "waterfall_wall", "list_drift", "card_tumble", "tabletop_drop", "drone_dive", "anime_impact", "impact_burst", "glow_wake", "slide_spotlight", "wireframe_draw", "graze_tour", "steep_glide", "shadow_lift", "chip_handled", "crash_stop", "word_ticker"],
  process: ["timeline", "steps", "journey", "numbered", "flow", "glitch_cycle", "timeline_travel", "list_press", "theme_sweep", "comic_panels", "quad_split", "flyline", "scan_assemble", "diagram_build", "gap_dial", "space_steps", "terminal_hop", "panel_to_canvas", "row_embed"],
  hierarchy: ["org", "hub", "radial", "diagram_build", "hub_map"],
  idea: ["editorial", "frame", "statement", "glow", "poster", "stack", "kinetic", "quote", "bucket", "calendar", "typewriter", "word_swap", "big_split", "word_pile", "marquee", "highlight", "swarm", "shapes", "character", "beat_words", "equalizer", "outline_fill", "gradient_sweep", "word_roll", "letterspace", "neon_build", "marker_underline", "blur_slide", "paper_title", "brace_expand", "pill_slot", "doc_typewriter", "aurora_flip", "lead_zoom", "title_demote", "hashtag_pill", "relay_geometry", "text_on_path", "karaoke_fill", "typo_retype", "sheen_card", "glow_orbs", "beat_list", "avatar_bracket", "exploded_view", "skeleton_type", "brand_frame", "ink_bleed", "barn_door", "light_leak", "card_tumble", "sakuga_cut", "dictation_pill", "chip_handled", "invisible_cut", "palette_ripple"],
  question: ["quote", "editorial", "glow", "frame", "typewriter", "highlight", "phone_chat", "search", "character", "character_duo", "chip_select", "voice_wave", "collab_cursors", "dictation_pill"],
  code: ["code", "terminal", "diff", "terminal_hop"],
  cta: ["cta", "grain_dissolve", "neon_marquee", "wordmark_lockup", "strip_away", "product_assemble", "group_photo", "brand_ink", "icon_bloom", "input_morph"],
};
// Layouts that need items or a number to look right
export const NEEDS_ITEMS = new Set(["tabletop_drop", "drone_dive", "bullet_time", "anime_impact", "impact_burst", "glow_wake", "slide_spotlight", "palette_ripple", "wireframe_draw", "graze_tour", "steep_glide", "shadow_lift", "chip_handled", "crash_stop", "word_ticker", "space_steps", "cursor_tour", "tilt_reveal", "terminal_hop", "scan_annotate", "panel_to_canvas", "crane_rise", "dataviz_landscape", "card_tumble", "portal_wipe", "whip_brake", "doc_park", "research_stack", "row_embed", "hub_map", "neon_forerun", "waterfall_wall", "list_drift", "attention_bounce", "flyline", "phone_ripple", "scan_assemble", "scroll_brake", "diagram_build", "collab_cursors", "segmented_thumb", "gap_dial", "beat_list", "jump_punch", "versus_slam", "avatar_bracket", "bezier_merge", "scan_bracket", "reticle_lock", "hit_combo", "filter_grid", "picker_wheel", "carousel_3d", "card_fan", "bento_light", "comic_panels", "word_relay", "relay_geometry", "column_converge", "theme_sweep", "chip_select", "rank_iris", "gauge_trio", "before_after", "timeline_travel", "chart_burst", "pill_slot", "deck_deal", "list_press", "spotlight_card", "crash_zoom", "glitch_cycle", "freeze_frame", "character_board", "bar_race", "venn", "flow", "phone_chat", "notifications", "search", "numbered", "checklist", "hub", "radial", "rules", "bento", "timeline", "steps", "journey", "org", "bars", "line_chart", "area_chart"]);
export const NEEDS_NUMBER = new Set(["dot_swarm", "tape_pointer", "oscilloscope", "score_slam", "flash_crops", "trace_draw", "rank_iris", "countdown_arc", "big_number", "dots", "gauge", "donut", "waffle", "pulse_rings"]);
// Shots that animate single letters: only for text in Latin script, where letters stand alone
export const LATIN_ONLY = new Set(["terminal_hop", "split_rise", "letter_drift", "text_on_path", "letter_drop", "brand_ink", "letterform_zoom", "typo_retype", "wordmark_lockup", "weight_pump", "karaoke_fill"]);

// Recently used layouts on this server instance, so back-to-back videos differ too
const recent: string[] = [];

export function shuffled<T>(xs: T[]) {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Which shots can show this line well: the ones whose needs (items, a number, Latin letters...) it meets */
export function fitsFor(l: Pick<DirectedLine, "items" | "number" | "label" | "main" | "say" | "kicker" | "sub">) {
  const items = (l.items ?? []).filter((x) => x.label || x.number);
  const withNumbers = items.filter((x) => /\d/.test(x.number || x.label)).length;
  return (t: string) =>
    (!NEEDS_ITEMS.has(t) || items.length >= (t === "org" ? 3 : 2)) &&
    (!NEEDS_NUMBER.has(t) || /\d/.test(l.number)) &&
    (!["bars", "line_chart", "area_chart", "bento", "bar_race"].includes(t) || withNumbers >= 2) &&
    (t !== "waffle" || /%/.test(l.number)) &&
    // the duo: one mascot asks the line's question, the other answers with its supporting line
    (t !== "character_duo" || !!l.sub.trim()) &&
    (!LATIN_ONLY.has(t) || /^[\x20-\x7E\u2018-\u201D\u20B9\u2026\u00D7]*$/.test(`${l.main} ${l.say} ${l.kicker} ${l.label}`)) &&
    (t !== "versus_slam" || items.length === 2) &&
    (!["freeze_frame", "spotlight_card", "crash_zoom", "word_ticker", "bullet_time", "chip_handled", "dataviz_landscape", "hub_map", "waterfall_wall", "crane_rise", "reticle_lock", "carousel_3d", "card_fan", "bento_light", "rank_iris", "relay_geometry"].includes(t) || items.length >= 3) &&
    (!["gauge_trio", "chart_burst"].includes(t) || items.every((x) => /\d/.test(x.number || x.label))) &&
    (t !== "beat_words" || (l.main || l.say).split(/\s+/).length <= 6) &&
    (t !== "tiles" || /\b(\d{1,2})\s*(day|week|step|month)/i.test(`${l.number} ${l.label} ${l.say}`));
}

/** Picks a layout per line: fits the content, never repeats within the video, avoids recent videos' layouts */
export function layOut(lines: DirectedLine[], moods: string[] = [], opts: { ends?: boolean } = {}): PlannedLine[] {
  const used = new Set<string>();
  // A whole video opens on a hook and ends on a call to action; cut-ins inside a talking-head clip don't
  const ends = opts.ends ?? true;
  const out = lines.map((l, i) => {
    let kind = (KINDS as readonly string[]).includes(l.kind) ? l.kind : "idea";
    if (ends && i === lines.length - 1) kind = "cta";
    else if (ends && i === 0 && kind !== "number" && kind !== "percent") kind = "hook";
    if (!ends && kind === "cta") kind = "idea";
    const items = (l.items ?? []).filter((x) => x.label || x.number);
    const fits = fitsFor(l);
    // Code lines: the planner says which window fits (editor, terminal, or a before/after change)
    const codePick = kind === "code" && items.length ? (/term/i.test(l.label) ? "terminal" : /change|diff/i.test(l.label) ? "diff" : "code") : "";
    if (kind === "code" && !items.length) kind = "idea";
    // The director's storyboard comes first: its shots for this line, in its order, when they fit the content
    const chosen = [...l.shots.map((x) => x.trim().toLowerCase()), ...cueShots(`${l.say} ${l.main} ${l.sub}`)].filter((t) => t in SHOTS && t !== "illustration" && fits(t) && !used.has(t));
    // Otherwise: shots for this kind of line that suit the video's moods, fresh ones first
    const byMood = (ids: string[]) => shuffled(ids).sort((a, b) => moodScore(b, moods) - moodScore(a, moods));
    const pool = codePick ? [codePick] : byMood(POOLS[kind] ?? POOLS.idea);
    const fallbackPool = shuffled([...POOLS.idea, ...POOLS.list, ...POOLS.number]);
    const pick =
      (codePick || undefined) ??
      chosen[0] ??
      pool.find((t) => fits(t) && !used.has(t) && !recent.includes(t)) ??
      pool.find((t) => fits(t) && !used.has(t)) ??
      fallbackPool.find((t) => fits(t) && !used.has(t)) ??
      pool.find(fits) ??
      "quote";
    used.add(pick);
    const count = Number((`${l.number} ${l.label}`.match(/\d{1,2}/) ?? ["7"])[0]);
    return {
      say: l.say,
      pace: l.pace,
      pause: l.pause,
      style: DELIVERY[kind] ?? DELIVERY.idea,
      kind,
      visual: l.visual,
      scene: SceneSchema.parse({
        template: pick,
        icon: l.icon,
        kicker: pick === "character_duo" ? l.main || l.say : l.kicker,
        main: pick === "character_duo" ? l.sub : l.main || l.label || l.kicker,
        sub: pick === "character_duo" ? "" : l.sub,
        number: l.number,
        label: l.label,
        value: Math.min(1, Math.max(0.15, (Number((l.number.match(/[\d.]+/) ?? ["50"])[0]) || 50) / 100)),
        count,
        notify: pick === "big_number" && /\$|₹|pay|revenue|earn/i.test(`${l.number} ${l.label}`) && Math.random() < 0.5 ? `Payment received: ${l.number}` : "",
        items,
      }),
    };
  });
  recent.push(...used);
  while (recent.length > 24) recent.shift();
  console.log("layouts", out.map((l) => l.scene.template).join(" "));
  return out;
}

/** Reads JSON, repairing small mistakes (trailing commas, missing brackets, cut-off endings) */
export function parseLoose(text: string): unknown {
  try {
    return extractJson(text);
  } catch {
    const body = text.replace(/<think>[\s\S]*?<\/think>/g, "").replace(/```(?:json)?/g, "");
    const start = body.indexOf("{");
    return JSON.parse(jsonrepair(start >= 0 ? body.slice(start) : body));
  }
}

