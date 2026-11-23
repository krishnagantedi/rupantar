# Desi Comic Panels (देसी कॉमिक पैनल): Style Prompt

> The conversation becomes a classic Indian comic book page, panel by panel.

**Category:** Cinema & Pop  ·  **Good for:** Storytelling clips, Kids and education, Mythology retellings  ·  **Default frame:** 1080×1920 (9:16)

## 1. Essence, and what it is not

The look of mid-century Indian illustrated comics: ink outlines, flat print colours with halftone dots, speech balloons, captions in yellow boxes and a page grid that the camera moves through.

*What it is not:* Not American superhero comics (no hyper-muscle, no speed-line overload). Never copies a real comic series, its characters or masthead.

## 2. Frame & safe zones

- Default 1080×1920 at 30 fps. Also render 1080×1350 (4:5) and 1080×1080 (1:1) by recomposing, not by cropping blindly.
- Keep captions and key graphics out of the top 12 % and bottom 18 % (platform UI), and the right 12 % (action buttons).
- The speaker's face, when present, sits in the upper-middle third.

## 3. Materials & rendering

- Speaker frames turned into ink-line art with flat colour and halftone shading.
- Newsprint paper with slight yellowing and print misregistration (1–2 px).
- Page grid of 3–5 panels, with gutters.

## 4. Colour

| Role | Hex |
|---|---|
| paper | `#F2E8CF` |
| ink | `#1A1A1A` |
| red | `#D62828` |
| blue | `#003F88` |
| yellow | `#FCBF49` |
| skin | `#E0A96D` |

Four-colour print logic: flat colours with halftone for shading. Brand kits may replace accent colours but must keep the style's colour logic.

## 5. Type & captions

- Speech balloons with hand-lettered uppercase (or Noto Sans <script>) black text.
- Narration in yellow caption boxes at panel corners.
- `<script>` = the clip's language script (Devanagari, Telugu, Tamil, Kannada, Malayalam, Bengali, Gujarati, Gurmukhi, Odia). Always render with proper shaping (HarfBuzz) so conjuncts and matras are correct.

## 6. Motion

- The camera glides from panel to panel along reading order.
- Balloons pop in as the line is spoken.

## 7. Edit grammar

- One spoken line = one panel.
- Big moment = splash panel filling the whole frame.

## 8. Sound

- Voice plus light comic SFX, and printed onomatopoeia like 'धड़ाम!' on hits.
- Final mix at −14 LUFS integrated, true peak ≤ −1 dBTP. Music must be original or properly licensed.

## 9. Signature moves

Use 1–3 per clip, never all of them in a short clip.

- **Panel glide**.
- **Splash page** for the climax line.
- **Onomatopoeia burst** in Devanagari or Roman.

## 10. Repurposing notes

- Input: a segment chosen from a long video or podcast (transcript with word timings, speaker diarisation, face tracks).
- Hook in the first 1.5 s: open on the strongest line, not on context.
- Target length 20–60 s. One idea per clip.
- Captions come from the word-timed transcript in the source language. Translations are a separate caption track, never machine-mixed into one line.

## 11. Avoid

- Real comic IP
- Gradients
- Photoreal skin

## 12. Checklist before export

- [ ] The hook appears in the first 1.5 s
- [ ] Captions are readable on a phone at arm's length and inside the safe zones
- [ ] Indic text is shaped correctly (no broken conjuncts)
- [ ] The palette follows §4
- [ ] At most 3 signature moves
- [ ] No third-party logos, characters or copyrighted music
- [ ] The loudness target is met
