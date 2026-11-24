import { ICONS } from "./director.v1";
import { KINDS } from "./director.v3";
import { MOOD_TAGS } from "@/lib/shots";

export const SCENES_VERSION = "scenes.v2";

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
Like the best Indian creator edits, about HALF the time a motion graphic shows exactly what is being said at that moment: mostly floating around the speaker on the video itself, sometimes full screen while the voice keeps playing. Example: when they say "A moves to B", a graphic shows A moving to B; "2,000 subscribers" shows a counter rising to 2,000; "Instagram is about trends and quantity" shows a grid of posts with counters; "how to learn" shows a search bar typing it.
${brief.trim() ? `
WHAT THE CREATOR ASKED FOR (follow it)
${brief.trim()}
` : ""}
THE SPEECH, as numbered beats with their start time in seconds (about ${total.toFixed(0)} s in all):
${beats.map((b) => `[${b.i}] ${b.at.toFixed(1)}s ${b.text}`).join("\n")}

Plan the edit:
1. "graphics": moments where a graphic appears while those words are said. Each covers beats "from" to "to" (inclusive) and lasts 1.2 to 4 seconds.
   - Most graphics float AROUND THE SPEAKER, on the video, with no background ("place":"person"): beside the face, across the chest, above the head. Pick the "look" that shows the words:
     "number": a figure counting up beside the face (needs "number", and "label" = what it counts)
     "list": 2-4 items ticking in beside the face ("items", each with "icon" and a 1-3 word "label")
     "flow": A moving/turning into B, an arrow arcing across the chest from A to B (exactly 2 "items": A then B)
     "versus": two options on either side of the face (exactly 2 "items")
     "chart": 2-4 bars growing beside the face (2-4 "items" each with a "number")
     "search": a search bar beside the head typing "query" (what's searched, max 5 words), suggestions as "items"
     "word": one key word slammed in under the chin ("main", 1-2 words) for a strong statement
   - Now and then (at most one per 20 seconds, never the first) a FULL-SCREEN graphic cuts in instead ("place":"screen"), for something big: a growth story, a process, a comparison with numbers. For these also give "kind" (one of ${KINDS.join(", ")}) and "shots": the 3 best shot ids from THE SHOT LIST, best first.
   - Graphics cover 40-60% of the runtime in all. Open on the face (nothing in the first 1.5 s) and end on the face (nothing on the last 2 beats). Leave at least one beat with no graphic between two graphics. Vary the looks.
   - Put graphics on beats that say something you can SHOW: numbers, results, comparisons, lists, steps, a change from A to B, apps, searches, growth. Opinions, feelings and jokes stay plain.
   - Write all on-screen text in SHORT ENGLISH, whatever language is spoken (Telugu, Hindi and mixed speech included): "main" max 4 words with the key word in *stars*, "kicker" 2-3 words, "sub" max 6 words, labels 1-3 words, "number" exactly as said ("2,000+", "100K", "70%"), "icon" one of ${ICONS.join(", ")}.
     For a full-screen search shot, "kicker" is what gets typed and the items are the suggestions.
2. "badges": a small logo or icon above the head when the speaker names an app or brand, or a key object, while no graphic is up (max one per 4 seconds): {"at": beat number, "brand": one of ${BRANDS.join(", ")} or "", "icon": an icon from the list when no brand, "label": the name as said (max 2 words)}. Only real mentions.
3. "moods": 2-3 of ${MOOD_TAGS.join(", ")} for the whole video.

THE SHOT LIST (id: when to use it (moods)), grouped by the kind of line it suits:
${menu}

Return ONLY compact JSON (leave out empty fields), covering the WHOLE speech to the end:
{"moods":[""],"graphics":[{"from":0,"to":0,"place":"person","look":"","main":"","label":"","number":"","query":"","icon":"","items":[{"icon":"","label":"","number":""}]},{"from":0,"to":0,"place":"screen","kind":"","shots":["","",""],"icon":"","kicker":"","main":"","sub":"","number":"","label":"","items":[{"icon":"","label":"","sub":"","number":""}]}],"badges":[{"at":0,"brand":"","icon":"","label":""}]}`;
}
