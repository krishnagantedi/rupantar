# Sticker Scrapbook Collage (स्टिकर स्क्रैपबुक कोलाज): Style Prompt

> Cut-out speaker, torn paper, stickers and doodles: a Gen-Z scrapbook in motion.

**Category:** Modern Social  ·  **Good for:** Lifestyle and creator clips, Product and brand reels, Fun explainers  ·  **Default frame:** 1080×1920 (9:16)

## 1. Essence, and what it is not

The speaker is cut out with a thick white sticker border and placed on a collage of torn paper, tape, stickers and hand doodles. It's playful, tactile and made for Reels and Shorts.

*What it is not:* Not messy for its own sake: the speaker and the caption are always clear. No copyrighted stickers or characters.

## 2. Frame & safe zones

- Default 1080×1920 at 30 fps. Also render 1080×1350 (4:5) and 1080×1080 (1:1) by recomposing, not by cropping blindly.
- Keep captions and key graphics out of the top 12 % and bottom 18 % (platform UI), and the right 12 % (action buttons).
- The speaker's face, when present, sits in the upper-middle third.

## 3. Materials & rendering

- Background removal on the speaker, with a 10 px white sticker outline and soft drop shadow.
- Paper layers: kraft, grid notebook, magazine textures (original), washi tape.
- Doodles in marker: arrows, stars, circles, underlines.

## 4. Colour

| Role | Hex |
|---|---|
| kraft | `#C8A27A` |
| pink | `#FF8FAB` |
| lime | `#B8F35A` |
| blue | `#4CC9F0` |
| ink | `#222222` |

Candy colours on neutral paper. Change the palette per creator brand. Brand kits may replace accent colours but must keep the style's colour logic.

## 5. Type & captions

- Captions as cut-out label-maker or ransom-note-style words (each word on its own scrap), still legible.
- Hand-drawn doodle font for side notes.
- `<script>` = the clip's language script (Devanagari, Telugu, Tamil, Kannada, Malayalam, Bengali, Gujarati, Gurmukhi, Odia). Always render with proper shaping (HarfBuzz) so conjuncts and matras are correct.

## 6. Motion

- Stop-motion feel at 12 fps for stickers and paper, while the speaker stays at full frame rate.
- Stickers slap on with a squash and a tiny rotation.

## 7. Edit grammar

- Every key point adds one sticker. The collage builds up through the clip.

## 8. Sound

- Paper rustle, sticker slap, lo-fi beat (original).
- Final mix at −14 LUFS integrated, true peak ≤ −1 dBTP. Music must be original or properly licensed.

## 9. Signature moves

Use 1–3 per clip, never all of them in a short clip.

- **Sticker slap** on keywords.
- **Doodle circle** around the important thing.
- **Tear transition**: the paper rips to reveal the next scene.

## 10. Repurposing notes

- Input: a segment chosen from a long video or podcast (transcript with word timings, speaker diarisation, face tracks).
- Hook in the first 1.5 s: open on the strongest line, not on context.
- Target length 20–60 s. One idea per clip.
- Captions come from the word-timed transcript in the source language. Translations are a separate caption track, never machine-mixed into one line.

## 11. Avoid

- Busy backgrounds behind captions
- Copyrighted stickers
- Smooth 60 fps on collage elements

## 12. Checklist before export

- [ ] The hook appears in the first 1.5 s
- [ ] Captions are readable on a phone at arm's length and inside the safe zones
- [ ] Indic text is shaped correctly (no broken conjuncts)
- [ ] The palette follows §4
- [ ] At most 3 signature moves
- [ ] No third-party logos, characters or copyrighted music
- [ ] The loudness target is met
