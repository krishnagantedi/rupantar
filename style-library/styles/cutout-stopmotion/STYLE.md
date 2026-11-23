# Paper Cut-out Stop-motion (कागज़ कट-आउट स्टॉप-मोशन): Style Prompt

> Everything is cut from coloured card and moved by hand, a few frames at a time.

**Category:** Modern Social  ·  **Good for:** Explainers for kids and parents, Brand stories, How-to content  ·  **Default frame:** 1080×1920 (9:16)

## 1. Essence, and what it is not

Handmade paper cut-out animation: shapes cut from coloured card with visible edges and shadows, moved in stop-motion steps. It feels crafted and honest, and makes abstract ideas feel tangible.

*What it is not:* Not smooth vector animation. Not photoreal: everything is paper, even the speaker's avatar if used.

## 2. Frame & safe zones

- Default 1080×1920 at 30 fps. Also render 1080×1350 (4:5) and 1080×1080 (1:1) by recomposing, not by cropping blindly.
- Keep captions and key graphics out of the top 12 % and bottom 18 % (platform UI), and the right 12 % (action buttons).
- The speaker's face, when present, sits in the upper-middle third.

## 3. Materials & rendering

- Card stock with fibre texture, cut edges with a slight white core, real-feeling drop shadows (layers 3–8 mm apart).
- The speaker can appear as a paper puppet (head photo cut-out on a paper body) or in a paper-frame window.
- Split-pin joints on puppets.

## 4. Colour

| Role | Hex |
|---|---|
| bg | `#F1E3C8` |
| tomato | `#E4572E` |
| mustard | `#F3A712` |
| teal | `#29335C` |
| mint | `#A8C686` |

Craft-paper colours, matte, slightly muted. Brand kits may replace accent colours but must keep the style's colour logic.

## 5. Type & captions

- Captions as cut-out paper letters or on a paper strip with a hand-cut edge.
- `<script>` = the clip's language script (Devanagari, Telugu, Tamil, Kannada, Malayalam, Bengali, Gujarati, Gurmukhi, Odia). Always render with proper shaping (HarfBuzz) so conjuncts and matras are correct.

## 6. Motion

- 12 fps stepped motion, shapes jitter 1 px between frames (boil).
- Puppets move at split-pin joints only.

## 7. Edit grammar

- Each idea is a little paper scene. Hands may enter frame to place pieces.

## 8. Sound

- Paper rustle, scissors snip, ukulele or glockenspiel (original).
- Final mix at −14 LUFS integrated, true peak ≤ −1 dBTP. Music must be original or properly licensed.

## 9. Signature moves

Use 1–3 per clip, never all of them in a short clip.

- **Hand-placed**: a paper hand slides in a piece.
- **Pop-up**: a shape folds up from flat.
- **Scissor cut transition**: a dashed line is cut and the scene falls away.

## 10. Repurposing notes

- Input: a segment chosen from a long video or podcast (transcript with word timings, speaker diarisation, face tracks).
- Hook in the first 1.5 s: open on the strongest line, not on context.
- Target length 20–60 s. One idea per clip.
- Captions come from the word-timed transcript in the source language. Translations are a separate caption track, never machine-mixed into one line.

## 11. Avoid

- Smooth tweening
- Gradients
- Glossy textures

## 12. Checklist before export

- [ ] The hook appears in the first 1.5 s
- [ ] Captions are readable on a phone at arm's length and inside the safe zones
- [ ] Indic text is shaped correctly (no broken conjuncts)
- [ ] The palette follows §4
- [ ] At most 3 signature moves
- [ ] No third-party logos, characters or copyrighted music
- [ ] The loudness target is met
