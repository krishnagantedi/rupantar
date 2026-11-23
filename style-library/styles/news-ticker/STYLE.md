# Breaking News Ticker (ब्रेकिंग न्यूज़ टिकर): Style Prompt

> The clip is packaged like a loud Indian TV news bulletin: straps, tickers and 'BREAKING'.

**Category:** Data, Money & News  ·  **Good for:** News commentary, Satire, Announcements  ·  **Default frame:** 1080×1920 (9:16)

## 1. Essence, and what it is not

The high-energy grammar of Indian 24-hour news: red 'BREAKING' straps, double tickers, headline boxes that slam in, and a 'whoosh' on every graphic. Used seriously for announcements or ironically for satire.

*What it is not:* Never a real channel's name, logo or anchor. No fake news presented as real: satire must be clearly labelled.

## 2. Frame & safe zones

- Default 1080×1920 at 30 fps. Also render 1080×1350 (4:5) and 1080×1080 (1:1) by recomposing, not by cropping blindly.
- Keep captions and key graphics out of the top 12 % and bottom 18 % (platform UI), and the right 12 % (action buttons).
- The speaker's face, when present, sits in the upper-middle third.

## 3. Materials & rendering

- The speaker in a framed window with a branded (show's own) bug in the corner.
- Bottom strap stack: headline strap, sub-strap, scrolling ticker.
- A 3D-ish metallic or glass graphic language with light sweeps.

## 4. Colour

| Role | Hex |
|---|---|
| breaking red | `#D00000` |
| strap white | `#FFFFFF` |
| navy | `#03045E` |
| gold | `#FFBA08` |

Red and navy, with gold only for the 'EXCLUSIVE' tag. Brand kits may replace accent colours but must keep the style's colour logic.

## 5. Type & captions

- Headline in condensed bold sans, Hindi and English bilingual straps.
- Ticker at 60 px per second, readable.
- `<script>` = the clip's language script (Devanagari, Telugu, Tamil, Kannada, Malayalam, Bengali, Gujarati, Gurmukhi, Odia). Always render with proper shaping (HarfBuzz) so conjuncts and matras are correct.

## 6. Motion

- Straps slide in with overshoot and a light sweep.
- 'BREAKING' tag pulses.

## 7. Edit grammar

- Headline first (hook), then the speaker, then a strap update for each point.

## 8. Sound

- News sting, whooshes, ticking clock bed (original).
- Final mix at −14 LUFS integrated, true peak ≤ −1 dBTP. Music must be original or properly licensed.

## 9. Signature moves

Use 1–3 per clip, never all of them in a short clip.

- **Breaking slam**: a red full-screen 'BREAKING' flash that resolves into the headline.
- **Split anchor**: speaker and a graphic side by side.
- **Bilingual strap**: Hindi above, English below.

## 10. Repurposing notes

- Input: a segment chosen from a long video or podcast (transcript with word timings, speaker diarisation, face tracks).
- Hook in the first 1.5 s: open on the strongest line, not on context.
- Target length 20–60 s. One idea per clip.
- Captions come from the word-timed transcript in the source language. Translations are a separate caption track, never machine-mixed into one line.

## 11. Avoid

- Real channel branding
- Unlabelled satire
- Unreadable scrolling speed

## 12. Checklist before export

- [ ] The hook appears in the first 1.5 s
- [ ] Captions are readable on a phone at arm's length and inside the safe zones
- [ ] Indic text is shaped correctly (no broken conjuncts)
- [ ] The palette follows §4
- [ ] At most 3 signature moves
- [ ] No third-party logos, characters or copyrighted music
- [ ] The loudness target is met
