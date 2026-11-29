# Graph Report - rupantar  (2026-11-29)

## Corpus Check
- 258 files · ~231,089 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 7 file(s) not represented in the graph (top: (none) 5, .example 1, .ico 1)

## Summary
- 2361 nodes · 7376 edges · 98 communities (89 shown, 9 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 170 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `bdf67573`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- motionPainter
- motionPaint.ts
- data.ts
- createAdmin
- youtube.ts
- CaptionEditor.tsx
- store.ts
- [id]/voice/route.ts
- createClient
- package.json
- styles.ts
- media.ts
- NewView.tsx
- icons.tsx
- tts.ts
- sarvam.ts
- generation.ts
- 20261118000000_init.sql
- prefs.tsx
- with
- explainer.ts
- isApp
- ui.tsx
- referenceStyle.ts
- FormulaEditor.tsx
- ProjectView.tsx
- clips.ts
- paint.ts
- steps
- hyperframes.ts
- captionPainter
- devDependencies
- clamp
- drawPerson
- Outside video tools: what Rupantar uses from them
- LayerKit.tsx
- WebVideos.tsx
- compilerOptions
- hyperframes/route.ts
- ClipMaker.tsx
- ClipsPlugin
- STYLES.md
- composePaint.ts
- drawIcon
- Bahi-Khata Ledger (बही-खाता): Style Prompt
- School Blackboard (स्कूल ब्लैकबोर्ड): Style Prompt
- Hand-painted Film Poster (हाथ से पेंट किया फ़िल्म पोस्टर): Style Prompt
- Chart Pop (चार्ट पॉप): Style Prompt
- Paper Cut-out Stop-motion (कागज़ कट-आउट स्टॉप-मोशन): Style Prompt
- Desi Comic Panels (देसी कॉमिक पैनल): Style Prompt
- Doordarshan Retro TV (दूरदर्शन रेट्रो टीवी): Style Prompt
- Gond Dot & Dash (गोंड चित्रकला): Style Prompt
- Karaoke Bold Captions (कराओके बोल्ड कैप्शन): Style Prompt
- Madhubani Line Art (मधुबनी चित्रकला): Style Prompt
- Market Terminal (मार्केट टर्मिनल): Style Prompt
- Neon Chai Tapri Night (नियॉन चाय टपरी): Style Prompt
- Breaking News Ticker (ब्रेकिंग न्यूज़ टिकर): Style Prompt
- Pattachitra Scroll (पट्टचित्र): Style Prompt
- Podcast Split Screen (पॉडकास्ट स्प्लिट स्क्रीन): Style Prompt
- Minimal Quote Card (मिनिमल कोट कार्ड): Style Prompt
- Rangoli Motion (रंगोली मोशन): Style Prompt
- Old Cinema Title Cards (पुराने सिनेमा टाइटल कार्ड): Style Prompt
- Sticker Scrapbook Collage (स्टिकर स्क्रैपबुक कोलाज): Style Prompt
- <Style Name> (<हिंदी नाम>): Style Prompt
- Indian Truck Art (ट्रक आर्ट): Style Prompt
- Whiteboard Marker Explainer (व्हाइटबोर्ड मार्कर एक्सप्लेनर): Style Prompt
- Kalamkari Pen Painting (कलमकारी): Style Prompt
- India Map Explainer (भारत नक्शा एक्सप्लेनर): Style Prompt
- Warli Stick Figures (वारली चित्रकला): Style Prompt
- voiceSample.ts
- LegalPage.tsx
- react
- How to make a Rupantar clip in a style
- signature_moves
- build_catalog.py
- ScreenSkeleton
- makeClip
- scripts
- style.schema.json
- additionalProperties
- properties
- README.md
- app_look
- slug
- AGENTS.md
- category
- default_size
- en
- hi
- line
- num
- preview
- vercel.json
- hyperframes/README.md
- @capacitor/cli

## God Nodes (most connected - your core abstractions)
1. `motionPainter()` - 248 edges
2. `scene()` - 188 edges
3. `text()` - 188 edges
4. `clamp()` - 178 edges
5. `mainOf()` - 170 edges
6. `plain()` - 169 edges
7. `rise()` - 162 edges
8. `rgba()` - 138 edges
9. `soft()` - 130 edges
10. `lay()` - 125 edges

## Surprising Connections (you probably didn't know these)
- `video-shotcraft` --references--> `flyline()`  [INFERRED]
  third_party/video-shotcraft/NOTICE.md → src/lib/web/motionPaint.ts
- `video-shotcraft` --references--> `fracture()`  [INFERRED]
  third_party/video-shotcraft/NOTICE.md → src/lib/web/motionPaint.ts
- `video-shotcraft` --references--> `letterspace()`  [INFERRED]
  third_party/video-shotcraft/NOTICE.md → src/lib/web/motionPaint.ts
- `video-shotcraft` --references--> `oscilloscope()`  [INFERRED]
  third_party/video-shotcraft/NOTICE.md → src/lib/web/motionPaint.ts
- `post()` --indirect_call--> `token()`  [INFERRED]
  src/app/(tabs)/videos/page.tsx → src/app/api/youtube/posts/route.ts

## Import Cycles
- None detected.

## Communities (98 total, 9 thin omitted)

### Community 0 - "motionPainter"
Cohesion: 0.07
Nodes (260): soft(), clamp(), mix(), motionPainter(), animeImpact(), draw(), attentionBounce(), auroraFlip() (+252 more)

### Community 1 - "motionPaint.ts"
Cohesion: 0.09
Nodes (33): FontSpec, AiVideoError, allScenes(), one(), b64ToBytes(), illustrations(), makeExplainer(), sceneImage() (+25 more)

### Community 2 - "data.ts"
Cohesion: 0.09
Nodes (36): NewVideo(), Plan(), PAID, PlanView(), Home(), Projects(), ATTENTION, Card() (+28 more)

### Community 3 - "createAdmin"
Cohesion: 0.07
Nodes (72): server-only, maxDuration, Picks, POST(), Lines, maxDuration, NAMES, POST() (+64 more)

### Community 4 - "youtube.ts"
Cohesion: 0.09
Nodes (42): GET(), clock(), monthStart(), POST(), POST(), DELETE(), failed(), GET() (+34 more)

### Community 5 - "CaptionEditor.tsx"
Cohesion: 0.09
Nodes (30): accentOf(), CAPTION_TYPES, CaptionEditor(), onPointerDown(), onPointerMove(), toggle(), update(), CaptionPreview() (+22 more)

### Community 6 - "store.ts"
Cohesion: 0.08
Nodes (53): maxDuration, POST(), GET(), GET(), DELETE(), GET(), GET(), GET() (+45 more)

### Community 7 - "[id]/voice/route.ts"
Cohesion: 0.04
Nodes (74): maxDuration, POST(), direct(), fallbackPlan(), iconFor(), LangId, BoxPx, checkComp() (+66 more)

### Community 8 - "createClient"
Cohesion: 0.08
Nodes (38): nextConfig, next, @vercel/blob, DELETE(), POST(), POST(), DELETE(), PATCH() (+30 more)

### Community 9 - "package.json"
Cohesion: 0.06
Nodes (42): dependencies, aws4fetch@^1.0.20, @aws-sdk/s3-request-presigner@^3.1146.0, @capacitor/app@^8.1.2, @capacitor/browser@^8.0.5, @fontsource-variable/anek-devanagari@^5.3.0, @fontsource-variable/anek-latin@^5.3.0, @fontsource-variable/anek-tamil@^5.3.0 (+34 more)

### Community 10 - "styles.ts"
Cohesion: 0.09
Nodes (27): DEMO, LookMotion(), face(), FACES, fam(), LookPicker(), LookSample(), renderDoc() (+19 more)

### Community 11 - "media.ts"
Cohesion: 0.08
Nodes (27): mediabunny@^1.66.2, mediabunny, CapEdit, joinsOf(), Music, Detector, Face, FaceTrack (+19 more)

### Community 12 - "NewView.tsx"
Cohesion: 0.11
Nodes (24): EXT_BY_TYPE, NewView(), start(), noop(), Picked, readDuration(), Stage, STYLE_LABEL (+16 more)

### Community 13 - "icons.tsx"
Cohesion: 0.13
Nodes (32): ShortRow(), TABS, TabsLayout(), Profile(), STYLE_LABEL, IconBell(), IconChart(), IconChevron() (+24 more)

### Community 14 - "tts.ts"
Cohesion: 0.16
Nodes (21): DELETE(), maxDuration, POST(), createVoice(), cutsByHearing(), deleteVoice(), geminiWav(), KEY() (+13 more)

### Community 15 - "sarvam.ts"
Cohesion: 0.14
Nodes (25): POST(), maxDuration, POST(), POST(), maxDuration, POST(), AUDIO_TYPES, audioContentType() (+17 more)

### Community 16 - "generation.ts"
Cohesion: 0.08
Nodes (48): maxDuration, POST(), ask(), asOwner(), bestSpan(), cleanHashtags(), EMPTY_TAGS, englishLetters() (+40 more)

### Community 17 - "20261118000000_init.sql"
Cohesion: 0.08
Nodes (32): generations_project, generations_user, on_auth_user_created, profiles_updated_at, projects_updated_at, projects_user_created, public.generations, public.handle_new_user() (+24 more)

### Community 18 - "prefs.tsx"
Cohesion: 0.10
Nodes (23): LanguagePage(), LanguagePicker(), finish(), next(), STYLE_EXAMPLES, HeroArt(), Welcome(), PASSAGE (+15 more)

### Community 19 - "with"
Cohesion: 0.06
Nodes (31): runs-on, steps, VERSION_CODE, jobs, apk, name, on, push (+23 more)

### Community 20 - "explainer.ts"
Cohesion: 0.06
Nodes (55): zod, Brief, maxDuration, POST(), clock(), maxDuration, monthStart(), POST() (+47 more)

### Community 21 - "isApp"
Cohesion: 0.08
Nodes (26): @capacitor/core@^8.6.2, @supabase/ssr@^0.12.7, @capacitor/browser, @capacitor/core, @supabase/ssr, metadata, RootLayout(), viewport (+18 more)

### Community 22 - "ui.tsx"
Cohesion: 0.15
Nodes (16): STYLE_LABEL, greeting(), HomeView(), IconLink(), IconUpload(), STATUS, StatusPill(), Thumb() (+8 more)

### Community 23 - "referenceStyle.ts"
Cohesion: 0.24
Nodes (10): maxDuration, POST(), FEELS, prompt(), ReferenceStyle, Result, studyReference(), youtubeLink() (+2 more)

### Community 24 - "FormulaEditor.tsx"
Cohesion: 0.08
Nodes (45): Formulas(), metadata, Stage, CaptionMark(), FormulaArt(), GLYPH, CardAction, FormulaCard() (+37 more)

### Community 25 - "ProjectView.tsx"
Cohesion: 0.09
Nodes (35): Actions(), copy(), Failed(), NeedsUpload(), ProjectView(), Ready(), download(), exportSrt() (+27 more)

### Community 26 - "clips.ts"
Cohesion: 0.08
Nodes (46): ago(), canPost(), ChangeBox(), go(), GAPS, IDEAS, localInput(), nextSlot() (+38 more)

### Community 27 - "paint.ts"
Cohesion: 0.08
Nodes (28): Composer, composer(), drawMedia(), drawText(), videoFrame(), Ctx, ease(), Media (+20 more)

### Community 28 - "steps"
Cohesion: 0.07
Nodes (26): default, description, options, required, type, action, jobs, renderer (+18 more)

### Community 29 - "hyperframes.ts"
Cohesion: 0.14
Nodes (16): assemble(), buildProject(), checkScene(), fontFile(), fontFiles(), HF_VERSION, Line, palette() (+8 more)

### Community 30 - "captionPainter"
Cohesion: 0.36
Nodes (8): accentOf(), captionPainter(), backOut(), drawToken(), ease(), layout(), spotFor(), luminance()

### Community 31 - "devDependencies"
Cohesion: 0.10
Nodes (20): eslintConfig, devDependencies, @capacitor/android@^8.6.2, eslint@^9, eslint-config-next@16.4.6, tailwindcss@4.3.3, @tailwindcss/turbopack@4.3.3, @types/node@^20 (+12 more)

### Community 32 - "clamp"
Cohesion: 0.22
Nodes (34): back(), clamp(), easeOut(), explainerPainter(), accentA(), arrive(), boldFont(), camOf() (+26 more)

### Community 33 - "drawPerson"
Cohesion: 0.27
Nodes (21): clamp01(), countUp(), Ctx, drawPerson(), chart(), drawIcon(), endpoint(), fit() (+13 more)

### Community 35 - "LayerKit.tsx"
Cohesion: 0.10
Nodes (18): AddLayers(), FITS, LayerInspector(), LayerLanes(), move(), ms(), mediaLength(), PreviewLayers() (+10 more)

### Community 36 - "WebVideos.tsx"
Cohesion: 0.14
Nodes (21): CloudList(), Item, useObjectUrl(), WebVideos(), when(), IconDownload(), IconPlay(), CloudVideo (+13 more)

### Community 38 - "compilerOptions"
Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+10 more)

### Community 39 - "hyperframes/route.ts"
Cohesion: 0.18
Nodes (11): @hyperframes/aws-lambda, clean(), configured(), credentials(), GET(), Job, maxDuration, me() (+3 more)

### Community 40 - "ClipMaker.tsx"
Cohesion: 0.07
Nodes (47): AiStyle, ClipMaker(), chooseVideo(), knownVideo(), makeAi(), makeClip(), openEditor(), reviewScenes() (+39 more)

### Community 43 - "STYLES.md"
Cohesion: 0.12
Nodes (12): Layout, Licence, Roadmap, Rupantar Style Library (रूपांतर स्टाइल लाइब्रेरी), Use it, Captions & Talking Head, Cinema & Pop, Data, Money & News (+4 more)

### Community 44 - "composePaint.ts"
Cohesion: 0.08
Nodes (36): clock(), CompStill(), LOOK_NAMES, PersonMoment, plainMain(), SceneBadge, SceneLine, ScenePlan (+28 more)

### Community 47 - "drawIcon"
Cohesion: 0.22
Nodes (4): C, drawIcon(), arc(), oval()

### Community 48 - "Bahi-Khata Ledger (बही-खाता): Style Prompt"
Cohesion: 0.14
Nodes (13): 10. Repurposing notes, 11. Avoid, 12. Checklist before export, 1. Essence, and what it is not, 2. Frame & safe zones, 3. Materials & rendering, 4. Colour, 5. Type & captions (+5 more)

### Community 49 - "School Blackboard (स्कूल ब्लैकबोर्ड): Style Prompt"
Cohesion: 0.14
Nodes (13): 10. Repurposing notes, 11. Avoid, 12. Checklist before export, 1. Essence, and what it is not, 2. Frame & safe zones, 3. Materials & rendering, 4. Colour, 5. Type & captions (+5 more)

### Community 50 - "Hand-painted Film Poster (हाथ से पेंट किया फ़िल्म पोस्टर): Style Prompt"
Cohesion: 0.14
Nodes (13): 10. Repurposing notes, 11. Avoid, 12. Checklist before export, 1. Essence, and what it is not, 2. Frame & safe zones, 3. Materials & rendering, 4. Colour, 5. Type & captions (+5 more)

### Community 51 - "Chart Pop (चार्ट पॉप): Style Prompt"
Cohesion: 0.14
Nodes (13): 10. Repurposing notes, 11. Avoid, 12. Checklist before export, 1. Essence, and what it is not, 2. Frame & safe zones, 3. Materials & rendering, 4. Colour, 5. Type & captions (+5 more)

### Community 52 - "Paper Cut-out Stop-motion (कागज़ कट-आउट स्टॉप-मोशन): Style Prompt"
Cohesion: 0.14
Nodes (13): 10. Repurposing notes, 11. Avoid, 12. Checklist before export, 1. Essence, and what it is not, 2. Frame & safe zones, 3. Materials & rendering, 4. Colour, 5. Type & captions (+5 more)

### Community 53 - "Desi Comic Panels (देसी कॉमिक पैनल): Style Prompt"
Cohesion: 0.14
Nodes (13): 10. Repurposing notes, 11. Avoid, 12. Checklist before export, 1. Essence, and what it is not, 2. Frame & safe zones, 3. Materials & rendering, 4. Colour, 5. Type & captions (+5 more)

### Community 54 - "Doordarshan Retro TV (दूरदर्शन रेट्रो टीवी): Style Prompt"
Cohesion: 0.14
Nodes (13): 10. Repurposing notes, 11. Avoid, 12. Checklist before export, 1. Essence, and what it is not, 2. Frame & safe zones, 3. Materials & rendering, 4. Colour, 5. Type & captions (+5 more)

### Community 55 - "Gond Dot & Dash (गोंड चित्रकला): Style Prompt"
Cohesion: 0.14
Nodes (13): 10. Repurposing notes, 11. Avoid, 12. Checklist before export, 1. Essence, and what it is not, 2. Frame & safe zones, 3. Materials & rendering, 4. Colour, 5. Type & captions (+5 more)

### Community 56 - "Karaoke Bold Captions (कराओके बोल्ड कैप्शन): Style Prompt"
Cohesion: 0.14
Nodes (13): 10. Repurposing notes, 11. Avoid, 12. Checklist before export, 1. Essence, and what it is not, 2. Frame & safe zones, 3. Materials & rendering, 4. Colour, 5. Type & captions (+5 more)

### Community 57 - "Madhubani Line Art (मधुबनी चित्रकला): Style Prompt"
Cohesion: 0.14
Nodes (13): 10. Repurposing notes, 11. Avoid, 12. Checklist before export, 1. Essence, and what it is not, 2. Frame & safe zones, 3. Materials & rendering, 4. Colour, 5. Type & captions (+5 more)

### Community 58 - "Market Terminal (मार्केट टर्मिनल): Style Prompt"
Cohesion: 0.14
Nodes (13): 10. Repurposing notes, 11. Avoid, 12. Checklist before export, 1. Essence, and what it is not, 2. Frame & safe zones, 3. Materials & rendering, 4. Colour, 5. Type & captions (+5 more)

### Community 59 - "Neon Chai Tapri Night (नियॉन चाय टपरी): Style Prompt"
Cohesion: 0.14
Nodes (13): 10. Repurposing notes, 11. Avoid, 12. Checklist before export, 1. Essence, and what it is not, 2. Frame & safe zones, 3. Materials & rendering, 4. Colour, 5. Type & captions (+5 more)

### Community 60 - "Breaking News Ticker (ब्रेकिंग न्यूज़ टिकर): Style Prompt"
Cohesion: 0.14
Nodes (13): 10. Repurposing notes, 11. Avoid, 12. Checklist before export, 1. Essence, and what it is not, 2. Frame & safe zones, 3. Materials & rendering, 4. Colour, 5. Type & captions (+5 more)

### Community 61 - "Pattachitra Scroll (पट्टचित्र): Style Prompt"
Cohesion: 0.15
Nodes (13): 10. Repurposing notes, 11. Avoid, 12. Checklist before export, 1. Essence, and what it is not, 2. Frame & safe zones, 3. Materials & rendering, 4. Colour, 5. Type & captions (+5 more)

### Community 62 - "Podcast Split Screen (पॉडकास्ट स्प्लिट स्क्रीन): Style Prompt"
Cohesion: 0.14
Nodes (13): 10. Repurposing notes, 11. Avoid, 12. Checklist before export, 1. Essence, and what it is not, 2. Frame & safe zones, 3. Materials & rendering, 4. Colour, 5. Type & captions (+5 more)

### Community 63 - "Minimal Quote Card (मिनिमल कोट कार्ड): Style Prompt"
Cohesion: 0.14
Nodes (13): 10. Repurposing notes, 11. Avoid, 12. Checklist before export, 1. Essence, and what it is not, 2. Frame & safe zones, 3. Materials & rendering, 4. Colour, 5. Type & captions (+5 more)

### Community 64 - "Rangoli Motion (रंगोली मोशन): Style Prompt"
Cohesion: 0.14
Nodes (13): 10. Repurposing notes, 11. Avoid, 12. Checklist before export, 1. Essence, and what it is not, 2. Frame & safe zones, 3. Materials & rendering, 4. Colour, 5. Type & captions (+5 more)

### Community 65 - "Old Cinema Title Cards (पुराने सिनेमा टाइटल कार्ड): Style Prompt"
Cohesion: 0.14
Nodes (13): 10. Repurposing notes, 11. Avoid, 12. Checklist before export, 1. Essence, and what it is not, 2. Frame & safe zones, 3. Materials & rendering, 4. Colour, 5. Type & captions (+5 more)

### Community 66 - "Sticker Scrapbook Collage (स्टिकर स्क्रैपबुक कोलाज): Style Prompt"
Cohesion: 0.15
Nodes (13): 10. Repurposing notes, 11. Avoid, 12. Checklist before export, 1. Essence, and what it is not, 2. Frame & safe zones, 3. Materials & rendering, 4. Colour, 5. Type & captions (+5 more)

### Community 67 - "<Style Name> (<हिंदी नाम>): Style Prompt"
Cohesion: 0.14
Nodes (13): 10. Repurposing notes, 11. Avoid, 12. Checklist before export, 1. Essence, and what it is not, 2. Frame & safe zones, 3. Materials & rendering, 4. Colour, 5. Type & captions (+5 more)

### Community 68 - "Indian Truck Art (ट्रक आर्ट): Style Prompt"
Cohesion: 0.15
Nodes (13): 10. Repurposing notes, 11. Avoid, 12. Checklist before export, 1. Essence, and what it is not, 2. Frame & safe zones, 3. Materials & rendering, 4. Colour, 5. Type & captions (+5 more)

### Community 69 - "Whiteboard Marker Explainer (व्हाइटबोर्ड मार्कर एक्सप्लेनर): Style Prompt"
Cohesion: 0.14
Nodes (13): 10. Repurposing notes, 11. Avoid, 12. Checklist before export, 1. Essence, and what it is not, 2. Frame & safe zones, 3. Materials & rendering, 4. Colour, 5. Type & captions (+5 more)

### Community 70 - "Kalamkari Pen Painting (कलमकारी): Style Prompt"
Cohesion: 0.14
Nodes (13): 10. Repurposing notes, 11. Avoid, 12. Checklist before export, 1. Essence, and what it is not, 2. Frame & safe zones, 3. Materials & rendering, 4. Colour, 5. Type & captions (+5 more)

### Community 71 - "India Map Explainer (भारत नक्शा एक्सप्लेनर): Style Prompt"
Cohesion: 0.14
Nodes (13): 10. Repurposing notes, 11. Avoid, 12. Checklist before export, 1. Essence, and what it is not, 2. Frame & safe zones, 3. Materials & rendering, 4. Colour, 5. Type & captions (+5 more)

### Community 72 - "Warli Stick Figures (वारली चित्रकला): Style Prompt"
Cohesion: 0.14
Nodes (13): 10. Repurposing notes, 11. Avoid, 12. Checklist before export, 1. Essence, and what it is not, 2. Frame & safe zones, 3. Materials & rendering, 4. Colour, 5. Type & captions (+5 more)

### Community 73 - "voiceSample.ts"
Cohesion: 0.29
Nodes (8): chooseFile(), takeSample(), bestStart(), lengthOf(), mono(), SAMPLE_SEC, sampleFrom(), track()

### Community 75 - "LegalPage.tsx"
Cohesion: 0.36
Nodes (6): metadata, Privacy(), metadata, Terms(), IconBack(), LegalPage()

### Community 76 - "react"
Cohesion: 0.19
Nodes (11): react, fetchPosts(), local(), Post, state(), when(), YouTubePosts(), Sheet() (+3 more)

### Community 77 - "How to make a Rupantar clip in a style"
Cohesion: 0.29
Nodes (5): 1. Inputs, 2. Steps, 3. Rules for every style, 4. Adding a new style, How to make a Rupantar clip in a style

### Community 78 - "signature_moves"
Cohesion: 0.29
Nodes (7): type, signature_moves, uses, items, type, items, type

### Community 81 - "ScreenSkeleton"
Cohesion: 0.60
Nodes (3): Loading(), Loading(), ScreenSkeleton()

### Community 82 - "makeClip"
Cohesion: 0.28
Nodes (9): clock(), Timeline(), msAt(), onMove(), editedLength(), keptOf(), removeAt(), splitAt() (+1 more)

### Community 83 - "scripts"
Cohesion: 0.40
Nodes (5): scripts, build, dev, lint, start

### Community 85 - "style.schema.json"
Cohesion: 0.40
Nodes (4): required, $schema, title, type

### Community 86 - "additionalProperties"
Cohesion: 0.40
Nodes (5): pattern, type, additionalProperties, type, palette

### Community 87 - "properties"
Cohesion: 0.40
Nodes (5): type, type, properties, category_en, fps

### Community 88 - "README.md"
Cohesion: 0.40
Nodes (4): Deploy on Vercel, Getting Started, Learn More, Saving AI-assistant tokens with Graphify

### Community 89 - "app_look"
Cohesion: 0.50
Nodes (4): description, required, type, app_look

### Community 90 - "slug"
Cohesion: 0.50
Nodes (4): slug, description, pattern, type

### Community 93 - "category"
Cohesion: 0.67
Nodes (3): description, type, category

### Community 94 - "default_size"
Cohesion: 0.67
Nodes (3): pattern, type, default_size

### Community 95 - "en"
Cohesion: 0.67
Nodes (3): description, type, en

### Community 96 - "hi"
Cohesion: 0.67
Nodes (3): description, type, hi

### Community 97 - "line"
Cohesion: 0.67
Nodes (3): description, type, line

### Community 98 - "num"
Cohesion: 0.67
Nodes (3): description, type, num

### Community 99 - "preview"
Cohesion: 0.67
Nodes (3): description, type, preview

### Community 107 - "@capacitor/cli"
Cohesion: 0.50
Nodes (3): config, @capacitor/cli@^8.6.2, @capacitor/cli

## Knowledge Gaps
- **9 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `next` connect `createClient` to `data.ts`, `createAdmin`, `youtube.ts`, `store.ts`, `[id]/voice/route.ts`, `package.json`, `NewView.tsx`, `icons.tsx`, `tts.ts`, `sarvam.ts`, `generation.ts`, `prefs.tsx`, `explainer.ts`, `isApp`, `ui.tsx`, `referenceStyle.ts`, `FormulaEditor.tsx`, `ProjectView.tsx`, `clips.ts`, `WebVideos.tsx`, `hyperframes/route.ts`, `ClipMaker.tsx`, `LegalPage.tsx`?**
  _High betweenness centrality (0.086) - this node is a cross-community bridge._
- **Should `motionPainter` be split into smaller, more focused modules?**
  _Cohesion score 0.06839389321141146 - nodes in this community are weakly interconnected._
- **Why does `soft()` connect `motionPainter` to `createAdmin`, `store.ts`?**
  _High betweenness centrality (0.068) - this node is a cross-community bridge._
- **Should `motionPaint.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.08558558558558559 - nodes in this community are weakly interconnected._
- **Why does `motionPainter()` connect `motionPainter` to `motionPaint.ts`, `paint.ts`, `drawIcon`?**
  _High betweenness centrality (0.063) - this node is a cross-community bridge._
- **Should `data.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.09435707678075855 - nodes in this community are weakly interconnected._
- **Should `createAdmin` be split into smaller, more focused modules?**
  _Cohesion score 0.06537282941777324 - nodes in this community are weakly interconnected._