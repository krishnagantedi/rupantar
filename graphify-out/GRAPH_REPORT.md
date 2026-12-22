# Graph Report - rupantar  (2026-12-22)

## Corpus Check
- 349 files · ~335,680 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 7 file(s) not represented in the graph (top: (none) 5, .example 1, .ico 1)

## Summary
- 3308 nodes · 10488 edges · 130 communities (117 shown, 13 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 174 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `b7b4c5ba`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- motionPainter
- [id]/voice/route.ts
- data.ts
- Moments.tsx
- youtube.ts
- CaptionEditor.tsx
- [id]/voice/route.ts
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
- words.ts
- app/layout.tsx
- scenes.ts
- clipFlow.ts
- FormulaEditor.tsx
- ProjectView.tsx
- videos/page.tsx
- server/compose.ts
- steps
- mythkit.tsx
- explainer.ts
- package.json
- llm.ts
- drawPerson
- motionSound.ts
- director.v3.ts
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
- Stage.tsx
- @aws-sdk/s3-request-presigner
- @capacitor/app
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
- @fontsource-variable/anek-devanagari@^5.3.0
- @capacitor/cli
- @supabase/supabase-js
- studioStore.ts
- linkedom
- checks.ts
- server/layout.ts
- eslint.config.mjs
- explainerPainter
- swiss.tsx
- @fontsource-variable/anek-telugu@^5.3.0
- react@19.3.0
- scenes/index.tsx
- YouTubePosts.tsx
- StudioKitView.tsx
- plain
- StyleFrames.tsx
- studioAudio.ts
- retakes.ts
- useBackClose.ts
- fonts.ts
- compilerOptions
- @fontsource-variable/anek-tamil@^5.3.0
- film.sh

## God Nodes (most connected - your core abstractions)
1. `motionPainter()` - 248 edges
2. `scene()` - 188 edges
3. `text()` - 188 edges
4. `clamp()` - 178 edges
5. `mainOf()` - 170 edges
6. `plain()` - 169 edges
7. `rise()` - 162 edges
8. `rgba()` - 138 edges
9. `lay()` - 125 edges
10. `drawLaid()` - 121 edges

## Surprising Connections (you probably didn't know these)
- `video-shotcraft` --references--> `flyline()`  [INFERRED]
  third_party/video-shotcraft/NOTICE.md → src/lib/web/motionPaint.ts
- `video-shotcraft` --references--> `fracture()`  [INFERRED]
  third_party/video-shotcraft/NOTICE.md → src/lib/web/motionPaint.ts
- `video-shotcraft` --references--> `letterspace()`  [INFERRED]
  third_party/video-shotcraft/NOTICE.md → src/lib/web/motionPaint.ts
- `video-shotcraft` --references--> `oscilloscope()`  [INFERRED]
  third_party/video-shotcraft/NOTICE.md → src/lib/web/motionPaint.ts
- `said()` --indirect_call--> `plain()`  [INFERRED]
  src/lib/server/eleven.ts → src/lib/studio/words.ts

## Import Cycles
- None detected.

## Communities (130 total, 13 thin omitted)

### Community 0 - "motionPainter"
Cohesion: 0.06
Nodes (261): clamp(), hexN(), lum(), mix(), motionPainter(), animeImpact(), draw(), attentionBounce() (+253 more)

### Community 1 - "[id]/voice/route.ts"
Cohesion: 0.09
Nodes (49): maxDuration, POST(), maxDuration, Picks, POST(), Lines, maxDuration, NAMES (+41 more)

### Community 2 - "data.ts"
Cohesion: 0.07
Nodes (47): Plan(), PAID, PlanView(), greeting(), HomeView(), Home(), Projects(), ATTENTION (+39 more)

### Community 3 - "Moments.tsx"
Cohesion: 0.17
Nodes (17): Diagram(), card(), DiagramItem, DiagramShape, ease(), Line(), pop(), Base (+9 more)

### Community 4 - "youtube.ts"
Cohesion: 0.08
Nodes (47): GET(), clock(), monthStart(), POST(), POST(), DELETE(), failed(), GET() (+39 more)

### Community 5 - "CaptionEditor.tsx"
Cohesion: 0.06
Nodes (54): accentOf(), CAPTION_TYPES, CaptionEditor(), onPointerDown(), onPointerMove(), toggle(), update(), CaptionPreview() (+46 more)

### Community 6 - "[id]/voice/route.ts"
Cohesion: 0.07
Nodes (48): GET(), chooseIllustrations(), creatorBrief(), keepAndSend(), maxDuration, POST(), TEXTY, GET() (+40 more)

### Community 7 - "hyperframes.ts"
Cohesion: 0.04
Nodes (75): @hyperframes/aws-lambda, maxDuration, POST(), GET(), Kept, Line, clean(), configured() (+67 more)

### Community 8 - "createClient"
Cohesion: 0.07
Nodes (46): nextConfig, next, @supabase/ssr, @vercel/blob, DELETE(), POST(), POST(), DELETE() (+38 more)

### Community 9 - "dependencies"
Cohesion: 0.09
Nodes (22): dependencies, aws4fetch@^1.0.20, @fontsource-variable/anek-latin@^5.3.0, @fontsource-variable/geist@^5.3.0, @fontsource-variable/plus-jakarta-sans@^5.3.0, @hyperframes/aws-lambda@^0.9.91, jsonrepair@^3.15.0, mediabunny@^1.66.2 (+14 more)

### Community 10 - "lib/styles.ts"
Cohesion: 0.09
Nodes (27): DEMO, LookMotion(), face(), FACES, fam(), LookPicker(), LookSample(), clipStyle() (+19 more)

### Community 11 - "media.ts"
Cohesion: 0.06
Nodes (35): mediabunny, Music, Composer, composer(), drawMedia(), drawText(), videoFrame(), Ctx (+27 more)

### Community 12 - "NewView.tsx"
Cohesion: 0.07
Nodes (29): EXT_BY_TYPE, NewView(), start(), noop(), Picked, readDuration(), Stage, STYLE_LABEL (+21 more)

### Community 13 - "icons.tsx"
Cohesion: 0.13
Nodes (31): ShortRow(), TABS, TabsLayout(), Profile(), STYLE_LABEL, IconBell(), IconChart(), IconChevron() (+23 more)

### Community 14 - "tts.ts"
Cohesion: 0.12
Nodes (27): DELETE(), maxDuration, POST(), scribeReady(), scribeWords(), createVoice(), cutsByHearing(), deleteVoice() (+19 more)

### Community 15 - "sarvam.ts"
Cohesion: 0.11
Nodes (31): server-only, POST(), POST(), maxDuration, POST(), ProjectPage(), getProject(), checkCanAddVideo() (+23 more)

### Community 16 - "generation.ts"
Cohesion: 0.11
Nodes (34): maxDuration, POST(), betterHook(), ask(), bestSpan(), cleanHashtags(), EMPTY_TAGS, englishLetters() (+26 more)

### Community 17 - "At"
Cohesion: 0.08
Nodes (153): remotion, Answer(), Black(), Dots(), First(), gold, Hook(), Nodes() (+145 more)

### Community 18 - "IconBack"
Cohesion: 0.36
Nodes (6): metadata, Privacy(), metadata, Terms(), IconBack(), LegalPage()

### Community 19 - "with"
Cohesion: 0.06
Nodes (31): runs-on, steps, VERSION_CODE, jobs, apk, name, on, push (+23 more)

### Community 20 - "words.ts"
Cohesion: 0.19
Nodes (15): claimed(), claims(), figureSaid(), missing(), numbersIn(), add(), close(), flush() (+7 more)

### Community 21 - "app/layout.tsx"
Cohesion: 0.32
Nodes (5): metadata, RootLayout(), viewport, SiteFrame(), PrefsProvider()

### Community 22 - "scenes.ts"
Cohesion: 0.13
Nodes (20): direct(), fitsFor(), layOut(), shuffled(), Badge, BadgeSchema, Beat, beatsOf() (+12 more)

### Community 23 - "clipFlow.ts"
Cohesion: 0.15
Nodes (17): makeAi(), FONT_SETS, PALETTES, CAPTION_TYPES, deliver(), fileName(), files, makeAiOnWeb() (+9 more)

### Community 24 - "FormulaEditor.tsx"
Cohesion: 0.08
Nodes (44): Formulas(), metadata, CaptionMark(), FormulaArt(), GLYPH, CardAction, FormulaCard(), AI_DEFAULT (+36 more)

### Community 25 - "ProjectView.tsx"
Cohesion: 0.14
Nodes (26): copy(), Failed(), NeedsUpload(), ProjectView(), Ready(), download(), exportSrt(), notify() (+18 more)

### Community 26 - "videos/page.tsx"
Cohesion: 0.15
Nodes (24): ago(), canPost(), ChangeBox(), go(), GAPS, IDEAS, localInput(), nextSlot() (+16 more)

### Community 27 - "server/compose.ts"
Cohesion: 0.16
Nodes (12): BoxPx, checkComp(), cleanComp(), Comp, El, num(), Region, REGION_PX (+4 more)

### Community 28 - "steps"
Cohesion: 0.07
Nodes (26): default, description, options, required, type, action, jobs, renderer (+18 more)

### Community 29 - "mythkit.tsx"
Cohesion: 0.06
Nodes (97): asset(), wrapLines(), Arm, ARMS, Crowd(), DEF, Face(), Hair() (+89 more)

### Community 30 - "explainer.ts"
Cohesion: 0.09
Nodes (28): CaptionGroup, DELIVERY, directExplainer(), ExplainerLine, ExplainerPlan, ExplainerScene, fitShots(), Graphic (+20 more)

### Community 31 - "package.json"
Cohesion: 0.15
Nodes (18): devDependencies, @capacitor/android@^8.6.2, tailwindcss@4.3.3, @tailwindcss/turbopack@4.3.3, @types/node@^20, @types/react@^19, @types/react-dom@^19, typescript@^5 (+10 more)

### Community 32 - "llm.ts"
Cohesion: 0.07
Nodes (49): zod, maxDuration, POST(), Brief, maxDuration, POST(), clock(), maxDuration (+41 more)

### Community 33 - "drawPerson"
Cohesion: 0.27
Nodes (21): clamp01(), countUp(), Ctx, drawPerson(), chart(), drawIcon(), endpoint(), fit() (+13 more)

### Community 34 - "motionSound.ts"
Cohesion: 0.12
Nodes (23): Scene, cssSizes(), Cue, CueKind, fewer(), kindOf(), makeHole(), Meta (+15 more)

### Community 35 - "director.v3.ts"
Cohesion: 0.20
Nodes (11): MOOD_TAGS, DIRECTOR_VERSION, directorPrompt(), ICONS, TemplateName, TEMPLATES, DIRECTOR_VERSION, KINDS (+3 more)

### Community 36 - "clips.ts"
Cohesion: 0.12
Nodes (21): saveCover(), post(), schedule(), tooSoon(), restore(), AiRequest, Caption, Clips (+13 more)

### Community 37 - "LangId"
Cohesion: 0.21
Nodes (16): LANG_NAME, MIX_NAME, postsPrompt(), PROMPT_VERSION, rewritePostPrompt(), rewriteShortPrompt(), shortsPrompt(), voiceRules() (+8 more)

### Community 38 - "compilerOptions"
Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+10 more)

### Community 39 - "WebVideos.tsx"
Cohesion: 0.17
Nodes (19): CloudList(), act(), Item, useObjectUrl(), WebVideos(), when(), IconDownload(), CloudVideo (+11 more)

### Community 40 - "ClipMaker.tsx"
Cohesion: 0.09
Nodes (35): AiStyle, ClipMaker(), chooseVideo(), knownVideo(), makeClip(), openEditor(), reviewScenes(), FEELS (+27 more)

### Community 42 - "prefs.tsx"
Cohesion: 0.08
Nodes (34): LanguagePage(), LanguagePicker(), finish(), next(), STYLE_EXAMPLES, HeroArt(), Welcome(), TranscriptEditor() (+26 more)

### Community 43 - "STYLES.md"
Cohesion: 0.14
Nodes (12): Layout, Licence, Roadmap, Rupantar Style Library (रूपांतर स्टाइल लाइब्रेरी), Use it, Captions & Talking Head, Cinema & Pop, Data, Money & News (+4 more)

### Community 44 - "motionPaint.ts"
Cohesion: 0.06
Nodes (50): CapEdit, FontSpec, AiVideoError, allScenes(), one(), b64ToBytes(), illustrations(), makeExplainer() (+42 more)

### Community 45 - "with"
Cohesion: 0.05
Nodes (35): TOKEN, runs-on, steps, timeout-minutes, jobs, film, name, on (+27 more)

### Community 46 - "@mediapipe/tasks-vision"
Cohesion: 0.67
Nodes (3): @mediapipe/tasks-vision@^1.2.3, @mediapipe/tasks-vision, getDetector()

### Community 47 - "Edit.tsx"
Cohesion: 0.12
Nodes (26): Captions(), Phrase(), plain(), Backdrops(), Edit(), fontsOf(), Notice(), CaptionPage (+18 more)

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

### Community 74 - "Stage.tsx"
Cohesion: 0.14
Nodes (23): clamp01(), fitStack(), pageLines(), plain(), shown(), Stack(), StackLine, TimedWord (+15 more)

### Community 77 - "How to make a Rupantar clip in a style"
Cohesion: 0.29
Nodes (5): 1. Inputs, 2. Steps, 3. Rules for every style, 4. Adding a new style, How to make a Rupantar clip in a style

### Community 78 - "signature_moves"
Cohesion: 0.29
Nodes (7): type, signature_moves, uses, items, type, items, type

### Community 80 - "studioVideo.ts"
Cohesion: 0.11
Nodes (35): Alignment, CHANNEL_SPEED, elevenReady(), elevenTake(), ElevenVoice, KEY(), performance(), plainPerformance() (+27 more)

### Community 81 - "ScreenSkeleton"
Cohesion: 0.60
Nodes (3): Loading(), Loading(), ScreenSkeleton()

### Community 83 - "scripts"
Cohesion: 0.40
Nodes (5): scripts, build, dev, lint, start

### Community 84 - "studio.ts"
Cohesion: 0.07
Nodes (30): buildStudio(), Built, chapters(), DEFS, Direction, directStudio(), END, FILLER (+22 more)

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
Cohesion: 0.07
Nodes (46): faceFor(), faceRectAt(), faceRectOver(), focusFor(), footageView(), median(), overlapArea(), panels() (+38 more)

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
Cohesion: 0.06
Nodes (46): @capacitor/browser@^8.0.5, @capacitor/core@^8.6.2, @capacitor/browser, @capacitor/core, SignIn(), google(), SignInPage(), Eleven (+38 more)

### Community 103 - "server/choices.ts"
Cohesion: 0.22
Nodes (10): AiServices(), Data, Row, rs(), Choices, DEFAULTS, Option, Step (+2 more)

### Community 104 - "library/page.tsx"
Cohesion: 0.20
Nodes (5): KNOWN, TYPES, FILTERS, Item, ITEMS

### Community 105 - "PackScene.tsx"
Cohesion: 0.16
Nodes (32): Block(), Chip(), LIMITS, PackBlock, Ring(), Stack(), Stat, Stats() (+24 more)

### Community 107 - "@capacitor/cli"
Cohesion: 0.50
Nodes (3): config, @capacitor/cli@^8.6.2, @capacitor/cli

### Community 109 - "studioStore.ts"
Cohesion: 0.11
Nodes (35): maxDuration, POST(), PUT(), GET(), PUT(), maxDuration, POST(), metadata (+27 more)

### Community 111 - "checks.ts"
Cohesion: 0.11
Nodes (26): clamp(), FILLER, HOOK_FORMULAS, HOOK_RULES, HookFormula, scorable(), scoreHook(), STOP (+18 more)

### Community 112 - "server/layout.ts"
Cohesion: 0.10
Nodes (23): DELIVERY, DirectedLine, LATIN_ONLY, LineSchema, NEEDS_ITEMS, NEEDS_NUMBER, PHOTO_LAYOUTS, PlannedLine (+15 more)

### Community 113 - "eslint.config.mjs"
Cohesion: 0.33
Nodes (5): eslintConfig, eslint@^9, eslint-config-next@16.4.6, eslint, eslint-config-next

### Community 114 - "explainerPainter"
Cohesion: 0.05
Nodes (81): clock(), CompStill(), LOOK_NAMES, PersonMoment, plainMain(), SceneBadge, SceneLine, ScenePlan (+73 more)

### Community 115 - "swiss.tsx"
Cohesion: 0.09
Nodes (49): esbuild, @remotion/layout-utils, @remotion/player, dependencies, react@19.2.0, react-dom@19.2.0, remotion@4.0.547, @remotion/layout-utils@4.0.547 (+41 more)

### Community 120 - "scenes/index.tsx"
Cohesion: 0.11
Nodes (15): plain(), SceneWords, useCue(), glowsplitScenes, Safe, mythkitScenes, mythkitThumb, swissScenes (+7 more)

### Community 122 - "YouTubePosts.tsx"
Cohesion: 0.33
Nodes (7): fetchPosts(), local(), Post, state(), when(), YouTubePosts(), Sheet()

### Community 123 - "StudioKitView.tsx"
Cohesion: 0.15
Nodes (21): Actions(), Block(), CopyButton(), POSES, StudioKitView(), TONES, clock(), FRAME (+13 more)

### Community 124 - "plain"
Cohesion: 0.19
Nodes (14): flush(), bare(), Beat, glowGraphic(), mythCard(), mythTitle(), num(), packBlock() (+6 more)

### Community 125 - "StyleFrames.tsx"
Cohesion: 0.28
Nodes (8): Frame(), onLoad(), seek(), Line, Preview, StyleFrames(), draw(), VideoJob

### Community 127 - "studioAudio.ts"
Cohesion: 0.09
Nodes (28): fetchPcm(), biquad(), kWeight(), lufs(), mixUnder(), musicAt(), raw(), soft() (+20 more)

### Community 128 - "retakes.ts"
Cohesion: 0.43
Nodes (5): earlierTakes(), isRetake(), norm(), overlap(), Phrase

### Community 129 - "useBackClose.ts"
Cohesion: 0.40
Nodes (3): Entry, onPop(), stack

### Community 131 - "fonts.ts"
Cohesion: 0.17
Nodes (13): add(), base(), File, fontFamily(), FONTS, needScripts(), NO_EXT, seen (+5 more)

### Community 132 - "compilerOptions"
Cohesion: 0.15
Nodes (12): compilerOptions, esModuleInterop, isolatedModules, jsx, lib, module, moduleResolution, noEmit (+4 more)

### Community 133 - "@fontsource-variable/anek-tamil@^5.3.0"
Cohesion: 0.33
Nodes (4): @fontsource-variable/anek-tamil@^5.3.0, @fontsource-variable/geist-mono@^5.3.0, @fontsource-variable/anek-tamil, @fontsource-variable/geist-mono

## Knowledge Gaps
- **13 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `next` connect `createClient` to `[id]/voice/route.ts`, `data.ts`, `youtube.ts`, `[id]/voice/route.ts`, `hyperframes.ts`, `dependencies`, `NewView.tsx`, `icons.tsx`, `tts.ts`, `sarvam.ts`, `generation.ts`, `IconBack`, `app/layout.tsx`, `ProjectView.tsx`, `videos/page.tsx`, `package.json`, `llm.ts`, `WebVideos.tsx`, `ClipMaker.tsx`, `prefs.tsx`, `StudioView.tsx`, `server/choices.ts`, `library/page.tsx`, `studioStore.ts`?**
  _High betweenness centrality (0.095) - this node is a cross-community bridge._
- **Should `motionPainter` be split into smaller, more focused modules?**
  _Cohesion score 0.06465826144658261 - nodes in this community are weakly interconnected._
- **Why does `motionPainter()` connect `motionPainter` to `motionPaint.ts`, `explainerPainter`?**
  _High betweenness centrality (0.066) - this node is a cross-community bridge._
- **Should `[id]/voice/route.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.0893707033315706 - nodes in this community are weakly interconnected._
- **Why does `server-only` connect `sarvam.ts` to `[id]/voice/route.ts`, `data.ts`, `youtube.ts`, `[id]/voice/route.ts`, `hyperframes.ts`, `createClient`, `dependencies`, `tts.ts`, `generation.ts`, `scenes.ts`, `server/compose.ts`, `explainer.ts`, `package.json`, `llm.ts`, `motionSound.ts`, `studioVideo.ts`, `studio.ts`, `studioStore.ts`, `server/layout.ts`, `studioAudio.ts`?**
  _High betweenness centrality (0.037) - this node is a cross-community bridge._
- **Should `data.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.07390873015873016 - nodes in this community are weakly interconnected._
- **Should `youtube.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.08208020050125313 - nodes in this community are weakly interconnected._