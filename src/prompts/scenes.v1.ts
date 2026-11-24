import { ICONS } from "./director.v1";
import { KINDS } from "./director.v3";
import { MOOD_TAGS } from "@/lib/shots";

export const SCENES_VERSION = "scenes.v3";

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
   - Most graphics float AROUND THE SPEAKER, on the video, with no background ("place":"person"). COMPOSE each one fresh from building blocks so it shows exactly these words, like a top motion designer would: "comp": {"region": ..., "elements": [...]}.
     Regions (you place elements inside with x,y from 0 to 1): "side" = the open space beside the face, at least 430 x 480 px (x 0 is the edge next to the face, x 1 the frame edge; it moves to the chest if there's no room), "chest" = across the body below the chin (wide, about 900 x 500 px), "head" = above the head (about 900 x 350 px).
     Elements (all optional fields have sensible defaults; "at" = seconds after the graphic starts, stagger them so it builds):
       {"type":"text","text":"max 5 words, *key* word in stars","x","y","size":"xs|s|m|l|xl|xxl","weight":"bold|heavy","color":"white|accent|accent2|muted","align":"start|center|end","at","anim":"pop|rise|slam|type|fade|wipe"}
       {"type":"count","value":"2,000+","x","y","size","align","at","dur"}  a number counting up
       {"type":"icon","name":one of the icons,"bg":"none|disc|ring","color","x","y","size","at","anim":"pop|drop"}
       {"type":"logo","brand":one of the brands,"x","y","size","at"}
       {"type":"arrow","x","y","x2","y2","bend":-0.6..0.6,"dashed":true,"dot":true,"at","dur"}  draws from (x,y) to (x2,y2) with a dot riding it
       {"type":"bars","values":[3,5,9],"labels":["Jan","Feb","Mar"],"mark":2,"x","y","w","h","at","dur"}
       {"type":"line","values":[2,3,8,13],"x","y","w","h","at","dur"}  a line chart drawing itself
       {"type":"ring","value":0.82,"text":"82%","x","y","size","at","dur"}  a progress ring
       {"type":"underline","x","y","w","align","at"}  {"type":"circle","x","y","w","h","at"}  a hand-drawn circle around something
       {"type":"check","x","y","size","at"}  {"type":"chip","text":"max 4 words","name":icon,"x","y","size","align","at"}  a small pill (search bar, tag, app name)
       {"type":"burst","x","y","size","at"}  a little celebration burst
     Design rules: 2-7 elements; one clear focal element (big number, key word, or the arrow) and supporting ones smaller; sizes: xxl/xl for the focal number or word, l/m for labels, s/xs for small notes; text never wider than its region (xxl fits about 6 characters across "side", 10 across "chest"); leave 0.12 of space between rows; keep everything inside 0.03-0.97; nothing in the last 0.4 s; vary layouts across the video (don't repeat the same composition).
     Examples: "money moves from savings to stocks" → chest: icon disc "wallet" at x .1, arrow .2→.8 bent -0.35, icon disc "chart" at x .9, labels under each. "2,000 subscribers in 20 days" → side: count "2,000+" xxl at top, "subscribers" l accent under it, underline, "in just *20 days*" m. "is it worth it? 82% say yes" → side: ring 0.82 with "82%", text "say *yes*" under.
     Also give "look" (one of number, list, flow, versus, chart, search, word) as a simple backup, with "main", "label", "number", "query" and "items" filled for it.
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
{"moods":[""],"graphics":[{"from":0,"to":0,"place":"person","comp":{"region":"side","elements":[{"type":"count","value":"","x":0,"y":0.2,"size":"xxl","align":"start","at":0}]},"look":"","main":"","label":"","number":"","query":"","icon":"","items":[{"icon":"","label":"","number":""}]},{"from":0,"to":0,"place":"screen","kind":"","shots":["","",""],"icon":"","kicker":"","main":"","sub":"","number":"","label":"","items":[{"icon":"","label":"","sub":"","number":""}]}],"badges":[{"at":0,"brand":"","icon":"","label":""}]}`;
}
