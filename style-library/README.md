# Rupantar Style Library (रूपांतर स्टाइल लाइब्रेरी)

Visual styles for turning long videos and podcasts into short-form clips in Indian languages. Each style is a complete spec an AI coding agent can follow to build a clip in code: frame and safe zones, materials, palette, captions in Indic scripts, motion, editing, sound, signature moves and an export checklist.

**24 styles in 6 categories.** The full list is in [STYLES.md](STYLES.md).

| Category | Styles |
|---|---|
| Captions & Talking Head | Karaoke Bold · Podcast Split · Doordarshan Retro TV · Minimal Quote Card |
| Indian Folk & Craft | Madhubani · Warli · Kalamkari · Pattachitra · Gond · Truck Art · Rangoli |
| Cinema & Pop | Hand-painted Film Poster · Old Cinema Title Cards · Desi Comic Panels |
| Data, Money & News | Bahi-Khata Ledger · Chart Pop · Market Terminal · Breaking News Ticker |
| Modern Social | Sticker Scrapbook · Neon Chai Tapri · Paper Cut-out Stop-motion |
| Explainers & Classroom | School Blackboard · Whiteboard Marker · India Map Explainer |

## Layout

```
styles/<slug>/STYLE.md     the style prompt (the spec an agent follows)
styles/<slug>/style.json   metadata for the app: name, palette, uses, moves
styles/_template/          copy this to add a style
schema/                    style.json schema + category list
catalog/styles.json        generated catalog the Rupantar app reads for its style picker
STYLES.md                  generated human index
tools/build_catalog.py     validates styles and regenerates the catalog
AGENTS.md / CLAUDE.md      how an agent makes a clip and adds a style
```

## Use it

**With Claude Code:** clone the repo, open it with `claude`, and ask:

> Make a 40-second clip in the **bahi-khata** style from `input/episode12.mp4`, 14:05–14:50, Hindi captions.

**In the Rupantar app:** load `catalog/styles.json` to populate the style picker. When a user picks a style, pass that style's `STYLE.md` to the rendering agent with the segment, transcript and brand kit.

**Add a style:** see AGENTS.md §4, then run `python3 tools/build_catalog.py`.

## Roadmap

- [ ] A Remotion renderer with shared components (captions with Indic shaping, safe zones, speaker reframing).
- [ ] A demo clip and poster for each style.
- [ ] Display names in Telugu, Tamil, Kannada, Bengali and Marathi.
- [ ] Grow to around 60 styles (regional folk forms, festival packs, creator-niche packs).

## Licence

Proprietary. © 2026 Rupantar. All rights reserved. Every style is original work written for Rupantar, and none of it is copied or adapted from third-party style libraries.
