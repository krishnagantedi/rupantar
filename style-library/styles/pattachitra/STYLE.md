# Pattachitra Scroll (पट्टचित्र): Style Prompt

> Ornate Odisha cloth-painting, with thick borders and jewelled figures in profile.

**Category:** Indian Folk & Craft  ·  **Good for:** Mythology and epics, Temple and festival content, Odia culture  ·  **Default frame:** 1080×1920 (9:16)

## 1. Essence, and what it is not

Odisha's scroll painting: richly ornamented figures in profile, thick multi-band borders, deep red grounds, and every surface patterned. It feels like an illuminated manuscript from India.

*What it is not:* Not Madhubani (no hatching-heavy fills, more ornament and solid red grounds). Not a temple photo.

## 2. Frame & safe zones

- Default 1080×1920 at 30 fps. Also render 1080×1350 (4:5) and 1080×1080 (1:1) by recomposing, not by cropping blindly.
- Keep captions and key graphics out of the top 12 % and bottom 18 % (platform UI), and the right 12 % (action buttons).
- The speaker's face, when present, sits in the upper-middle third.

## 3. Materials & rendering

- A treated-cloth ground with a lacquer sheen and a fine crackle texture.
- Thick borders of 2–4 bands (floral, geometric, wave).
- Figures with large elongated eyes, heavy jewellery, and stylised trees and animals.

## 4. Colour

| Role | Hex |
|---|---|
| red ground | `#A4161A` |
| yellow | `#E9B949` |
| white | `#F4EBD9` |
| black | `#121212` |
| indigo | `#1F3A93` |

Warm, saturated and mineral. The red ground dominates. Brand kits may replace accent colours but must keep the style's colour logic.

## 5. Type & captions

- Title in a cartouche at the top with Noto Serif <script> Bold.
- Captions in a cream band at the bottom.
- `<script>` = the clip's language script (Devanagari, Telugu, Tamil, Kannada, Malayalam, Bengali, Gujarati, Gurmukhi, Odia). Always render with proper shaping (HarfBuzz) so conjuncts and matras are correct.

## 6. Motion

- Figures are flat cutouts that slide and tilt slightly, like a scroll performance.
- Ornaments sparkle once as a light sweep, never as continuous glitter.

## 7. Edit grammar

- Frame-within-frame: each scene is presented inside the border.
- A border change marks the chapter change.

## 8. Sound

- Odissi percussion (mardala-like) and flute, original.
- Final mix at −14 LUFS integrated, true peak ≤ −1 dBTP. Music must be original or properly licensed.

## 9. Signature moves

Use 1–3 per clip, never all of them in a short clip.

- **Border frame** reveals band by band.
- **Cartouche title** unrolls from the top.
- **Profile turn**: a flat figure flips to face the other way on a story turn.

## 10. Repurposing notes

- Input: a segment chosen from a long video or podcast (transcript with word timings, speaker diarisation, face tracks).
- Hook in the first 1.5 s: open on the strongest line, not on context.
- Target length 20–60 s. One idea per clip.
- Captions come from the word-timed transcript in the source language. Translations are a separate caption track, never machine-mixed into one line.

## 11. Avoid

- Photographic textures
- Thin borders
- Modern sans titles

## 12. Checklist before export

- [ ] The hook appears in the first 1.5 s
- [ ] Captions are readable on a phone at arm's length and inside the safe zones
- [ ] Indic text is shaped correctly (no broken conjuncts)
- [ ] The palette follows §4
- [ ] At most 3 signature moves
- [ ] No third-party logos, characters or copyrighted music
- [ ] The loudness target is met
