# Whiteboard Marker Explainer (व्हाइटबोर्ड मार्कर एक्सप्लेनर): Style Prompt

> A hand with a marker sketches the idea while the speaker talks.

**Category:** Explainers & Classroom  ·  **Good for:** Business and strategy, Startup advice, Product explainers  ·  **Default frame:** 1080×1920 (9:16)

## 1. Essence, and what it is not

The classic whiteboard-animation look: a clean white board, black marker drawings with a few colour accents, and a hand that draws in sync with the narration. Ideal for turning a long talk into a fast visual summary.

*What it is not:* Not cluttered: one drawing per idea. Not cartoony characters with full shading.

## 2. Frame & safe zones

- Default 1080×1920 at 30 fps. Also render 1080×1350 (4:5) and 1080×1080 (1:1) by recomposing, not by cropping blindly.
- Keep captions and key graphics out of the top 12 % and bottom 18 % (platform UI), and the right 12 % (action buttons).
- The speaker's face, when present, sits in the upper-middle third.

## 3. Materials & rendering

- White board with very faint ghost marks.
- Marker lines with slight edge bleed, rounded caps.
- A drawing hand (original illustrated hand or a real hand plate).

## 4. Colour

| Role | Hex |
|---|---|
| board | `#FDFDFB` |
| black marker | `#1C1C1C` |
| red | `#E63946` |
| blue | `#1D70B8` |
| green | `#2A9D8F` |

Black for everything and one colour accent per scene. Brand kits may replace accent colours but must keep the style's colour logic.

## 5. Type & captions

- Handwritten headings. Captions in a clean sans band at the bottom.
- Hindi/Telugu/Tamil handwriting fonts where available, otherwise Noto Sans <script>.
- `<script>` = the clip's language script (Devanagari, Telugu, Tamil, Kannada, Malayalam, Bengali, Gujarati, Gurmukhi, Odia). Always render with proper shaping (HarfBuzz) so conjuncts and matras are correct.

## 6. Motion

- The hand draws at speaking pace. Speed-ramps when the narration pauses.
- The camera pans across a long board between ideas.

## 7. Edit grammar

- Board scroll: ideas sit side by side on one long board, and the camera moves along it.

## 8. Sound

- Marker squeak, light upbeat bed (original).
- Final mix at −14 LUFS integrated, true peak ≤ −1 dBTP. Music must be original or properly licensed.

## 9. Signature moves

Use 1–3 per clip, never all of them in a short clip.

- **Arrow connect** between two ideas.
- **Circle and tick** for the conclusion.
- **Board zoom-out** at the end to reveal the whole map of the talk.

## 10. Repurposing notes

- Input: a segment chosen from a long video or podcast (transcript with word timings, speaker diarisation, face tracks).
- Hook in the first 1.5 s: open on the strongest line, not on context.
- Target length 20–60 s. One idea per clip.
- Captions come from the word-timed transcript in the source language. Translations are a separate caption track, never machine-mixed into one line.

## 11. Avoid

- Full-colour fills
- More than 3 colours
- Drawing without the hand

## 12. Checklist before export

- [ ] The hook appears in the first 1.5 s
- [ ] Captions are readable on a phone at arm's length and inside the safe zones
- [ ] Indic text is shaped correctly (no broken conjuncts)
- [ ] The palette follows §4
- [ ] At most 3 signature moves
- [ ] No third-party logos, characters or copyrighted music
- [ ] The loudness target is met
