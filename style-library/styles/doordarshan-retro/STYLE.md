# Doordarshan Retro TV (दूरदर्शन रेट्रो टीवी): Style Prompt

> Any clip, played back as an 80s Indian state-TV broadcast on a CRT.

**Category:** Captions & Talking Head  ·  **Good for:** Nostalgia, Comedy, Throwback brand content  ·  **Default frame:** 1080×1920 (9:16)

## 1. Essence, and what it is not

The look of 1980s national-broadcast television: a 4:3 picture inside a CRT bezel, soft scan lines, a warm cast, a station ident and a formal lower-third. The joke or the warmth comes from treating today's content with yesterday's seriousness.

*What it is not:* Not a VHS glitch filter: the picture is stable and dignified. It doesn't copy any real channel's logo. The ident is an original abstract emblem.

## 2. Frame & safe zones

- Default 1080×1920 at 30 fps. Also render 1080×1350 (4:5) and 1080×1080 (1:1) by recomposing, not by cropping blindly.
- Keep captions and key graphics out of the top 12 % and bottom 18 % (platform UI), and the right 12 % (action buttons).
- The speaker's face, when present, sits in the upper-middle third.

## 3. Materials & rendering

- The 4:3 picture sits centred in a vertical frame on a wood-grain TV cabinet, or fills the frame with a curved-glass vignette.
- Scan lines at 3 px, 12 % opacity, slight chroma bleed (1 px red offset) and a soft bloom on highlights.
- Grain at 8 %, a 50 Hz flicker at 2 % luminance.

## 4. Colour

| Role | Hex |
|---|---|
| warm cast | `#E8C9A0` |
| lower-third | `#1C3F94` |
| text | `#F7F3E8` |

Muted, warm and slightly faded. Blacks lift to #1A1A1A. Brand kits may replace accent colours but must keep the style's colour logic.

## 5. Type & captions

- Lower-third in a formal serif (or Noto Serif <script>), white on royal blue, a little letter-spaced.
- Captions are plain white with a thin black edge, centred, with no word highlight.
- `<script>` = the clip's language script (Devanagari, Telugu, Tamil, Kannada, Malayalam, Bengali, Gujarati, Gurmukhi, Odia). Always render with proper shaping (HarfBuzz) so conjuncts and matras are correct.

## 6. Motion

- Cuts only, slow and deliberate.
- Clip opens with an abstract ident (an original geometric emblem rotating in) and a 1-second tone.

## 7. Edit grammar

- Wider shots, fewer punch-ins: the camera is a studio camera.
- Ends on a 'समाप्त / The End' card.

## 8. Sound

- Voice EQ'd mid-heavy (300 Hz–3 kHz) as if through a TV speaker.
- Optional sitar/shehnai ident sting, original.
- Final mix at −14 LUFS integrated, true peak ≤ −1 dBTP. Music must be original or properly licensed.

## 9. Signature moves

Use 1–3 per clip, never all of them in a short clip.

- **Technical difficulty card**: an original 'रुकावट के लिए खेद है'-style pause card used as a comic beat.
- **Channel switch**: a static burst and click to the next clip.
- **Antenna wobble**: the picture rolls once for comic timing.

## 10. Repurposing notes

- Input: a segment chosen from a long video or podcast (transcript with word timings, speaker diarisation, face tracks).
- Hook in the first 1.5 s: open on the strongest line, not on context.
- Target length 20–60 s. One idea per clip.
- Captions come from the word-timed transcript in the source language. Translations are a separate caption track, never machine-mixed into one line.

## 11. Avoid

- Real channel logos
- Heavy glitching
- Modern bold captions

## 12. Checklist before export

- [ ] The hook appears in the first 1.5 s
- [ ] Captions are readable on a phone at arm's length and inside the safe zones
- [ ] Indic text is shaped correctly (no broken conjuncts)
- [ ] The palette follows §4
- [ ] At most 3 signature moves
- [ ] No third-party logos, characters or copyrighted music
- [ ] The loudness target is met
