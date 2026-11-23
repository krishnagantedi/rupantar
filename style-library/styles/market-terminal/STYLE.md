# Market Terminal (मार्केट टर्मिनल): Style Prompt

> A dark trading-desk screen with tickers, green-red numbers and blinking cursors.

**Category:** Data, Money & News  ·  **Good for:** Stock market clips, Crypto and investing, Earnings reactions  ·  **Default frame:** 1080×1920 (9:16)

## 1. Essence, and what it is not

The look of a professional market terminal: black screen, monospace type, amber and green figures, panels with tickers, and a blinking cursor typing the speaker's point as a command. It's serious, fast and data-dense, but readable on a phone.

*What it is not:* Not a copy of any real terminal brand UI. Not unreadable data soup: one panel is always the focus.

## 2. Frame & safe zones

- Default 1080×1920 at 30 fps. Also render 1080×1350 (4:5) and 1080×1080 (1:1) by recomposing, not by cropping blindly.
- Keep captions and key graphics out of the top 12 % and bottom 18 % (platform UI), and the right 12 % (action buttons).
- The speaker's face, when present, sits in the upper-middle third.

## 3. Materials & rendering

- Black canvas, 1 px panel borders, monospace grid.
- The speaker appears in one panel as a video feed with a label.
- A scrolling ticker band at top. The focus panel is enlarged.

## 4. Colour

| Role | Hex |
|---|---|
| bg | `#000000` |
| amber | `#FFB000` |
| up | `#00D26A` |
| down | `#FF3B30` |
| dim | `#5C5C5C` |

Amber for UI and labels, green and red only for price moves. Brand kits may replace accent colours but must keep the style's colour logic.

## 5. Type & captions

- Monospace (JetBrains Mono / IBM Plex Mono). For Indic captions, use Noto Sans <script> in a separate caption panel.
- Captions typed out character by character.
- `<script>` = the clip's language script (Devanagari, Telugu, Tamil, Kannada, Malayalam, Bengali, Gujarati, Gurmukhi, Odia). Always render with proper shaping (HarfBuzz) so conjuncts and matras are correct.

## 6. Motion

- Numbers flip like an odometer.
- Panels open with a quick wipe and a beep.

## 7. Edit grammar

- Rapid panel switches, max 2 s per view.
- A key stat expands to full screen.

## 8. Sound

- Keyboard clicks, soft beeps, low synth pulse (original).
- Final mix at −14 LUFS integrated, true peak ≤ −1 dBTP. Music must be original or properly licensed.

## 9. Signature moves

Use 1–3 per clip, never all of them in a short clip.

- **Command prompt**: the speaker's claim is typed as a command, and the result prints below.
- **Ticker flash**: a stock symbol flashes green or red on mention (generic or fictional tickers in promos).
- **Alert box** for breaking points.

## 10. Repurposing notes

- Input: a segment chosen from a long video or podcast (transcript with word timings, speaker diarisation, face tracks).
- Hook in the first 1.5 s: open on the strongest line, not on context.
- Target length 20–60 s. One idea per clip.
- Captions come from the word-timed transcript in the source language. Translations are a separate caption track, never machine-mixed into one line.

## 11. Avoid

- Real terminal branding
- Too many panels at once
- Investment advice phrasing without disclaimers

## 12. Checklist before export

- [ ] The hook appears in the first 1.5 s
- [ ] Captions are readable on a phone at arm's length and inside the safe zones
- [ ] Indic text is shaped correctly (no broken conjuncts)
- [ ] The palette follows §4
- [ ] At most 3 signature moves
- [ ] No third-party logos, characters or copyrighted music
- [ ] The loudness target is met
