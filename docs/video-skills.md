# Outside video tools: what Rupantar uses from them

Checked in November 2026. All are free to use (MIT or CC0).

| Tool | Licence | In the app | Why |
|---|---|---|---|
| [Ghost Editor](https://github.com/kurbaitaev/ghost-editor) | MIT | Ideas used | Its caption rules (never on the face, clear of the platform's right-hand buttons) are now in `StyledCaptions.java`. Its "study a reference edit" step is now **Copy a Short's style** (`src/lib/server/referenceStyle.ts`). Its own scripts need Python, ffmpeg and a laptop, so they are not copied in. |
| [Claude Shorts](https://github.com/AgriciDaniel/claude-shorts) | MIT | Not copied | A laptop tool (faster-whisper + Remotion). Rupantar already finds the best moments, transcribes and renders on the phone. |
| [Motion Skills](https://github.com/iart-ai/motion-skills) | MIT | Not copied | An index of 19 skill packs for coding agents. Useful when designing new motion styles on a laptop; nothing to run in the app. |
| [Awesome Claude Video Skills](https://github.com/zhuyansen/awesome-claude-video-skills) | CC0 | Not copied | A list of links, not software. |
| [Whisper](https://github.com/openai/whisper) | MIT | Not added | Rupantar already transcribes in the cloud. Whisper needs a big download and a graphics card, and is weaker on Telugu and Hindi than the current service. |

## Using Ghost Editor or Claude Shorts on your PC (optional)

They are Claude Code skills for editing your own recordings on the laptop. Install only the one you'll use; each installed skill adds a little to every session.

```powershell
cd $HOME\.claude\skills
git clone --depth 1 https://github.com/kurbaitaev/ghost-editor
git clone --depth 1 https://github.com/AgriciDaniel/claude-shorts
```

Then open Claude Code and say "edit this reel" (Ghost Editor) or "make shorts from this video" (Claude Shorts). Both need Python and ffmpeg; Claude Shorts also wants an NVIDIA graphics card for Whisper.
