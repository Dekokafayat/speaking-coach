# Podium, a speaking coach

A free speaking coach that installs from the browser. Each person connects their own free Groq key. Nothing here costs money.

Four modes: **Speak** (a topic and a clock), **Present** (teleprompter or bullets), **Spar** (a client, interviewer or tough audience asks out loud) and **Sounds** (one a day). Each recording gets playback, a transcript, fillers, pace, long pauses, one thing done well and one thing to work on.

A **12-week plan** (84 days, about ten minutes each) strings these together with three drills: **Paced reading**, **Pause practice** and **Your tricky words**. The speed aim drops every two weeks. Days only move on when finished. **Before and after** is one fixed page, read on days 1, 30, 60 and 84.

## Put it online

In the repository: Settings, Pages, "Deploy from a branch", `main`, `/ (root)`. There is no build step.

## What runs where

Recordings, scores and settings are stored in the browser. With Groq connected (`js/groq.js`), a copy of each recording goes to Groq for the transcript (Whisper large v3 turbo), and the transcript goes there for the comment and sparring questions (gpt-oss-120b). The key is typed in by the user, kept in IndexedDB, sent only to `api.groq.com`, and left out of backups. IndexedDB is shared by every site on the same `github.io` address, so only host pages you trust there.

Without Groq, an optional download runs everything on the phone. It is slower and makes about twice as many mistakes. Chrome's live captions are off by default and may send audio to Google.

| Job | Tool | Licence |
|---|---|---|
| Transcript and word timings | Whisper base.en, 8-bit | MIT |
| Finding "um" and "uh" | FrameHold filler detector v3 | Apache-2.0 |
| Running both | Transformers.js, ONNX Runtime Web | Apache-2.0, MIT |
| Voice for Sounds | Piper: Cori (public domain), a few words by Jenny (Dioco) | see voice pages |
| Voices for Spar | Kokoro 82M | Apache-2.0 |
| Fonts | Bricolage Grotesque, Figtree | OFL |

Whisper drops most ums. Showing it a sample sentence full of them (`STYLE` in `js/groq.js`) fixes that: on 10 short Nigerian clips with 19 ums, the large model went from 2 to 21, about 4 of them extra. Measured on a local copy of the same model.

## How the new measures were checked

- Live speed nudge (`PaceMeter` in `js/voice.js`): counts syllable pulses. Across 95 test clips, some sped up artificially, it correlated 0.84 with true speed. At a 180 limit it flagged 23 of 26 fast clips and 2 of 45 slower ones, averaged over each clip. In a second-by-second simulation with an aim of 205, the current trigger (5% over for three seconds) caught 14 of 16 fast clips with no false alarms in 39.
- Pitch: median error under 0.1 semitone against Praat on 35 clips, with about 10% of frames far off. "Flat" and "faded" cut-offs come from the spread of those voices, not from a listening study.
- Pauses: 15 of 15 judged correctly on four synthetic readings.
- Tricky words come from the transcript, so some are the tool's mistakes. The user decides which to keep.

## Honest limits

- There is no pronunciation score. "Understood" only means Whisper recognised the word.
- Transcripts of Nigerian speakers still have mistakes: on small public samples, the large model got about 1 word in 5 wrong off the cuff, against 2 in 5 for the phone version.
- The detector is trained on "um" and "uh" only. Other fillers come from the transcript.
- Groq's free limits can change. When they run out, recordings wait and can be tried again.
- Without Groq, Spar follow-ups depend on the length of the answer, not its meaning.

## Adding to it

`js/providers.js` has an empty `pronunciation` slot. To use a different service, replace `js/groq.js`. Never put a key in this code: it is public.

- `js/plan.js`: the plan's days and speeds. `js/passages.js`: what the drills read
- `js/defaults.js`: starting topics, questions, sounds and fillers
- `js/signal.js`, `js/analysis.js`: all the measuring, with tests in `tools/`
- `src/engine.js`: the speech worker. Build with `cd tools && npm install && npm run build`, then update its size in `js/engine.js` and raise `speaking-coach-tools-v1` to `v2` in both `js/engine.js` and `sw.js`
- `sw.js`: offline use. Raise `speaking-coach-app-v5` each time you publish a change, or phones keep the old version. It also adds the headers that let the engine use several cores, since GitHub Pages cannot
- Tests: `cd tools && npm test`
