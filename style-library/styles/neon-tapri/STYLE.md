# Neon Chai Tapri Night (नियॉन चाय टपरी): Style Prompt

> Late-night street-stall glow: neon signs, rain reflections and a cutting chai.

**Category:** Modern Social  ·  **Good for:** Late-night talk clips, Music and poetry (shayari), Youth and city culture  ·  **Default frame:** 1080×1920 (9:16)

## 1. Essence, and what it is not

An Indian city street at night: a chai stall's tube lights and neon signs, wet road reflections, steam rising from glasses. Captions glow like neon. Warm, intimate, a little cinematic.

*What it is not:* Not cyberpunk sci-fi. Not a club. It's a roadside stall at 1 am.

## 2. Frame & safe zones

- Default 1080×1920 at 30 fps. Also render 1080×1350 (4:5) and 1080×1080 (1:1) by recomposing, not by cropping blindly.
- Keep captions and key graphics out of the top 12 % and bottom 18 % (platform UI), and the right 12 % (action buttons).
- The speaker's face, when present, sits in the upper-middle third.

## 3. Materials & rendering

- The speaker is graded teal-and-sodium with neon rim lights added.
- A neon sign carries the key word or the show name, with a tube flicker.
- Rain, steam and bokeh layers.

## 4. Colour

| Role | Hex |
|---|---|
| night | `#0A0F1F` |
| neon pink | `#FF2E88` |
| neon cyan | `#00E5FF` |
| sodium | `#FF9E3D` |
| steam | `#D8E1E9` |

Dark base. Two neon colours max, plus warm sodium street light. Brand kits may replace accent colours but must keep the style's colour logic.

## 5. Type & captions

- Captions as neon tubes (outlined glowing text), Devanagari works beautifully as neon.
- Shayari lines set in two-line couplet form.
- `<script>` = the clip's language script (Devanagari, Telugu, Tamil, Kannada, Malayalam, Bengali, Gujarati, Gurmukhi, Odia). Always render with proper shaping (HarfBuzz) so conjuncts and matras are correct.

## 6. Motion

- Neon flickers on: two short flickers, then steady.
- Slow handheld drift. Steam rises continuously.

## 7. Edit grammar

- Slow pace, lingering holds, 1–2 s pauses kept for poetry.

## 8. Sound

- Rain, distant traffic, kettle steam, soft lo-fi or ghazal guitar (original).
- Final mix at −14 LUFS integrated, true peak ≤ −1 dBTP. Music must be original or properly licensed.

## 9. Signature moves

Use 1–3 per clip, never all of them in a short clip.

- **Neon sign** turns on with the key phrase.
- **Reflection**: the caption reflects in a wet road puddle.
- **Chai steam wipe**: steam fills the frame as the transition.

## 10. Repurposing notes

- Input: a segment chosen from a long video or podcast (transcript with word timings, speaker diarisation, face tracks).
- Hook in the first 1.5 s: open on the strongest line, not on context.
- Target length 20–60 s. One idea per clip.
- Captions come from the word-timed transcript in the source language. Translations are a separate caption track, never machine-mixed into one line.

## 11. Avoid

- More than two neon colours
- Bright daylight footage without a night grade
- Fast cuts

## 12. Checklist before export

- [ ] The hook appears in the first 1.5 s
- [ ] Captions are readable on a phone at arm's length and inside the safe zones
- [ ] Indic text is shaped correctly (no broken conjuncts)
- [ ] The palette follows §4
- [ ] At most 3 signature moves
- [ ] No third-party logos, characters or copyrighted music
- [ ] The loudness target is met
