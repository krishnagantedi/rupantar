import { NextResponse } from "next/server";
import type { WeekOutput } from "@/lib/server/generation";
import { DIRECTOR_VERSION, directorPrompt } from "@/prompts/director.v3";
import { complete } from "@/lib/server/llm";
import { pickStyle } from "@/lib/styles";
import { cueShots, moodsFrom, shotMenu } from "@/lib/shots";
import { layOut, NEEDS_ITEMS, parseLoose, PHOTO_LAYOUTS, PlanSchema, POOLS, type DirectedLine, type PlannedLine } from "@/lib/server/layout";
import { mixWav, musicFor, musicMood, within } from "@/lib/server/music";
import { putFile } from "@/lib/server/store";
import { addSfx, sfxSet } from "@/lib/server/sfx";
import { getChoices } from "@/lib/server/choices";
import { videoBrief } from "@/lib/server/brief";
import { BRIEF_DEFAULTS, briefText } from "@/lib/brief";
import { normalizeWav } from "@/lib/server/loudness";
import { hyperframesLines } from "@/lib/server/library";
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
import { EXPRESSIVE, faster, performLines, VOICES, type ExpressiveId, type VoiceId } from "@/lib/server/tts";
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
    // The creator's production template, filled in by the AI for this video (style, hook, graphics, spellings, CTA);
    // explainers keep the fixed rules only
    const standing = story ? { ...BRIEF_DEFAULTS } : await videoBrief(short, language, creatorBrief(project, body.brief));
    const plan: Plan = story ? { theme: "dark", topic: story.topic, lines: [], source: story.source, moods: [] } : await withPremium(premium, () => direct(language, (prefs?.writing_style ?? "mixed") as WritingStyle, short, creatorBrief(project, body.brief, briefText(standing))));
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
    // The brief's still frame: no camera move or drifting background, and plain fades between scenes (app builds from Nov 30 2026)
    if (standing.stillFrame) Object.assign(lookStyle.variants, { still: true, transition: 0 });
    if (body.transitions === "simple") lookStyle.variants.transition = 0;
    let voiceNote = voice in EXPRESSIVE && !("gemini" in speaker) ? "The expressive voice isn't available right now, so the standard voice was used." : "";
    const spoken = story ? story.lines : plan.lines;
    // Background music is fetched (or made, while the library is small) alongside the voice
    const picks = await getChoices();
    const effects = body.sfx === false || picks.sfx === "off" || standing.sfx === "none" ? Promise.resolve({}) : within(sfxSet(), 45_000);
    // Sounds on what moves in HyperFrames scenes follow the same choice (added when the scenes are designed)
    const sound = body.sfx === false || picks.sfx === "off" || standing.sfx === "none" ? "off" : standing.sfx === "few" ? "few" : "on";
    const musicTrack = body.music === false || picks.music === "off" ? Promise.resolve(null) : within(musicFor(musicMood(story ? ["cinematic"] : plan.moods)), 90_000);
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
    // Voice speed (the brief's cut rules): the whole take is made quicker, pitch kept, timings moved with it
    const sped = faster(performed, standing.speed);
    performed.wav = sped.wav;
    performed.timings = sped.timings;
    performed.durationMs = sped.durationMs;
    const cleanWav = performed.wav;
    const track = await musicTrack;
    if (track) performed.wav = mixWav(performed.wav, track.pcm);
    const musicCredit = track?.credit ?? "";
    console.log("music", track ? musicMood(story ? ["cinematic"] : plan.moods) : "none");
    // Soft effects on scene changes (a pop where a list or chart builds)
    const fx = (await effects) ?? {};
    // "Few" effects: the opening, every third scene change and the closing chime
    const last = performed.timings.length - 1;
    const fewStarts = performed.timings.map((t, i) => (standing.sfx === "few" && i % 3 !== 0 && i !== last ? -1 : t.startMs));
    const keep = fewStarts.map((t) => t >= 0);
    performed.wav = addSfx(performed.wav, fewStarts.filter((t) => t >= 0), fx, story ? [] : plan.lines.map((l) => NEEDS_ITEMS.has(l.scene.template)).filter((_, i) => keep[i]));
    // Finished loudness as the brief asks (YouTube plays at -14 LUFS)
    const loud = normalizeWav(performed.wav, standing.lufs);
    performed.wav = loud.wav;
    console.log("loudness", Number.isFinite(loud.before) ? `${loud.before.toFixed(1)} → ${standing.lufs} LUFS` : "unmeasured");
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
      return keepAndSend(userId, {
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
    // Who draws the scenes (AI services and costs): Rupantar's scenes, HyperFrames, or both taking turns.
    // HyperFrames lines draw their own visuals, so they get no AI pictures.
    const engine = presenterFor ? "rupantar" : picks.engine;
    const hfLines = engine === "hyperframes" ? plan.lines.map((_, i) => i) : engine === "both" ? hyperframesLines(plan.lines) : [];
    const mineHf = new Set(hfLines);
    const illustrations = body.pictures !== false && engine !== "hyperframes" && (await geminiAllowed())
      ? chooseIllustrations(plan.lines, premium ? 4 : 3).filter((i) => !mineHf.has(i))
      : [];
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
    return keepAndSend(userId, {
      videoId,
      audio: performed.wav,
      format: "wav",
      sound,
      theme: plan.theme,
      style: lookStyle,
      topic: plan.topic,
      voiceNote,
      presenter,
      premium,
      illustrations: illustrations.map((i) => ({ index: i, visual: plan.lines[i].visual })),
      engine,
      ...(engine === "rupantar" ? {} : { hfLines }),
      // The brief's process: stop for the plan and 3 style frames before drawing (HyperFrames scenes can be previewed)
      approve: engine !== "rupantar" && standing.approveStyleFrames,
      brief: standing,
      loudness: { before: Number.isFinite(loud.before) ? +loud.before.toFixed(1) : null, target: standing.lufs },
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

/** What the creator asked for: their own words for this video, then the project's description */
function creatorBrief(project: { idea?: string | null; prompt?: string | null }, extra?: string, standing = "") {
  const parts = [extra?.trim() ? `For this video: ${extra.trim()}` : "", project.idea?.trim() ? `The creator's idea: ${project.idea.trim()}` : "", !project.idea && project.prompt?.trim() ? `The plan: ${project.prompt.trim()}` : ""];
  // The standing brief comes last and is never cut off
  return [parts.filter(Boolean).join("\n").slice(0, 900), standing ? `The creator's standing brief:\n${standing}` : ""].filter(Boolean).join("\n");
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

/** Sends a finished video's plan to the phone and keeps a copy (with its voice), so it can be changed by typing */
async function keepAndSend(userId: string | undefined, body: Record<string, unknown>) {
  // When storage is down the plan isn't kept: the phone then sends it with its HyperFrames request instead
  const kept = userId
    ? await putFile(`renders/${userId}/${body.videoId}.json`, JSON.stringify(body), "application/json").then(
        () => true,
        (e) => (console.warn("keeping the plan failed", e), false),
      )
    : false;
  return NextResponse.json({ ...body, kept });
}
