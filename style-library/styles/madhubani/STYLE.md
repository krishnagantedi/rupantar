# Madhubani Line Art (मधुबनी चित्रकला): Style Prompt

> The story is drawn as a Mithila painting: double outlines, filled patterns, no empty space.

**Category:** Indian Folk & Craft  ·  **Good for:** Mythology, Culture & heritage, Wedding and festival content  ·  **Default frame:** 1080×1920 (9:16)

## 1. Essence, and what it is not

A folk painting style from Mithila: every figure has a bold double outline, every space is filled with fine hatching, fish, leaves or sun motifs, and faces are in profile with large eyes. Rupantar uses it for illustrated explainers and story clips cut from narrated videos.

*What it is not:* Not a photo filter over video. Not random 'ethnic' patterns: the motifs are drawn with Mithila logic (borders, nature symbols, hatching).

## 2. Frame & safe zones

- Default 1080×1920 at 30 fps. Also render 1080×1350 (4:5) and 1080×1080 (1:1) by recomposing, not by cropping blindly.
- Keep captions and key graphics out of the top 12 % and bottom 18 % (platform UI), and the right 12 % (action buttons).
- The speaker's face, when present, sits in the upper-middle third.

## 3. Materials & rendering

- Handmade-paper ground with uneven edges.
- Every shape has a double black outline with fine parallel hatching between the lines.
- Figures in profile, eyes large and almond-shaped, hands stylised. Borders of repeating leaves, fish or lotus around the frame.

## 4. Colour

| Role | Hex |
|---|---|
| paper | `#F3E5C8` |
| black | `#141414` |
| vermilion | `#D7301F` |
| turmeric | `#F2B705` |
| leaf | `#2E8B57` |
| indigo | `#2B3A8C` |

Flat natural-pigment colours with no gradients. Each region gets one colour, and hatching adds the texture. Brand kits may replace accent colours but must keep the style's colour logic.

## 5. Type & captions

- Captions in a hand-lettered feel (Noto Sans <script> Bold), black on a paper banner at the bottom.
- Title inside a decorated border panel.
- `<script>` = the clip's language script (Devanagari, Telugu, Tamil, Kannada, Malayalam, Bengali, Gujarati, Gurmukhi, Odia). Always render with proper shaping (HarfBuzz) so conjuncts and matras are correct.

## 6. Motion

- Lines draw themselves stroke by stroke, then colours flood in region by region.
- Figures move in small, flat, puppet-like steps, never with smooth 3D rotation.
- A border frame builds clockwise at the start.

## 7. Edit grammar

- Each sentence of narration gets one painted tableau.
- Transitions follow the border: a lotus vine grows across and the next scene appears.

## 8. Sound

- Narration over folk instruments: dholak, flute, harmonium (original or licensed).
- Final mix at −14 LUFS integrated, true peak ≤ −1 dBTP. Music must be original or properly licensed.

## 9. Signature moves

Use 1–3 per clip, never all of them in a short clip.

- **Border build**: the frame's border paints itself in before the story starts.
- **Fish-and-sun ornaments** bloom in empty corners as the scene fills.
- **Hatching fill**: a region fills with fine lines in rhythm with the voice.

## 10. Repurposing notes

- Input: a segment chosen from a long video or podcast (transcript with word timings, speaker diarisation, face tracks).
- Hook in the first 1.5 s: open on the strongest line, not on context.
- Target length 20–60 s. One idea per clip.
- Captions come from the word-timed transcript in the source language. Translations are a separate caption track, never machine-mixed into one line.

## 11. Avoid

- Empty space (the style hates it)
- 3D shading
- Neon colours

## 12. Checklist before export

- [ ] The hook appears in the first 1.5 s
- [ ] Captions are readable on a phone at arm's length and inside the safe zones
- [ ] Indic text is shaped correctly (no broken conjuncts)
- [ ] The palette follows §4
- [ ] At most 3 signature moves
- [ ] No third-party logos, characters or copyrighted music
- [ ] The loudness target is met
