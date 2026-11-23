# Hand-painted Film Poster (हाथ से पेंट किया फ़िल्म पोस्टर): Style Prompt

> Any clip becomes a 1970s hand-painted movie hoarding, dramatic faces and all.

**Category:** Cinema & Pop  ·  **Good for:** Trailers for episodes, Comedy, Event promos  ·  **Default frame:** 1080×1920 (9:16)

## 1. Essence, and what it is not

The painted cinema hoardings of 70s–80s India: oversized faces with dramatic expressions, saturated airbrushed colours, diagonal compositions, painted titles with 3D extrusion, and taglines. It turns ordinary speakers into stars.

*What it is not:* Never a real film's poster, title or actor. Not a photo collage: the people are painted over.

## 2. Frame & safe zones

- Default 1080×1920 at 30 fps. Also render 1080×1350 (4:5) and 1080×1080 (1:1) by recomposing, not by cropping blindly.
- Keep captions and key graphics out of the top 12 % and bottom 18 % (platform UI), and the right 12 % (action buttons).
- The speaker's face, when present, sits in the upper-middle third.

## 3. Materials & rendering

- The speaker's frame is turned into a painted look (posterised, brush texture, airbrushed highlights).
- Big heads at top, smaller action figures below, explosive bursts of colour behind.
- Paper/hoarding texture with folds and a slight sun fade.

## 4. Colour

| Role | Hex |
|---|---|
| sky | `#FF6B35` |
| magenta | `#D7263D` |
| cyan | `#1B98E0` |
| yellow | `#FFD23F` |
| deep | `#2D0A31` |

Hot complementary pairs and airbrushed gradients, which are allowed in this style. Brand kits may replace accent colours but must keep the style's colour logic.

## 5. Type & captions

- Title: chunky painted letters with deep 3D extrusion and a highlight edge, Devanagari + Roman.
- Tagline in italic script below: 'इस शुक्रवार…' style announcement (original lines).
- `<script>` = the clip's language script (Devanagari, Telugu, Tamil, Kannada, Malayalam, Bengali, Gujarati, Gurmukhi, Odia). Always render with proper shaping (HarfBuzz) so conjuncts and matras are correct.

## 6. Motion

- Slow push-ins on faces, parallax between painted layers.
- Title slams in with a zoom and a dramatic sting.

## 7. Edit grammar

- Built like a trailer: 3–4 dramatic beats, then the title card, then the 'release' line (episode date/link).

## 8. Sound

- Dramatic orchestral stings and a 'dhishoom' hit on the title (original).
- Final mix at −14 LUFS integrated, true peak ≤ −1 dBTP. Music must be original or properly licensed.

## 9. Signature moves

Use 1–3 per clip, never all of them in a short clip.

- **Freeze-to-poster**: a video frame freezes and is painted over in 0.5 s.
- **Star credits**: speaker names in the classic billing-block layout.
- **Release banner**: a diagonal strip announces the episode or date.

## 10. Repurposing notes

- Input: a segment chosen from a long video or podcast (transcript with word timings, speaker diarisation, face tracks).
- Hook in the first 1.5 s: open on the strongest line, not on context.
- Target length 20–60 s. One idea per clip.
- Captions come from the word-timed transcript in the source language. Translations are a separate caption track, never machine-mixed into one line.

## 11. Avoid

- Real film titles, logos or actors
- Flat design
- Small type

## 12. Checklist before export

- [ ] The hook appears in the first 1.5 s
- [ ] Captions are readable on a phone at arm's length and inside the safe zones
- [ ] Indic text is shaped correctly (no broken conjuncts)
- [ ] The palette follows §4
- [ ] At most 3 signature moves
- [ ] No third-party logos, characters or copyrighted music
- [ ] The loudness target is met
