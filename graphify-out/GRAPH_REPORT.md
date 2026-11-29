# Graph Report - rupantar  (2026-11-29)

## Corpus Check
- 262 files · ~243,907 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 7 file(s) not represented in the graph (top: (none) 5, .example 1, .ico 1)

## Summary
- 2391 nodes · 7445 edges · 115 communities (103 shown, 12 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 173 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `a8389e65`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- motionPainter
- createAdmin
- data.ts
- broll/route.ts
- youtube.ts
- CaptionEditor.tsx
- store.ts
- scenes.ts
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
- sign-in/page.tsx
- with
- [id]/voice/route.ts
- app/layout.tsx
- ReviewView.tsx
- edit/route.ts
- FormulaEditor.tsx
- ProjectView.tsx
- videos/page.tsx
- layOut
- steps
- hyperframes/route.ts
- @fontsource-variable/geist@^5.3.0
- package.json
- motionPaint.ts
- drawPerson
- FormulaEditor
- LayerKit.tsx
- clips.ts
- voiceRules
- compilerOptions
- WebVideos.tsx
- ClipMaker.tsx
- ClipsPlugin
- captionDoc.ts
- STYLES.md
- explainerPainter
- ApplySheet.tsx
- @mediapipe/tasks-vision
- Sheet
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
- paint.ts
- composer
- composePaint.ts
- How to make a Rupantar clip in a style
- signature_moves
- build_catalog.py
- @supabase/ssr
- ScreenSkeleton
- drawIcon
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
- ai-services/page.tsx
- captionPainter
- @capacitor/app
- server/compose.ts
- @capacitor/cli
- director.v3.ts
- layout.ts
- @fontsource-variable/anek-tamil@^5.3.0
- choices/route.ts
- jsonrepair
- eslint.config.mjs
- package.json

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
- `directorPrompt()` --calls--> `voiceRules()`  [EXTRACTED]
  src/prompts/director.v1.ts → src/prompts/week.v1.ts

## Import Cycles
- None detected.

## Communities (115 total, 12 thin omitted)

### Community 0 - "motionPainter"
Cohesion: 0.07
Nodes (260): soft(), clamp(), mix(), motionPainter(), animeImpact(), draw(), attentionBounce(), auroraFlip() (+252 more)

### Community 1 - "createAdmin"
Cohesion: 0.08
Nodes (37): zod, maxDuration, POST(), Brief, maxDuration, POST(), clock(), maxDuration (+29 more)

### Community 2 - "data.ts"
Cohesion: 0.07
Nodes (51): NewVideo(), Plan(), PAID, PlanView(), greeting(), HomeView(), Home(), Projects() (+43 more)

### Community 3 - "broll/route.ts"
Cohesion: 0.09
Nodes (49): server-only, maxDuration, Picks, POST(), Lines, maxDuration, NAMES, POST() (+41 more)

### Community 4 - "youtube.ts"
Cohesion: 0.09
Nodes (45): GET(), clock(), monthStart(), POST(), POST(), DELETE(), failed(), GET() (+37 more)

### Community 5 - "CaptionEditor.tsx"
Cohesion: 0.08
Nodes (24): accentOf(), CAPTION_TYPES, CaptionEditor(), onPointerDown(), onPointerMove(), toggle(), update(), CaptionPreview() (+16 more)

### Community 6 - "store.ts"
Cohesion: 0.10
Nodes (41): maxDuration, POST(), GET(), GET(), GET(), GET(), maxDuration, POST() (+33 more)

### Community 7 - "scenes.ts"
Cohesion: 0.14
Nodes (16): fitsFor(), Badge, BadgeSchema, Beat, beatsOf(), Graphic, looksFor(), PERSON_LOOKS (+8 more)

### Community 8 - "createClient"
Cohesion: 0.10
Nodes (25): nextConfig, next, @vercel/blob, DELETE(), POST(), POST(), DELETE(), PATCH() (+17 more)

### Community 9 - "dependencies"
Cohesion: 0.11
Nodes (19): dependencies, @aws-sdk/s3-request-presigner@^3.1146.0, @capacitor/core@^8.6.2, @fontsource-variable/anek-devanagari@^5.3.0, @fontsource-variable/anek-latin@^5.3.0, @fontsource-variable/anek-telugu@^5.3.0, @hyperframes/aws-lambda@^0.9.91, next@16.4.6 (+11 more)

### Community 10 - "styles.ts"
Cohesion: 0.09
Nodes (27): DEMO, LookMotion(), face(), FACES, fam(), LookPicker(), LookSample(), renderDoc() (+19 more)

### Community 11 - "media.ts"
Cohesion: 0.09
Nodes (23): mediabunny@^1.66.2, mediabunny, Music, Detector, Face, FaceTrack, faceTrack(), NONE (+15 more)

### Community 12 - "NewView.tsx"
Cohesion: 0.08
Nodes (28): EXT_BY_TYPE, NewView(), start(), noop(), Picked, readDuration(), Stage, STYLE_LABEL (+20 more)

### Community 13 - "icons.tsx"
Cohesion: 0.13
Nodes (32): ShortRow(), TABS, TabsLayout(), Profile(), STYLE_LABEL, IconBell(), IconChart(), IconChevron() (+24 more)

### Community 14 - "tts.ts"
Cohesion: 0.15
Nodes (24): DELETE(), maxDuration, POST(), charge(), scribeReady(), scribeWords(), addSpend(), createVoice() (+16 more)

### Community 15 - "sarvam.ts"
Cohesion: 0.12
Nodes (28): POST(), maxDuration, POST(), POST(), POST(), maxDuration, POST(), checkCanAddVideo() (+20 more)

### Community 16 - "generation.ts"
Cohesion: 0.11
Nodes (31): maxDuration, POST(), ask(), bestSpan(), cleanHashtags(), EMPTY_TAGS, englishLetters(), generateWeekNow() (+23 more)

### Community 17 - "20261118000000_init.sql"
Cohesion: 0.08
Nodes (32): generations_project, generations_user, on_auth_user_created, profiles_updated_at, projects_updated_at, projects_user_created, public.generations, public.handle_new_user() (+24 more)

### Community 18 - "sign-in/page.tsx"
Cohesion: 0.36
Nodes (6): metadata, Privacy(), metadata, Terms(), IconBack(), LegalPage()

### Community 19 - "with"
Cohesion: 0.06
Nodes (31): runs-on, steps, VERSION_CODE, jobs, apk, name, on, push (+23 more)

### Community 20 - "[id]/voice/route.ts"
Cohesion: 0.05
Nodes (63): GET(), chooseIllustrations(), creatorBrief(), ICON_WORDS, keepAndSend(), maxDuration, Plan, POST() (+55 more)

### Community 21 - "app/layout.tsx"
Cohesion: 0.11
Nodes (19): @capacitor/browser@^8.0.5, @capacitor/browser, metadata, RootLayout(), viewport, SignIn(), google(), SignInPage() (+11 more)

### Community 22 - "ReviewView.tsx"
Cohesion: 0.10
Nodes (29): react, LanguagePage(), LanguagePicker(), finish(), next(), STYLE_EXAMPLES, HeroArt(), Welcome() (+21 more)

### Community 23 - "edit/route.ts"
Cohesion: 0.36
Nodes (8): maxDuration, POST(), ALLOWED, applyChanges(), Change, planEdit(), viewOf(), parseLoose()

### Community 24 - "FormulaEditor.tsx"
Cohesion: 0.11
Nodes (27): GLYPH, AI_DEFAULT, AiEdits(), CaptionSample(), Chips(), CLIP_DEFAULT, ClipEdits(), Cost() (+19 more)

### Community 25 - "ProjectView.tsx"
Cohesion: 0.11
Nodes (33): ProjectPage(), Actions(), copy(), Failed(), NeedsUpload(), ProjectView(), Ready(), download() (+25 more)

### Community 26 - "videos/page.tsx"
Cohesion: 0.15
Nodes (22): ago(), canPost(), ChangeBox(), GAPS, IDEAS, localInput(), nextSlot(), noop() (+14 more)

### Community 27 - "layOut"
Cohesion: 0.38
Nodes (7): direct(), fallbackPlan(), iconFor(), layOut(), shuffled(), cueShots(), directorPrompt()

### Community 28 - "steps"
Cohesion: 0.07
Nodes (26): default, description, options, required, type, action, jobs, renderer (+18 more)

### Community 29 - "hyperframes/route.ts"
Cohesion: 0.05
Nodes (44): @hyperframes/aws-lambda, KNOWN, TYPES, clean(), configured(), credentials(), GET(), Job (+36 more)

### Community 31 - "package.json"
Cohesion: 0.13
Nodes (15): devDependencies, @capacitor/android@^8.6.2, tailwindcss@4.3.3, @tailwindcss/turbopack@4.3.3, @types/node@^20, @types/react@^19, @types/react-dom@^19, typescript@^5 (+7 more)

### Community 32 - "motionPaint.ts"
Cohesion: 0.09
Nodes (33): FontSpec, AiVideoError, allScenes(), one(), b64ToBytes(), illustrations(), makeExplainer(), sceneImage() (+25 more)

### Community 33 - "drawPerson"
Cohesion: 0.27
Nodes (21): clamp01(), countUp(), Ctx, drawPerson(), chart(), drawIcon(), endpoint(), fit() (+13 more)

### Community 34 - "FormulaEditor"
Cohesion: 0.14
Nodes (17): Formulas(), metadata, CaptionMark(), FormulaArt(), CardAction, FormulaCard(), FormulaEditor(), FormulaLibrary() (+9 more)

### Community 35 - "LayerKit.tsx"
Cohesion: 0.12
Nodes (20): AddLayers(), FITS, LayerLanes(), move(), ms(), mediaLength(), PreviewLayers(), PreviewMedia() (+12 more)

### Community 36 - "clips.ts"
Cohesion: 0.11
Nodes (22): go(), post(), schedule(), tooSoon(), act(), Kept, RestoreKept(), restore() (+14 more)

### Community 37 - "voiceRules"
Cohesion: 0.23
Nodes (15): LANG_NAME, MIX_NAME, postsPrompt(), PROMPT_VERSION, rewritePostPrompt(), rewriteShortPrompt(), shortsPrompt(), voiceRules() (+7 more)

### Community 38 - "compilerOptions"
Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+10 more)

### Community 39 - "WebVideos.tsx"
Cohesion: 0.18
Nodes (19): CloudList(), Item, useObjectUrl(), WebVideos(), when(), IconDownload(), IconPlay(), CloudVideo (+11 more)

### Community 40 - "ClipMaker.tsx"
Cohesion: 0.09
Nodes (31): AiStyle, ClipMaker(), chooseVideo(), knownVideo(), makeAi(), makeClip(), openEditor(), FEELS (+23 more)

### Community 42 - "captionDoc.ts"
Cohesion: 0.17
Nodes (18): clock(), Timeline(), msAt(), onMove(), CapDoc, clearDoc(), current(), editedLength() (+10 more)

### Community 43 - "STYLES.md"
Cohesion: 0.12
Nodes (12): Layout, Licence, Roadmap, Rupantar Style Library (रूपांतर स्टाइल लाइब्रेरी), Use it, Captions & Talking Head, Cinema & Pop, Data, Money & News (+4 more)

### Community 44 - "explainerPainter"
Cohesion: 0.22
Nodes (34): back(), clamp(), easeOut(), explainerPainter(), accentA(), arrive(), boldFont(), camOf() (+26 more)

### Community 45 - "ApplySheet.tsx"
Cohesion: 0.24
Nodes (15): reviewScenes(), ApplySheet(), run(), usable(), Stage, CAPTION_PALETTES, CAPTION_TYPES, captionLook() (+7 more)

### Community 46 - "@mediapipe/tasks-vision"
Cohesion: 0.67
Nodes (3): @mediapipe/tasks-vision@^1.2.3, @mediapipe/tasks-vision, getDetector()

### Community 47 - "Sheet"
Cohesion: 0.33
Nodes (7): fetchPosts(), local(), Post, state(), when(), YouTubePosts(), Sheet()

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
Cohesion: 0.14
Nodes (13): 10. Repurposing notes, 11. Avoid, 12. Checklist before export, 1. Essence, and what it is not, 2. Frame & safe zones, 3. Materials & rendering, 4. Colour, 5. Type & captions (+5 more)

### Community 62 - "Podcast Split Screen (पॉडकास्ट स्प्लिट स्क्रीन): Style Prompt"
Cohesion: 0.14
Nodes (13): 10. Repurposing notes, 11. Avoid, 12. Checklist before export, 1. Essence, and what it is not, 2. Frame & safe zones, 3. Materials & rendering, 4. Colour, 5. Type & captions (+5 more)

### Community 63 - "Minimal Quote Card (मिनिमल कोट कार्ड): Style Prompt"
Cohesion: 0.15
Nodes (13): 10. Repurposing notes, 11. Avoid, 12. Checklist before export, 1. Essence, and what it is not, 2. Frame & safe zones, 3. Materials & rendering, 4. Colour, 5. Type & captions (+5 more)

### Community 64 - "Rangoli Motion (रंगोली मोशन): Style Prompt"
Cohesion: 0.14
Nodes (13): 10. Repurposing notes, 11. Avoid, 12. Checklist before export, 1. Essence, and what it is not, 2. Frame & safe zones, 3. Materials & rendering, 4. Colour, 5. Type & captions (+5 more)

### Community 65 - "Old Cinema Title Cards (पुराने सिनेमा टाइटल कार्ड): Style Prompt"
Cohesion: 0.14
Nodes (13): 10. Repurposing notes, 11. Avoid, 12. Checklist before export, 1. Essence, and what it is not, 2. Frame & safe zones, 3. Materials & rendering, 4. Colour, 5. Type & captions (+5 more)

### Community 66 - "Sticker Scrapbook Collage (स्टिकर स्क्रैपबुक कोलाज): Style Prompt"
Cohesion: 0.14
Nodes (13): 10. Repurposing notes, 11. Avoid, 12. Checklist before export, 1. Essence, and what it is not, 2. Frame & safe zones, 3. Materials & rendering, 4. Colour, 5. Type & captions (+5 more)

### Community 67 - "<Style Name> (<हिंदी नाम>): Style Prompt"
Cohesion: 0.14
Nodes (13): 10. Repurposing notes, 11. Avoid, 12. Checklist before export, 1. Essence, and what it is not, 2. Frame & safe zones, 3. Materials & rendering, 4. Colour, 5. Type & captions (+5 more)

### Community 68 - "Indian Truck Art (ट्रक आर्ट): Style Prompt"
Cohesion: 0.15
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
Cohesion: 0.29
Nodes (8): chooseFile(), takeSample(), bestStart(), lengthOf(), mono(), SAMPLE_SEC, sampleFrom(), track()

### Community 74 - "paint.ts"
Cohesion: 0.09
Nodes (24): CapEdit, FontSet, Composer, Ctx, Media, stack(), Faces, facesFor() (+16 more)

### Community 75 - "composer"
Cohesion: 0.29
Nodes (6): composer(), drawMedia(), drawText(), videoFrame(), ease(), zoomer()

### Community 76 - "composePaint.ts"
Cohesion: 0.08
Nodes (36): clock(), CompStill(), LOOK_NAMES, PersonMoment, plainMain(), SceneBadge, SceneLine, ScenePlan (+28 more)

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

### Community 82 - "drawIcon"
Cohesion: 0.22
Nodes (4): C, drawIcon(), arc(), oval()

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

### Community 103 - "ai-services/page.tsx"
Cohesion: 0.22
Nodes (10): AiServices(), Data, Row, rs(), Choices, DEFAULTS, Option, Step (+2 more)

### Community 104 - "captionPainter"
Cohesion: 0.36
Nodes (8): accentOf(), captionPainter(), backOut(), drawToken(), ease(), layout(), spotFor(), luminance()

### Community 106 - "server/compose.ts"
Cohesion: 0.17
Nodes (13): BoxPx, checkComp(), cleanComp(), Comp, El, num(), Region, REGION_PX (+5 more)

### Community 107 - "@capacitor/cli"
Cohesion: 0.50
Nodes (3): config, @capacitor/cli@^8.6.2, @capacitor/cli

### Community 108 - "director.v3.ts"
Cohesion: 0.21
Nodes (10): DIRECTOR_VERSION, directorPrompt(), ICONS, TemplateName, TEMPLATES, DIRECTOR_VERSION, KINDS, BRANDS (+2 more)

### Community 109 - "layout.ts"
Cohesion: 0.11
Nodes (18): DELIVERY, DirectedLine, LATIN_ONLY, LineSchema, NEEDS_ITEMS, NEEDS_NUMBER, PHOTO_LAYOUTS, PlannedLine (+10 more)

### Community 111 - "choices/route.ts"
Cohesion: 0.30
Nodes (9): GET(), KIND_LABEL, me(), PART_LABEL, POST(), cleanChoices(), choice(), getChoices() (+1 more)

### Community 113 - "eslint.config.mjs"
Cohesion: 0.33
Nodes (5): eslintConfig, eslint@^9, eslint-config-next@16.4.6, eslint, eslint-config-next

### Community 116 - "package.json"
Cohesion: 0.14
Nodes (13): aws4fetch@^1.0.20, @fontsource-variable/geist-mono@^5.3.0, @fontsource-variable/plus-jakarta-sans@^5.3.0, mpg123-decoder@^1.0.3, @supabase/supabase-js@^2.119.0, name, private, version (+5 more)

## Knowledge Gaps
- **12 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `next` connect `createClient` to `createAdmin`, `data.ts`, `broll/route.ts`, `youtube.ts`, `store.ts`, `dependencies`, `NewView.tsx`, `icons.tsx`, `tts.ts`, `sarvam.ts`, `generation.ts`, `sign-in/page.tsx`, `[id]/voice/route.ts`, `app/layout.tsx`, `ReviewView.tsx`, `edit/route.ts`, `ProjectView.tsx`, `videos/page.tsx`, `hyperframes/route.ts`, `WebVideos.tsx`, `ClipMaker.tsx`, `ApplySheet.tsx`, `@supabase/ssr`, `ai-services/page.tsx`, `choices/route.ts`, `package.json`?**
  _High betweenness centrality (0.089) - this node is a cross-community bridge._
- **Should `motionPainter` be split into smaller, more focused modules?**
  _Cohesion score 0.06839389321141146 - nodes in this community are weakly interconnected._
- **Why does `motionPainter()` connect `motionPainter` to `motionPaint.ts`, `drawIcon`, `paint.ts`?**
  _High betweenness centrality (0.078) - this node is a cross-community bridge._
- **Should `createAdmin` be split into smaller, more focused modules?**
  _Cohesion score 0.08484848484848485 - nodes in this community are weakly interconnected._
- **Why does `soft()` connect `motionPainter` to `[id]/voice/route.ts`, `store.ts`?**
  _High betweenness centrality (0.066) - this node is a cross-community bridge._
- **Should `data.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.06692242114236999 - nodes in this community are weakly interconnected._
- **Should `broll/route.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.09216589861751152 - nodes in this community are weakly interconnected._