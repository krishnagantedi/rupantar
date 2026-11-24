import { NextResponse } from "next/server";
import type { WeekOutput } from "@/lib/server/generation";
import { z } from "zod";
import { DIRECTOR_VERSION, directorPrompt, KINDS } from "@/prompts/director.v3";
import { jsonrepair } from "jsonrepair";
import { complete, extractJson } from "@/lib/server/llm";
import { pickStyle } from "@/lib/styles";
import { cueShots, moodScore, moodsFrom, SHOTS, shotMenu } from "@/lib/shots";
import { mixWav, musicFor, musicMood, within } from "@/lib/server/music";
import { addSfx, sfxSet } from "@/lib/server/sfx";
import { geminiAllowed } from "@/lib/server/spend";
import { isPremiumUser, withPremium } from "@/lib/server/premium";
import { presenterAllowed, presenterReady, presentersLeft, startPresenter } from "@/lib/server/presenter";

// Text-only layouts that read better with a picture; the app swaps a few of them for illustrations
const TEXTY = new Set(["statement", "quote", "kinetic", "glow", "frame", "poster", "stack", "editorial", "typewriter", "word_swap", "big_split", "word_pile", "marquee", "highlight", "swarm", "shapes", "beat_words", "equalizer", "outline_fill", "gradient_sweep", "word_roll"]);

/** Up to three lines per video get a topic illustration: text-only lines, never side by side, never the closing line */
function chooseIllustrations(lines: PlannedLine[], most = 3) {
  const want = Math.min(most, Math.ceil(lines.length / 3));
  const order = lines
    .map((l, i) => ({ l, i }))
    .filter(({ l, i }) => i < lines.length - 1 && TEXTY.has(l.scene.template) && l.visual.trim())
    .sort((a, b) => (["hook", "idea", "question"].includes(b.l.kind) ? 1 : 0) - (["hook", "idea", "question"].includes(a.l.kind) ? 1 : 0));
  const picked: number[] = [];
  for (const { i } of order) {
    if (picked.length >= want) break;
    if (picked.some((p) => Math.abs(p - i) < 2)) continue;
    picked.push(i);
  }
  return picked.sort((a, b) => a - b);
}
import { EXPRESSIVE, performLines, VOICES, type ExpressiveId, type VoiceId } from "@/lib/server/tts";
import { createAdmin, createClient } from "@/lib/supabase/server";
import { directExplainer, layOutTimes, timeWords, type ExplainerPlan } from "@/lib/server/explainer";
import { scribeReady, scribeWords } from "@/lib/server/scribe";
import { MOODS } from "@/lib/explainerLook";
import { startMeter } from "@/lib/server/meter";
import { allowance, creditsMessage, CREDITS, record } from "@/lib/server/usage";
import type { LangId, WritingStyle } from "@/lib/prefs";

export const maxDuration = 240;

// AI voices per written week (each about ₹1.5)
const VOICES_PER_WRITE = 30;

/** Reads one Short's script aloud for an AI video. The phone puts it over the clip with captions. */
/** What's left before making an AI video: shown on the Make AI video screen */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: gen } = await supabase.from("generations").select("output").eq("project_id", id).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (!gen) return NextResponse.json({ error: "Video not found." }, { status: 404 });
  const used = (gen.output as { voices?: number } | null)?.voices ?? 0;
  const { data: who } = await supabase.auth.getClaims();
  const a = await allowance(who?.claims?.sub as string, who?.claims?.email as string | undefined);
  return NextResponse.json({
    aiLeft: Math.max(0, Math.min(VOICES_PER_WRITE - used, a.creditsLeft)),
    aiLimit: a.unlimited ? VOICES_PER_WRITE : a.creditsLimit,
    credits: { left: a.creditsLeft, limit: a.creditsLimit, explainer: CREDITS.explainer, unlimited: a.unlimited },
    expressive: await geminiAllowed(),
  });
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: project } = await supabase.from("projects").select("id, status, content_language, idea, prompt").eq("id", id).maybeSingle();
  if (!project || project.status !== "ready") return NextResponse.json({ error: "Video not found." }, { status: 404 });

  const body = (await request.json().catch(() => null)) as { index?: number; voice?: string; preset?: string; type?: string; presenter?: boolean; pictures?: boolean; camera?: boolean; transitions?: string; look?: string; mood?: string; brief?: string; music?: boolean; sfx?: boolean; explainerOnly?: boolean } | null;
  const voice = (body?.voice ?? "male") as VoiceId | ExpressiveId | "mine";
  if (typeof body?.index !== "number" || !(voice === "mine" || voice in VOICES || voice in EXPRESSIVE)) return NextResponse.json({ error: "Bad request" }, { status: 400 });
  let myVoice: string | null = null;
  if (voice === "mine") {
    const { data: profile } = await supabase.from("profiles").select("voice_id").single();
    myVoice = profile?.voice_id ?? null;
    if (!myVoice) return NextResponse.json({ error: "Set up your voice first.", needsVoice: true }, { status: 409 });
  }

  // The AI presenter (HeyGen) is a paid extra: check before spending anything
  let presenterFor: string | null = null;
  if (body.presenter) {
    const { data: claims } = await supabase.auth.getClaims();
    const userId = claims?.claims?.sub as string | undefined;
    const email = claims?.claims?.email as string | undefined;
    if (!userId || !presenterReady()) return NextResponse.json({ error: "The presenter isn't available yet." }, { status: 503 });
    if (!(await presenterAllowed(userId, email))) return NextResponse.json({ error: "The AI presenter is part of the Pro plan.", needsPro: true }, { status: 402 });
    if ((await presentersLeft(userId)) <= 0) return NextResponse.json({ error: "You've used this month's presenter videos." }, { status: 429 });
    presenterFor = userId;
  }

  const admin = createAdmin();
  const { data: gen } = await admin
    .from("generations")
    .select("id, output")
    .eq("project_id", id)
    .order("created_at", { ascending: false })
    .limit(1)
    .single();
  const output = gen?.output as (WeekOutput & { voices?: number }) | undefined;
  const short = output?.shorts[body.index];
  if (!gen || !output || !short) return NextResponse.json({ error: "Short not found." }, { status: 404 });
  if ((output.voices ?? 0) >= VOICES_PER_WRITE) {
    return NextResponse.json({ error: "You've made all 30 AI videos for this week's Shorts. Write a new week to make more." }, { status: 429 });
  }

  const { data: me } = await supabase.auth.getClaims();
  const userId = me?.claims?.sub as string;
  const allowed = await allowance(userId, me?.claims?.email as string | undefined);
  const need = body.look === "explainer" ? CREDITS.explainer : CREDITS.ai_video;
  if (allowed.creditsLeft < need) return NextResponse.json({ error: creditsMessage(allowed, need), needsPlan: true }, { status: 402 });
  const meter = startMeter();
  const videoId = `${id.slice(0, 8)}-${body.index}-${Date.now().toString(36)}`;

  const language = project.content_language as LangId;
  const { data: prefs } = await supabase.from("profiles").select("writing_style").single();
  try {
    // 1. The director turns the script into spoken lines, each with its own animated scene
    const { data: who } = await supabase.auth.getClaims();
    const premium = await isPremiumUser(who?.claims?.sub as string | undefined);
    const explainer = body.look === "explainer" && !body.presenter && (await geminiAllowed());
    let story: ExplainerPlan | null = null;
    if (explainer) {
      story = await withPremium(premium, () => directExplainer(language, (prefs?.writing_style ?? "mixed") as WritingStyle, short, premium ? 10 : 7)).catch((e) => {
        console.error("explainer plan failed, using motion graphics", e);
        return null;
      });
    }
    // The website can only draw explainers: say so instead of making a motion-graphics video it can't show
    if (body.look === "explainer" && body.explainerOnly && !story) {
      if (meter.usd > 0) await record({ userId, projectId: id, video: videoId, kind: "failed", usd: meter.usd, detail: { short: body.index, parts: meter.parts } });
      return NextResponse.json({ error: "The AI couldn't plan the explainer right now (its writing service is unavailable). Try again in a few minutes." }, { status: 503 });
    }
    const plan: Plan = story ? { theme: "dark", topic: story.topic, lines: [], source: story.source, moods: [] } : await withPremium(premium, () => direct(language, (prefs?.writing_style ?? "mixed") as WritingStyle, short, creatorBrief(project, body.brief)));
    // 2. Each line is voiced separately with its own pace, then joined with real pauses
    // Expressive voices need the Gemini key; without it they fall back to the Sarvam voice of the same kind
    const speaker = myVoice
      ? { cloneId: myVoice }
      : voice in EXPRESSIVE
        ? (await geminiAllowed())
          ? { gemini: EXPRESSIVE[voice as ExpressiveId] }
          : { stock: (voice === "xfemale" ? "female" : "male") as VoiceId }
        : { stock: voice as VoiceId };
    const lookStyle = pickStyle(body.preset, body.type, language);
    // Formula switches: still frames and simple fades
    if (body.camera === false) lookStyle.variants.camera = 3;
    if (body.transitions === "simple") lookStyle.variants.transition = 0;
    let voiceNote = voice in EXPRESSIVE && !("gemini" in speaker) ? "The expressive voice isn't available right now, so the standard voice was used." : "";
    const spoken = story ? story.lines : plan.lines;
    // Background music is fetched (or made, while the library is small) alongside the voice
    const effects = body.sfx === false ? Promise.resolve({}) : within(sfxSet(), 45_000);
    const musicTrack = body.music === false ? Promise.resolve(null) : within(musicFor(musicMood(story ? ["cinematic"] : plan.moods)), 90_000);
    const performed = await performLines(spoken, language, speaker).catch((e) => {
      if (!("gemini" in speaker)) throw e;
      // Gemini voice busy or failing: read it with the Sarvam voice of the same kind instead
      console.warn("expressive voice failed, using Sarvam", e);
      voiceNote = e instanceof Error && /quota|429/i.test(e.message)
        ? "Google's voice limit was reached, so the standard voice was used."
        : "The expressive voice didn't respond, so the standard voice was used.";
      return performLines(spoken, language, { stock: (voice === "xfemale" ? "female" : "male") as VoiceId });
    });
    // Music under the voice; timings don't change because the length doesn't
    // (speech-to-text and the presenter's lip sync keep the clean voice)
    const cleanWav = performed.wav;
    const track = await musicTrack;
    if (track) performed.wav = mixWav(performed.wav, track.pcm);
    const musicCredit = track?.credit ?? "";
    console.log("music", track ? musicMood(story ? ["cinematic"] : plan.moods) : "none");
    // Soft effects on scene changes (a pop where a list or chart builds)
    const fx = (await effects) ?? {};
    performed.wav = addSfx(performed.wav, performed.timings.map((t) => t.startMs), fx, story ? [] : plan.lines.map((l) => NEEDS_ITEMS.has(l.scene.template)));
    console.log("sound effects", Object.keys(fx).join(",") || "none");
    if (story) {
      // Explainer: every word's moment (Scribe listens to the voice when it's set up), then shots and captions
      const heard = scribeReady()
        ? await scribeWords(new Blob([new Uint8Array(Buffer.from(cleanWav, "base64"))], { type: "audio/wav" }), language).catch((e) => {
            console.warn("scribe on voice failed", e);
            return null;
          })
        : null;
      const { shots, groups } = layOutTimes(story.lines, timeWords(story.lines, performed.timings, heard), performed.durationMs);
      const mood = MOODS.find((m) => m.name === body.mood) ?? MOODS[Math.floor(Math.random() * MOODS.length)];
      output.voices = (output.voices ?? 0) + 1;
      await admin.from("generations").update({ output }).eq("id", gen.id);
      console.log("explainer video", id, body.index, `${story.scenes.length} scenes`, `${shots.length} shots`, heard ? "scribe" : "estimated");
      await record({ userId, projectId: id, video: videoId, kind: "explainer", credits: CREDITS.explainer, seconds: 0, usd: meter.usd, detail: { short: body.index, voice, scenes: story.scenes.length, parts: meter.parts, ...(musicCredit ? { musicCredit } : {}) } });
      return NextResponse.json({
        videoId,
        mode: "explainer",
        audio: performed.wav,
        format: "wav",
        durationMs: performed.durationMs,
        hook: short.hook,
        topic: story.topic,
        world: story.world,
        mood,
        language,
        fonts: lookStyle.fonts,
        voiceNote,
        premium,
        scenes: story.scenes,
        shots,
        captions: groups,
      });
    }
    // Topic illustrations: the app fetches each one from /illustration before rendering
    const illustrations = body.pictures !== false && (await geminiAllowed()) ? chooseIllustrations(plan.lines, premium ? 4 : 3) : [];
    for (const i of illustrations) {
      plan.lines[i].scene.alt = plan.lines[i].scene.template;
      // Each picture gets one of the photo layouts, so a video mixes them
      plan.lines[i].scene.template = PHOTO_LAYOUTS[Math.floor(Math.random() * PHOTO_LAYOUTS.length)];
    }
    // The presenter lip-syncs to this same voice track; it renders on HeyGen while the app waits
    let presenter: { id?: string; error?: string } | null = null;
    if (presenterFor) {
      const female = voice === "female" || voice === "xfemale";
      presenter = await startPresenter({ userId: presenterFor, projectId: id, wavBase64: cleanWav, gender: female ? "female" : "male", bg: lookStyle.palette.bg }).catch((e) => {
        console.error("presenter", e);
        return { error: "The presenter couldn't be started." };
      });
    }
    output.voices = (output.voices ?? 0) + 1;
    await admin.from("generations").update({ output }).eq("id", gen.id);
    const chars = plan.lines.reduce((n, l) => n + l.say.length, 0);
    console.log("ai video", id, body.index, voice, "gemini" in speaker ? "gemini-voice" : "sarvam-voice", plan.source, `${plan.lines.length} lines`, `${chars} chars`);
    await record({ userId, projectId: id, video: videoId, kind: "ai_video", credits: CREDITS.ai_video, usd: meter.usd, detail: { short: body.index, voice, pictures: illustrations.length, parts: meter.parts, ...(musicCredit ? { musicCredit } : {}) } });
    return NextResponse.json({
      videoId,
      audio: performed.wav,
      format: "wav",
      theme: plan.theme,
      style: lookStyle,
      topic: plan.topic,
      voiceNote,
      presenter,
      premium,
      illustrations: illustrations.map((i) => ({ index: i, visual: plan.lines[i].visual })),
      durationMs: performed.durationMs,
      hook: short.hook,
      lines: plan.lines.map((l, i) => ({ say: l.say, ...performed.timings[i], scene: l.scene })),
    });
  } catch (e) {
    console.error("ai video failed", e);
    // What it spent before failing still counts as our cost, not against the creator
    if (meter.usd > 0) await record({ userId, projectId: id, video: videoId, kind: "failed", usd: meter.usd, detail: { short: body.index, parts: meter.parts } });
    // Out of voice capacity for today (credits or rate limits): say so, and when it comes back
    if (/402|429|quota|credits/i.test(e instanceof Error ? e.message : String(e))) {
      return NextResponse.json({ error: "AI voices have reached today's limit. They're back after 5:30 AM. Your other Shorts and clips still work.", limitReached: true }, { status: 503 });
    }
    return NextResponse.json({ error: "The AI voice didn't work. Try again." }, { status: 502 });
  }
}

/* ---------- the director ---------- */

const SceneSchema = z.object({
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
const LineSchema = z.preprocess(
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
type DirectedLine = z.infer<typeof LineSchema>;
// Bad lines are dropped rather than failing the whole plan
const PlanSchema = z.object({
  theme: z.enum(["dark", "light"]).catch("dark"),
  topic: z.coerce.string().catch("").default(""),
  moods: z.array(z.coerce.string()).catch([]).default([]),
  lines: z
    .array(z.unknown())
    .transform((ls) => ls.map((l) => LineSchema.safeParse(l)).filter((r) => r.success).map((r) => r.data as DirectedLine))
    .refine((ls) => ls.length >= 2, "too few usable lines"),
});
type PlannedLine = { say: string; pace: number; pause: number; style: string; kind: string; visual: string; scene: z.infer<typeof SceneSchema> };

// How each kind of line should sound (used by the expressive voices)
const DELIVERY: Record<string, string> = {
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
type Plan = { theme: "dark" | "light"; topic: string; lines: PlannedLine[]; source: string; moods: string[] };

async function direct(language: LangId, style: WritingStyle, short: { hook: string; body: string; cta: string }, brief = ""): Promise<Plan> {
  // Leave time for the voice: stop directing after 70 s and use the built-in plan
  const deadline = Date.now() + 70_000;
  for (let attempt = 1; attempt <= 3 && Date.now() < deadline; attempt++) {
    try {
      const res = await complete({
        system: "You are a motion-graphics script editor for Indian creators. Reply with one JSON object only.",
        user: directorPrompt(language, style, short, brief, shotMenu(POOLS)),
        maxTokens: 6000,
        task: "plan",
      });
      const raw = parseLoose(res.text);
      const plan = PlanSchema.parse(Array.isArray(raw) ? { lines: raw } : raw);
      // A plan that drops most of the script isn't usable
      const said = plan.lines.reduce((n, l) => n + l.say.length, 0);
      const script = short.hook.length + short.body.length + short.cta.length;
      if (said < script * 0.5) throw new Error(`plan covers only ${said}/${script} characters`);
      console.log("storyboard", plan.moods.join(","), plan.lines.map((l) => l.shots[0] ?? "-").join(" "));
      const moods = [...new Set([...moodsFrom(brief), ...plan.moods])];
      return { theme: "dark", topic: plan.topic || short.hook, lines: layOut(plan.lines, moods), source: DIRECTOR_VERSION, moods };
    } catch (e) {
      console.error(`director attempt ${attempt} failed`, e);
    }
  }
  return fallbackPlan(short, moodsFrom(brief));
}

/* ---------- layouts: the app picks them, so every video mixes many ---------- */

const PHOTO_LAYOUTS = ["illustration", "photo_mask", "photo_split", "photo_strip"];

// Layouts that can show each kind of content, best first
const POOLS: Record<string, string[]> = {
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
const NEEDS_ITEMS = new Set(["tabletop_drop", "drone_dive", "bullet_time", "anime_impact", "impact_burst", "glow_wake", "slide_spotlight", "palette_ripple", "wireframe_draw", "graze_tour", "steep_glide", "shadow_lift", "chip_handled", "crash_stop", "word_ticker", "space_steps", "cursor_tour", "tilt_reveal", "terminal_hop", "scan_annotate", "panel_to_canvas", "crane_rise", "dataviz_landscape", "card_tumble", "portal_wipe", "whip_brake", "doc_park", "research_stack", "row_embed", "hub_map", "neon_forerun", "waterfall_wall", "list_drift", "attention_bounce", "flyline", "phone_ripple", "scan_assemble", "scroll_brake", "diagram_build", "collab_cursors", "segmented_thumb", "gap_dial", "beat_list", "jump_punch", "versus_slam", "avatar_bracket", "bezier_merge", "scan_bracket", "reticle_lock", "hit_combo", "filter_grid", "picker_wheel", "carousel_3d", "card_fan", "bento_light", "comic_panels", "word_relay", "relay_geometry", "column_converge", "theme_sweep", "chip_select", "rank_iris", "gauge_trio", "before_after", "timeline_travel", "chart_burst", "pill_slot", "deck_deal", "list_press", "spotlight_card", "crash_zoom", "glitch_cycle", "freeze_frame", "character_board", "bar_race", "venn", "flow", "phone_chat", "notifications", "search", "numbered", "checklist", "hub", "radial", "rules", "bento", "timeline", "steps", "journey", "org", "bars", "line_chart", "area_chart"]);
const NEEDS_NUMBER = new Set(["dot_swarm", "tape_pointer", "oscilloscope", "score_slam", "flash_crops", "trace_draw", "rank_iris", "countdown_arc", "big_number", "dots", "gauge", "donut", "waffle", "pulse_rings"]);
// Shots that animate single letters: only for text in Latin script, where letters stand alone
const LATIN_ONLY = new Set(["terminal_hop", "split_rise", "letter_drift", "text_on_path", "letter_drop", "brand_ink", "letterform_zoom", "typo_retype", "wordmark_lockup", "weight_pump", "karaoke_fill"]);

// Recently used layouts on this server instance, so back-to-back videos differ too
const recent: string[] = [];

function shuffled<T>(xs: T[]) {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Picks a layout per line: fits the content, never repeats within the video, avoids recent videos' layouts */
function layOut(lines: DirectedLine[], moods: string[] = []): PlannedLine[] {
  const used = new Set<string>();
  const out = lines.map((l, i) => {
    let kind = (KINDS as readonly string[]).includes(l.kind) ? l.kind : "idea";
    if (i === lines.length - 1) kind = "cta";
    else if (i === 0 && kind !== "number" && kind !== "percent") kind = "hook";
    const items = (l.items ?? []).filter((x) => x.label || x.number);
    const withNumbers = items.filter((x) => /\d/.test(x.number || x.label)).length;
    const fits = (t: string) =>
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

/** What the creator asked for: their own words for this video, then the project's description */
function creatorBrief(project: { idea?: string | null; prompt?: string | null }, extra?: string) {
  const parts = [extra?.trim() ? `For this video: ${extra.trim()}` : "", project.idea?.trim() ? `The creator's idea: ${project.idea.trim()}` : "", !project.idea && project.prompt?.trim() ? `The plan: ${project.prompt.trim()}` : ""];
  return parts.filter(Boolean).join("\n").slice(0, 900);
}

/** Reads JSON, repairing small mistakes (trailing commas, missing brackets, cut-off endings) */
function parseLoose(text: string): unknown {
  try {
    return extractJson(text);
  } catch {
    const body = text.replace(/<think>[\s\S]*?<\/think>/g, "").replace(/```(?:json)?/g, "");
    const start = body.indexOf("{");
    return JSON.parse(jsonrepair(start >= 0 ? body.slice(start) : body));
  }
}

// Words that suggest an icon, for the backup plan
const ICON_WORDS: [RegExp, string][] = [
  [/\$|dollar|revenue|money|earn|income|profit|paid|pay/i, "dollar"],
  [/₹|rupee|lakh|crore/i, "rupee"],
  [/user|customer|people|audience|creator|follower/i, "users"],
  [/app|phone|mobile/i, "phone"],
  [/time|week|day|month|hour|minute/i, "calendar"],
  [/price|cost|plan|subscription|card|stripe|payment/i, "card"],
  [/ai|model|llm|gpt|claude/i, "sparkle"],
  [/build|code|deploy|develop/i, "code"],
  [/design|ui|colou?r|icon|font/i, "grid"],
  [/search|seo|google|find/i, "search"],
  [/video|youtube|reel|short|podcast/i, "video"],
  [/idea|think|learn/i, "bulb"],
  [/growth|scale|grow|chart|data/i, "chart"],
  [/launch|start|first/i, "rocket"],
  [/comment|reply|chat|message|dm/i, "chat"],
  [/save|keep|bookmark/i, "download"],
  [/goal|target|focus/i, "target"],
];
const iconFor = (s: string) => ICON_WORDS.find(([re]) => re.test(s))?.[1] ?? "bulb";

/** Backup plan when the director's reply can't be used: kinds guessed from the words, layouts rotated */
function fallbackPlan(short: { hook: string; body: string; cta: string }, moods: string[] = []): Plan {
  const sentences = [short.hook, ...short.body.split(/(?<=[.!?।])\s+/), short.cta].map((x) => x.trim()).filter(Boolean);
  const used = new Set<string>();
  const lines: DirectedLine[] = sentences.map((say, i) => {
    const english = [...new Set((say.match(/[A-Za-z$₹][A-Za-z0-9$₹,.%'-]*(?:\s+[A-Za-z][A-Za-z'-]+)?/g) ?? []).map((w) => w.replace(/[-.,]+$/, "")).filter((w) => w.length > 2 && !STOP.has(w.toLowerCase())))];
    const fresh = english.filter((w) => !used.has(w.toLowerCase()));
    fresh.slice(0, 4).forEach((w) => used.add(w.toLowerCase()));
    const numbers = say.match(new RegExp(NUMBER.source, "g"))?.map((x) => x.trim()).filter((x) => /\d/.test(x)) ?? [];
    const n = numbers[0] ?? "";
    const kind = i === 0 ? "hook" : i === sentences.length - 1 ? "cta" : /%/.test(n) ? "percent" : numbers.length >= 2 ? "compare" : n && /[$₹,]|\d{3,}|lakh|crore/i.test(n) ? "number" : fresh.length >= 3 ? "list" : /\?$/.test(say) ? "question" : "idea";
    const words = fresh.length ? fresh : english;
    return {
      say,
      pace: i === 0 ? 1.08 : 1,
      pause: 300,
      kind,
      icon: iconFor(say),
      kicker: words.slice(1, 3).join(" "),
      main: kind === "cta" ? (/comment/i.test(say) ? "Comment *below*" : /save/i.test(say) ? "*Save* this" : "Follow for *more*") : words[0] ? `*${words[0]}*${words[1] && kind !== "number" ? ` ${words[1]}` : ""}` : "",
      sub: "",
      number: n,
      visual: say,
      label: kind === "number" || kind === "percent" ? (words[0] ?? "") : "",
      shots: cueShots(say),
      items:
        kind === "compare"
          ? numbers.slice(0, 4).map((x, j) => ({ icon: iconFor(x), label: words[j] ?? `#${j + 1}`, sub: "", number: x }))
          : words.slice(0, 5).map((w) => ({ icon: iconFor(w), label: w, sub: "", number: "" })),
    };
  });
  return { theme: "dark", topic: short.hook, source: "fallback", lines: layOut(lines, moods), moods };
}

const NUMBER = /(?:[$₹€]\s?)?\d[\d,]*(?:\.\d+)?\s?(?:%|k|K|lakh|lakhs|crore|cr|L)?/;
const STOP = new Set(["that", "this", "with", "from", "have", "your", "they", "will", "what", "when", "just", "only", "into", "like", "then", "also", "more", "very"]);

