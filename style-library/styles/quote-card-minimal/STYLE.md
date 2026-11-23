# Minimal Quote Card (मिनिमल कोट कार्ड): Style Prompt

> The speaker's best sentence, set like a page from a well-made book.

**Category:** Captions & Talking Head  ·  **Good for:** Wisdom clips, Founder talks, Spiritual and philosophy content  ·  **Default frame:** 1080×1920 (9:16)

## 1. Essence, and what it is not

Typography is the whole film. A short clip of the speaker plays, then freezes and fades to paper while their sentence sets itself in beautiful type. Silence and space carry the weight.

*What it is not:* Not a motivational poster with stock photos. Not animated kinetic type: the words appear, they don't dance.

## 2. Frame & safe zones

- Default 1080×1920 at 30 fps. Also render 1080×1350 (4:5) and 1080×1080 (1:1) by recomposing, not by cropping blindly.
- Keep captions and key graphics out of the top 12 % and bottom 18 % (platform UI), and the right 12 % (action buttons).
- The speaker's face, when present, sits in the upper-middle third.

## 3. Materials & rendering

- Off-white paper with subtle fibre texture, or deep ink-blue for night mode.
- A speaker clip of at most 4 s, in a small rounded-rectangle window or full-bleed before the type.
- A hairline rule and the speaker's name in small caps.

## 4. Colour

| Role | Hex |
|---|---|
| paper | `#F4F0E8` |
| ink | `#1B1B1B` |
| accent | `#A0522D` |

Two colours and one earthy accent for a single underlined word. Brand kits may replace accent colours but must keep the style's colour logic.

## 5. Type & captions

- Quote in a serif display face (Playfair / Noto Serif <script>), 5–6 % height, ragged right, 3–5 lines max.
- Attribution: small caps, 40 % opacity.
- `<script>` = the clip's language script (Devanagari, Telugu, Tamil, Kannada, Malayalam, Bengali, Gujarati, Gurmukhi, Odia). Always render with proper shaping (HarfBuzz) so conjuncts and matras are correct.

## 6. Motion

- Words fade in at about 4 words per second, in reading order.
- One word gets a hand-drawn underline that draws itself.

## 7. Edit grammar

- One idea per clip, 12–25 s total.
- Hold the finished quote for 2 s at the end.

## 8. Sound

- Speaker voice for the first part, then a soft single-instrument bed (tanpura or piano).
- Final mix at −14 LUFS integrated, true peak ≤ −1 dBTP. Music must be original or properly licensed.

## 9. Signature moves

Use 1–3 per clip, never all of them in a short clip.

- **Freeze to paper**: the video frame desaturates and dissolves into the paper texture.
- **Underline**: the key word is underlined by a slightly imperfect pen stroke.
- **Page turn**: the transition to the next quote in a carousel.

## 10. Repurposing notes

- Input: a segment chosen from a long video or podcast (transcript with word timings, speaker diarisation, face tracks).
- Hook in the first 1.5 s: open on the strongest line, not on context.
- Target length 20–60 s. One idea per clip.
- Captions come from the word-timed transcript in the source language. Translations are a separate caption track, never machine-mixed into one line.

## 11. Avoid

- More than 40 words
- Gradients
- Drop shadows on type

## 12. Checklist before export

- [ ] The hook appears in the first 1.5 s
- [ ] Captions are readable on a phone at arm's length and inside the safe zones
- [ ] Indic text is shaped correctly (no broken conjuncts)
- [ ] The palette follows §4
- [ ] At most 3 signature moves
- [ ] No third-party logos, characters or copyrighted music
- [ ] The loudness target is met
