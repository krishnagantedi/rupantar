// What every motion-graphics shot is for, so the director can pick shots that fit what a line says
// and how the creator wants the video to feel. Each entry: [when to use it, moods it suits].
// Moods: calm, bold, playful, premium, techy, editorial, data, cinematic, energetic

export const MOOD_TAGS = ["calm", "bold", "playful", "premium", "techy", "editorial", "data", "cinematic", "energetic"] as const;
export type MoodTag = (typeof MOOD_TAGS)[number];

type Shot = [string, MoodTag[]];

export const SHOTS: Record<string, Shot> = {
  // single statements and hooks
  statement: ["a plain, strong sentence on its own", ["calm", "editorial"]],
  kinetic: ["a punchy line, words snapping in", ["bold", "energetic"]],
  glow: ["a soft, warm or emotional line", ["calm", "premium"]],
  frame: ["a quotable claim framed like a card", ["editorial", "calm"]],
  poster: ["a bold claim set like a poster", ["bold", "editorial"]],
  stack: ["a line built from short stacked phrases", ["bold"]],
  editorial: ["a thoughtful point, magazine style", ["editorial", "calm"]],
  quote: ["something someone said, a quotation", ["editorial", "calm"]],
  typewriter: ["a line typed out, a reveal or a note", ["techy", "calm"]],
  word_swap: ["the same sentence ending in different words", ["playful"]],
  word_roll: ["one slot rolling through options, landing on one", ["calm", "techy"]],
  big_split: ["one huge word that opens to reveal the point", ["bold", "cinematic"]],
  word_pile: ["a casual line, words dropping into a pile", ["playful"]],
  marquee: ["a slogan or catchphrase repeated", ["bold", "energetic"]],
  highlight: ["a sentence where one word matters most", ["editorial", "calm"]],
  burst: ["a celebration, a win, a milestone", ["playful", "energetic"]],
  swarm: ["an idea that pulls things together", ["calm", "cinematic"]],
  shapes: ["a design or creative point, Bauhaus shapes", ["playful", "bold"]],
  beat_words: ["a rhythmic line of 3-6 punchy words", ["energetic", "bold"]],
  equalizer: ["music, rhythm, energy, a beat", ["energetic", "playful"]],
  outline_fill: ["one word that locks in, a target or focus", ["bold", "techy"]],
  gradient_sweep: ["one word charged with energy or power", ["bold", "energetic"]],
  letterspace: ["one elegant word drawing itself", ["premium", "calm"]],
  neon_build: ["one word lit like a neon sign, nightlife or hype", ["bold", "cinematic"]],
  text_mask: ["a big word with growth showing through it", ["bold", "data"]],
  marker_underline: ["a rule or lesson with one key word", ["editorial", "calm"]],
  blur_slide: ["a calm, reflective sentence", ["calm", "premium", "editorial"]],
  flying_words: ["several words or formats rushing at you", ["energetic", "cinematic"]],
  brace_expand: ["a name or feature in code-like braces", ["techy"]],
  paper_title: ["a wise or literary line, pressed onto paper", ["editorial", "calm", "premium"]],
  spotlight_reveal: ["a reveal out of the dark", ["cinematic", "premium"]],
  riso_hit: ["a loud slogan, poster print look", ["bold", "playful"]],
  aurora_flip: ["a before/after turn: old line, then the new truth", ["cinematic", "premium"]],
  icon_field: ["a big opening over a field of icons", ["cinematic", "bold"]],
  fracture: ["a dramatic title assembling from shards", ["cinematic", "bold"]],
  lead_zoom: ["a sentence whose first word is the hook", ["bold", "editorial"]],
  column_converge: ["'new' + a name, features flashing before it", ["bold", "techy"]],
  title_demote: ["a chapter title that becomes a section with points", ["editorial"]],
  split_rise: ["a strong English title, letters rising", ["bold", "cinematic"]],
  letter_drift: ["a brand or name assembling from drifting letters", ["cinematic", "premium"]],
  text_on_path: ["growth, rising, climbing", ["data", "playful"]],
  letter_drop: ["one word dropping in, playful", ["playful"]],
  weight_pump: ["a hype line pumping to the beat", ["energetic", "bold"]],
  karaoke_fill: ["a slogan to read along", ["playful", "energetic"]],
  typo_retype: ["correcting a misconception: not X, but Y", ["playful", "techy"]],
  sweep_light: ["a hidden truth revealed by a spotlight", ["cinematic", "premium"]],
  sheen_card: ["a premium highlight or award", ["premium"]],
  glow_orbs: ["a calm promise, soft glowing ambience", ["calm", "premium"]],
  magician_card: ["a surprise or 'here's the secret' reveal", ["playful", "cinematic"]],
  letterform_zoom: ["moving to the next chapter", ["cinematic"]],
  parallax_layers: ["a broad statement with layered depth", ["cinematic", "calm"]],
  exploded_view: ["what's inside something, its parts", ["techy", "data"]],
  skeleton_type: ["something building or writing itself", ["techy", "calm"]],
  brand_frame: ["switching mode or upgrading", ["bold", "techy"]],
  barn_door: ["the old way gives way to the new way", ["cinematic", "bold"]],
  ink_bleed: ["culture, language, story, heritage", ["editorial", "calm"]],
  light_leak: ["yesterday versus today, a fresh start", ["cinematic", "calm"]],
  trailer_bumper: ["a launch or coming-soon teaser", ["cinematic", "energetic"]],
  card_tumble: ["several tools becoming one", ["playful", "techy"]],
  illustration: ["a scene best shown as a picture", ["calm", "editorial"]],

  // one number or a share
  big_number: ["one figure, counting up", ["data", "calm"]],
  gauge: ["a level or score on a dial", ["data"]],
  dots: ["a count shown as dots", ["data", "calm"]],
  tiles: ["days, weeks or steps counted as tiles", ["data"]],
  calendar: ["days in a month, a streak", ["data", "calm"]],
  bucket: ["something filling up to a total", ["data", "playful"]],
  donut: ["a share of a whole", ["data"]],
  waffle: ["a percentage of 100", ["data"]],
  pulse_rings: ["a number that keeps growing, a heartbeat", ["energetic", "data"]],
  countdown_arc: ["a count like '5 habits' or '3 reasons'", ["bold", "cinematic"]],
  radial_wave: ["a big reach or audience number", ["data", "cinematic"]],
  score_slam: ["a result or score landing with impact", ["bold", "energetic"]],
  flash_crops: ["an award-worthy number, camera flashes", ["cinematic", "bold"]],
  trace_draw: ["a report figure being underlined", ["editorial", "data"]],
  cloner_echo: ["one thing multiplied many times", ["techy", "bold"]],
  pull_back: ["one item standing out from many", ["cinematic", "data"]],
  value_bars: ["momentum building", ["data", "energetic"]],
  rank_iris: ["your rank among others, then your progress %", ["data", "playful"]],
  notifications: ["money or alerts arriving on a phone", ["playful", "energetic"]],

  // comparisons and trends
  bars: ["2-5 values side by side", ["data"]],
  bento: ["a few stats as a tidy dashboard", ["data", "techy"]],
  bar_race: ["values racing and re-ranking", ["data", "energetic"]],
  venn: ["overlap between 2-3 things", ["data", "editorial"]],
  before_after: ["exactly two states: before and after", ["data", "calm"]],
  gauge_trio: ["three scores or health readings", ["data", "techy"]],
  hit_combo: ["three wins stacking up, game style", ["playful", "energetic"]],
  bento_light: ["a dashboard lighting up cell by cell", ["data", "techy"]],
  versus_slam: ["exactly two rivals or options head to head", ["bold", "energetic"]],
  line_chart: ["values over time", ["data", "calm"]],
  area_chart: ["growth over time, filled", ["data"]],
  chart_burst: ["steady numbers then a breakout spike", ["data", "energetic"]],
  dataviz_landscape: ["growth over time, dramatic 3D bars", ["data", "cinematic"]],

  // lists
  numbered: ["a numbered list of points", ["calm", "editorial"]],
  checklist: ["things to do or have, ticked off", ["calm"]],
  rules: ["rules or do's and don'ts", ["editorial"]],
  search: ["a question people search, with answers", ["techy"]],
  character_board: ["the mascot teaching a few points", ["playful"]],
  glitch_cycle: ["statuses or modes flicking by", ["techy", "energetic"]],
  freeze_frame: ["picking one from a stream of options", ["cinematic", "energetic"]],
  orbit_ring: ["a title with related items orbiting", ["cinematic"]],
  spotlight_card: ["the one best option among many", ["premium", "cinematic"]],
  crash_zoom: ["zooming in on the key item, dramatic", ["energetic", "bold"]],
  deck_deal: ["a set of options dealt out like cards", ["playful"]],
  list_press: ["finished tasks stacking up with a counter", ["energetic", "playful"]],
  pill_slot: ["one sentence, many possible endings", ["playful", "techy"]],
  doc_typewriter: ["a plan or note being written", ["calm", "editorial"]],
  scan_bracket: ["an audit or report being read", ["techy", "data"]],
  reticle_lock: ["picking the right one, target lock", ["techy", "bold"]],
  chip_select: ["a quick poll with one answer chosen", ["playful"]],
  filter_grid: ["searching and finding one result", ["techy"]],
  picker_wheel: ["features cycling in a picker", ["techy", "calm"]],
  carousel_3d: ["a gallery of styles or options", ["premium", "playful"]],
  card_fan: ["templates or choices fanned out", ["playful"]],
  attention_bounce: ["one app or item demanding attention", ["playful"]],
  phone_ripple: ["a mobile app and its features", ["techy", "calm"]],
  scroll_brake: ["what's new, a changelog landing on one", ["techy"]],
  segmented_thumb: ["switching between 2-3 options", ["techy", "calm"]],
  jump_punch: ["look at this! one stat in a dashboard", ["energetic"]],
  avatar_bracket: ["'your ___' filled by roles or people", ["playful"]],
  bezier_merge: ["many sources flowing into one", ["techy", "calm"]],
  word_relay: ["one subject doing several things", ["editorial"]],
  relay_geometry: ["three adjectives: faster, tighter, stronger", ["bold", "premium"]],
  beat_list: ["adjectives cycling: make it X, Y, Z", ["playful", "energetic"]],
  cursor_tour: ["a tour of a dashboard or app", ["techy"]],
  tilt_reveal: ["a plan or schedule coming into view", ["calm", "cinematic"]],
  scan_annotate: ["an analysis tagging each part", ["techy", "data"]],
  crane_rise: ["the big picture, from detail to whole", ["cinematic"]],
  portal_wipe: ["opening one project or item", ["cinematic", "techy"]],
  whip_brake: ["finding the one among many, fast", ["energetic", "cinematic"]],
  doc_park: ["a summary: the document and its takeaways", ["editorial", "calm"]],
  research_stack: ["studies, papers, evidence", ["editorial", "premium"]],
  row_embed: ["a queue or schedule of items", ["calm", "techy"]],
  neon_forerun: ["a page or product being set up", ["techy", "cinematic"]],
  waterfall_wall: ["lots and lots of content", ["energetic", "cinematic"]],
  list_drift: ["a simple menu of options", ["calm"]],
  space_steps: ["a few big steps, flying between them", ["cinematic", "techy"]],
  hub: ["a central thing with related parts", ["calm"]],
  radial: ["parts around a centre", ["calm"]],
  hub_map: ["everything it connects to, integrations", ["techy"]],
  phone_chat: ["a conversation or DM", ["playful"]],
  collab_cursors: ["a team working together", ["playful", "techy"]],
  voice_wave: ["a spoken request or voice note", ["techy", "calm"]],
  hashtag_pill: ["a tag, topic or keyword", ["playful", "editorial"]],

  // steps and structure
  steps: ["ordered steps with a progress line", ["calm"]],
  journey: ["a personal journey with milestones", ["calm", "editorial"]],
  timeline: ["dated milestones in order", ["calm", "data"]],
  flow: ["a flowchart: this leads to that", ["techy", "calm"]],
  timeline_travel: ["a journey through time, milestone by milestone", ["cinematic", "data"]],
  theme_sweep: ["a weekly schedule, day to night", ["calm", "techy"]],
  comic_panels: ["three moments of one story", ["playful", "bold"]],
  quad_split: ["lots happening at once on launch day", ["energetic", "techy"]],
  flyline: ["a pipeline from start to finish", ["techy"]],
  scan_assemble: ["a page or kit assembling", ["techy"]],
  diagram_build: ["a plan growing into a tree", ["techy", "data"]],
  gap_dial: ["pace, spacing, balance", ["techy", "calm"]],
  terminal_hop: ["several commands run one after another", ["techy"]],
  panel_to_canvas: ["ideas turned into cards", ["techy", "playful"]],
  org: ["a team or a hierarchy", ["calm", "data"]],

  // questions and characters
  character: ["the mascot saying the line", ["playful"]],
  character_duo: ["a question and its answer, two mascots", ["playful"]],

  // code
  code: ["code being written", ["techy"]],
  terminal: ["commands being run", ["techy"]],
  diff: ["code changed from old to new", ["techy"]],

  // endings
  cta: ["a clear call to action", ["calm"]],
  grain_dissolve: ["a soft, filmic sign-off", ["cinematic", "calm"]],
  neon_marquee: ["a loud, fun sign-off", ["energetic", "bold"]],
  wordmark_lockup: ["a brand name sign-off", ["premium"]],
  strip_away: ["'publish' or 'go live' sign-off", ["techy"]],
  product_assemble: ["a product or plan with a price", ["premium", "data"]],
  group_photo: ["a launch finale, everything together", ["energetic", "cinematic"]],
  brand_ink: ["a brand intro or sign-off", ["premium", "editorial"]],
  icon_bloom: ["a logo blooming at the end", ["premium", "playful"]],
  input_morph: ["'just ask' sign-off for an AI or chat product", ["techy"]],
  // batches 10-11
  tabletop_drop: ["choosing between 2-3 options, then diving into one", ["cinematic", "premium"]],
  drone_dive: ["arriving at the dashboard or the big result", ["cinematic", "techy"]],
  bullet_time: ["a frozen moment: growth caught mid-burst", ["cinematic", "data"]],
  oscilloscope: ["live numbers, real-time activity, a spike", ["data", "techy"]],
  dot_swarm: ["a total built from many small parts", ["data", "calm"]],
  tape_pointer: ["a speed, level or amount on a moving scale", ["data", "techy"]],
  anime_impact: ["THE one, with a manga-style punch", ["energetic", "playful"]],
  impact_burst: ["the missing piece slamming into place", ["bold", "energetic"]],
  kanada_snap: ["a premiere card whipping in", ["bold", "cinematic"]],
  glow_wake: ["a workspace waking up as light passes", ["cinematic", "techy"]],
  slide_spotlight: ["a closer look at a product", ["cinematic", "premium"]],
  palette_ripple: ["switching mode: light to dark, old to new", ["techy", "cinematic"]],
  invisible_cut: ["'one tap and it's done', a seamless change", ["cinematic", "playful"]],
  wireframe_draw: ["a page going from blueprint to real", ["techy", "cinematic"]],
  graze_tour: ["every detail, close to the surface", ["cinematic", "premium"]],
  steep_glide: ["lots of features gliding past", ["cinematic", "techy"]],
  sakuga_cut: ["timing, rhythm, craft", ["playful", "editorial"]],
  shadow_lift: ["introducing 2-3 members or tools one by one", ["calm", "premium"]],
  dictation_pill: ["a request spoken or typed quietly", ["calm", "techy"]],
  chip_handled: ["'your X, handled' cycling through what's taken care of", ["calm", "techy"]],
  crash_stop: ["stopping dead on THE answer", ["bold", "energetic"]],
  word_ticker: ["who it's for: many audiences or roles", ["energetic", "playful"]],
};

/** The shot list for the director: one line per shot, grouped by what kind of line it suits */
export function shotMenu(pools: Record<string, string[]>) {
  const seen = new Set<string>();
  return Object.entries(pools)
    .map(([kind, ids]) => {
      const rows = [...new Set(ids)]
        .filter((id) => SHOTS[id] && !seen.has(id))
        .map((id) => {
          seen.add(id);
          return `  ${id}: ${SHOTS[id][0]} (${SHOTS[id][1].join(", ")})`;
        });
      return rows.length ? `${kind}:\n${rows.join("\n")}` : "";
    })
    .filter(Boolean)
    .join("\n");
}

/** How well a shot suits the video's moods: 0 when nothing matches */
export function moodScore(id: string, moods: string[]) {
  const tags = SHOTS[id]?.[1] ?? [];
  return tags.filter((t) => moods.includes(t)).length;
}

// Words in a line that point at a shot, for when the director gives no storyboard
const CUES: [RegExp, string[]][] = [
  [/\b(vs\.?|versus)\b|compared (to|with)|instead of/i, ["versus_slam", "before_after"]],
  [/\bbefore\b.*\bafter\b|used to|no longer|not anymore/i, ["before_after", "aurora_flip", "barn_door"]],
  [/launch|coming soon|introducing|announc/i, ["trailer_bumper", "split_rise", "fracture"]],
  [/secret|truth|nobody tells|hidden|reveal/i, ["sweep_light", "magician_card", "spotlight_reveal"]],
  [/\bnot\b.*\bbut\b|myth|actually/i, ["typo_retype", "aurora_flip"]],
  [/step|first,|then|finally/i, ["space_steps", "steps", "timeline_travel"]],
  [/study|research|data shows|according to|survey/i, ["research_stack", "doc_park", "trace_draw"]],
  [/team|together|collaborat/i, ["collab_cursors", "avatar_bracket"]],
  [/schedule|week|monday|daily|calendar/i, ["theme_sweep", "row_embed", "calendar"]],
  [/connect|integrat|all in one|one place/i, ["hub_map", "bezier_merge", "card_tumble"]],
  [/grow|growth|doubled|tripled|spike|viral|explod/i, ["chart_burst", "dataviz_landscape", "text_on_path"]],
  [/rank|leaderboard|top \d|#1|number one/i, ["rank_iris", "bar_race"]],
  [/language|culture|story|heritage/i, ["ink_bleed", "parallax_layers"]],
  [/search|find|look for/i, ["filter_grid", "search", "whip_brake"]],
  [/ask|tell it|just say|prompt/i, ["voice_wave", "input_morph"]],
  [/price|₹|\$|plan|offer|discount/i, ["product_assemble", "score_slam"]],
  [/win|won|record|award|best/i, ["score_slam", "flash_crops", "sheen_card"]],
];

/** Shots the words of a line suggest, strongest first */
export function cueShots(text: string) {
  return CUES.filter(([re]) => re.test(text)).flatMap(([, ids]) => ids);
}

/** Mood tags named in the creator's own words ("bold", "data-heavy", "like a launch") */
export function moodsFrom(text: string) {
  const t = text.toLowerCase();
  const out = new Set<MoodTag>(MOOD_TAGS.filter((m) => t.includes(m)));
  if (/data|chart|number|stat/.test(t)) out.add("data");
  if (/launch|hype|fast|punchy/.test(t)) out.add("energetic");
  if (/minimal|clean|simple|soft/.test(t)) out.add("calm");
  if (/luxury|elegant|classy/.test(t)) out.add("premium");
  if (/fun|meme|cute/.test(t)) out.add("playful");
  if (/movie|film|dramatic/.test(t)) out.add("cinematic");
  if (/tech|code|ai|startup/.test(t)) out.add("techy");
  return [...out];
}
