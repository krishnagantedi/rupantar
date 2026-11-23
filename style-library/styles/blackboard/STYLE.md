# School Blackboard (स्कूल ब्लैकबोर्ड): Style Prompt

> An Indian classroom blackboard where the speaker's idea is chalked up, line by line.

**Category:** Explainers & Classroom  ·  **Good for:** Education, Exam prep, Concept explainers (finance, science, tech)  ·  **Default frame:** 1080×1920 (9:16)

## 1. Essence, and what it is not

The familiar green-black classroom board with dusty chalk, smudged eraser marks, a date in the corner and underlined headings. Teaching feels like a good teacher at a real board.

*What it is not:* Not a clean digital whiteboard. Not a cartoon classroom: just the board and the chalk.

## 2. Frame & safe zones

- Default 1080×1920 at 30 fps. Also render 1080×1350 (4:5) and 1080×1080 (1:1) by recomposing, not by cropping blindly.
- Keep captions and key graphics out of the top 12 % and bottom 18 % (platform UI), and the right 12 % (action buttons).
- The speaker's face, when present, sits in the upper-middle third.

## 3. Materials & rendering

- Board in deep green-black with eraser ghosting.
- Chalk strokes with grain, broken edges and dust at stroke ends.
- Coloured chalk for emphasis (yellow, pink, blue).

## 4. Colour

| Role | Hex |
|---|---|
| board | `#22312B` |
| chalk | `#F2F2EB` |
| yellow | `#F6E27F` |
| pink | `#F7A1C4` |
| blue | `#9ED8F0` |

White chalk for content, one coloured chalk per idea for emphasis. Brand kits may replace accent colours but must keep the style's colour logic.

## 5. Type & captions

- Handwriting-style chalk font (or Noto Sans <script> with a chalk texture) for headings and formulas.
- Captions at the bottom in a clean white band so they stay readable.
- `<script>` = the clip's language script (Devanagari, Telugu, Tamil, Kannada, Malayalam, Bengali, Gujarati, Gurmukhi, Odia). Always render with proper shaping (HarfBuzz) so conjuncts and matras are correct.

## 6. Motion

- Chalk writes in stroke order with a scratching sound.
- Diagrams draw as a teacher would, step by step.
- Wipe with the duster to clear.

## 7. Edit grammar

- The speaker appears in a small circle at the corner, or the board takes the full frame.

## 8. Sound

- Chalk scratch, duster wipe, quiet classroom ambience.
- Final mix at −14 LUFS integrated, true peak ≤ −1 dBTP. Music must be original or properly licensed.

## 9. Signature moves

Use 1–3 per clip, never all of them in a short clip.

- **Underline twice** for the key term.
- **Box the answer**.
- **Duster wipe transition**.

## 10. Repurposing notes

- Input: a segment chosen from a long video or podcast (transcript with word timings, speaker diarisation, face tracks).
- Hook in the first 1.5 s: open on the strongest line, not on context.
- Target length 20–60 s. One idea per clip.
- Captions come from the word-timed transcript in the source language. Translations are a separate caption track, never machine-mixed into one line.

## 11. Avoid

- Perfect vector diagrams
- Too much text (max 6 lines)
- Neon colours

## 12. Checklist before export

- [ ] The hook appears in the first 1.5 s
- [ ] Captions are readable on a phone at arm's length and inside the safe zones
- [ ] Indic text is shaped correctly (no broken conjuncts)
- [ ] The palette follows §4
- [ ] At most 3 signature moves
- [ ] No third-party logos, characters or copyrighted music
- [ ] The loudness target is met
