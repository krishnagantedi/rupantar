# Indian Truck Art (ट्रक आर्ट): Style Prompt

> Hand-painted lorry lettering, mirrored peacocks and 'Horn OK Please' energy.

**Category:** Indian Folk & Craft  ·  **Good for:** Comedy and street culture, Travel and roads, Bold brand promos  ·  **Default frame:** 1080×1920 (9:16)

## 1. Essence, and what it is not

The hand-painted decoration of Indian highway trucks: shaded signwriter lettering, mirror-symmetric motifs, painted eyes and lotus, chrome and tassels, slogans and couplets. It's loud, proud and funny.

*What it is not:* Not Pakistani truck-art mirrors-and-chrome excess (keep it Indian highway style). Never real company names or number plates.

## 2. Frame & safe zones

- Default 1080×1920 at 30 fps. Also render 1080×1350 (4:5) and 1080×1080 (1:1) by recomposing, not by cropping blindly.
- Keep captions and key graphics out of the top 12 % and bottom 18 % (platform UI), and the right 12 % (action buttons).
- The speaker's face, when present, sits in the upper-middle third.

## 3. Materials & rendering

- Painted metal panels with brush texture, minor chips and dust.
- Signwriter lettering with a 3D drop shade in a second colour and a thin outline in a third.
- Mirror-symmetric compositions with a central motif (eye, lotus, peacock).

## 4. Colour

| Role | Hex |
|---|---|
| truck yellow | `#FFC300` |
| red | `#E01E37` |
| green | `#0B8A3E` |
| blue | `#1E40AF` |
| pink | `#FF4FA3` |
| white | `#FFFFFF` |

Saturated primaries plus pink. Three colours for every lettering stack (fill, shade, outline). Brand kits may replace accent colours but must keep the style's colour logic.

## 5. Type & captions

- Captions as signwriter text: fill + drop shade + outline, Devanagari or Roman with flair.
- Key line set as a painted 'tailgate slogan' panel.
- `<script>` = the clip's language script (Devanagari, Telugu, Tamil, Kannada, Malayalam, Bengali, Gujarati, Gurmukhi, Odia). Always render with proper shaping (HarfBuzz) so conjuncts and matras are correct.

## 6. Motion

- Panels bounce like a truck on a bumpy road (small vertical jolts).
- Lettering paints on stroke by stroke with a brush squeak.

## 7. Edit grammar

- Fast comic cuts, with the tailgate panel as the punchline card.

## 8. Sound

- Pressure-horn riff, dhol beat, Punjabi or Bhojpuri-style energy (original).
- Final mix at −14 LUFS integrated, true peak ≤ −1 dBTP. Music must be original or properly licensed.

## 9. Signature moves

Use 1–3 per clip, never all of them in a short clip.

- **Tailgate punchline**: the joke lands as a painted slogan on the back of a truck.
- **Mirror bloom**: a motif mirrors outward from the centre.
- **Horn stab**: the horn sound and a frame shake on emphasis.

## 10. Repurposing notes

- Input: a segment chosen from a long video or podcast (transcript with word timings, speaker diarisation, face tracks).
- Hook in the first 1.5 s: open on the strongest line, not on context.
- Target length 20–60 s. One idea per clip.
- Captions come from the word-timed transcript in the source language. Translations are a separate caption track, never machine-mixed into one line.

## 11. Avoid

- Real brands or plates
- Muted colours
- Clean digital fonts

## 12. Checklist before export

- [ ] The hook appears in the first 1.5 s
- [ ] Captions are readable on a phone at arm's length and inside the safe zones
- [ ] Indic text is shaped correctly (no broken conjuncts)
- [ ] The palette follows §4
- [ ] At most 3 signature moves
- [ ] No third-party logos, characters or copyrighted music
- [ ] The loudness target is met
