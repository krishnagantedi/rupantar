# Bahi-Khata Ledger (बही-खाता): Style Prompt

> Money explained in the red cloth-bound ledger of an Indian trader.

**Category:** Data, Money & News  ·  **Good for:** Personal finance, Business explainers, Budget and tax content  ·  **Default frame:** 1080×1920 (9:16)

## 1. Essence, and what it is not

The traditional Indian account book: red cloth cover, ruled cream pages with red margins, figures written in ink, 'शुभ-लाभ' at the top and small auspicious corner ornaments. Finance becomes familiar, trustworthy and local.

*What it is not:* Not a spreadsheet or a dashboard. Not cluttered: one idea per page.

## 2. Frame & safe zones

- Default 1080×1920 at 30 fps. Also render 1080×1350 (4:5) and 1080×1080 (1:1) by recomposing, not by cropping blindly.
- Keep captions and key graphics out of the top 12 % and bottom 18 % (platform UI), and the right 12 % (action buttons).
- The speaker's face, when present, sits in the upper-middle third.

## 3. Materials & rendering

- The ledger opens to camera on a wooden gaddi surface.
- Cream pages with red vertical margin lines and blue horizontal rules.
- Fountain-pen ink figures with slight bleed. Totals underlined twice.

## 4. Colour

| Role | Hex |
|---|---|
| cover red | `#9B1B1B` |
| page | `#F5ECD7` |
| ink | `#1D2B53` |
| margin red | `#C0392B` |
| gold | `#C9A227` |

Warm and traditional. Gold only for the opening ornament and the final total. Brand kits may replace accent colours but must keep the style's colour logic.

## 5. Type & captions

- Figures in a handwriting-style face. Numerals can be Indian (₹1,25,000 with lakh grouping).
- Captions in Noto Serif <script> on a paper slip at the bottom.
- `<script>` = the clip's language script (Devanagari, Telugu, Tamil, Kannada, Malayalam, Bengali, Gujarati, Gurmukhi, Odia). Always render with proper shaping (HarfBuzz) so conjuncts and matras are correct.

## 6. Motion

- Pages turn for each new idea.
- Ink writes on line by line in sync with the speaker.
- A calculation adds up and the total is double-underlined.

## 7. Edit grammar

- Speaker cutaways in a small round 'photo frame' at the corner of the page.

## 8. Sound

- Pen scratch, page turn, and a soft tabla or santoor bed (original).
- Final mix at −14 LUFS integrated, true peak ≤ −1 dBTP. Music must be original or properly licensed.

## 9. Signature moves

Use 1–3 per clip, never all of them in a short clip.

- **Entry and total**: line items write in, then the total appears with a double underline.
- **Profit / loss stamp**: a rubber-stamp hit for the verdict.
- **Lakh-crore converter**: a figure rewrites itself in words (एक लाख पच्चीस हज़ार).

## 10. Repurposing notes

- Input: a segment chosen from a long video or podcast (transcript with word timings, speaker diarisation, face tracks).
- Hook in the first 1.5 s: open on the strongest line, not on context.
- Target length 20–60 s. One idea per clip.
- Captions come from the word-timed transcript in the source language. Translations are a separate caption track, never machine-mixed into one line.

## 11. Avoid

- Western number grouping for Indian audiences
- Neon charts
- More than 6 lines per page

## 12. Checklist before export

- [ ] The hook appears in the first 1.5 s
- [ ] Captions are readable on a phone at arm's length and inside the safe zones
- [ ] Indic text is shaped correctly (no broken conjuncts)
- [ ] The palette follows §4
- [ ] At most 3 signature moves
- [ ] No third-party logos, characters or copyrighted music
- [ ] The loudness target is met
