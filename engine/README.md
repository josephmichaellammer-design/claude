# Short-form animated video engine

This engine turns a topic into a finished 9:16 1080×1920 MP4. Every video has the same look, voice, pacing, captions, music and mix as the reverse-engineered reference series.

```
topic ──► script + storyboard ──► auto-director ──► voiceover ──► word alignment ──► timeline
          (Claude API)            (shots, cast,     (Kokoro or    (faster-whisper)    (cuts on words,
                                   camera rules)    ElevenLabs)                       captions)
                                                                                          │
final.mp4 ◄── mux ◄── mix/master ◄── original music ◄──────────── 3D render ◄─────────────┘
   │          (-14 LUFS, -1 dBTP)    (procedural)                  (Three.js, headless)
   └──► QC scorecard vs the reference (qc.md)
```

| Doc | What it covers |
|---|---|
| `analysis/REFERENCE_ANALYSIS.md` | Phase 1: the measured breakdown of the reference |
| `BLUEPRINT.md` | Phase 2: the series rules, with every number marked as measured or estimated |
| `config/style.json` | Those rules as configuration; the pipeline reads it |
| `config/characters.json` | The cast bible, so recurring characters look identical in every episode |

## Quick start

```bash
cd engine
pip install -r requirements.txt
sudo apt-get install -y ffmpeg rubberband-cli      # ffmpeg ≥ 6, Rubber Band ≥ 3 (R3 engine)
(cd renderer && npm install)                       # three.js r170; needs Node ≥ 18 and Playwright's Chromium
python -m pipeline.setup_models                    # Kokoro-82M (Apache-2.0) + faster-whisper small.en, ~420 MB

ant auth login        # or: export ANTHROPIC_API_KEY=...   (only needed for --topic)

python produce.py --topic "a town where gravity switches off every Sunday"
# -> projects/a-town-where-gravity-switches-off-every-sunday/final.mp4 and qc.md
```

### Other ways to run it

```bash
python produce.py --storyboard examples/smoke_test.json --name smoke-test --quality draft   # no API key needed
python produce.py --name my-ep --preview 0,120,600          # render stills only, to check framing quickly
python produce.py --name my-ep --from render --quality high # re-render after editing storyboard/style
python produce.py --name my-ep --voice elevenlabs           # premium voice (see below)
python produce.py --name my-ep --voiceover export.m4a       # the exact app voice, used untouched (see "Exact voice")
python -m pipeline.script_writer "topic" > storyboard.json  # write the storyboard only, to edit by hand
```

The project folder holds every intermediate file. You can edit any of them and re-run from the next stage with `--from`:

- `storyboard.json`
- `directed.json`
- `voice.wav` and `voice.json`
- `words.json`
- `timeline.json`
- `music.wav`
- `video_silent.mp4`
- `mix.wav`
- `final.mp4`
- `qc.md`

## Stages

| Stage | Module | What it does |
|---|---|---|
| storyboard | `pipeline/script_writer.py` | Calls the Claude API with the house style encoded in the system prompt. Structured outputs force valid sets, actions, props and camera values |
| direct | `pipeline/storyboard.py` | Resolves the cast from the bible (the hero is locked), expands callbacks, splits long lines into coverage pairs, places actors and props, and sets the camera defaults and move mix |
| voice | `pipeline/tts.py` | Kokoro voice blend, auto-calibrated to 207 wpm, with a +3 semitone formant-preserving lift and a narration EQ/compression chain. Measured sentence gaps are inserted |
| align | `pipeline/align.py` | Word onsets from faster-whisper, matched to the script; sentence bounds are exact |
| timeline | `pipeline/timeline.py` | Cuts land 1 frame before each shot's first word, captions come from aligned words, and the tail is 0.45 s |
| music | `pipeline/music.py` | An original cue per episode (seeded by the title): A minor at 112 BPM, pad, celesta and pluck bass, no drums |
| render | `pipeline/render.py` → `renderer/` | Three.js in headless Chromium, frame-exact, in parallel worker segments |
| mix | `pipeline/mix.py` | Voice at −14 LUFS, music 10 dB under, no ducking, true-peak limit at −1 dBTP, then AAC mux |
| qc | `pipeline/qc.py` + `pipeline/videostats.py` | Measures the result with the same code used on the reference and writes `qc.md` |

## Render cost

Times were measured on this 4-vCPU container with CPU-only SwiftShader WebGL and 4 workers:

| Quality | Internal resolution | Effects | Measured speed | 17 s video | ~70 s video (est.) |
|---|---|---|---|---|---|
| draft | 540×960 | basic shadows | ~15 frames/s | 0.6 min | ~2.5 min |
| standard | 810×1440, upscaled | soft shadows, bloom, DOF, 4× MSAA | ~6 frames/s | 1.4 min | ~6 min |
| high | 1080×1920 native | as standard + 4K shadow maps | not benchmarked | — | ~2× standard (est.) |

Voice, alignment, music, mix and QC together add about 30 s per episode.

On a machine with a GPU, Chromium uses real WebGL and renders much faster. Pass `--workers` to match your cores.

## Exact voice

The reference narrator is a stock AI voice. Speaker identification rules out Kokoro (best 0.39) and all 21
ElevenLabs default voices (best 0.19), so Kokoro is only a stand-in with matched pitch and pace. QC flags it as a
different voice. To use the identical voice:

1. Find it. Generate the audition paragraph in [`voice/AUDITION.md`](voice/AUDITION.md) with each candidate voice
   in its app, then run `python -m pipeline.voice_match --candidates auditions/`. A score of 0.65 or more is flagged
   MATCH, the same voice scores 0.75–0.95, and other voices score below 0.45.
2. Use it. Every project writes `narration.txt`. Paste it into the app's text-to-speech with that voice, export it,
   then run `python produce.py --name <name> --voiceover export.m4a`.

**What import does to the audio**

- No pitch shift, EQ or compression. Only one static gain to −14 LUFS and a peak limiter.
- `--voiceover-isolate` strips music from an export that has it (Demucs).
- `--voiceover-gaps house` re-cuts only the pauses between sentences to the reference's 0.43 s / 0.62 s pattern.

**Tested** with simulated app exports (AAC, random pauses, one with a music bed). Results:

- 49/49 script words matched.
- Word-onset error 12 ms mean and 20 ms p90, under one frame.
- Held-out audio of the reference narrator scored 0.88 / 0.93 / 0.96 for 8 / 16 / 30 s.

The voice-match profile is built once from the reference and kept in `models/` (gitignored):

```
python -m pipeline.voice_match --reference ref.mp4 --save-profile
```

## Credentials and integrations

| Need | How |
|---|---|
| Claude API (script writer) | `ant auth login` (browser sign-in), or `ANTHROPIC_API_KEY`. Not needed with `--storyboard` |
| ElevenLabs (optional voice) | `ELEVENLABS_API_KEY` and `ELEVENLABS_VOICE_ID` for a voice you own or license. The code is written against the public `/v1/text-to-speech/{voice_id}/with-timestamps` API but is **untested here**, because no key was available. Try it first with `python -m pipeline.tts --selftest elevenlabs` |
| Voice matching (optional) | `pip install -r requirements-voice.txt` (SpeechBrain ECAPA-TDNN, Demucs; local, no key) |
| Everything else | Local and free: Kokoro (Apache-2.0), faster-whisper (MIT), three.js (MIT), Outfit font (OFL) and the procedural music and SFX |

## Changing the style

- Edit `config/style.json`. For example, raise the caption size, change the push-in rate, or set the voice pitch with `voice.kokoro.pitch_semitones`.
- Add a recurring character to `config/characters.json`.
- To add a new set, prop or action, add it in `renderer/web/js/world.js`, `props.js` or `characters.js`. `pipeline/vocab.py` reads the vocabulary from those files, so the script writer, the schema and the validator pick it up automatically.

## Limits

- The characters are rigid-limb rigs with loop animations. There is no lip sync (the reference has none either) and no free-form motion capture.
- The script writer can only stage scenes from the existing vocabulary: 18 sets, 50 props and 48 actions. Unusual topics get approximated.
- QC scores are automated similarity proxies. Watch the video too.
- TikTok and CapCut built-in voices have no public API, so they cannot be synthesised from here. Use them by
  exporting the narration from the app (`--voiceover`).
