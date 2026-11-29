# Graph Report - rupantar  (2026-11-29)

## Corpus Check
- 262 files · ~243,049 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 7 file(s) not represented in the graph (top: (none) 5, .example 1, .ico 1)

## Summary
- 2386 nodes · 7430 edges · 121 communities (108 shown, 13 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 172 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `1ebd77db`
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
- explainer.ts
- app/layout.tsx
- ReviewView.tsx
- llm.ts
- FormulaEditor.tsx
- ProjectView.tsx
- videos/page.tsx
- paint.ts
- steps
- hyperframes/route.ts
- ClipMaker.tsx
- package.json
- clamp
- drawPerson
- clips.ts
- LayerKit.tsx
- WebVideos.tsx
- voiceRules
- compilerOptions
- react-dom
- ClipMaker.tsx
- ClipsPlugin
- ApplySheet.tsx
- STYLES.md
- composePaint.ts
- presenter.ts
- @mediapipe/tasks-vision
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
- web/compose.ts
- WebVideos.tsx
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
- ai-services/page.tsx
- explainerPainter
- shots.ts
- server/compose.ts
- @capacitor/cli
- director.v3.ts
- layout.ts
- YouTubePosts.tsx
- choices/route.ts
- FormulaEditor.tsx
- eslint.config.mjs
- VoiceSetup
- @capacitor/browser
- @capacitor/app
- @fontsource-variable/geist-mono@^5.3.0
- jsonrepair
- @supabase/supabase-js
- mpg123-decoder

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

## Communities (121 total, 13 thin omitted)

### Community 0 - "motionPainter"
Cohesion: 0.07
Nodes (260): soft(), clamp(), mix(), motionPainter(), animeImpact(), draw(), attentionBounce(), auroraFlip() (+252 more)

### Community 1 - "motionPaint.ts"
Cohesion: 0.09
Nodes (33): FontSpec, AiVideoError, allScenes(), one(), b64ToBytes(), illustrations(), makeExplainer(), sceneImage() (+25 more)

### Community 2 - "data.ts"
Cohesion: 0.08
Nodes (46): NewVideo(), Plan(), PAID, PlanView(), greeting(), HomeView(), Home(), Projects() (+38 more)

### Community 3 - "createAdmin"
Cohesion: 0.07
Nodes (68): server-only, maxDuration, Picks, POST(), Lines, maxDuration, NAMES, POST() (+60 more)

### Community 4 - "youtube.ts"
Cohesion: 0.09
Nodes (45): GET(), clock(), monthStart(), POST(), POST(), DELETE(), failed(), GET() (+37 more)

### Community 5 - "CaptionEditor.tsx"
Cohesion: 0.09
Nodes (30): accentOf(), CAPTION_TYPES, CaptionEditor(), onPointerDown(), onPointerMove(), toggle(), update(), CaptionPreview() (+22 more)

### Community 6 - "store.ts"
Cohesion: 0.11
Nodes (40): maxDuration, POST(), DELETE(), GET(), GET(), maxDuration, POST(), creditLine() (+32 more)

### Community 7 - "scenes.ts"
Cohesion: 0.14
Nodes (16): fitsFor(), Badge, BadgeSchema, Beat, beatsOf(), clipStyle(), Graphic, looksFor() (+8 more)

### Community 8 - "createClient"
Cohesion: 0.10
Nodes (26): nextConfig, next, @vercel/blob, DELETE(), POST(), POST(), DELETE(), PATCH() (+18 more)

### Community 9 - "dependencies"
Cohesion: 0.08
Nodes (24): dependencies, aws4fetch@^1.0.20, @aws-sdk/s3-request-presigner@^3.1146.0, @capacitor/core@^8.6.2, @fontsource-variable/anek-devanagari@^5.3.0, @fontsource-variable/anek-tamil@^5.3.0, @fontsource-variable/anek-telugu@^5.3.0, @fontsource-variable/geist@^5.3.0 (+16 more)

### Community 10 - "styles.ts"
Cohesion: 0.10
Nodes (25): DEMO, LookMotion(), face(), FACES, fam(), LookPicker(), LookSample(), LIBRARY_STYLES (+17 more)

### Community 11 - "media.ts"
Cohesion: 0.10
Nodes (17): mediabunny, Music, Detector, Face, FaceTrack, faceTrack(), NONE, audioPiece() (+9 more)

### Community 12 - "NewView.tsx"
Cohesion: 0.07
Nodes (29): EXT_BY_TYPE, NewView(), start(), noop(), Picked, readDuration(), Stage, STYLE_LABEL (+21 more)

### Community 13 - "icons.tsx"
Cohesion: 0.12
Nodes (34): ShortRow(), TABS, TabsLayout(), Profile(), STYLE_LABEL, IconBell(), IconChart(), IconChevron() (+26 more)

### Community 14 - "tts.ts"
Cohesion: 0.16
Nodes (21): DELETE(), maxDuration, POST(), createVoice(), cutsByHearing(), deleteVoice(), geminiWav(), KEY() (+13 more)

### Community 15 - "sarvam.ts"
Cohesion: 0.13
Nodes (27): POST(), maxDuration, POST(), POST(), POST(), maxDuration, POST(), AUDIO_TYPES (+19 more)

### Community 16 - "generation.ts"
Cohesion: 0.07
Nodes (53): zod, maxDuration, POST(), maxDuration, POST(), Brief, maxDuration, POST() (+45 more)

### Community 17 - "20261118000000_init.sql"
Cohesion: 0.08
Nodes (32): generations_project, generations_user, on_auth_user_created, profiles_updated_at, projects_updated_at, projects_user_created, public.generations, public.handle_new_user() (+24 more)

### Community 18 - "sign-in/page.tsx"
Cohesion: 0.23
Nodes (10): metadata, Privacy(), SignIn(), google(), SignInPage(), metadata, Terms(), IconBack() (+2 more)

### Community 19 - "with"
Cohesion: 0.06
Nodes (31): runs-on, steps, VERSION_CODE, jobs, apk, name, on, push (+23 more)

### Community 20 - "explainer.ts"
Cohesion: 0.09
Nodes (31): CaptionGroup, DELIVERY, directExplainer(), ExplainerLine, ExplainerPlan, ExplainerScene, fitShots(), Graphic (+23 more)

### Community 21 - "app/layout.tsx"
Cohesion: 0.13
Nodes (11): metadata, RootLayout(), viewport, NativeBridge(), syncing, SiteFrame(), RESULT, YouTubeCard() (+3 more)

### Community 22 - "ReviewView.tsx"
Cohesion: 0.09
Nodes (28): react, LanguagePage(), LanguagePicker(), finish(), next(), STYLE_EXAMPLES, HeroArt(), Welcome() (+20 more)

### Community 23 - "llm.ts"
Cohesion: 0.15
Nodes (23): maxDuration, POST(), reviewComps(), ALLOWED, applyChanges(), Change, planEdit(), viewOf() (+15 more)

### Community 24 - "FormulaEditor.tsx"
Cohesion: 0.13
Nodes (19): Formulas(), metadata, CaptionMark(), FormulaArt(), GLYPH, CardAction, FormulaCard(), FormulaEditor() (+11 more)

### Community 25 - "ProjectView.tsx"
Cohesion: 0.12
Nodes (34): Actions(), copy(), Failed(), NeedsUpload(), ProjectView(), Ready(), download(), exportSrt() (+26 more)

### Community 26 - "videos/page.tsx"
Cohesion: 0.13
Nodes (25): ago(), canPost(), GAPS, IDEAS, localInput(), nextSlot(), noop(), PostSheet() (+17 more)

### Community 27 - "paint.ts"
Cohesion: 0.12
Nodes (21): CapEdit, accentOf(), captionPainter(), backOut(), drawToken(), ease(), layout(), spotFor() (+13 more)

### Community 28 - "steps"
Cohesion: 0.07
Nodes (26): default, description, options, required, type, action, jobs, renderer (+18 more)

### Community 29 - "hyperframes/route.ts"
Cohesion: 0.05
Nodes (42): @hyperframes/aws-lambda, KNOWN, TYPES, clean(), configured(), credentials(), GET(), Job (+34 more)

### Community 30 - "ClipMaker.tsx"
Cohesion: 0.15
Nodes (15): AiStyle, FEELS, Stage, Voice, VOICES, noop(), WeekFormulaButton(), ScenePlan (+7 more)

### Community 31 - "package.json"
Cohesion: 0.15
Nodes (18): devDependencies, @capacitor/android@^8.6.2, tailwindcss@4.3.3, @tailwindcss/turbopack@4.3.3, @types/node@^20, @types/react@^19, @types/react-dom@^19, typescript@^5 (+10 more)

### Community 32 - "clamp"
Cohesion: 0.37
Nodes (19): back(), clamp(), easeOut(), accentA(), arrive(), boldFont(), caption(), cards() (+11 more)

### Community 33 - "drawPerson"
Cohesion: 0.27
Nodes (21): clamp01(), countUp(), Ctx, drawPerson(), chart(), drawIcon(), endpoint(), fit() (+13 more)

### Community 34 - "clips.ts"
Cohesion: 0.13
Nodes (19): ChangeBox(), go(), act(), Kept, RestoreKept(), restore(), AiRequest, Caption (+11 more)

### Community 35 - "LayerKit.tsx"
Cohesion: 0.13
Nodes (12): AddLayers(), FITS, LayerInspector(), LayerLanes(), move(), ms(), mediaLength(), PreviewLayers() (+4 more)

### Community 36 - "WebVideos.tsx"
Cohesion: 0.26
Nodes (11): CloudList(), CloudVideo, cloudVideos(), deleteCloud(), inFlight, isSynced(), markSynced(), synced() (+3 more)

### Community 37 - "voiceRules"
Cohesion: 0.23
Nodes (15): LANG_NAME, MIX_NAME, postsPrompt(), PROMPT_VERSION, rewritePostPrompt(), rewriteShortPrompt(), shortsPrompt(), voiceRules() (+7 more)

### Community 38 - "compilerOptions"
Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+10 more)

### Community 39 - "react-dom"
Cohesion: 0.33
Nodes (4): @fontsource-variable/anek-latin@^5.3.0, react-dom@19.3.0, @fontsource-variable/anek-latin, react-dom

### Community 40 - "ClipMaker.tsx"
Cohesion: 0.11
Nodes (25): ClipMaker(), chooseVideo(), knownVideo(), makeAi(), makeClip(), openEditor(), reviewScenes(), noop() (+17 more)

### Community 42 - "ApplySheet.tsx"
Cohesion: 0.22
Nodes (16): ApplySheet(), run(), usable(), Stage, renderDoc(), CAPTION_PALETTES, CAPTION_TYPES, captionLook() (+8 more)

### Community 43 - "STYLES.md"
Cohesion: 0.12
Nodes (12): Layout, Licence, Roadmap, Rupantar Style Library (रूपांतर स्टाइल लाइब्रेरी), Use it, Captions & Talking Head, Cinema & Pop, Data, Money & News (+4 more)

### Community 44 - "composePaint.ts"
Cohesion: 0.14
Nodes (22): Box, brandIcon(), clamp01(), countUp(), Ctx, drawComp(), col(), rich() (+14 more)

### Community 45 - "presenter.ts"
Cohesion: 0.23
Nodes (11): GET(), mixUnder(), musicAt(), raw(), avatarFor(), checkAudioSig(), headers(), PRESENTERS_PER_MONTH (+3 more)

### Community 46 - "@mediapipe/tasks-vision"
Cohesion: 0.67
Nodes (3): @mediapipe/tasks-vision@^1.2.3, @mediapipe/tasks-vision, getDetector()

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

### Community 74 - "web/compose.ts"
Cohesion: 0.11
Nodes (19): Layer, Composer, composer(), drawMedia(), drawText(), videoFrame(), Ctx, ease() (+11 more)

### Community 75 - "WebVideos.tsx"
Cohesion: 0.22
Nodes (12): Item, useObjectUrl(), WebVideos(), when(), IconDownload(), Asset, deleteVideo(), listVideos() (+4 more)

### Community 76 - "react"
Cohesion: 0.18
Nodes (14): clock(), CompStill(), LOOK_NAMES, PersonMoment, plainMain(), SceneBadge, SceneLine, SceneStill() (+6 more)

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
Cohesion: 0.18
Nodes (15): clock(), Timeline(), msAt(), onMove(), editedLength(), joinsOf(), keptOf(), removeAt() (+7 more)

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

### Community 104 - "explainerPainter"
Cohesion: 0.27
Nodes (15): explainerPainter(), camOf(), drawShots(), effects(), labelFont(), labels(), layout(), mix() (+7 more)

### Community 105 - "shots.ts"
Cohesion: 0.19
Nodes (13): direct(), fallbackPlan(), iconFor(), layOut(), shuffled(), CUES, cueShots(), moodScore() (+5 more)

### Community 106 - "server/compose.ts"
Cohesion: 0.16
Nodes (12): BoxPx, checkComp(), cleanComp(), Comp, El, num(), Region, REGION_PX (+4 more)

### Community 107 - "@capacitor/cli"
Cohesion: 0.50
Nodes (3): config, @capacitor/cli@^8.6.2, @capacitor/cli

### Community 108 - "director.v3.ts"
Cohesion: 0.20
Nodes (11): MOOD_TAGS, DIRECTOR_VERSION, directorPrompt(), ICONS, TemplateName, TEMPLATES, DIRECTOR_VERSION, KINDS (+3 more)

### Community 109 - "layout.ts"
Cohesion: 0.15
Nodes (12): DELIVERY, DirectedLine, LATIN_ONLY, LineSchema, NEEDS_ITEMS, NEEDS_NUMBER, PHOTO_LAYOUTS, PlannedLine (+4 more)

### Community 110 - "YouTubePosts.tsx"
Cohesion: 0.39
Nodes (6): fetchPosts(), local(), Post, state(), when(), YouTubePosts()

### Community 111 - "choices/route.ts"
Cohesion: 0.33
Nodes (8): GET(), KIND_LABEL, me(), PART_LABEL, POST(), cleanChoices(), getChoices(), saveChoices()

### Community 112 - "FormulaEditor.tsx"
Cohesion: 0.13
Nodes (25): AI_DEFAULT, AiEdits(), CaptionSample(), Chips(), CLIP_DEFAULT, ClipEdits(), Cost(), Mode (+17 more)

### Community 113 - "eslint.config.mjs"
Cohesion: 0.33
Nodes (5): eslintConfig, eslint@^9, eslint-config-next@16.4.6, eslint, eslint-config-next

### Community 114 - "VoiceSetup"
Cohesion: 0.20
Nodes (4): useWavRecorder(), stop(), VoicePage(), VoiceSetup()

### Community 115 - "@capacitor/browser"
Cohesion: 0.67
Nodes (3): @capacitor/browser@^8.0.5, @capacitor/browser, connect()

## Knowledge Gaps
- **13 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `next` connect `createClient` to `data.ts`, `createAdmin`, `youtube.ts`, `store.ts`, `dependencies`, `NewView.tsx`, `icons.tsx`, `tts.ts`, `sarvam.ts`, `generation.ts`, `sign-in/page.tsx`, `app/layout.tsx`, `ReviewView.tsx`, `llm.ts`, `ProjectView.tsx`, `videos/page.tsx`, `hyperframes/route.ts`, `ClipMaker.tsx`, `package.json`, `ApplySheet.tsx`, `WebVideos.tsx`, `@supabase/ssr`, `ai-services/page.tsx`, `choices/route.ts`?**
  _High betweenness centrality (0.092) - this node is a cross-community bridge._
- **Should `motionPainter` be split into smaller, more focused modules?**
  _Cohesion score 0.06839389321141146 - nodes in this community are weakly interconnected._
- **Why does `motionPainter()` connect `motionPainter` to `motionPaint.ts`, `web/compose.ts`, `drawIcon`?**
  _High betweenness centrality (0.080) - this node is a cross-community bridge._
- **Should `motionPaint.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.08558558558558559 - nodes in this community are weakly interconnected._
- **Why does `react` connect `ReviewView.tsx` to `data.ts`, `CaptionEditor.tsx`, `dependencies`, `styles.ts`, `NewView.tsx`, `icons.tsx`, `sign-in/page.tsx`, `app/layout.tsx`, `FormulaEditor.tsx`, `ProjectView.tsx`, `videos/page.tsx`, `hyperframes/route.ts`, `ClipMaker.tsx`, `package.json`, `clips.ts`, `LayerKit.tsx`, `WebVideos.tsx`, `ApplySheet.tsx`, `WebVideos.tsx`, `react`, `keptOf`, `ai-services/page.tsx`, `YouTubePosts.tsx`, `FormulaEditor.tsx`?**
  _High betweenness centrality (0.052) - this node is a cross-community bridge._
- **Should `data.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.07615018508725542 - nodes in this community are weakly interconnected._
- **Should `createAdmin` be split into smaller, more focused modules?**
  _Cohesion score 0.06540447504302926 - nodes in this community are weakly interconnected._