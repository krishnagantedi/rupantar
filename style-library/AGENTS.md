# How to make a Rupantar clip in a style

Read this before making a clip. These instructions are for any coding agent (Claude Code, Codex, Cursor) working in this repo.

## 1. Inputs

- **Source**: a long video or podcast file, or a segment already chosen by Rupantar's clip finder.
- **Transcript**: word-level timings and speaker labels (diarisation). If missing, generate it (e.g. Whisper or an Indic ASR model) before anything else.
- **Language**: the source language decides the caption script. Translations go on a separate caption track.
- **Style**: a slug from `catalog/styles.json`. If the user gives no style, suggest 2–3 that fit the content (see each style's "Good for") and ask.
- **Brand kit** (optional): colours, logo, fonts. Brand colours replace the style's accents only. They never change its colour logic.

## 2. Steps

1. Read the chosen `styles/<slug>/STYLE.md` in full. It is the spec, so follow every section.
2. Pick the segment: 20–60 s, one idea, the strongest line in the first 1.5 s.
3. Write a short shot plan (beats, which signature moves, where captions sit) and show it before rendering if a person is reviewing.
4. Build the clip in code. Remotion (React) or FFmpeg + Python (MoviePy/PIL/Cairo) are both fine. Keep the code for each clip in `clips/<name>/` with a one-command build.
5. Render 1080×1920 first, then the 4:5 and 1:1 variants by recomposing.
6. Run the checklist at the end of the STYLE.md. Fix anything that fails before export.

## 3. Rules for every style

- Indic text is shaped with HarfBuzz (or the browser's shaper in Remotion). Never draw glyphs one code point at a time.
- Captions stay inside the safe zones (top 12 %, bottom 18 %, right 12 % stay clear).
- Loudness is −14 LUFS integrated with true peak ≤ −1 dBTP.
- No third-party logos, film or TV IP, real channel branding, or unlicensed music.
- Facts, numbers and charts must come from the source or a cited source. Never invent figures.

## 4. Adding a new style

1. Copy `styles/_template/` to `styles/<new-slug>/`.
2. Fill in every section of `STYLE.md` and every required key in `style.json` (see `schema/style.schema.json`).
3. Run `python3 tools/build_catalog.py`. It validates the style and regenerates `catalog/styles.json` and `STYLES.md`.
4. Make a 20–30 s demo clip and save its poster as `styles/<slug>/poster.jpg`.

Write every style from scratch. Don't copy or adapt text from other style libraries.
