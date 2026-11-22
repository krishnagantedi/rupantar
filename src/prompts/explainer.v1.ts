import type { LangId, WritingStyle } from "@/lib/prefs";
import { voiceRules } from "./week.v1";

export const EXPLAINER_VERSION = "explainer.v1";

export const MOVES = ["push", "pull", "left", "right", "up"] as const;
export const FX = ["rings", "pulse", "path", "scan", "none"] as const;
export const GRAPHICS = ["stat", "icons", "cards", "checks", "flow", "chip", "none"] as const;
export const GRAPHIC_ICONS = [
  "card", "chat", "search", "key", "sparkle", "download", "upload", "users", "phone", "rupee", "dollar", "chart", "trend", "check",
  "cross", "calendar", "link", "plus", "grid", "doc", "copy", "clock", "rocket", "globe", "lock", "mic", "video", "play", "bulb",
  "target", "heart", "star", "bell", "code", "gift", "home", "eye", "share", "bookmark", "scissors", "hash", "bolt", "wallet", "shield",
] as const;

/**
 * An explainer Short: every few words a new shot, each one a picture of exactly what is being said,
 * in one consistent 3D world, with labels on the parts that matter and the key word boxed in the caption.
 */
export function explainerPrompt(language: LangId, style: WritingStyle, script: { hook: string; body: string; cta: string }, maxScenes: number) {
  return `You direct a 30-50 second vertical EXPLAINER Short in the style of premium 3D tech explainers: one consistent cinematic world, and every shot shows exactly what the voice is saying at that moment.

THE SCRIPT
Hook: ${script.hook}
Body: ${script.body}
Closing line: ${script.cta}

1. LINES: rewrite it as 6 to 12 SPOKEN lines a great creator would say. Cover the WHOLE script, every point from start to end, keeping every fact and number; add nothing new. Together the lines should be about as long as the script. 5-16 words each, natural rhythm, commas where a speaker breathes. First line is the hook, last line is the closing line.
   "pace": 0.9 weighty, 1.0 normal, 1.1 quick. "pause": ms of silence after (150, 300, or 550 before a reveal).

2. WORLD: one English sentence (max 25 words) fixing the look shared by every picture: the setting, materials and props of THIS topic (e.g. "a night-time airport and a single steel suitcase, rendered as clean miniature 3D models"; "a modern Indian kitchen counter with brass utensils and spice tins").

3. SCENES: ${Math.max(3, maxScenes - 3)} to ${maxScenes} pictures. Each is ONE concrete thing from the script, shown so a viewer understands the sentence without sound:
   - objects and devices (show the part being talked about; an "exploded view" of a product's layers works well for "how it works"),
   - places seen from above (a map with two cities, a top-down market, a road),
   - a person from behind or as a faceless figure doing the action, hands holding a phone with the relevant screen,
   - a concept made physical (money as a stack of coins, growth as a staircase of blocks, data as glowing cubes, a lock for privacy).
   "visual": English, max 30 words, concrete: subject, what it is doing, camera angle. No text, numbers, logos or brands in the picture.
   Every scene must look clearly DIFFERENT from the others: a different main object and a different framing (extreme close-up, wide room, top-down, low angle, hands in frame). Never the same desk or device twice.
   "labels": 0-3 parts of that picture worth pointing at (max 2 words each, English or the common English word used in the script, e.g. "battery", "Bluetooth chip", "speaker"). Only parts that will really be visible.

4. SHOTS: split each line into 1-3 shots at natural breaks (clauses, commas, "and", "but"). A shot lasts 1.5-3.5 seconds of speech.
   "text": the EXACT consecutive words of the line this shot covers, copied character for character; the shots of a line, joined with spaces, must equal the line.
   "scene": index of the picture to show (0-based). Change picture when the subject changes; to stay on the same picture, reuse its index with a different "move" so it still feels like a new shot. Never more than 3 shots in a row on one picture.
   "move": camera motion, one of ${MOVES.join(", ")} (push = slowly move closer, pull = reveal by moving back, left/right = glide sideways, up = rise).
   "focus": one of the scene's labels to move the camera toward, or "".
   "fx": overlay, one of ${FX.join(", ")} (rings = signal or range spreading out, pulse = something important or alive, path = movement between places, scan = searching or reading data, none). Use none for at least a third of shots.
   "key": the ONE word from "text" a viewer must notice (a noun, term or number, copied exactly), or "".
   "graphic": an animated diagram drawn over the picture that makes THIS shot's words visible. Give one to at least two thirds of the shots, and ALWAYS for numbers, prices, lists, steps, results, comparisons and abstract claims:
     stat = one big figure (value: "$29", "5 min", "100") with a short label;
     icons = 2-5 things named in the words (e.g. views, comments, shares, saves), each an icon + label;
     cards = 2-4 options or plans compared (label + value + sub, e.g. "Basic", "$29", "100 clips");
     checks = 2-4 benefits or done items; flow = 2-4 steps in order (icon + label);
     chip = one icon + a 1-3 word phrase for an idea or claim (e.g. "auto-generated", "no daily grind").
     Labels are 1-3 words in the same language and script as "say" (numbers as digits, English product terms stay English). "icon" from: ${GRAPHIC_ICONS.join(", ")}.
     Use {"type":"none"} only when the picture alone shows the words. Spread the content: don't repeat the same items in back-to-back shots.

Return ONLY JSON, no other text:
{"topic":"","world":"","scenes":[{"visual":"","labels":[""]}],"lines":[{"say":"","pace":1.0,"pause":300,"shots":[{"text":"","scene":0,"move":"push","focus":"","fx":"none","key":"","graphic":{"type":"icons","title":"","items":[{"icon":"","label":"","value":"","sub":""}]}}]}]}

LANGUAGE of "say" and "text" (most important): ${voiceRules(language, style)}
World, visual and scene labels are in English; graphic labels follow "say".`;
}
