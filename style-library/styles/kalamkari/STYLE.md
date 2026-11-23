# Kalamkari Pen Painting (कलमकारी): Style Prompt

> A narrative textile scroll drawn with a bamboo pen and natural dyes.

**Category:** Indian Folk & Craft  ·  **Good for:** Long-form stories, Telugu and South Indian culture, Brand origin stories  ·  **Default frame:** 1080×1920 (9:16)

## 1. Essence, and what it is not

Hand-painted cloth from Andhra Pradesh: fluid black pen outlines, natural-dye colours in madder red, indigo and ochre, ornate floral fills, and stories told in horizontal bands like a scroll. Ideal for retelling a long video's story as one continuous scroll.

*What it is not:* Not block-print repetition: every figure is drawn by hand. Not bright digital colour.

## 2. Frame & safe zones

- Default 1080×1920 at 30 fps. Also render 1080×1350 (4:5) and 1080×1080 (1:1) by recomposing, not by cropping blindly.
- Keep captions and key graphics out of the top 12 % and bottom 18 % (platform UI), and the right 12 % (action buttons).
- The speaker's face, when present, sits in the upper-middle third.

## 3. Materials & rendering

- Cotton cloth ground with visible weave and slight dye bleed at the edges of colour.
- Flowing kalam (pen) outline with tapering line weight.
- Floral creepers, peacocks and lotus fill the gaps. Stories are in panels separated by decorated bands.

## 4. Colour

| Role | Hex |
|---|---|
| cloth | `#EFE3CC` |
| madder | `#9E2A2B` |
| indigo | `#22325F` |
| ochre | `#C7922F` |
| black | `#1E1A17` |
| green | `#4F6B3A` |

Earthy and slightly faded. Colours stay inside the outlines with a touch of bleed. Brand kits may replace accent colours but must keep the style's colour logic.

## 5. Type & captions

- Captions in Noto Serif <script>, deep brown, on a cloth banner panel.
- Telugu script given priority when the source is Telugu.
- `<script>` = the clip's language script (Devanagari, Telugu, Tamil, Kannada, Malayalam, Bengali, Gujarati, Gurmukhi, Odia). Always render with proper shaping (HarfBuzz) so conjuncts and matras are correct.

## 6. Motion

- The camera scrolls along the cloth horizontally, panel by panel.
- Outlines are drawn by an invisible pen first, then dye seeps into the regions.

## 7. Edit grammar

- One panel per story beat, with a decorated band between beats.
- A slow push into a panel for the key moment.

## 8. Sound

- Veena or nadaswaram motif, mridangam pulse (original).
- Final mix at −14 LUFS integrated, true peak ≤ −1 dBTP. Music must be original or properly licensed.

## 9. Signature moves

Use 1–3 per clip, never all of them in a short clip.

- **Scroll pan**: the vertical frame pans along a long horizontal textile.
- **Dye seep**: colour bleeds into a shape over 0.6 s.
- **Creeper wipe**: a flowering vine grows across as the transition.

## 10. Repurposing notes

- Input: a segment chosen from a long video or podcast (transcript with word timings, speaker diarisation, face tracks).
- Hook in the first 1.5 s: open on the strongest line, not on context.
- Target length 20–60 s. One idea per clip.
- Captions come from the word-timed transcript in the source language. Translations are a separate caption track, never machine-mixed into one line.

## 11. Avoid

- Hard digital edges
- Gradients
- Western cartoon faces

## 12. Checklist before export

- [ ] The hook appears in the first 1.5 s
- [ ] Captions are readable on a phone at arm's length and inside the safe zones
- [ ] Indic text is shaped correctly (no broken conjuncts)
- [ ] The palette follows §4
- [ ] At most 3 signature moves
- [ ] No third-party logos, characters or copyrighted music
- [ ] The loudness target is met
