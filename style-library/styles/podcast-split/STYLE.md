# Podcast Split Screen (पॉडकास्ट स्प्लिट स्क्रीन): Style Prompt

> Host on top, guest below, and the best line of the conversation in the seam between them.

**Category:** Captions & Talking Head  ·  **Good for:** Two-person podcasts, Debates, Interview highlights  ·  **Default frame:** 1080×1920 (9:16)

## 1. Essence, and what it is not

Two speakers stacked vertically, each in their own cell, with a thin seam between them. Whoever is talking is bright, and the listener dims slightly. The seam carries the quote or topic.

*What it is not:* Not a video-call grid, and no more than two cells. Not a static screenshot: the cells breathe with the talk.

## 2. Frame & safe zones

- Default 1080×1920 at 30 fps. Also render 1080×1350 (4:5) and 1080×1080 (1:1) by recomposing, not by cropping blindly.
- Keep captions and key graphics out of the top 12 % and bottom 18 % (platform UI), and the right 12 % (action buttons).
- The speaker's face, when present, sits in the upper-middle third.

## 3. Materials & rendering

- Two face-tracked crops, each 1080×860, with a 200 px seam band between them.
- The seam is a solid brand colour with the topic chip on the left and the episode name on the right.
- The inactive speaker is 15 % darker and slightly desaturated.

## 4. Colour

| Role | Hex |
|---|---|
| seam | `#111111` |
| chip | `#FF5A36` |
| text | `#FFFFFF` |

The seam colour comes from the show's brand. The chip is the one warm accent. Brand kits may replace accent colours but must keep the style's colour logic.

## 5. Type & captions

- Captions belong to the active speaker's cell, at the bottom of that cell.
- Topic chip: uppercase, 28 px, tracking +4 %.
- `<script>` = the clip's language script (Devanagari, Telugu, Tamil, Kannada, Malayalam, Bengali, Gujarati, Gurmukhi, Odia). Always render with proper shaping (HarfBuzz) so conjuncts and matras are correct.

## 6. Motion

- The speaker switch is a 150 ms brightness crossfade, never a cut of the layout.
- On a strong line the active cell grows to 70 % of the height for that line, then settles back.

## 7. Edit grammar

- Keep reactions: a guest's laugh or nod is part of the clip.
- Silences trimmed to 0.25 s, but never cut out a reaction.

## 8. Sound

- Both mics levelled, crosstalk ducked by 6 dB.
- Final mix at −14 LUFS integrated, true peak ≤ −1 dBTP. Music must be original or properly licensed.

## 9. Signature moves

Use 1–3 per clip, never all of them in a short clip.

- **Quote takeover**: the seam expands to full screen with the line set large, for 2 s.
- **Reaction freeze**: the listener's face freezes for 0.4 s with a zoom on the reaction.
- **Topic change**: the chip flips like a card when the subject changes.

## 10. Repurposing notes

- Input: a segment chosen from a long video or podcast (transcript with word timings, speaker diarisation, face tracks).
- Hook in the first 1.5 s: open on the strongest line, not on context.
- Target length 20–60 s. One idea per clip.
- Captions come from the word-timed transcript in the source language. Translations are a separate caption track, never machine-mixed into one line.

## 11. Avoid

- Black bars
- Unequal crops (one face tiny)
- Captions crossing the seam

## 12. Checklist before export

- [ ] The hook appears in the first 1.5 s
- [ ] Captions are readable on a phone at arm's length and inside the safe zones
- [ ] Indic text is shaped correctly (no broken conjuncts)
- [ ] The palette follows §4
- [ ] At most 3 signature moves
- [ ] No third-party logos, characters or copyrighted music
- [ ] The loudness target is met
