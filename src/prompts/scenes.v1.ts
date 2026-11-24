import { ICONS } from "./director.v1";
import { KINDS } from "./director.v3";
import { MOOD_TAGS } from "@/lib/shots";

export const SCENES_VERSION = "scenes.v1";

// Brands the app can show as a badge when the speaker names one (official logo files added by the owner)
export const BRANDS = ["youtube", "instagram", "facebook", "whatsapp", "x", "linkedin", "telegram", "snapchat", "spotify", "netflix", "amazon", "flipkart", "google", "chatgpt", "claude", "gemini", "apple", "android", "windows", "zomato", "swiggy", "paytm", "phonepe", "gpay"] as const;

/**
 * The scene builder: a creator talks to camera; this decides when full-screen motion graphics cut in to show
 * what is being said (the voice keeps playing), when a small icon or brand badge sits over the face, and fills each
 * graphic from the words. Beats are short timed groups of words, numbered.
 */
export function scenesPrompt(beats: { i: number; at: number; text: string }[], brief: string, menu: string) {
  const total = beats.length ? beats[beats.length - 1].at : 0;
  return `You are the editor of a fast, modern talking-head Short (Reels/Shorts style). The creator speaks to camera.
Like the best Indian creator edits, about HALF the time cuts away to full-screen motion graphics that show exactly what is being said at that moment, while the voice keeps playing. Example: when they say "A moves to B", a graphic shows A moving to B; "2,000 subscribers" shows a counter rising to 2,000; "Instagram is about trends and quantity" shows a grid of posts with counters; "how to learn" shows a search bar typing it.
${brief.trim() ? `
WHAT THE CREATOR ASKED FOR (follow it)
${brief.trim()}
` : ""}
THE SPEECH, as numbered beats with their start time in seconds (about ${total.toFixed(0)} s in all):
${beats.map((b) => `[${b.i}] ${b.at.toFixed(1)}s ${b.text}`).join("\n")}

Plan the edit:
1. "graphics": moments that cut to a full-screen graphic. Each covers beats "from" to "to" (inclusive) and lasts 1.2 to 4 seconds.
   - Cover 40-55% of the runtime with graphics. Open on the face (no graphic in the first 1.5 s) and end on the face (no graphic on the last 2 beats).
   - Put graphics on the beats that say something you can SHOW: numbers and results, comparisons, lists, steps, a movement or change (A to B), apps, searches, before/after, growth. Stay on the face for opinions, feelings and jokes.
   - Leave at least one beat of face between two graphics.
   - Describe what is ON SCREEN in SHORT ENGLISH (max 5 words per field), whatever language is spoken (Telugu, Hindi and mixed speech included):
     "kind": one of ${KINDS.join(", ")}
     "shots": the 3 best shot ids from THE SHOT LIST, best first, by what is said (a move from A to B → a flow, journey or path shot with A and B as items; a count → a count-up; two options → a head-to-head shot).
     "main": headline (max 4 words), the ONE key word in *stars*. "kicker": tiny label above (2-3 words). "sub": short supporting line (max 6 words).
     "number": a figure exactly as said ("2,000+", "100K", "70%"). "label": what it is ("subscribers").
     "icon": one of ${ICONS.join(", ")}
     "items": 2-6 of {"icon","label","sub","number"} for lists, steps, flows (A then B), comparisons (with numbers) and trends.
     For a search shot, "kicker" is what gets typed in the search bar ("how to learn") and the items are the suggestions.
     Never use the same shot twice.
2. "badges": while on the face, a small logo or icon above the head when the speaker names an app or brand, or a key object (max one per 4 seconds, 0.8-2 s each): {"at": beat number, "brand": one of ${BRANDS.join(", ")} or "", "icon": an icon from the list when no brand, "label": the name as said (max 2 words)}. Only real mentions.
3. "moods": 2-3 of ${MOOD_TAGS.join(", ")} for the whole video.

THE SHOT LIST (id: when to use it (moods)), grouped by the kind of line it suits:
${menu}

Return ONLY JSON:
{"moods":[""],"graphics":[{"from":0,"to":0,"kind":"","shots":["","",""],"icon":"","kicker":"","main":"","sub":"","number":"","label":"","items":[{"icon":"","label":"","sub":"","number":""}]}],"badges":[{"at":0,"brand":"","icon":"","label":""}]}`;
}
