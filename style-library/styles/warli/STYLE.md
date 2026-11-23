# Warli Stick Figures (वारली चित्रकला): Style Prompt

> Triangle-bodied figures in white rice paste dance across a red-earth wall.

**Category:** Indian Folk & Craft  ·  **Good for:** Rural and farming stories, Community and teamwork, Explainers of simple processes  ·  **Default frame:** 1080×1920 (9:16)

## 1. Essence, and what it is not

The tribal wall-painting language of Maharashtra: white figures made of two triangles, circles and lines on a red-ochre or mud ground. It's perfect for showing many people doing things together, like a crowd, a process or a festival.

*What it is not:* Not generic stick figures: bodies are two triangles joined at the tip. Not colourful: white on earth only.

## 2. Frame & safe zones

- Default 1080×1920 at 30 fps. Also render 1080×1350 (4:5) and 1080×1080 (1:1) by recomposing, not by cropping blindly.
- Keep captions and key graphics out of the top 12 % and bottom 18 % (platform UI), and the right 12 % (action buttons).
- The speaker's face, when present, sits in the upper-middle third.

## 3. Materials & rendering

- Mud wall ground with plaster texture, in red-ochre or dark brown.
- White paint strokes with slight dry-brush edges and uneven thickness.
- Spiral circle dances (tarpa), huts, trees, sun and moon as recurring elements.

## 4. Colour

| Role | Hex |
|---|---|
| earth | `#8B3A1E` |
| dark mud | `#4A2C1D` |
| white | `#F5F1E6` |

Strictly two tones. Use an accent only for data highlights, as a thin yellow line at most. Brand kits may replace accent colours but must keep the style's colour logic.

## 5. Type & captions

- Captions in white, slightly rough-edged, on the earth ground. No boxes.
- `<script>` = the clip's language script (Devanagari, Telugu, Tamil, Kannada, Malayalam, Bengali, Gujarati, Gurmukhi, Odia). Always render with proper shaping (HarfBuzz) so conjuncts and matras are correct.

## 6. Motion

- Figures loop in simple 4–6 frame cycles (walking, dancing, farming).
- The spiral dance rotates slowly as the clip's signature transition.
- Paint strokes appear as if painted by a finger or twig.

## 7. Edit grammar

- Wide tableaux, slow pans across the wall.
- Counting and quantities shown by repeating figures (10 figures = 10 %).

## 8. Sound

- Tarpa-like wind instrument and drum, original.
- Final mix at −14 LUFS integrated, true peak ≤ −1 dBTP. Music must be original or properly licensed.

## 9. Signature moves

Use 1–3 per clip, never all of them in a short clip.

- **Crowd count**: figures appear one by one to show a number.
- **Spiral dance transition**: the circle of dancers spins and opens onto the next scene.
- **Seasons**: the sun or moon arcs across the top to show time passing.

## 10. Repurposing notes

- Input: a segment chosen from a long video or podcast (transcript with word timings, speaker diarisation, face tracks).
- Hook in the first 1.5 s: open on the strongest line, not on context.
- Target length 20–60 s. One idea per clip.
- Captions come from the word-timed transcript in the source language. Translations are a separate caption track, never machine-mixed into one line.

## 11. Avoid

- Colour
- Facial features
- Smooth vector lines

## 12. Checklist before export

- [ ] The hook appears in the first 1.5 s
- [ ] Captions are readable on a phone at arm's length and inside the safe zones
- [ ] Indic text is shaped correctly (no broken conjuncts)
- [ ] The palette follows §4
- [ ] At most 3 signature moves
- [ ] No third-party logos, characters or copyrighted music
- [ ] The loudness target is met
