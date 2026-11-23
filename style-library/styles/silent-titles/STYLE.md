# Old Cinema Title Cards (पुराने सिनेमा टाइटल कार्ड): Style Prompt

> Black-and-white footage with ornate intertitle cards between the lines.

**Category:** Cinema & Pop  ·  **Good for:** History stories, Comedy re-tellings, Throwback episodes  ·  **Default frame:** 1080×1920 (9:16)

## 1. Essence, and what it is not

Early cinema: monochrome picture with gate weave and grain, and ornate bordered intertitle cards carrying the dialogue. Speech becomes cards, so clips work fully on mute.

*What it is not:* Not modern black and white (it must have weave, grain and frame-rate feel). Never borrowed real film footage.

## 2. Frame & safe zones

- Default 1080×1920 at 30 fps. Also render 1080×1350 (4:5) and 1080×1080 (1:1) by recomposing, not by cropping blindly.
- Keep captions and key graphics out of the top 12 % and bottom 18 % (platform UI), and the right 12 % (action buttons).
- The speaker's face, when present, sits in the upper-middle third.

## 3. Materials & rendering

- Source video graded to monochrome with 18 fps feel (frame blending), gate weave, dust and scratches.
- Intertitles: black cards with an Art-Nouveau or Indian-motif white border.

## 4. Colour

| Role | Hex |
|---|---|
| black | `#0D0D0D` |
| silver | `#D9D9D9` |
| sepia option | `#704214` |

Monochrome or sepia. No colour accents at all. Brand kits may replace accent colours but must keep the style's colour logic.

## 5. Type & captions

- Intertitles in an ornate serif (Noto Serif <script> for Indic) centred, 2–3 lines.
- No burned-in captions: speech lives on intertitles.
- `<script>` = the clip's language script (Devanagari, Telugu, Tamil, Kannada, Malayalam, Bengali, Gujarati, Gurmukhi, Odia). Always render with proper shaping (HarfBuzz) so conjuncts and matras are correct.

## 6. Motion

- Iris in and out at scene starts and ends.
- Cards flicker slightly as if projected.

## 7. Edit grammar

- The speaker's sentence turns into an intertitle, then the reaction footage plays.
- Speed up gestures 1.2× for comedy.

## 8. Sound

- A solo piano or harmonium score in the old accompanist style, projector clatter (original).
- Final mix at −14 LUFS integrated, true peak ≤ −1 dBTP. Music must be original or properly licensed.

## 9. Signature moves

Use 1–3 per clip, never all of them in a short clip.

- **Iris reveal**.
- **Intertitle dialogue**.
- **'The End' card** with an ornamental flourish.

## 10. Repurposing notes

- Input: a segment chosen from a long video or podcast (transcript with word timings, speaker diarisation, face tracks).
- Hook in the first 1.5 s: open on the strongest line, not on context.
- Target length 20–60 s. One idea per clip.
- Captions come from the word-timed transcript in the source language. Translations are a separate caption track, never machine-mixed into one line.

## 11. Avoid

- Colour
- Modern captions
- Smooth 30/60 fps motion

## 12. Checklist before export

- [ ] The hook appears in the first 1.5 s
- [ ] Captions are readable on a phone at arm's length and inside the safe zones
- [ ] Indic text is shaped correctly (no broken conjuncts)
- [ ] The palette follows §4
- [ ] At most 3 signature moves
- [ ] No third-party logos, characters or copyrighted music
- [ ] The loudness target is met
