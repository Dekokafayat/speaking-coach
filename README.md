# Podium, a speaking coach

A free, private speaking coach that installs from the browser. No accounts, no keys, no paid services.

Four modes: **Speak** (a topic and a clock), **Present** (teleprompter or bullets), **Spar** (a client, interviewer or tough audience asks out loud) and **Sounds** (one a day). Each recording gets playback, a transcript, fillers, pace, long pauses, one thing done well and one thing to work on.

## Put it online

In the repository: Settings, Pages, "Deploy from a branch", `main`, `/ (root)`. There is no build step.

## What runs where

Everything runs on the phone. No audio is uploaded. The only exception is Chrome's live captions, which are off by default and may send audio to Google.

| Job | Tool | Licence |
|---|---|---|
| Transcript and word timings | Whisper base.en, 8-bit | MIT |
| Finding "um" and "uh" | FrameHold filler detector v3 | Apache-2.0 |
| Running both | Transformers.js, ONNX Runtime Web | Apache-2.0, MIT |
| Voice for Sounds | Piper: Cori (public domain), a few words by Jenny (Dioco) | see voice pages |
| Voices for Spar | Kokoro 82M | Apache-2.0 |
| Fonts | Bricolage Grotesque, Figtree | OFL |

Whisper drops most ums. In testing it kept 1 of 28, which is why there is a separate detector and tap-to-mark.

## Honest limits

- There is no pronunciation score. "Understood" only means Whisper recognised the word.
- Whisper mishears Nigerian accents more than American ones (roughly one word in four on a small public test set).
- The detector is trained on "um" and "uh" only. Other fillers come from the transcript.
- Spar follow-ups depend on the length of the answer, not its meaning.

## Adding to it

`js/providers.js` has two empty slots, `pronunciation` and `sparring`. Never put a key in this code: it is public.

- `js/defaults.js`: starting topics, questions, sounds and fillers
- `js/signal.js`, `js/analysis.js`: all the measuring, with tests in `tools/`
- `src/engine.js`: the speech worker. Build with `cd tools && npm install && npm run build`, then update its size in `js/engine.js` and raise `speaking-coach-tools-v1` to `v2` in both `js/engine.js` and `sw.js`
- `sw.js`: offline use. It also adds the headers that let the engine use several cores, since GitHub Pages cannot
- Tests: `cd tools && npm test`
