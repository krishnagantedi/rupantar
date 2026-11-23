# Karaoke Bold Captions (कराओके बोल्ड कैप्शन): Style Prompt

> The speaker stays full-frame; every word lights up the moment it is spoken.

**Category:** Captions & Talking Head  ·  **Good for:** Podcast clips, Interviews, Motivational talks  ·  **Default frame:** 1080×1920 (9:16)

## 1. Essence, and what it is not

The talking head is the hero and the caption is the beat. Two or three words sit on screen at a time and the spoken word lights up in an accent colour. It's built for viewers watching with the sound off.

*What it is not:* Not subtitles. They're never a full sentence at the bottom and never small text. Not animated typography either: the words never fly around.

## 2. Frame & safe zones

- Default 1080×1920 at 30 fps. Also render 1080×1350 (4:5) and 1080×1080 (1:1) by recomposing, not by cropping blindly.
- Keep captions and key graphics out of the top 12 % and bottom 18 % (platform UI), and the right 12 % (action buttons).
- The speaker's face, when present, sits in the upper-middle third.

## 3. Materials & rendering

- Source video crops to 9:16 and is reframed on the active speaker's face (face-tracked crop, eased with about a 0.4 s lag so it never jitters).
- Caption block: heavy sans (Poppins Black / Noto Sans <script> Black), with a 6–8 px dark stroke plus a soft shadow so it reads on any background.
- No boxes or pills behind the text unless the background is very busy. In that case use a 70 % black rounded box.

## 4. Colour

| Role | Hex |
|---|---|
| text | `#FFFFFF` |
| active word | `#FFD400` |
| stroke | `#000000` |
| alt accent | `#29E07A` |

One accent per clip. Yellow is the default. Green is for money or positive words, and red only for warnings. Brand kits may replace accent colours but must keep the style's colour logic.

## 5. Type & captions

- Caption size about 7 % of frame height. Never more than 2 lines.
- The caption block sits in the lower-middle third, above the platform UI safe zone (bottom 18 %).
- Indic scripts: use the Noto Sans family for the script with matching weight. Keep conjuncts (संयुक्ताक्षर) intact and never break a word mid-cluster.
- `<script>` = the clip's language script (Devanagari, Telugu, Tamil, Kannada, Malayalam, Bengali, Gujarati, Gurmukhi, Odia). Always render with proper shaping (HarfBuzz) so conjuncts and matras are correct.

## 6. Motion

- The active word pops in at 100 → 112 → 100 % over 120 ms.
- A new caption group cuts in. It doesn't fade.
- Emoji, at most one per 5 s, sits beside a keyword and bounces once.

## 7. Edit grammar

- Remove silences longer than 0.35 s (jump cuts allowed).
- Punch-in 110 % on emphasis lines, and back out on the next sentence.
- The first 1.5 s must contain the hook line in captions.

## 8. Sound

- Original voice, levelled to −14 LUFS.
- Optional low bed under −28 dB. Swoosh only on punch-ins.
- Final mix at −14 LUFS integrated, true peak ≤ −1 dBTP. Music must be original or properly licensed.

## 9. Signature moves

Use 1–3 per clip, never all of them in a short clip.

- **Keyword slam**: one important word fills the width for 0.5 s.
- **Number count-up**: when a number is spoken it ticks up to its value.
- **Speaker label** chip at first appearance: name + one-line role.

## 10. Repurposing notes

- Input: a segment chosen from a long video or podcast (transcript with word timings, speaker diarisation, face tracks).
- Hook in the first 1.5 s: open on the strongest line, not on context.
- Target length 20–60 s. One idea per clip.
- Captions come from the word-timed transcript in the source language. Translations are a separate caption track, never machine-mixed into one line.

## 11. Avoid

- Covering the speaker's mouth
- More than one accent colour
- Captions that lag the voice by more than 80 ms

## 12. Checklist before export

- [ ] The hook appears in the first 1.5 s
- [ ] Captions are readable on a phone at arm's length and inside the safe zones
- [ ] Indic text is shaped correctly (no broken conjuncts)
- [ ] The palette follows §4
- [ ] At most 3 signature moves
- [ ] No third-party logos, characters or copyrighted music
- [ ] The loudness target is met
