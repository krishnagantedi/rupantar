# Rangoli Motion (रंगोली मोशन): Style Prompt

> Coloured powder patterns pour into perfect symmetry on a courtyard floor.

**Category:** Indian Folk & Craft  ·  **Good for:** Festive greetings, Diwali and Pongal campaigns, Mandala-like openers  ·  **Default frame:** 1080×1920 (9:16)

## 1. Essence, and what it is not

Top-down courtyard floor art made from coloured powder and flowers. Patterns build outward from a centre dot in radial symmetry. It's satisfying, festive and very shareable.

*What it is not:* Not a kaleidoscope filter. Not digital vector mandalas: the powder has grain, edges are soft, and you can see the hand.

## 2. Frame & safe zones

- Default 1080×1920 at 30 fps. Also render 1080×1350 (4:5) and 1080×1080 (1:1) by recomposing, not by cropping blindly.
- Keep captions and key graphics out of the top 12 % and bottom 18 % (platform UI), and the right 12 % (action buttons).
- The speaker's face, when present, sits in the upper-middle third.

## 3. Materials & rendering

- Top-down floor of stone, red oxide or swept earth.
- Powder lines with granular edges and slight scatter, or flower petals and diyas as accents.
- Dot-grid (kolam/muggu) skeletons drawn first in white.

## 4. Colour

| Role | Hex |
|---|---|
| floor | `#5A3825` |
| white | `#FAF7F0` |
| marigold | `#FF9F1C` |
| kumkum | `#C1121F` |
| turquoise | `#00A6A6` |
| green | `#3A9D23` |
| violet | `#7B2CBF` |

Festive and saturated. Each ring of the pattern gets one colour. Brand kits may replace accent colours but must keep the style's colour logic.

## 5. Type & captions

- The greeting appears in the centre once the pattern completes, in Noto Serif <script> Bold, gold or white.
- `<script>` = the clip's language script (Devanagari, Telugu, Tamil, Kannada, Malayalam, Bengali, Gujarati, Gurmukhi, Odia). Always render with proper shaping (HarfBuzz) so conjuncts and matras are correct.

## 6. Motion

- Powder pours along paths as if from fingers, with a 0.1 s trailing scatter.
- Symmetric segments build simultaneously (4-, 8- or 16-fold).
- Diya flames flicker at the end.

## 7. Edit grammar

- Single overhead shot, 10–20 s, with a final slow zoom out.

## 8. Sound

- Shehnai or nadaswaram, temple bells (original).
- Final mix at −14 LUFS integrated, true peak ≤ −1 dBTP. Music must be original or properly licensed.

## 9. Signature moves

Use 1–3 per clip, never all of them in a short clip.

- **Dot-grid skeleton** first, then fill.
- **Petal shower** at completion.
- **Brand mark in the centre** for festival campaigns.

## 10. Repurposing notes

- Input: a segment chosen from a long video or podcast (transcript with word timings, speaker diarisation, face tracks).
- Hook in the first 1.5 s: open on the strongest line, not on context.
- Target length 20–60 s. One idea per clip.
- Captions come from the word-timed transcript in the source language. Translations are a separate caption track, never machine-mixed into one line.

## 11. Avoid

- Perfect vector edges
- Black backgrounds
- Off-centre compositions

## 12. Checklist before export

- [ ] The hook appears in the first 1.5 s
- [ ] Captions are readable on a phone at arm's length and inside the safe zones
- [ ] Indic text is shaped correctly (no broken conjuncts)
- [ ] The palette follows §4
- [ ] At most 3 signature moves
- [ ] No third-party logos, characters or copyrighted music
- [ ] The loudness target is met
