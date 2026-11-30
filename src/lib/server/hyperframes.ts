import "server-only";
import { completeWithClaude } from "@/lib/server/llm";
import { libraryFor, librarySource } from "@/lib/server/library";
import { graphicsFor, type Brief } from "@/lib/brief";
import { motionCues, type Cue } from "@/lib/server/motionSound";
import { geminiAllowed } from "@/lib/server/spend";
import { choice } from "@/lib/server/choices";
import { mkdtemp, mkdir, writeFile, copyFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

// Premium AI videos rendered by HyperFrames (HTML to video, Apache 2.0, https://github.com/heygen-com/hyperframes).
// The model designs each line of the voiceover as its own scene (in parallel, so it's quick); this file puts them
// together into one composition that follows the render contract, adds the voice, fonts and transitions, and packs
// it as a project folder for AWS Lambda.

export const HF_VERSION = "0.9.91";
/** Bumped when the scene prompt or assembly changes, so kept compositions are written again */
export const SCENES_REV = 5;

type Line = { say: string; startMs: number; endMs: number; scene: Record<string, unknown> };
export type Render = {
  videoId: string;
  hook?: string;
  topic?: string;
  durationMs: number;
  style?: { palette?: Record<string, unknown>; fonts?: Record<string, unknown> };
  lines?: Line[];
  audio?: string;
  /** Lines HyperFrames draws when it shares the video with Rupantar's scenes; all lines when missing */
  hfLines?: number[];
  /** The creator's standing brief, when the composition is written */
  brief?: Brief;
};
export type Scene = { css: string; html: string; js: string };

const fontFile = (f: unknown) => (f && typeof f === "object" ? String((f as { file?: string }).file ?? "") : "");
const sec = (ms: number) => +(ms / 1000).toFixed(2);

function palette(r: Render) {
  const p = r.style?.palette ?? {};
  return { bg: String(p.bg ?? "#0B0F14"), surface: String(p.surface ?? "#15201C"), ink: String(p.ink ?? "#F5F7FA"), soft: String(p.soft ?? "#A3ADA8"), a1: String(p.a1 ?? "#00E5FF"), a2: String(p.a2 ?? "#FF2BD6") };
}

/** What the creator's brief asks of this line's scene */
function briefFor(r: Render, i: number) {
  const b = r.brief;
  if (!b) return "";
  const l = (r.lines ?? [])[i];
  const rules = graphicsFor(b, l.say);
  const last = i === (r.lines ?? []).length - 1;
  return [
    "",
    "THE CREATOR'S BRIEF (follow it):",
    b.style && b.style !== "my-style" ? `- Style: ${b.style}` : "",
    rules.length ? `- This line triggers: ${rules.map((g) => `"${g.when}" → show ${g.show}`).join("; ")}. Make that the hero visual.` : "",
    b.numbersBig && /\d/.test(l.say) ? "- Every number in this line is big animated text (count up)." : "",
    b.spellings.length ? `- Spell these exactly: ${b.spellings.join(", ")}` : "",
    last && b.cta ? `- The call to action on screen reads: "${b.cta}"` : "",
  ].filter((x) => x !== "").join("\n");
}


/*
  Variety: each scene of a video is given its own layout and motion style, drawn from these pools without repeats and in
  a different order every video. The model only picks the hero visual; what it draws is decided by the line's meaning.
*/
const LAYOUTS = [
  "split screen: two halves that contrast (left vs right, or top vs bottom)",
  "one giant object in the centre with labels orbiting and pointing at it",
  "diagonal composition: a bold band across the frame, text cascading down the slope",
  "stacked cards fanning out like a hand of cards, each with its own mini-visual",
  "a winding path or timeline running down the frame with stops along it",
  "a large ring or gauge with data points and labels around its edge",
  "a grid of 6-9 tiles that fill in one by one, each with a tiny icon",
  "overlapping circles (a Venn) with the key phrase where they meet",
  "rising steps or a staircase that the key phrase climbs",
  "a spotlight on one huge word, small chips and tags drifting in around it",
  "a conveyor: items travel from left to right through a machine or filter",
  "a before/after wipe: one state is replaced by another with a sliding divider",
  "a radial burst: shapes and lines radiate out from the centre",
  "stacked horizontal bands of text, like a marquee, each band sliding in from a different side",
  "layered windows or panels cascading, like app screens stacked with offsets",
  "a hand-drawn feel: scribbled underlines, circles and arrows drawn around the key words",
];
const MOTIONS = [
  "mask reveals and wipes (elements uncover by growing width or height)",
  "elastic pop-ins with overshoot, staggered",
  "stroke-drawing: lines, arrows and outlines draw themselves (strokeDashoffset)",
  "word-by-word typewriter reveal with a highlight bar that sweeps",
  "a staggered cascade from one side, each element sliding in a little after the last",
  "scale-from-zero bursts with expanding rings",
  "count-ups and progress bars filling",
  "cards that flip or rotate in (rotation) and settle",
  "bounce-drops from above that settle with a small rebound",
  "slide-and-settle from alternating sides, like a zipper closing",
];
/** Animation libraries loaded in every composition (MIT, full builds in public/libs), each driven by the timeline */
export type Tool = "rough" | "flubber" | "zdog";
const TOOLS: Tool[] = ["rough", "flubber", "zdog"];
export type Concept = { layout: string; motion: string; tool?: Tool };

/** Each scene gets a different layout and motion, shuffled per video, so videos don't repeat each other */
export function concepts(count: number): Concept[] {
  const shuffle = <T,>(a: T[]) => {
    const b = [...a];
    for (let i = b.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [b[i], b[j]] = [b[j], b[i]];
    }
    return b;
  };
  const L = shuffle(LAYOUTS), M = shuffle(MOTIONS);
  // About half the scenes (a different share and order each video) get one of the libraries, never the same twice in a row
  const share = 0.35 + Math.random() * 0.3;
  const slots = shuffle(Array.from({ length: count }, (_, i) => i)).slice(0, Math.max(1, Math.round(count * share)));
  const order = shuffle(TOOLS);
  const tools: (Tool | undefined)[] = Array(count).fill(undefined);
  slots.sort((a, b) => a - b).forEach((s, k) => {
    let t = order[k % order.length];
    if (s > 0 && tools[s - 1] === t) t = order[(k + 1) % order.length];
    tools[s] = t;
  });
  return Array.from({ length: count }, (_, i) => ({ layout: L[i % L.length], motion: M[i % M.length], tool: tools[i] }));
}

/** How to use the library this scene is given; colours are literal because SVG attributes can't read CSS variables */
function toolGuide(tool: Tool, pal: ReturnType<typeof palette>) {
  const hex = `Colour values for its options (SVG attributes and canvas can't read CSS variables): ink ${pal.ink}, accent ${pal.a1}, second accent ${pal.a2}, panel ${pal.surface}, soft ${pal.soft}, background ${pal.bg}.`;
  const frame = `frame(fn) runs fn(t) on every frame, with t = seconds since this scene began. Use it only to redraw this library's output, and keep it a pure function of t: the same t must always give the same picture (frames are rendered out of order).`;
  if (tool === "rough")
    return `THIS SCENE'S LIBRARY: rough.js (hand-drawn, sketchy shapes), loaded as \`rough\`. Make it part of the hero visual or the emphasis.
- Put an empty <svg class="sk" width="..." height="..." viewBox="..."> in the html where the drawing goes.
- const sk=q(".sk")[0]; const rc=rough.svg(sk); then draw and append, e.g. sk.appendChild(rc.rectangle(40,40,600,320,{seed:7,roughness:1.6,bowing:1.2,stroke:"${pal.a1}",strokeWidth:5,fill:"${pal.a2}",fillStyle:"hachure",hachureGap:14}));
- Shapes: rectangle(x,y,w,h), circle(cx,cy,d), ellipse(cx,cy,w,h), line(x1,y1,x2,y2), linearPath([[x,y],...]), polygon([[x,y],...]), arc(cx,cy,w,h,start,stop,closed), curve([[x,y],...]), path("M ..."). fillStyle: hachure, solid, zigzag, cross-hatch, dots, dashed, zigzag-line.
- ALWAYS give every shape its own seed (1-999), so it looks the same on every frame.
- Draw it in like a pen: each appended shape is a <g>; for each p of g.querySelectorAll("path"): const L=p.getTotalLength(); tl.fromTo(p,{strokeDasharray:L,strokeDashoffset:L},{strokeDashoffset:0,duration:0.45,ease:"power2.out"},t0+0.3+k*0.06).
- Good uses: circling or underlining the key word, hand-drawn arrows (a curve plus two short lines for the head), sketched boxes, a hatched bar chart, a doodled icon of what the line says.
${hex}`;
  if (tool === "flubber")
    return `THIS SCENE'S LIBRARY: flubber (smooth shape morphing), loaded as \`flubber\`, plus frame(fn). Make a morph the hero moment.
- An <svg> with a <path class="m" d="..."/> in the html.
- const mix=flubber.interpolate(shapeA, shapeB, {maxSegmentLength:6}); shapes are SVG path strings or point arrays [[x,y],...]. Also flubber.toCircle(path,cx,cy,r), flubber.fromCircle(cx,cy,r,path), flubber.toRect(path,x,y,w,h), flubber.fromRect(x,y,w,h,path), flubber.separate(path,[paths]) and flubber.combine([paths],path) (one shape splitting into many, or many merging into one: these return a list of interpolators, one per <path>), flubber.interpolateAll([...],[...]).
- Drive it with frame: frame(t=>{const p=Math.min(1,Math.max(0,(t-0.4)/0.9));const e=p<.5?4*p*p*p:1-Math.pow(-2*p+2,3)/2;q(".m")[0].setAttribute("d",mix(e));}); chain several (A→B at 0.4 s, B→C at 1.8 s) by picking the interpolator from t.
- Morph between shapes that mean something for this line: a seed into a tree, a messy blob into a neat square, a crack closing, a circle becoming a heart or a tick, a bar turning into an arrow. Draw both shapes in detail.
- ${frame}
${hex}`;
  return `THIS SCENE'S LIBRARY: Zdog (flat, friendly pseudo-3D), loaded as \`Zdog\`, plus frame(fn). Make a 3D object the hero visual.
- A <svg class="z" width="760" height="760"></svg> (or a <canvas class="z" width="760" height="760">) in the html where the object goes.
- const illo=new Zdog.Illustration({element:q(".z")[0],zoom:1.5}); then build: new Zdog.Box({addTo:illo,width:120,height:120,depth:120,stroke:false,color:"${pal.a1}",leftFace:"${pal.a2}",rightFace:"${pal.surface}",topFace:"${pal.ink}"}); also Zdog.Ellipse({diameter,quarters,stroke}), Zdog.Rect, Zdog.RoundedRect({cornerRadius}), Zdog.Polygon({sides,radius}), Zdog.Shape({path:[{x,y,z},...],stroke,closed}), Zdog.Hemisphere, Zdog.Cone, Zdog.Cylinder({diameter,length}), Zdog.Anchor and Zdog.Group to group parts; place parts with translate:{x,y,z} and rotate:{x,y,z}, fill:true for solid shapes. Build something specific to this line (a house, a trophy, a key, a gift, a globe of rings, stacked blocks), with at least 8 parts.
- Never use dragRotate, resize, Zdog.Ticker or any loop. Turn it only through frame: frame(t=>{illo.rotate.y=-0.5+t*0.6;illo.rotate.x=-0.25;illo.updateRenderGraph();}); a slow turn, no faster than 0.8 per second.
- Bring the whole object in with a timeline tween on its element: tl.from(q(".z"),{scale:0.6,opacity:0,duration:0.6,ease:"back.out(1.6)"},t0+0.15). This object may turn; the frame and the layout still stay still.
- ${frame}
${hex}`;
}

/** One line's scene: the model sees the whole script for context and designs only this line */
export function scenePrompt(r: Render, i: number, design?: { title: string; description: string; source: string }, concept?: Concept) {
  const lines = r.lines ?? [];
  const l = lines[i];
  const dur = sec(l.endMs - l.startMs);
  const prev = i > 0 ? lines[i - 1].scene?.template : undefined;
  return `You are a senior motion designer making ONE scene of a vertical 1080x1920 Short with HyperFrames (HTML + CSS + GSAP). A voiceover is recorded; this scene plays while this line is spoken.

THE VIDEO: "${r.hook ?? r.topic ?? ""}". The full script, for context: ${JSON.stringify(lines.map((x) => x.say))}
THIS LINE (#${i + 1} of ${lines.length}, ${dur} s): "${l.say}"
STORYBOARD for it (use its words, numbers, items and icons as the content; design the visuals yourself): ${JSON.stringify(l.scene)}${briefFor(r, i)}
${design ? `START FROM THIS SCENE LIBRARY DESIGN: "${design.title}": ${design.description}
Keep its look, layout idea and motion style, but rebuild it for this line: portrait 1080x1920, this line's words and numbers, the colour variables below, and the rules below. Its own page markup (#root, clips, data-start), page-wide styles, timeline setup and gsap.* / document.* calls are NOT used: translate its animations into tl.* calls on q(...) elements.${design.source ? `\nIts source, for reference:\n${design.source}` : ""}
` : ""}${i === lines.length - 1 ? "This is the CLOSING scene: one clear takeaway, very big, plus a short call to action (e.g. follow for more). Everything is in place by t0+1.2 and then holds completely still to the end, so the video ends clean, not mid-motion.\n" : ""}${prev ? `The previous scene used the "${prev}" layout: use a different layout.` : "This is the opening scene: make it a bold hook."}

${concept ? `THIS SCENE'S COMPOSITION (chosen so no two scenes or videos look alike; follow it): ${concept.layout}.
THIS SCENE'S MOTION STYLE: ${concept.motion}. Let it drive how everything enters.
` : ""}${concept?.tool ? `\n${toolGuide(concept.tool, palette(r))}\n` : ""}
COLOURS: only these CSS variables: var(--bg) background, var(--surface) panels, var(--ink) text, var(--soft) soft text, var(--a1) accent, var(--a2) second accent.
FONTS: font-family "Display" for headlines, "Body" for everything else.

Reply with exactly three tagged parts and nothing else:
<css>...</css>
<html>...</html>
<js>...</js>
- html: the scene's content (no wrapper; it goes inside a full-frame 1080x1920 box). Draw every visual with HTML/CSS/inline SVG: shapes, icons, charts, arrows. No images.
- css: scope EVERY selector under #S (replaced with the scene's id), e.g. "#S .title{...}". Position elements absolutely in px.
- js: GSAP calls on the existing paused timeline \`tl\`, with times as \`t0 + seconds\` (t0 = when this line starts). Select elements with q(".title") (scoped to this scene). Only tl.set / tl.to / tl.from / tl.fromTo animating opacity, x, y, scale, scaleX, scaleY, rotation, width, height, strokeDasharray, strokeDashoffset, visibility. Count-ups: const o={v:0}; tl.to(o,{v:200,duration:1,ease:"power2.out",onUpdate:()=>{q(".n")[0].textContent=Math.round(o.v)}},t0+0.3). No Math.random, Date, fetch or timers.

RULES (this is a premium video: it must look far richer than a slide; a sparse scene is a failure):
- FILL THE FRAME. Use the whole area from y=160 to y=1440 (below 1440 is kept for captions). Three layers:
  1. BACKGROUND that moves the whole time: e.g. a huge soft gradient shape, a subtle grid or dotted field, big outlined numerals or words at 10% opacity, drifting rings or blobs. Built with CSS/SVG, slowly moving or rotating for the whole line.
  2. HERO VISUAL, big (at least 700 px wide or tall): a custom inline-SVG illustration of what THIS line says, a literal or visual metaphor for its specific words (a lock for security, a seed growing for starting small, scissors for cutting cost, a bridge for connecting two things, a tower of blocks for building up...). Invent it from this line's meaning. Do NOT fall back to a generic phone, laptop, rocket, coin stack or bar chart unless the line is literally about one; those are overused and every video already has them. Detailed: several shapes, lines, small labels and icons, not one rounded box.
  3. TYPOGRAPHY: the key phrase very big (110-190 px), revealed word by word or with a mask/slide; the key word in the accent with an underline or highlight bar that draws in.
- READABLE ON A PHONE: no text smaller than 32 px anywhere (labels, tags, chips, card titles 34-48 px; card body 36 px; key numbers 120 px or more). Fewer, bigger elements beat many tiny ones: at most 4 cards or items, each at least 300 px wide.
- NO giant faint background words or letters anywhere (no ghost text like "INTACT" behind things). Headline at most 2 lines: size it so it fits (about 96-120 px for 2-4 words). Leave at least 60 px of empty space between the headline block and the visual below it, and between any two elements; labels, notes and handwritten annotations sit in empty space, never on top of cards or text. Every element stays inside x 60-1020. Headline and subtitle never overlap each other or other elements.
- Every entrance finishes within 0.9 seconds of the scene starting. Stagger gaps between similar items (cards, rows, chips) are at most 0.08 s, so they all arrive together and none sits half-faded for long.
- Animate only elements inside this scene, selected through q(...); never use bare tag names like "span" or "div".
- At least 20 visible elements and at least 14 animations per scene. Small supporting details add richness: tags, arrows, sparkles, tick marks, labels, mini-stats, progress bars.
- SHOW what is said: numbers count up (about 1 s), lists build item by item, comparisons split the screen, A→B moves along a drawn path (strokeDashoffset), growth draws a chart.
- THE FRAME STAYS STILL: the background and the layout never move, zoom, pan, tilt or drift. After the entrances only small details may move (a glow pulsing, a progress bar filling, a cursor clicking, a small icon bobbing ±6 px); every repeat finishes before t0+${dur.toFixed(2)}.
- DEPTH from soft shadows and layering only (no 3D tilts, no parallax).
- Motion: enter with overshoot (ease "back.out(1.6)" or "power4.out"), staggered about 0.12-0.2 s; first element by t0+0.15; nothing new after t0+${Math.max(0.5, dur - 0.5).toFixed(2)}. Don't animate the scene's exit or a whole-scene camera move: that is done for you.
- Text 80 px from the sides. Never style #S itself with position, size or margin (it is placed for you); put a full-frame background element inside instead.
- To rotate or scale anything inside an <svg>, give GSAP svgOrigin:"x y" in viewBox units (e.g. a clock hand turns around the clock's centre); a CSS transform-origin is ignored there.
- Accent on the key word and the focal shapes; the second accent for supporting details. Panels: rounded corners 24-40 px, soft shadow.`;
}

/** The model's three parts, in <css>, <html> and <js> tags (raw code, so nothing needs escaping or can break JSON) */
export function parseScene(text: string): Scene {
  const part = (tag: string) => {
    const m = new RegExp(`<${tag}>([\\s\\S]*?)(?:</${tag}>|<(?:css|html|js)>|$)`, "i").exec(text);
    return (m?.[1] ?? "").replace(/^\s*```[a-z]*\s*/i, "").replace(/```\s*$/, "").trim();
  };
  const tagged = { css: part("css"), html: part("html"), js: part("js") };
  if (tagged.html && tagged.js) return tagged;
  // Some replies skip the tags and give markdown code blocks (```css / ```html / ```js) or one page with
  // <style> and <script>: take the parts from those instead of losing the scene
  const fence = (langs: string) => [...text.matchAll(new RegExp("```(?:" + langs + ")\\s*\\n([\\s\\S]*?)```", "gi"))].map((m) => m[1].trim()).join("\n");
  let css = tagged.css || fence("css|scss"), html = tagged.html || fence("html|xml|svg"), js = tagged.js || fence("js|javascript|ts|typescript");
  if (!html || !js) {
    const page = html || text;
    const style = [...page.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]).join("\n");
    const script = [...page.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]).join("\n");
    if (!css && style) css = style.trim();
    if (!js && script) js = script.trim();
    if (html || style || script) html = (html || page).replace(/<style[^>]*>[\s\S]*?<\/style>/gi, "").replace(/<script[^>]*>[\s\S]*?<\/script>/gi, "").replace(/<!doctype[^>]*>|<\/?(?:html|head|body)[^>]*>|<meta[^>]*>|<title>[\s\S]*?<\/title>/gi, "").trim();
  }
  if (!html && !js) console.warn("scene reply had no parts:", text.slice(0, 300).replace(/\s+/g, " "));
  return { css, html, js };
}

const HARD = /empty|scripts|external|non-deterministic|parse|global code/;

/** A plain scene for a line the model couldn't design, so one bad scene never sinks the whole video */
function plainScene(l: Line): Scene {
  const esc = l.say.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  return {
    css: "#S .bg{position:absolute;inset:0;background:radial-gradient(circle at 30% 25%,var(--surface),var(--bg) 70%)} #S .t{position:absolute;left:80px;right:80px;top:560px;font-family:Display,sans-serif;font-weight:800;font-size:104px;line-height:1.05;color:var(--ink)} #S .bar{position:absolute;left:80px;top:500px;width:160px;height:14px;border-radius:7px;background:var(--a1)}",
    html: `<div class="bg"></div><div class="bar"></div><div class="t">${esc}</div>`,
    js: 'tl.from(q(".bar"),{scaleX:0,transformOrigin:"0 50%",duration:0.5,ease:"power4.out"},t0+0.1);tl.from(q(".t"),{y:60,opacity:0,duration:0.6,ease:"back.out(1.6)"},t0+0.2);',
  };
}

async function writeScene(r: Render, i: number, spent: { usd: number; designs: string[] }, plain: Set<Scene>, concept: Concept): Promise<Scene> {
  const began = Date.now();
  const l = (r.lines ?? [])[i];
  // A design another line of this video already uses is skipped, so no two scenes start from the same one
  const pick = libraryFor(l.say, l.scene, new Set(spent.designs));
  if (pick) spent.designs.push(pick.item.name); // recorded before any waiting, so the lines written in parallel see it
  const design = pick ? { title: pick.item.title, description: pick.item.description, source: await librarySource(pick.item) } : undefined;
  let best: { scene: Scene; problems: string[] } | null = null;
  let feedback = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    // A second try only if it can finish inside the request's time
    if (attempt > 0 && Date.now() - began > 100_000) break;
    try {
      const res = await completeWithClaude({ system: "You design HyperFrames scenes. Reply with the three tagged parts only.", user: scenePrompt(r, i, design, concept) + feedback, maxTokens: 9000, task: "plan", purpose: "premium" });
      spent.usd += res.costUsd;
      const scene = parseScene(res.text);
      const problems = checkScene(scene, concept.tool);
      if (!problems.length) return scene;
      console.warn(`premium scene ${i + 1}: ${problems.join("; ")}`);
      // A usable but thin scene is kept as the fallback while a second, richer try is made
      if (!problems.some((p) => HARD.test(p)) && (!best || problems.length <= best.problems.length)) best = { scene, problems };
      feedback = `\n\nYOUR PREVIOUS ATTEMPT WAS NOT GOOD ENOUGH: ${problems.join("; ")}.${problems.includes("empty scene") ? " Your reply was missing its parts: answer with exactly <css>...</css>, <html>...</html> and <js>...</js>, nothing else." : ""} Write it again from scratch and fix every one of these. Make it clearly richer: more distinct shapes and labels in the hero visual, more elements, more animations, and keep to the composition, motion style and library given above.`;
    } catch (e) {
      console.warn(`premium scene ${i + 1} failed`, e);
    }
  }
  if (best) return best.scene;
  const p = plainScene((r.lines ?? [])[i]);
  plain.add(p);
  return p;
}

export function checkScene(s: Scene, tool?: Tool): string[] {
  const p: string[] = [];
  if (!s.html.trim()) p.push("empty scene");
  if ((s.html.match(/<[a-z]/gi) ?? []).length < 18) p.push("too sparse");
  const tiny = [...`${s.css} ${s.html}`.matchAll(/font-size\s*:\s*(\d+(?:\.\d+)?)px/gi)].filter((m) => +m[1] < 28).length;
  if (tiny >= 3) p.push(`text too small to read on a phone (${tiny} sizes under 28 px; use 32 px or more)`);
  if ((s.js.match(/\b(?:to|from|fromTo|set)\(/g) ?? []).length < 10) p.push("too few animations");
  if (/<script|<img\s|<video|<audio|<link/i.test(s.html)) p.push("scripts or media in the html");
  if (/url\(\s*["']?http/i.test(s.css)) p.push("external assets in css");
  if (/Math\.random|Date\.|new Date|performance\.|fetch\(|setTimeout|setInterval|requestAnimationFrame|window\.__timelines|gsap\.timeline|\.Ticker|dragRotate|\.animate\(/.test(s.js)) p.push("non-deterministic or timeline code");
  if (tool && !new RegExp(`\\b${tool === "zdog" ? "Zdog" : tool}\\.`).test(s.js)) p.push(`didn't use the ${tool} library it was given`);
  if (/\brough\.(?:svg|canvas|generator)\(/.test(s.js) && !/seed\s*:/.test(s.js)) p.push("rough shapes without a seed");
  // Global calls reach every scene and the captions (gsap.set("span",…) hides all text), so only tl and q are allowed
  if (/\bgsap\.|document\.|window\./.test(s.js)) p.push("global code outside its scene");
  try {
    new Function("tl", "t0", "q", "rough", "flubber", "Zdog", "frame", s.js);
  } catch {
    p.push("js doesn't parse");
  }
  return p;
}

/** The whole video: every line's scene, written in parallel */
export async function writeComposition(r: Render): Promise<{ html: string; usd: number; designs: string[]; cues: Cue[] }> {
  const lines = r.lines ?? [];
  if (!lines.length) throw new Error("no lines");
  // Only Gemini can design scenes (Sarvam answers with notes, not HTML, so every scene came back empty): when the
  // Gemini daily limit is used up, say so instead of spending on replies that can't be used
  const designer = await choice("premium").catch(() => "auto");
  if (designer !== "sarvam" && !(await geminiAllowed("text")))
    throw new Error(`Gemini's daily spending limit (GEMINI_DAILY_USD, now $${process.env.GEMINI_DAILY_USD || 1.1}) is used up for today, so HyperFrames scenes can't be designed until midnight India time or until the limit is raised.`);
  const spent = { usd: 0, designs: [] as string[] };
  // Lines Rupantar's scenes draw get a plain stand-in (never shown, so never designed)
  const mine = r.hfLines ? new Set(r.hfLines) : null;
  const plain = new Set<Scene>();
  const plan = concepts(lines.length);
  const scenesRaw = await Promise.all(lines.map((l, i) => (mine && !mine.has(i) ? Promise.resolve(plainScene(l)) : writeScene(r, i, spent, plain, plan[i]))));
  const scenes = scenesRaw.map(contain);
  // Nothing designed (usually the AI service is out of credit or busy): say so instead of a video of plain fallbacks
  const designed = (mine ? [...mine] : lines.map((_, i) => i)).filter((i) => !plain.has(scenesRaw[i]));
  if (!designed.length) throw new Error("The AI scene designer didn't return any usable scenes (Gemini may be busy or its daily limit used up), so no scenes were designed.");
  // Sounds on the moments things land in each scene (lines Rupantar's scenes draw aren't shown, so they get none)
  let cues: Cue[] = [];
  try {
    cues = motionCues(scenes, sceneTimes(r), new Set(lines.map((_, i) => i).filter((i) => (mine && !mine.has(i)) || plain.has(scenesRaw[i]))));
  } catch (e) {
    console.warn("motion cues failed", e);
  }
  return { html: assemble(r, scenes), usd: spent.usd, designs: spent.designs, cues };
}

/**
 * Keeps a scene inside its own box. Designs adapted from the library bring their own page markup (a root, clips with
 * their own times) and page-wide styles; any of that leaking out would hide or move every scene and the captions.
 */
export function contain(s: Scene): Scene {
  const styles = [...s.html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)].map((m) => m[1]).join("\n");
  const html = s.html
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, "")
    .replace(/<link[^>]*>/gi, "")
    .replace(/\s(?:data-(?:start|duration|track-index|composition-id|width|height))="[^"]*"/gi, "")
    .replace(/\sid="root"/gi, "")
    .replace(/class="([^"]*)"/gi, (_, c: string) => `class="${c.split(/\s+/).filter((x) => x && x !== "clip" && x !== "cam" && x !== "cap" && x !== "wipe").join(" ")}"`);
  return { ...s, html, css: scopeCss(`${s.css}\n${styles}`) };
}

/** Every rule's selectors start with #S; page-wide ones (html, body, :root, #root, *) become the scene itself */
export function scopeCss(css: string): string {
  const out: string[] = [];
  let i = 0;
  const src = css.replace(/\/\*[\s\S]*?\*\//g, "");
  while (i < src.length) {
    const open = src.indexOf("{", i);
    if (open < 0) break;
    const head = src.slice(i, open).trim();
    // Find the matching close brace (at-rules hold nested blocks)
    let depth = 1, j = open + 1;
    while (j < src.length && depth) { if (src[j] === "{") depth++; else if (src[j] === "}") depth--; j++; }
    const body = src.slice(open + 1, j - 1);
    i = j;
    if (!head) continue;
    if (/^@(?:-webkit-)?keyframes/i.test(head)) { out.push(`${head}{${body}}`); continue; }
    if (/^@media|^@supports/i.test(head)) { out.push(`${head}{${scopeCss(body)}}`); continue; }
    if (head.startsWith("@")) continue; // @import, @font-face and the like aren't a scene's to add
    const sels = head.split(",").map((x) => x.trim()).filter(Boolean).map((sel) => {
      const bare = sel.replace(/^(?:html|body|:root|#root|\[data-composition-id[^\]]*\]|\*)(?=$|[\s>+~.:#\[])\s*>?\s*/i, "");
      if (/^#S\b/.test(bare)) return bare;
      return bare ? `#S ${bare}` : "#S";
    });
    out.push(`${[...new Set(sels)].join(",")}{${body}}`);
  }
  return out.join("\n");
}

/**
 * What keeps every frame steady:
 * - the scene area fades out above the caption band (y 1400-1480), so no scene is ever drawn under the captions;
 * - captions sit in one fixed band, centred, at most two lines;
 * - CSS transitions are off (they animate on the clock, so frames caught them mid-way).
 */
function steadyCss(ind: string) {
  return [
    `.cam{position:absolute!important;left:0!important;top:0!important;width:1080px!important;height:1920px!important;margin:0!important;clip-path:inset(0 0 440px 0)}`,
    `#root *{transition:none!important}`,
    `.band{position:absolute;left:0;top:1380px;width:1080px;height:110px;background:linear-gradient(rgba(0,0,0,0),var(--bg));z-index:40;pointer-events:none}`,
    `section.clip{z-index:1!important}.cap{z-index:1000!important;pointer-events:none}.cap span{position:absolute;left:70px;right:70px;top:1650px;transform:translateY(-50%);text-align:center;font-family:"Display"${ind},sans-serif;font-weight:800;font-size:76px;line-height:1.12;color:var(--ink)}.cap b{color:var(--a1)}`,
  ];
}

/**
 * The timeline the renderer seeks. CSS keyframe animations (common in library designs) run on the clock, not the
 * timeline, so each frame caught them at a random moment and they jumped about; every seek now sets them to the
 * frame's own time, counted from the start of their scene.
 */
const STEADY_JS = `function __hfCss(t){if(!document.getAnimations)return;document.getAnimations().forEach(function(a){try{var el=a.effect&&a.effect.target;var sec=el&&el.closest?el.closest("section.clip"):null;var s0=sec?parseFloat(sec.getAttribute("data-start"))||0:0;a.pause();a.currentTime=Math.max(0,(t-s0)*1000);}catch(e){}});}
window.__timelines["main"] = {seek:function(t,s){if(!window.__fitDone){window.__fitDone=1;try{__fitHeads()}catch(e){}}tl.seek(t,s);__hfCss(t);if(typeof __drawFrames==="function")__drawFrames(t);return this},time:function(){return tl.time()},duration:function(){return tl.duration()}};`;

/**
 * Captions can't be touched by anything a scene brings (a stray <style>, a CSS animation, a transform): they sat
 * squashed into a thin line while a scene's animation played on them. Bigger too, with a soft halo to read on any scene.
 */
const MASK = "-webkit-mask-image:linear-gradient(#000 0,#000 1400px,transparent 1480px);mask-image:linear-gradient(#000 0,#000 1400px,transparent 1480px)}";
const CAP_LOCK = `.cap{animation:none!important;transform:none!important;scale:none!important;zoom:1!important;filter:none!important}.cap span{zoom:1!important;filter:none!important;animation:none!important;transform:translateY(-50%)!important;scale:none!important;rotate:none!important;translate:none!important;font-size:92px!important;line-height:1.08!important;letter-spacing:-0.01em;text-shadow:0 0 18px var(--bg),0 0 6px var(--bg),0 2px 0 var(--bg)}.cap b{animation:none!important;transform:none!important}`;

/** Library code that reaches for chance gets the same numbers on every load, so every render of a frame matches */
const SEEDED = `(function(){var s=20261130;Math.random=function(){s=s+0x6D2B79F5|0;var t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}})();`;
/** The animation libraries every scene may use (MIT, kept on this site in public/libs) */
const LIBS = ["rough-4.6.6", "flubber-0.4.2", "zdog-1.1.3"].map((f) => `<script src="/libs/${f}.js"></script>`).join("\n");
/**
 * Headlines that wrap past two lines run into the diagram under them: on the first frame (fonts loaded), each scene's
 * headline is made smaller until it fits in two lines, and nothing is left wider than the frame.
 */
const FIT_HEADS = `function __fitHeads(){document.querySelectorAll("section .cam").forEach(function(cam){cam.querySelectorAll("h1,h2,.title,.headline,.hero-title,.big").forEach(function(h){var fs=parseFloat(getComputedStyle(h).fontSize)||0;if(!fs||h.closest(".cap"))return;for(var n=0;n<14;n++){var lh=parseFloat(getComputedStyle(h).lineHeight)||fs*1.1;var tooTall=h.offsetHeight>lh*2.3,tooWide=h.scrollWidth>Math.min(1000,h.offsetWidth+4)&&h.offsetWidth>0;if(!tooTall&&!tooWide)break;fs*=0.92;h.style.setProperty("font-size",fs+"px","important");}})})}`;

/** Redraws of library output (flubber morphs, Zdog turns), run after every seek with the scene's own time */
const FRAMES = `const __frames=[];function __drawFrames(t){for(var i=0;i<__frames.length;i++){var f=__frames[i];if(t<f.a-0.25||t>f.b+0.25)continue;try{f.fn(Math.min(Math.max(t-f.a,0),f.b-f.a))}catch(e){}}}`;

/** Brings a composition written before these fixes up to date, so kept videos get them without being designed again */
export function steady(html: string): string {
  // The scene area was faded out with a CSS mask, which made the phone draw the captions in a separate layer that
  // came out squashed into a thin line: a plain clip and a soft band above the captions instead
  if (!html.includes("__fitHeads")) html = html.replace('window.__timelines["main"] = {seek:function(t,s){', `${FIT_HEADS}\nwindow.__timelines["main"] = {seek:function(t,s){if(!window.__fitDone){window.__fitDone=1;try{__fitHeads()}catch(e){}}`);
  if (!html.includes("force3D: false")) html = html.replace("const tl = gsap.timeline({ paused: true });", "gsap.config({ force3D: false });\nconst tl = gsap.timeline({ paused: true });");
  if (html.includes(MASK)) html = html.split(MASK).join("clip-path:inset(0 0 440px 0)}").replace(/(<div class="wipe clip" id="w1")/, '<div class="band"></div>\n$1').replace("</style></head>", `\n.band{position:absolute;left:0;top:1380px;width:1080px;height:110px;background:linear-gradient(rgba(0,0,0,0),var(--bg));z-index:40;pointer-events:none}</style></head>`);
  html = html.split("l=l.filter(function(e){return e&&e.nodeType===1&&root.contains(e)})").join("l=l.filter(function(e){return e!=null&&(!e.nodeType||(e.nodeType===1&&root.contains(e)))})");
  if (!html.includes(".cap span{animation:none")) html = html.replace("</style></head>", `\n${CAP_LOCK}</style></head>`);
  if (!html.includes("function inside(")) {
    html = html.replace(/\}\)\((\d+(?:\.\d+)?),safe\);/g, (_, f: string, o: number) => `})(${f},inside(safe,document.getElementById("s${(html.slice(0, o).match(/\/\/ scene (\d+)/g) ?? []).length ? (html.slice(0, o).match(/\/\/ scene (\d+)/g) ?? []).length - 1 : 0}")));`);
    html = html.replace("const safe={set:", 'function inside(w,root){function pick(a){if(!root||a==null)return null;var l=typeof a==="string"?Array.prototype.slice.call(root.querySelectorAll(a)):(a.nodeType?[a]:(a.length!=null?Array.prototype.slice.call(a):[a]));l=l.filter(function(e){return e!=null&&(!e.nodeType||(e.nodeType===1&&root.contains(e)))});return l.length?l:null}return{set:function(a,v,p){a=pick(a);if(a)w.set(a,v,p);return this},to:function(a,v,p){a=pick(a);if(a)w.to(a,v,p);return this},from:function(a,v,p){a=pick(a);if(a)w.from(a,v,p);return this},fromTo:function(a,f,v,p){a=pick(a);if(a)w.fromTo(a,f,v,p);return this}}}\nconst safe={set:');
  }
  // The camera drift (a slow zoom on every scene) is gone: the frame stays still
  // Captions centred without flex (flex dropped the space next to a highlighted word: "Line1 has")
  html = html.replace(/(\.cap span\{position:absolute;left:70px;right:70px;)top:1500px;height:300px;display:flex;align-items:center;justify-content:center;([^}]*?)overflow:hidden\}/, "$1top:1650px;transform:translateY(-50%);$2}").replace(/(\.cap span\{[^}]*?);overflow:hidden\}/, "$1}");
  html = html.replace(/tl\.fromTo\(root\.querySelector\("\.cam"\),\{scale:1\},\{scale:1\.035,duration:[\d.]+,ease:"none"\},t0\);\n?/g, "");
  if (html.includes("__hfCss")) return html.includes("z-index:1000!important") ? html : html.replace(".cap{z-index:40;pointer-events:none}", "section.clip{z-index:1!important}.cap{z-index:1000!important;pointer-events:none}");
  const ind = /\.cap span\{[^}]*font-family:"Display"(,"Indic")?/.exec(html)?.[1] ?? "";
  return html
    .replace(/\.cam\{position:absolute!important;[^}]*\}/, "")
    .replace(/\.cap\{z-index:40;pointer-events:none\}\.cap span\{[^}]*\}\.cap b\{color:var\(--a1\)\}/, steadyCss(ind).join("\n"))
    .replace(/tl\.from\("#c(\d+) span",\{y:28,opacity:0,scale:0\.92,duration:0\.18,ease:"back\.out\(2\)"\},([\d.]+)\);/g, (_, k: string, from: string) => {
      const to = new RegExp(`id="c${k}" data-start="([\\d.]+)" data-duration="([\\d.]+)"`).exec(html);
      const end = to ? +(parseFloat(to[1]) + parseFloat(to[2])).toFixed(2) : parseFloat(from) + 1;
      return `tl.fromTo("#c${k} span",{autoAlpha:0},{autoAlpha:1,duration:0.12,ease:"none",immediateRender:true},${from});tl.set("#c${k} span",{autoAlpha:0},${end});`;
    })
    .replace('window.__timelines["main"] = tl;', STEADY_JS);
}

/** Puts the scenes into one HyperFrames composition: sections on the timeline, camera drift, transitions, voice */
/** When each line's scene is on screen: from its line's start to the next line's start, so there are no gaps */
export function sceneTimes(r: Render) {
  const lines = r.lines ?? [];
  const total = sec(r.durationMs);
  return lines.map((l, i) => ({ from: i === 0 ? 0 : sec(l.startMs), to: i === lines.length - 1 ? total : sec(lines[i + 1].startMs) }));
}

export function assemble(r: Render, scenes: Scene[]) {
  const lines = r.lines ?? [];
  const pal = palette(r);
  const total = sec(r.durationMs);
  const fonts = r.style?.fonts ?? {};
  const indic = (fonts.indic as Record<string, unknown> | undefined) ?? {};
  const face = (name: string, file: string) => (file ? `@font-face{font-family:"${name}";src:url("assets/fonts/${file}");font-weight:100 900;font-display:block}` : "");
  // Each section runs from its line's start to the next line's start, so there are no gaps
  const ind = fontFile(indic.display) ? `,"Indic"` : "";
  const at = sceneTimes(r);
  const css = [
    face("Display", fontFile(fonts.display) || "InterTight.ttf"),
    face("Body", fontFile(fonts.body) || "InterTight.ttf"),
    face("Indic", fontFile(indic.display)),
    `:root{--bg:${pal.bg};--surface:${pal.surface};--ink:${pal.ink};--soft:${pal.soft};--a1:${pal.a1};--a2:${pal.a2}}`,
    `*{box-sizing:border-box;margin:0;padding:0}html,body{width:1080px;height:1920px;overflow:hidden;background:var(--bg)}`,
    `#root{position:relative;width:1080px;height:1920px;overflow:hidden;background:var(--bg);color:var(--ink);font-family:"Body"${ind},sans-serif}`,
    `.clip{position:absolute!important;left:0!important;top:0!important;width:1080px!important;height:1920px!important;margin:0!important;overflow:hidden}`,
    `.wipe{position:absolute;left:0;top:0;width:1080px;height:1920px;background:var(--a1);z-index:50}`,
    ...steadyCss(ind),
    CAP_LOCK,
    `h1,h2,h3,.display{font-family:"Display"${ind},sans-serif}`,
    // A rule for the scene itself ("#S {") styles its inner box, so it can't move the scene off the frame
    ...scenes.map((s, i) => s.css.replace(/#S(\s*[{,:])/g, `#s${i} > .cam$1`).replace(/#S\b/g, `#s${i}`)),
  ].join("\n");
  const sections = scenes
    .map((s, i) => `<section class="clip" id="s${i}" data-start="${at[i].from}" data-duration="${+(at[i].to - at[i].from).toFixed(2)}" data-track-index="0"><div class="cam">${s.html}</div></section>`)
    .join("\n");
  // Captions of the voice, a few words at a time, in the band kept free below the scenes
  const caps: { from: number; to: number; html: string }[] = [];
  lines.forEach((l, i) => {
    const words = l.say.split(/\s+/).filter(Boolean);
    if (!words.length) return;
    const chunks: string[][] = [];
    const per = r.brief?.wordsPerCaption ?? 3;
    for (let k = 0; k < words.length; k += per) chunks.push(words.slice(k, k + per));
    const start = sec(l.startMs), end = i === lines.length - 1 ? total : Math.min(sec(l.endMs) + 0.15, at[i].to);
    let t = start;
    chunks.forEach((c) => {
      const d = ((end - start) * c.length) / words.length;
      const key = c.reduce((a, w) => (w.replace(/\W/g, "").length > a.replace(/\W/g, "").length ? w : a), "");
      const esc = (w: string) => w.replace(/&/g, "&amp;").replace(/</g, "&lt;");
      caps.push({ from: +t.toFixed(2), to: +(t + d).toFixed(2), html: c.map((w) => (w === key && r.brief?.highlightKeyWords !== false ? `<b>${esc(w)}</b>` : esc(w))).join(" ") });
      t += d;
    });
  });
  const capHtml = caps.map((c, k) => `<div class="cap clip" id="c${k}" data-start="${c.from}" data-duration="${+(c.to - c.from).toFixed(2)}" data-track-index="3"><span>${c.html}</span></div>`).join("\n");
  // Captions only fade in: they never move, so they sit in the same place in every frame
  // and each one hides itself when its time is up, so two can never show at once
  const capJs = caps.map((c, k) => `tl.fromTo("#c${k} span",{autoAlpha:0},{autoAlpha:1,duration:0.12,ease:"none",immediateRender:true},${c.from});tl.set("#c${k} span",{autoAlpha:0},${c.to});`).join("\n");
  const wipeAt = (i: number) => Math.max(0, at[i].from - 0.2).toFixed(2);
  const wipes = lines.slice(1).map((_, k) => `<div class="wipe clip" id="w${k + 1}" data-start="${wipeAt(k + 1)}" data-duration="0.4" data-track-index="2"></div>`).join("\n");
  const js = scenes
    .map((s, i) => {
      const { from, to } = at[i];
      return `// scene ${i + 1}
(function(t0,tl){const root=document.getElementById("s${i}");const q=(sel)=>root.querySelectorAll(sel);
const report=(e)=>window.__hfErrors.push("scene ${i + 1}: "+(e&&e.message));
const frame=(fn)=>{if(typeof fn==="function")__frames.push({a:${from},b:${to},fn:fn})};
// The scene's own code sees only its timeline, its elements and the libraries: no page, window or global gsap to reach outside with
(function(tl,q,t0,report,rough,flubber,Zdog,frame,gsap,document,window,globalThis,self,parent,top,frames){try{${s.js}}catch(e){report(e)}})(tl,q,t0,report,window.rough,window.flubber,window.Zdog,frame);
})(${from},inside(safe,document.getElementById("s${i}")));`;
    })
    .join("\n");
  const wipeJs = lines.slice(1).map((_, k) => `tl.fromTo("#w${k + 1}",{x:-1080},{x:1080,duration:0.4,ease:"power3.inOut"},${wipeAt(k + 1)});`).join("\n");
  return `<!doctype html>
<html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=1080, height=1920">
<script>${SEEDED}</script>
<script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js"></script>
${LIBS}
<style>${css}</style></head>
<body>
<div id="root" data-composition-id="main" data-start="0" data-duration="${total}" data-width="1080" data-height="1920">
<audio id="voice" src="assets/voice.wav" data-start="0" data-duration="${total}" data-track-index="1"></audio>
${sections}
${capHtml}
<div class="band"></div>
${wipes}
</div>
<script>
window.__hfErrors=[];window.addEventListener("error",function(e){window.__hfErrors.push(String(e.message))});
// 2D transforms only: GSAP's 3D ones make the phone's WebView draw elements in separate layers, which came out squashed
gsap.config({ force3D: false });
const tl = gsap.timeline({ paused: true });
${FRAMES}
${FIT_HEADS}
function guard(v){if(v&&typeof v==="object")["onUpdate","onStart","onComplete"].forEach(function(k){var f=v[k];if(typeof f==="function")v[k]=function(){try{return f.apply(this,arguments)}catch(e){}}});return v}
function inside(w,root){function pick(a){if(!root||a==null)return null;var l=typeof a==="string"?Array.prototype.slice.call(root.querySelectorAll(a)):(a.nodeType?[a]:(a.length!=null?Array.prototype.slice.call(a):[a]));l=l.filter(function(e){return e!=null&&(!e.nodeType||(e.nodeType===1&&root.contains(e)))});return l.length?l:null}return{set:function(a,v,p){a=pick(a);if(a)w.set(a,v,p);return this},to:function(a,v,p){a=pick(a);if(a)w.to(a,v,p);return this},from:function(a,v,p){a=pick(a);if(a)w.from(a,v,p);return this},fromTo:function(a,f,v,p){a=pick(a);if(a)w.fromTo(a,f,v,p);return this}}}
const safe={set:function(a,v,p){if(a)tl.set(a,guard(v),p);return safe},to:function(a,v,p){if(a)tl.to(a,guard(v),p);return safe},from:function(a,v,p){if(a)tl.from(a,guard(v),p);return safe},fromTo:function(a,f,v,p){if(a)tl.fromTo(a,f,guard(v),p);return safe}};
${js}
${capJs}
${wipeJs}
window.__timelines = window.__timelines || {};
${STEADY_JS}
tl.seek(0);__drawFrames(0);
</script>
</body></html>`;
}

/** The fonts a composition uses, so they travel with the project instead of loading mid-render */
export function fontFiles(r: Render) {
  const fonts = r.style?.fonts ?? {};
  const indic = (fonts.indic as Record<string, unknown> | undefined) ?? {};
  return [...new Set([fontFile(fonts.display) || "InterTight.ttf", fontFile(fonts.body) || "InterTight.ttf", fontFile(indic.display)].filter(Boolean))];
}

/** A HyperFrames project folder: index.html, the voice and the fonts */
export async function buildProject(r: Render, html: string, voiceWav: Buffer, fontDir = path.join(/* turbopackIgnore: true */ process.cwd(), "public/fonts/full")) {
  const dir = await mkdtemp(path.join(tmpdir(), "hf-"));
  await mkdir(path.join(dir, "assets/fonts"), { recursive: true });
  await writeFile(path.join(dir, "index.html"), html);
  await writeFile(path.join(dir, "assets/voice.wav"), voiceWav);
  for (const f of fontFiles(r)) await copyFile(path.join(fontDir, f), path.join(dir, "assets/fonts", f)).catch(() => {});
  await writeFile(path.join(dir, "hyperframes.json"), JSON.stringify({ paths: { blocks: "compositions", components: "compositions/components", assets: "assets" } }, null, 2));
  return dir;
}
