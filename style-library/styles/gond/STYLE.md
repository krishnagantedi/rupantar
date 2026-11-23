# Gond Dot & Dash (गोंड चित्रकला): Style Prompt

> Animals and trees made entirely of dots, dashes and bright fills.

**Category:** Indian Folk & Craft  ·  **Good for:** Nature and environment, Children's stories, Calm, meditative content  ·  **Default frame:** 1080×1920 (9:16)

## 1. Essence, and what it is not

The Gond art of central India: bold outlined forms such as trees, deer, birds and fish, filled with dense patterns of dots, dashes and fine lines. Patterns can shimmer and flow, which makes it natural to animate.

*What it is not:* Not dot-painting from other traditions. Not pointillism: the patterns are lines and dots inside clear outlines.

## 2. Frame & safe zones

- Default 1080×1920 at 30 fps. Also render 1080×1350 (4:5) and 1080×1080 (1:1) by recomposing, not by cropping blindly.
- Keep captions and key graphics out of the top 12 % and bottom 18 % (platform UI), and the right 12 % (action buttons).
- The speaker's face, when present, sits in the upper-middle third.

## 3. Materials & rendering

- A plain light or deep-black ground.
- Bold rounded outlines, each form filled with one repeating mark (dots, dashes, fish-scale, combs).
- Large central motif, often a tree of life with animals in its branches.

## 4. Colour

| Role | Hex |
|---|---|
| ground | `#101418` |
| white | `#F7F7F2` |
| sunflower | `#F9C80E` |
| coral | `#F86624` |
| teal | `#2EC4B6` |
| magenta | `#C2185B` |

Bright and joyful on a dark ground, or vivid on cream. 4–5 colours per frame. Brand kits may replace accent colours but must keep the style's colour logic.

## 5. Type & captions

- Rounded friendly sans for captions (Baloo 2 / Noto Sans <script>).
- Titles can be filled with the same dot pattern.
- `<script>` = the clip's language script (Devanagari, Telugu, Tamil, Kannada, Malayalam, Bengali, Gujarati, Gurmukhi, Odia). Always render with proper shaping (HarfBuzz) so conjuncts and matras are correct.

## 6. Motion

- Pattern marks ripple through a form like a wave (a shimmer cycle every 1.2 s).
- Forms grow from the tree of life: branches extend and animals appear on them.

## 7. Edit grammar

- Slow, calm cuts. Zoom deep into a pattern to transition into the next scene.

## 8. Sound

- Ambient forest, soft drums and flute (original).
- Final mix at −14 LUFS integrated, true peak ≤ −1 dBTP. Music must be original or properly licensed.

## 9. Signature moves

Use 1–3 per clip, never all of them in a short clip.

- **Pattern ripple**: the fill marks pulse outwards on key words.
- **Tree of life**: the scene builds around a growing central tree.
- **Zoom-through**: the camera zooms into a dot that becomes the next scene.

## 10. Repurposing notes

- Input: a segment chosen from a long video or podcast (transcript with word timings, speaker diarisation, face tracks).
- Hook in the first 1.5 s: open on the strongest line, not on context.
- Target length 20–60 s. One idea per clip.
- Captions come from the word-timed transcript in the source language. Translations are a separate caption track, never machine-mixed into one line.

## 11. Avoid

- Gradients
- Unfilled shapes
- Realistic animals

## 12. Checklist before export

- [ ] The hook appears in the first 1.5 s
- [ ] Captions are readable on a phone at arm's length and inside the safe zones
- [ ] Indic text is shaped correctly (no broken conjuncts)
- [ ] The palette follows §4
- [ ] At most 3 signature moves
- [ ] No third-party logos, characters or copyrighted music
- [ ] The loudness target is met
