# Graph Report - rupantar  (2026-11-29)

## Corpus Check
- 254 files · ~229,088 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 7 file(s) not represented in the graph (top: (none) 5, .example 1, .ico 1)

## Summary
- 2339 nodes · 7323 edges · 108 communities (99 shown, 9 thin omitted)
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
- dependencies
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
- ReviewView.tsx
- llm.ts
- FormulaEditor.tsx
- ProjectView.tsx
- videos/page.tsx
- paint.ts
- steps
- hyperframes.ts
- captionPainter
- package.json
- clamp
- drawPerson
- clips.ts
- LayerKit.tsx
- WebVideos.tsx
- idea/route.ts
- compilerOptions
- hyperframes/route.ts
- ClipMaker.tsx
- ClipsPlugin
- ApplySheet.tsx
- STYLES.md
- composePaint.ts
- explainerPainter
- faces.ts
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
- composer
- sign-in/page.tsx
- react
- How to make a Rupantar clip in a style
- signature_moves
- build_catalog.py
- @supabase/ssr
- ScreenSkeleton
- keptOf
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
- uploads.ts
- FormulaLibrary
- LayerInspector
- useBackClose.ts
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

## Communities (108 total, 9 thin omitted)

### Community 0 - "motionPainter"
Cohesion: 0.07
Nodes (260): soft(), clamp(), mix(), motionPainter(), animeImpact(), draw(), attentionBounce(), auroraFlip() (+252 more)

### Community 1 - "motionPaint.ts"
Cohesion: 0.09
Nodes (33): FontSpec, AiVideoError, allScenes(), one(), b64ToBytes(), illustrations(), makeExplainer(), sceneImage() (+25 more)

### Community 2 - "data.ts"
Cohesion: 0.08
Nodes (47): Plan(), PAID, PlanView(), greeting(), HomeView(), Home(), Projects(), ATTENTION (+39 more)

### Community 3 - "createAdmin"
Cohesion: 0.09
Nodes (52): server-only, maxDuration, Picks, POST(), Lines, maxDuration, NAMES, POST() (+44 more)

### Community 4 - "youtube.ts"
Cohesion: 0.09
Nodes (42): GET(), clock(), monthStart(), POST(), POST(), DELETE(), failed(), GET() (+34 more)

### Community 5 - "CaptionEditor.tsx"
Cohesion: 0.09
Nodes (31): accentOf(), CAPTION_TYPES, CaptionEditor(), onPointerDown(), onPointerMove(), toggle(), update(), CaptionPreview() (+23 more)

### Community 6 - "store.ts"
Cohesion: 0.09
Nodes (41): maxDuration, POST(), DELETE(), GET(), GET(), GET(), maxDuration, creditLine() (+33 more)

### Community 7 - "[id]/voice/route.ts"
Cohesion: 0.05
Nodes (78): chooseIllustrations(), creatorBrief(), direct(), fallbackPlan(), ICON_WORDS, iconFor(), keepAndSend(), maxDuration (+70 more)

### Community 8 - "createClient"
Cohesion: 0.07
Nodes (40): nextConfig, next, @vercel/blob, DELETE(), POST(), POST(), DELETE(), PATCH() (+32 more)

### Community 9 - "dependencies"
Cohesion: 0.06
Nodes (32): dependencies, aws4fetch@^1.0.20, @capacitor/app@^8.1.2, @capacitor/core@^8.6.2, @fontsource-variable/anek-devanagari@^5.3.0, @fontsource-variable/anek-latin@^5.3.0, @fontsource-variable/anek-tamil@^5.3.0, @fontsource-variable/anek-telugu@^5.3.0 (+24 more)

### Community 10 - "styles.ts"
Cohesion: 0.10
Nodes (26): DEMO, LookMotion(), face(), fam(), LookPicker(), LookSample(), renderDoc(), captionLook() (+18 more)

### Community 11 - "media.ts"
Cohesion: 0.13
Nodes (20): mediabunny@^1.66.2, mediabunny, joinsOf(), Music, faceTrack(), audioPiece(), chunks(), durationOf() (+12 more)

### Community 12 - "NewView.tsx"
Cohesion: 0.09
Nodes (27): EXT_BY_TYPE, NewView(), start(), noop(), Picked, readDuration(), Stage, STYLE_LABEL (+19 more)

### Community 13 - "icons.tsx"
Cohesion: 0.12
Nodes (35): Failed(), ShortRow(), TABS, TabsLayout(), Profile(), STYLE_LABEL, IconBell(), IconChart() (+27 more)

### Community 14 - "tts.ts"
Cohesion: 0.13
Nodes (24): DELETE(), maxDuration, POST(), createVoice(), cutsByHearing(), deleteVoice(), EXPRESSIVE, ExpressiveId (+16 more)

### Community 15 - "sarvam.ts"
Cohesion: 0.12
Nodes (27): POST(), maxDuration, POST(), POST(), POST(), maxDuration, POST(), AUDIO_TYPES (+19 more)

### Community 16 - "generation.ts"
Cohesion: 0.10
Nodes (32): maxDuration, POST(), ask(), bestSpan(), cleanHashtags(), EMPTY_TAGS, englishLetters(), generateWeekNow() (+24 more)

### Community 17 - "20261118000000_init.sql"
Cohesion: 0.08
Nodes (32): generations_project, generations_user, on_auth_user_created, profiles_updated_at, projects_updated_at, projects_user_created, public.generations, public.handle_new_user() (+24 more)

### Community 18 - "prefs.tsx"
Cohesion: 0.12
Nodes (21): LanguagePage(), LanguagePicker(), finish(), next(), STYLE_EXAMPLES, metadata, RootLayout(), viewport (+13 more)

### Community 19 - "with"
Cohesion: 0.06
Nodes (31): runs-on, steps, VERSION_CODE, jobs, apk, name, on, push (+23 more)

### Community 20 - "explainer.ts"
Cohesion: 0.06
Nodes (46): CaptionGroup, DELIVERY, directExplainer(), ExplainerLine, ExplainerPlan, ExplainerScene, fitShots(), Graphic (+38 more)

### Community 21 - "isApp"
Cohesion: 0.18
Nodes (12): @capacitor/browser@^8.0.5, @capacitor/browser, @capacitor/core, google(), NativeBridge(), syncing, RESULT, YouTubeCard() (+4 more)

### Community 22 - "ReviewView.tsx"
Cohesion: 0.11
Nodes (22): ProjectPage(), ProjectView(), Working(), ReviewView(), save(), writeWeek(), STYLE_LABEL, PASSAGE (+14 more)

### Community 23 - "llm.ts"
Cohesion: 0.16
Nodes (19): maxDuration, POST(), ALLOWED, applyChanges(), Change, planEdit(), viewOf(), Busy (+11 more)

### Community 24 - "FormulaEditor.tsx"
Cohesion: 0.09
Nodes (39): CaptionMark(), FormulaArt(), GLYPH, CardAction, FormulaCard(), AI_DEFAULT, AiEdits(), CaptionSample() (+31 more)

### Community 25 - "ProjectView.tsx"
Cohesion: 0.13
Nodes (24): Actions(), copy(), NeedsUpload(), Ready(), download(), exportSrt(), notify(), rewrite() (+16 more)

### Community 26 - "videos/page.tsx"
Cohesion: 0.16
Nodes (23): ago(), canPost(), ChangeBox(), GAPS, IDEAS, localInput(), nextSlot(), noop() (+15 more)

### Community 27 - "paint.ts"
Cohesion: 0.09
Nodes (24): CapEdit, FontSet, Composer, Ctx, Media, stack(), Faces, facesFor() (+16 more)

### Community 28 - "steps"
Cohesion: 0.07
Nodes (26): default, description, options, required, type, action, jobs, renderer (+18 more)

### Community 29 - "hyperframes.ts"
Cohesion: 0.14
Nodes (16): assemble(), buildProject(), checkScene(), fontFile(), fontFiles(), HF_VERSION, Line, palette() (+8 more)

### Community 30 - "captionPainter"
Cohesion: 0.36
Nodes (8): accentOf(), captionPainter(), backOut(), drawToken(), ease(), layout(), spotFor(), luminance()

### Community 31 - "package.json"
Cohesion: 0.10
Nodes (25): eslintConfig, jsonrepair@^3.15.0, devDependencies, @capacitor/android@^8.6.2, eslint@^9, eslint-config-next@16.4.6, tailwindcss@4.3.3, @tailwindcss/turbopack@4.3.3 (+17 more)

### Community 32 - "clamp"
Cohesion: 0.37
Nodes (19): back(), clamp(), easeOut(), accentA(), arrive(), boldFont(), caption(), cards() (+11 more)

### Community 33 - "drawPerson"
Cohesion: 0.27
Nodes (21): clamp01(), countUp(), Ctx, drawPerson(), chart(), drawIcon(), endpoint(), fit() (+13 more)

### Community 34 - "clips.ts"
Cohesion: 0.13
Nodes (19): go(), post(), schedule(), tooSoon(), act(), AiRequest, Caption, Clips (+11 more)

### Community 35 - "LayerKit.tsx"
Cohesion: 0.11
Nodes (21): AddLayers(), FITS, LayerLanes(), move(), ms(), mediaLength(), PreviewLayers(), PreviewMedia() (+13 more)

### Community 36 - "WebVideos.tsx"
Cohesion: 0.18
Nodes (18): CloudList(), Item, useObjectUrl(), WebVideos(), when(), IconDownload(), CloudVideo, cloudVideos() (+10 more)

### Community 37 - "idea/route.ts"
Cohesion: 0.13
Nodes (23): zod, maxDuration, POST(), Brief, maxDuration, POST(), clock(), maxDuration (+15 more)

### Community 38 - "compilerOptions"
Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+10 more)

### Community 39 - "hyperframes/route.ts"
Cohesion: 0.16
Nodes (13): @aws-sdk/s3-request-presigner@^3.1146.0, @aws-sdk/s3-request-presigner, @hyperframes/aws-lambda, clean(), configured(), credentials(), GET(), Job (+5 more)

### Community 40 - "ClipMaker.tsx"
Cohesion: 0.08
Nodes (34): AiStyle, ClipMaker(), chooseVideo(), knownVideo(), makeAi(), makeClip(), openEditor(), reviewScenes() (+26 more)

### Community 42 - "ApplySheet.tsx"
Cohesion: 0.24
Nodes (14): ApplySheet(), run(), usable(), Stage, Segment, ShortScript, CAPTION_PALETTES, CAPTION_TYPES (+6 more)

### Community 43 - "STYLES.md"
Cohesion: 0.12
Nodes (12): Layout, Licence, Roadmap, Rupantar Style Library (रूपांतर स्टाइल लाइब्रेरी), Use it, Captions & Talking Head, Cinema & Pop, Data, Money & News (+4 more)

### Community 44 - "composePaint.ts"
Cohesion: 0.14
Nodes (22): Box, brandIcon(), clamp01(), countUp(), Ctx, drawComp(), col(), rich() (+14 more)

### Community 45 - "explainerPainter"
Cohesion: 0.27
Nodes (15): explainerPainter(), camOf(), drawShots(), effects(), labelFont(), labels(), layout(), mix() (+7 more)

### Community 46 - "faces.ts"
Cohesion: 0.17
Nodes (7): @mediapipe/tasks-vision@^1.2.3, @mediapipe/tasks-vision, Detector, Face, FaceTrack, getDetector(), NONE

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
Cohesion: 0.15
Nodes (13): 10. Repurposing notes, 11. Avoid, 12. Checklist before export, 1. Essence, and what it is not, 2. Frame & safe zones, 3. Materials & rendering, 4. Colour, 5. Type & captions (+5 more)

### Community 66 - "Sticker Scrapbook Collage (स्टिकर स्क्रैपबुक कोलाज): Style Prompt"
Cohesion: 0.14
Nodes (13): 10. Repurposing notes, 11. Avoid, 12. Checklist before export, 1. Essence, and what it is not, 2. Frame & safe zones, 3. Materials & rendering, 4. Colour, 5. Type & captions (+5 more)

### Community 67 - "<Style Name> (<हिंदी नाम>): Style Prompt"
Cohesion: 0.14
Nodes (13): 10. Repurposing notes, 11. Avoid, 12. Checklist before export, 1. Essence, and what it is not, 2. Frame & safe zones, 3. Materials & rendering, 4. Colour, 5. Type & captions (+5 more)

### Community 68 - "Indian Truck Art (ट्रक आर्ट): Style Prompt"
Cohesion: 0.14
Nodes (13): 10. Repurposing notes, 11. Avoid, 12. Checklist before export, 1. Essence, and what it is not, 2. Frame & safe zones, 3. Materials & rendering, 4. Colour, 5. Type & captions (+5 more)

### Community 69 - "Whiteboard Marker Explainer (व्हाइटबोर्ड मार्कर एक्सप्लेनर): Style Prompt"
Cohesion: 0.15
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
Cohesion: 0.31
Nodes (6): bestStart(), lengthOf(), mono(), SAMPLE_SEC, sampleFrom(), track()

### Community 74 - "composer"
Cohesion: 0.29
Nodes (6): composer(), drawMedia(), drawText(), videoFrame(), ease(), zoomer()

### Community 75 - "sign-in/page.tsx"
Cohesion: 0.26
Nodes (9): metadata, Privacy(), SignIn(), SignInPage(), metadata, Terms(), IconBack(), LegalPage() (+1 more)

### Community 76 - "react"
Cohesion: 0.13
Nodes (21): react, fetchPosts(), local(), Post, state(), when(), YouTubePosts(), clock() (+13 more)

### Community 77 - "How to make a Rupantar clip in a style"
Cohesion: 0.29
Nodes (5): 1. Inputs, 2. Steps, 3. Rules for every style, 4. Adding a new style, How to make a Rupantar clip in a style

### Community 78 - "signature_moves"
Cohesion: 0.29
Nodes (7): type, signature_moves, uses, items, type, items, type

### Community 80 - "@supabase/ssr"
Cohesion: 0.33
Nodes (4): @supabase/ssr@^0.12.7, @supabase/ssr, config, PROTECTED

### Community 81 - "ScreenSkeleton"
Cohesion: 0.60
Nodes (3): Loading(), Loading(), ScreenSkeleton()

### Community 82 - "keptOf"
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

### Community 103 - "uploads.ts"
Cohesion: 0.25
Nodes (4): UploadProgress(), Uploads, UploadsPlugin, UploadState

### Community 104 - "FormulaLibrary"
Cohesion: 0.47
Nodes (5): Formulas(), metadata, FormulaLibrary(), actionsFor(), duplicate()

### Community 106 - "useBackClose.ts"
Cohesion: 0.40
Nodes (3): Entry, onPop(), stack

### Community 107 - "@capacitor/cli"
Cohesion: 0.50
Nodes (3): config, @capacitor/cli@^8.6.2, @capacitor/cli

## Knowledge Gaps
- **9 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `next` connect `createClient` to `data.ts`, `createAdmin`, `youtube.ts`, `store.ts`, `[id]/voice/route.ts`, `dependencies`, `NewView.tsx`, `icons.tsx`, `tts.ts`, `sarvam.ts`, `generation.ts`, `prefs.tsx`, `ReviewView.tsx`, `llm.ts`, `ProjectView.tsx`, `videos/page.tsx`, `package.json`, `WebVideos.tsx`, `idea/route.ts`, `hyperframes/route.ts`, `ClipMaker.tsx`, `ApplySheet.tsx`, `sign-in/page.tsx`, `@supabase/ssr`?**
  _High betweenness centrality (0.098) - this node is a cross-community bridge._
- **Should `motionPainter` be split into smaller, more focused modules?**
  _Cohesion score 0.06839389321141146 - nodes in this community are weakly interconnected._
- **Why does `motionPainter()` connect `motionPainter` to `motionPaint.ts`, `paint.ts`, `drawIcon`?**
  _High betweenness centrality (0.079) - this node is a cross-community bridge._
- **Should `motionPaint.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.08558558558558559 - nodes in this community are weakly interconnected._
- **Why does `react` connect `react` to `data.ts`, `CaptionEditor.tsx`, `dependencies`, `styles.ts`, `NewView.tsx`, `icons.tsx`, `prefs.tsx`, `isApp`, `ReviewView.tsx`, `FormulaEditor.tsx`, `ProjectView.tsx`, `videos/page.tsx`, `package.json`, `LayerKit.tsx`, `WebVideos.tsx`, `ClipMaker.tsx`, `ApplySheet.tsx`, `sign-in/page.tsx`, `keptOf`, `useBackClose.ts`?**
  _High betweenness centrality (0.058) - this node is a cross-community bridge._
- **Should `data.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.0763888888888889 - nodes in this community are weakly interconnected._
- **Should `createAdmin` be split into smaller, more focused modules?**
  _Cohesion score 0.08593396653098145 - nodes in this community are weakly interconnected._