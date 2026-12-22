# Graph Report - rupantar  (2026-12-22)

## Corpus Check
- 349 files · ~334,534 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 7 file(s) not represented in the graph (top: (none) 5, .example 1, .ico 1)

## Summary
- 3297 nodes · 10457 edges · 137 communities (125 shown, 12 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 171 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `6d2725cf`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- motionPainter
- [id]/voice/route.ts
- ui.tsx
- presenter.ts
- youtube.ts
- CaptionEditor.tsx
- music.ts
- hyperframes.ts
- createClient
- dependencies
- lib/styles.ts
- media.ts
- NewView.tsx
- icons.tsx
- tts.ts
- sarvam.ts
- generation.ts
- At
- IconBack
- with
- idea/route.ts
- isApp
- scenes.ts
- clipFlow.ts
- FormulaEditor.tsx
- ProjectView.tsx
- videos/page.tsx
- data.ts
- steps
- mythkit.tsx
- explainer.ts
- package.json
- llm.ts
- drawPerson
- motionSound.ts
- LayerKit.tsx
- clips.ts
- LangId
- compilerOptions
- WebVideos.tsx
- ClipMaker.tsx
- ClipsPlugin
- prefs.tsx
- STYLES.md
- motionPaint.ts
- with
- @mediapipe/tasks-vision
- Edit.tsx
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
- Moments.tsx
- drawIcon
- composePaint.ts
- How to make a Rupantar clip in a style
- signature_moves
- build_catalog.py
- studioVideo.ts
- ScreenSkeleton
- Outside video tools: what Rupantar uses from them
- scripts
- studio.ts
- style.schema.json
- additionalProperties
- properties
- README.md
- app_look
- slug
- AGENTS.md
- types.ts
- category
- default_size
- en
- hi
- line
- num
- preview
- vercel.json
- hyperframes/README.md
- StudioView.tsx
- server/choices.ts
- library/page.tsx
- PackScene.tsx
- @fontsource-variable/geist@^5.3.0
- @capacitor/cli
- @supabase/supabase-js
- studioStore.ts
- paint.ts
- checks.ts
- server/layout.ts
- eslint.config.mjs
- explainerPainter
- swiss.tsx
- @fontsource-variable/anek-telugu@^5.3.0
- @fontsource-variable/anek-latin@^5.3.0
- SceneTimeline.tsx
- hooks.ts
- scenes/index.tsx
- studio/package.json
- YouTubePosts.tsx
- StudioKitView.tsx
- plain
- StyleFrames.tsx
- geometry.ts
- studioAudio.ts
- retakes.ts
- useBackClose.ts
- eleven.ts
- fonts.ts
- compilerOptions
- @fontsource-variable/geist-mono@^5.3.0
- mpg123-decoder
- react-dom@19.3.0
- film.sh

## God Nodes (most connected - your core abstractions)
1. `motionPainter()` - 248 edges
2. `text()` - 188 edges
3. `scene()` - 188 edges
4. `clamp()` - 178 edges
5. `mainOf()` - 170 edges
6. `plain()` - 169 edges
7. `rise()` - 162 edges
8. `rgba()` - 138 edges
9. `lay()` - 125 edges
10. `drawLaid()` - 121 edges

## Surprising Connections (you probably didn't know these)
- `video-shotcraft` --references--> `letterspace()`  [INFERRED]
  third_party/video-shotcraft/NOTICE.md → src/lib/web/motionPaint.ts
- `video-shotcraft` --references--> `fracture()`  [INFERRED]
  third_party/video-shotcraft/NOTICE.md → src/lib/web/motionPaint.ts
- `video-shotcraft` --references--> `flyline()`  [INFERRED]
  third_party/video-shotcraft/NOTICE.md → src/lib/web/motionPaint.ts
- `video-shotcraft` --references--> `oscilloscope()`  [INFERRED]
  third_party/video-shotcraft/NOTICE.md → src/lib/web/motionPaint.ts
- `NewView()` --indirect_call--> `IconLink()`  [INFERRED]
  src/app/new/NewView.tsx → src/components/icons.tsx

## Import Cycles
- None detected.

## Communities (137 total, 12 thin omitted)

### Community 0 - "motionPainter"
Cohesion: 0.06
Nodes (261): clamp(), hexN(), lum(), mix(), motionPainter(), animeImpact(), draw(), attentionBounce() (+253 more)

### Community 1 - "[id]/voice/route.ts"
Cohesion: 0.07
Nodes (71): server-only, maxDuration, Picks, POST(), Lines, maxDuration, NAMES, POST() (+63 more)

### Community 2 - "ui.tsx"
Cohesion: 0.11
Nodes (26): greeting(), HomeView(), ATTENTION, Card(), FILTERS, NEEDS, ProjectsView(), STEP (+18 more)

### Community 3 - "presenter.ts"
Cohesion: 0.21
Nodes (10): GET(), GET(), avatarFor(), checkAudioSig(), headers(), PRESENTERS_PER_MONTH, presenterStatus(), sign() (+2 more)

### Community 4 - "youtube.ts"
Cohesion: 0.09
Nodes (45): GET(), clock(), monthStart(), POST(), POST(), DELETE(), failed(), GET() (+37 more)

### Community 5 - "CaptionEditor.tsx"
Cohesion: 0.08
Nodes (41): accentOf(), CAPTION_TYPES, CaptionEditor(), onPointerDown(), onPointerMove(), toggle(), update(), CaptionPreview() (+33 more)

### Community 6 - "music.ts"
Cohesion: 0.13
Nodes (24): GET(), maxDuration, creditLine(), findFree(), Hit, importFree(), rawSearch(), SEARCHES (+16 more)

### Community 7 - "hyperframes.ts"
Cohesion: 0.05
Nodes (63): @hyperframes/aws-lambda, maxDuration, POST(), GET(), Kept, Line, clean(), configured() (+55 more)

### Community 8 - "createClient"
Cohesion: 0.08
Nodes (43): nextConfig, next, @supabase/ssr, @vercel/blob, DELETE(), POST(), POST(), maxDuration (+35 more)

### Community 9 - "dependencies"
Cohesion: 0.09
Nodes (22): dependencies, aws4fetch@^1.0.20, @aws-sdk/s3-request-presigner@^3.1146.0, @fontsource-variable/anek-devanagari@^5.3.0, @fontsource-variable/anek-tamil@^5.3.0, @hyperframes/aws-lambda@^0.9.91, jsonrepair@^3.15.0, linkedom@^0.18.15 (+14 more)

### Community 10 - "lib/styles.ts"
Cohesion: 0.11
Nodes (23): DEMO, LookMotion(), face(), FACES, fam(), LookPicker(), LookSample(), LIBRARY_STYLES (+15 more)

### Community 11 - "media.ts"
Cohesion: 0.06
Nodes (36): mediabunny, Layer, Music, Composer, composer(), drawMedia(), drawText(), videoFrame() (+28 more)

### Community 12 - "NewView.tsx"
Cohesion: 0.07
Nodes (29): EXT_BY_TYPE, NewView(), start(), noop(), Picked, readDuration(), Stage, STYLE_LABEL (+21 more)

### Community 13 - "icons.tsx"
Cohesion: 0.13
Nodes (33): ShortRow(), TABS, TabsLayout(), Profile(), STYLE_LABEL, IconBell(), IconChart(), IconChevron() (+25 more)

### Community 14 - "tts.ts"
Cohesion: 0.15
Nodes (22): DELETE(), maxDuration, POST(), createVoice(), cutsByHearing(), deleteVoice(), faster(), geminiWav() (+14 more)

### Community 15 - "sarvam.ts"
Cohesion: 0.12
Nodes (28): POST(), maxDuration, POST(), POST(), POST(), maxDuration, POST(), checkCanAddVideo() (+20 more)

### Community 16 - "generation.ts"
Cohesion: 0.10
Nodes (34): maxDuration, POST(), ask(), asOwner(), bestSpan(), cleanHashtags(), EMPTY_TAGS, englishLetters() (+26 more)

### Community 17 - "At"
Cohesion: 0.07
Nodes (155): remotion, Answer(), Black(), Dots(), First(), gold, Hook(), Nodes() (+147 more)

### Community 18 - "IconBack"
Cohesion: 0.36
Nodes (6): metadata, Privacy(), metadata, Terms(), IconBack(), LegalPage()

### Community 19 - "with"
Cohesion: 0.06
Nodes (31): runs-on, steps, VERSION_CODE, jobs, apk, name, on, push (+23 more)

### Community 20 - "idea/route.ts"
Cohesion: 0.29
Nodes (10): maxDuration, POST(), clock(), maxDuration, monthStart(), POST(), Talk, cleanMake() (+2 more)

### Community 21 - "isApp"
Cohesion: 0.09
Nodes (26): @capacitor/app@^8.1.2, @capacitor/browser@^8.0.5, @capacitor/core@^8.6.2, @capacitor/app, @capacitor/browser, @capacitor/core, metadata, RootLayout() (+18 more)

### Community 22 - "scenes.ts"
Cohesion: 0.08
Nodes (36): direct(), BoxPx, checkComp(), cleanComp(), Comp, El, num(), Region (+28 more)

### Community 23 - "clipFlow.ts"
Cohesion: 0.17
Nodes (16): makeAi(), FONT_SETS, PALETTES, CAPTION_TYPES, deliver(), fileName(), files, makeAiOnWeb() (+8 more)

### Community 24 - "FormulaEditor.tsx"
Cohesion: 0.08
Nodes (44): Formulas(), metadata, CaptionMark(), FormulaArt(), GLYPH, CardAction, FormulaCard(), AI_DEFAULT (+36 more)

### Community 25 - "ProjectView.tsx"
Cohesion: 0.08
Nodes (41): Actions(), copy(), Failed(), NeedsUpload(), ProjectView(), Ready(), download(), exportSrt() (+33 more)

### Community 26 - "videos/page.tsx"
Cohesion: 0.14
Nodes (26): ago(), canPost(), ChangeBox(), GAPS, IDEAS, localInput(), nextSlot(), noop() (+18 more)

### Community 27 - "data.ts"
Cohesion: 0.11
Nodes (30): Plan(), PAID, PlanView(), ProjectPage(), Home(), Projects(), Usage(), UsageView() (+22 more)

### Community 28 - "steps"
Cohesion: 0.07
Nodes (26): default, description, options, required, type, action, jobs, renderer (+18 more)

### Community 29 - "mythkit.tsx"
Cohesion: 0.06
Nodes (99): asset(), fontFamily(), wrapLines(), Arm, ARMS, Crowd(), DEF, Face() (+91 more)

### Community 30 - "explainer.ts"
Cohesion: 0.09
Nodes (30): CaptionGroup, DELIVERY, directExplainer(), ExplainerLine, ExplainerPlan, ExplainerScene, fitShots(), Graphic (+22 more)

### Community 31 - "package.json"
Cohesion: 0.15
Nodes (18): devDependencies, @capacitor/android@^8.6.2, tailwindcss@4.3.3, @tailwindcss/turbopack@4.3.3, @types/node@^20, @types/react@^19, @types/react-dom@^19, typescript@^5 (+10 more)

### Community 32 - "llm.ts"
Cohesion: 0.07
Nodes (43): zod, Brief, maxDuration, POST(), maxDuration, POST(), MOODS, hookGuide() (+35 more)

### Community 33 - "drawPerson"
Cohesion: 0.27
Nodes (21): clamp01(), countUp(), Ctx, drawPerson(), chart(), drawIcon(), endpoint(), fit() (+13 more)

### Community 34 - "motionSound.ts"
Cohesion: 0.12
Nodes (23): Scene, cssSizes(), Cue, CueKind, fewer(), kindOf(), makeHole(), Meta (+15 more)

### Community 35 - "LayerKit.tsx"
Cohesion: 0.13
Nodes (13): AddLayers(), FITS, LayerInspector(), LayerLanes(), move(), ms(), mediaLength(), PreviewLayers() (+5 more)

### Community 36 - "clips.ts"
Cohesion: 0.14
Nodes (18): go(), restore(), AiRequest, Caption, Clips, editVideo(), forgetVideo(), JobInfo (+10 more)

### Community 37 - "LangId"
Cohesion: 0.15
Nodes (22): LangId, WritingStyle, DIRECTOR_VERSION, directorPrompt(), TemplateName, TEMPLATES, IDEA_VERSION, LANG_NAME (+14 more)

### Community 38 - "compilerOptions"
Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+10 more)

### Community 39 - "WebVideos.tsx"
Cohesion: 0.15
Nodes (21): CloudList(), act(), Item, useObjectUrl(), WebVideos(), when(), IconDownload(), CloudVideo (+13 more)

### Community 40 - "ClipMaker.tsx"
Cohesion: 0.09
Nodes (38): AiStyle, ClipMaker(), chooseVideo(), knownVideo(), makeClip(), openEditor(), reviewScenes(), FEELS (+30 more)

### Community 42 - "prefs.tsx"
Cohesion: 0.18
Nodes (16): LanguagePage(), LanguagePicker(), finish(), next(), STYLE_EXAMPLES, HeroArt(), Welcome(), IconArrow() (+8 more)

### Community 43 - "STYLES.md"
Cohesion: 0.14
Nodes (12): Layout, Licence, Roadmap, Rupantar Style Library (रूपांतर स्टाइल लाइब्रेरी), Use it, Captions & Talking Head, Cinema & Pop, Data, Money & News (+4 more)

### Community 44 - "motionPaint.ts"
Cohesion: 0.08
Nodes (35): FontSpec, AiVideoError, allScenes(), one(), b64ToBytes(), illustrations(), makeExplainer(), sceneImage() (+27 more)

### Community 45 - "with"
Cohesion: 0.05
Nodes (35): TOKEN, runs-on, steps, timeout-minutes, jobs, film, name, on (+27 more)

### Community 46 - "@mediapipe/tasks-vision"
Cohesion: 0.67
Nodes (3): @mediapipe/tasks-vision@^1.2.3, @mediapipe/tasks-vision, getDetector()

### Community 47 - "Edit.tsx"
Cohesion: 0.14
Nodes (32): Captions(), Phrase(), plain(), Backdrops(), Edit(), fontsOf(), Notice(), CaptionPage (+24 more)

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
Cohesion: 0.14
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
Cohesion: 0.14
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

### Community 74 - "Moments.tsx"
Cohesion: 0.09
Nodes (32): Diagram(), card(), DiagramItem, DiagramShape, ease(), Line(), pop(), Base (+24 more)

### Community 75 - "drawIcon"
Cohesion: 0.22
Nodes (4): C, drawIcon(), arc(), oval()

### Community 76 - "composePaint.ts"
Cohesion: 0.13
Nodes (23): Box, brandIcon(), clamp01(), Comp, countUp(), Ctx, drawComp(), col() (+15 more)

### Community 77 - "How to make a Rupantar clip in a style"
Cohesion: 0.29
Nodes (5): 1. Inputs, 2. Steps, 3. Rules for every style, 4. Adding a new style, How to make a Rupantar clip in a style

### Community 78 - "signature_moves"
Cohesion: 0.29
Nodes (7): type, signature_moves, uses, items, type, items, type

### Community 80 - "studioVideo.ts"
Cohesion: 0.11
Nodes (29): elevenReady(), timeWords(), biquad(), kWeight(), lufs(), normalizeWav(), mixUnder(), musicAt() (+21 more)

### Community 81 - "ScreenSkeleton"
Cohesion: 0.60
Nodes (3): Loading(), Loading(), ScreenSkeleton()

### Community 83 - "scripts"
Cohesion: 0.40
Nodes (5): scripts, build, dev, lint, start

### Community 84 - "studio.ts"
Cohesion: 0.08
Nodes (26): buildStudio(), Built, chapters(), DEFS, directStudio(), END, FILLER, GLOW (+18 more)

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

### Community 92 - "types.ts"
Cohesion: 0.09
Nodes (30): @remotion/layout-utils, @remotion/layout-utils@4.0.547, overlapArea(), placeBlock(), safeZone(), baseSizes(), Block, Box (+22 more)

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

### Community 100 - "vercel.json"
Cohesion: 0.29
Nodes (6): film-*, main, git, deploymentEnabled, regions, $schema

### Community 102 - "StudioView.tsx"
Cohesion: 0.10
Nodes (26): Eleven, Profile, StudioSettings(), Busy, call(), card(), LENGTHS, noop() (+18 more)

### Community 103 - "server/choices.ts"
Cohesion: 0.14
Nodes (19): AiServices(), Data, Row, rs(), GET(), KIND_LABEL, me(), PART_LABEL (+11 more)

### Community 104 - "library/page.tsx"
Cohesion: 0.20
Nodes (5): KNOWN, TYPES, FILTERS, Item, ITEMS

### Community 105 - "PackScene.tsx"
Cohesion: 0.17
Nodes (30): Block(), Chip(), LIMITS, PackBlock, Ring(), Stack(), Stat, Stats() (+22 more)

### Community 107 - "@capacitor/cli"
Cohesion: 0.50
Nodes (3): config, @capacitor/cli@^8.6.2, @capacitor/cli

### Community 108 - "@supabase/supabase-js"
Cohesion: 0.33
Nodes (4): @fontsource-variable/plus-jakarta-sans@^5.3.0, @supabase/supabase-js@^2.119.0, @fontsource-variable/plus-jakarta-sans, @supabase/supabase-js

### Community 109 - "studioStore.ts"
Cohesion: 0.15
Nodes (24): maxDuration, POST(), PUT(), GET(), PUT(), cleanTags(), POST(), metadata (+16 more)

### Community 110 - "paint.ts"
Cohesion: 0.12
Nodes (22): CapEdit, FontSet, accentOf(), captionPainter(), backOut(), drawToken(), ease(), layout() (+14 more)

### Community 111 - "checks.ts"
Cohesion: 0.13
Nodes (26): ok(), captionTrue(), Check, checkScript(), named(), near(), scoreOpening(), scoreTitle() (+18 more)

### Community 112 - "server/layout.ts"
Cohesion: 0.08
Nodes (33): DELIVERY, DirectedLine, fitsFor(), LATIN_ONLY, layOut(), LineSchema, NEEDS_ITEMS, NEEDS_NUMBER (+25 more)

### Community 113 - "eslint.config.mjs"
Cohesion: 0.33
Nodes (5): eslintConfig, eslint@^9, eslint-config-next@16.4.6, eslint, eslint-config-next

### Community 114 - "explainerPainter"
Cohesion: 0.22
Nodes (34): back(), clamp(), easeOut(), explainerPainter(), accentA(), arrive(), boldFont(), camOf() (+26 more)

### Community 115 - "swiss.tsx"
Cohesion: 0.25
Nodes (25): Art, ARTS, Bars(), Big(), Chapter(), Circle(), clamp(), D (+17 more)

### Community 118 - "SceneTimeline.tsx"
Cohesion: 0.19
Nodes (13): clock(), CompStill(), LOOK_NAMES, PersonMoment, plainMain(), SceneBadge, SceneLine, ScenePlan (+5 more)

### Community 119 - "hooks.ts"
Cohesion: 0.21
Nodes (13): betterHook(), clamp(), FILLER, HOOK_FORMULAS, HOOK_RULES, HookFormula, scorable(), scoreHook() (+5 more)

### Community 120 - "scenes/index.tsx"
Cohesion: 0.09
Nodes (18): plain(), SceneWords, useCue(), D, End(), endScenes, PATHS, glowsplitScenes (+10 more)

### Community 121 - "studio/package.json"
Cohesion: 0.11
Nodes (22): esbuild, @remotion/player, dependencies, react@19.2.0, react-dom@19.2.0, remotion@4.0.547, @remotion/player@4.0.547, description (+14 more)

### Community 122 - "YouTubePosts.tsx"
Cohesion: 0.39
Nodes (6): fetchPosts(), local(), Post, state(), when(), YouTubePosts()

### Community 123 - "StudioKitView.tsx"
Cohesion: 0.17
Nodes (17): Block(), CopyButton(), POSES, StudioKitView(), saveCover(), TONES, clock(), FRAME (+9 more)

### Community 124 - "plain"
Cohesion: 0.19
Nodes (14): bare(), Beat, glowGraphic(), mythCard(), mythTitle(), num(), opens(), packBlock() (+6 more)

### Community 125 - "StyleFrames.tsx"
Cohesion: 0.28
Nodes (8): Frame(), onLoad(), seek(), Line, Preview, StyleFrames(), draw(), VideoJob

### Community 126 - "geometry.ts"
Cohesion: 0.17
Nodes (17): faceFor(), faceRectAt(), faceRectOver(), focusFor(), footageView(), median(), panels(), Placement (+9 more)

### Community 127 - "studioAudio.ts"
Cohesion: 0.15
Nodes (18): fetchPcm(), Track, SoundCue, AudioCheck, catalogue(), effect(), effectsFor(), FX (+10 more)

### Community 128 - "retakes.ts"
Cohesion: 0.43
Nodes (5): earlierTakes(), isRetake(), norm(), overlap(), Phrase

### Community 129 - "useBackClose.ts"
Cohesion: 0.40
Nodes (3): Entry, onPop(), stack

### Community 130 - "eleven.ts"
Cohesion: 0.16
Nodes (16): Alignment, CHANNEL_SPEED, elevenAccount(), ElevenError, elevenTake(), ElevenVoice, KEY(), performance() (+8 more)

### Community 131 - "fonts.ts"
Cohesion: 0.16
Nodes (10): add(), base(), File, FONTS, needScripts(), NO_EXT, seen, root (+2 more)

### Community 132 - "compilerOptions"
Cohesion: 0.15
Nodes (12): compilerOptions, esModuleInterop, isolatedModules, jsx, lib, module, moduleResolution, noEmit (+4 more)

## Knowledge Gaps
- **12 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `next` connect `createClient` to `[id]/voice/route.ts`, `ui.tsx`, `presenter.ts`, `youtube.ts`, `music.ts`, `hyperframes.ts`, `dependencies`, `NewView.tsx`, `icons.tsx`, `tts.ts`, `sarvam.ts`, `generation.ts`, `IconBack`, `idea/route.ts`, `isApp`, `ProjectView.tsx`, `videos/page.tsx`, `data.ts`, `package.json`, `llm.ts`, `WebVideos.tsx`, `ClipMaker.tsx`, `prefs.tsx`, `StudioView.tsx`, `server/choices.ts`, `library/page.tsx`, `studioStore.ts`?**
  _High betweenness centrality (0.125) - this node is a cross-community bridge._
- **Should `motionPainter` be split into smaller, more focused modules?**
  _Cohesion score 0.06465826144658261 - nodes in this community are weakly interconnected._
- **Why does `motionPainter()` connect `motionPainter` to `motionPaint.ts`, `drawIcon`?**
  _High betweenness centrality (0.049) - this node is a cross-community bridge._
- **Should `[id]/voice/route.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.07027168234064786 - nodes in this community are weakly interconnected._
- **Why does `server-only` connect `[id]/voice/route.ts` to `presenter.ts`, `youtube.ts`, `music.ts`, `hyperframes.ts`, `createClient`, `dependencies`, `tts.ts`, `sarvam.ts`, `generation.ts`, `scenes.ts`, `data.ts`, `explainer.ts`, `package.json`, `llm.ts`, `motionSound.ts`, `studioVideo.ts`, `studio.ts`, `server/choices.ts`, `studioStore.ts`, `server/layout.ts`, `studioAudio.ts`, `eleven.ts`?**
  _High betweenness centrality (0.039) - this node is a cross-community bridge._
- **Should `ui.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.11092436974789915 - nodes in this community are weakly interconnected._
- **Should `youtube.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.08735150244584207 - nodes in this community are weakly interconnected._