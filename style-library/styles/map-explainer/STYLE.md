# India Map Explainer (भारत नक्शा एक्सप्लेनर): Style Prompt

> Flat, clean maps of Indian states and cities that light up as the speaker mentions them.

**Category:** Explainers & Classroom  ·  **Good for:** Geography and travel, Elections and policy (neutral), Business expansion stories  ·  **Default frame:** 1080×1920 (9:16)

## 1. Essence, and what it is not

A calm, flat cartographic look: muted land, light water, thin borders, with places and routes highlighted as they're spoken. It makes 'where' instantly clear for an Indian audience.

*What it is not:* Not satellite imagery. Not 3D globes. Borders always follow the official map of India as published by the Survey of India.

## 2. Frame & safe zones

- Default 1080×1920 at 30 fps. Also render 1080×1350 (4:5) and 1080×1080 (1:1) by recomposing, not by cropping blindly.
- Keep captions and key graphics out of the top 12 % and bottom 18 % (platform UI), and the right 12 % (action buttons).
- The speaker's face, when present, sits in the upper-middle third.

## 3. Materials & rendering

- Flat land and water fills, thin white borders, subtle paper grain.
- Labels in the place's own script plus English (e.g. हैदराबाद / Hyderabad, హైదరాబాద్ for Telugu audiences).
- Route lines as dashed paths with a moving dot.

## 4. Colour

| Role | Hex |
|---|---|
| land | `#E9E4D8` |
| water | `#BFD7EA` |
| border | `#FFFFFF` |
| highlight | `#E76F51` |
| route | `#264653` |

Muted base so the one highlighted region pops. Brand kits may replace accent colours but must keep the style's colour logic.

## 5. Type & captions

- Clean sans labels (Noto Sans <script>), size by importance.
- Captions in a lower band.
- `<script>` = the clip's language script (Devanagari, Telugu, Tamil, Kannada, Malayalam, Bengali, Gujarati, Gurmukhi, Odia). Always render with proper shaping (HarfBuzz) so conjuncts and matras are correct.

## 6. Motion

- Highlighted state fills with colour from its centre.
- The camera eases from India-wide to the state to the city.

## 7. Edit grammar

- Each place mention = a map move. The speaker in a corner card.

## 8. Sound

- Soft pings on place highlights, calm bed.
- Final mix at −14 LUFS integrated, true peak ≤ −1 dBTP. Music must be original or properly licensed.

## 9. Signature moves

Use 1–3 per clip, never all of them in a short clip.

- **Zoom-to-place**.
- **Route draw** with a moving dot (journeys, supply chains).
- **Data choropleth**: states tinted by a value with a small legend.

## 10. Repurposing notes

- Input: a segment chosen from a long video or podcast (transcript with word timings, speaker diarisation, face tracks).
- Hook in the first 1.5 s: open on the strongest line, not on context.
- Target length 20–60 s. One idea per clip.
- Captions come from the word-timed transcript in the source language. Translations are a separate caption track, never machine-mixed into one line.

## 11. Avoid

- Incorrect or disputed borders
- Too many labels at once
- Political colour-coding in neutral content

## 12. Checklist before export

- [ ] The hook appears in the first 1.5 s
- [ ] Captions are readable on a phone at arm's length and inside the safe zones
- [ ] Indic text is shaped correctly (no broken conjuncts)
- [ ] The palette follows §4
- [ ] At most 3 signature moves
- [ ] No third-party logos, characters or copyrighted music
- [ ] The loudness target is met
