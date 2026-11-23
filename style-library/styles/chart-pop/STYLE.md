# Chart Pop (चार्ट पॉप): Style Prompt

> The speaker says a number; a clean, bold chart builds itself beside them.

**Category:** Data, Money & News  ·  **Good for:** Business podcasts, Market commentary, Startup and economy explainers  ·  **Default frame:** 1080×1920 (9:16)

## 1. Essence, and what it is not

Talking head plus data. When a figure is spoken, the speaker shrinks to a rounded card and a single bold chart (bar, line or comparison) builds next to them. One chart, one number, one takeaway.

*What it is not:* Not a dashboard with many charts. Not 3D charts. Not stock-footage of trading screens.

## 2. Frame & safe zones

- Default 1080×1920 at 30 fps. Also render 1080×1350 (4:5) and 1080×1080 (1:1) by recomposing, not by cropping blindly.
- Keep captions and key graphics out of the top 12 % and bottom 18 % (platform UI), and the right 12 % (action buttons).
- The speaker's face, when present, sits in the upper-middle third.

## 3. Materials & rendering

- White or deep-navy canvas with the speaker in a rounded 16:9 or 1:1 card.
- Thick bars and lines (12–16 px), labelled directly with no legend.
- The takeaway number is set huge above the chart.

## 4. Colour

| Role | Hex |
|---|---|
| canvas | `#0B1D3A` |
| bars | `#3A86FF` |
| highlight | `#FFBE0B` |
| down | `#FF006E` |
| text | `#FFFFFF` |

One base colour for all data and one highlight for the bar or point that matters. Brand kits may replace accent colours but must keep the style's colour logic.

## 5. Type & captions

- Big number in a tabular-figure sans (Inter / Noto Sans <script>), 12 % of height.
- ₹ and lakh/crore formats supported.
- `<script>` = the clip's language script (Devanagari, Telugu, Tamil, Kannada, Malayalam, Bengali, Gujarati, Gurmukhi, Odia). Always render with proper shaping (HarfBuzz) so conjuncts and matras are correct.

## 6. Motion

- Bars grow from the baseline with an ease-out over 0.6 s, staggered 80 ms.
- Lines draw left to right. The highlight point pulses once.

## 7. Edit grammar

- Chart appears on the spoken number, holds 3–4 s, then the speaker returns full-frame.

## 8. Sound

- Soft tick per bar, a rising tone on the highlight.
- Final mix at −14 LUFS integrated, true peak ≤ −1 dBTP. Music must be original or properly licensed.

## 9. Signature moves

Use 1–3 per clip, never all of them in a short clip.

- **Speaker shrink** into a corner card when the chart appears.
- **Then vs now** comparison: two bars, one grows past the other.
- **Source line** fades in small at the bottom (always cite).

## 10. Repurposing notes

- Input: a segment chosen from a long video or podcast (transcript with word timings, speaker diarisation, face tracks).
- Hook in the first 1.5 s: open on the strongest line, not on context.
- Target length 20–60 s. One idea per clip.
- Captions come from the word-timed transcript in the source language. Translations are a separate caption track, never machine-mixed into one line.

## 11. Avoid

- Legends
- Pie charts with more than 3 slices
- Charts without a source

## 12. Checklist before export

- [ ] The hook appears in the first 1.5 s
- [ ] Captions are readable on a phone at arm's length and inside the safe zones
- [ ] Indic text is shaped correctly (no broken conjuncts)
- [ ] The palette follows §4
- [ ] At most 3 signature moves
- [ ] No third-party logos, characters or copyrighted music
- [ ] The loudness target is met
