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
python produce.py --name my-ep --voice elevenlabs           # the exact series voice (needs an ElevenLabs key)
python produce.py --name my-ep --voiceover adam.mp3 --voiceover-speed 1.4   # use a downloaded Adam file instead of the API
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
| voice | `pipeline/tts.py` | Kokoro sound-alike (default) or ElevenLabs Adam, read at 207 ÷ 1.4 wpm, then the series' 1.4× pitch-changing speed-up. Measured sentence gaps (0.43 s) are kept after the speed-up |
| align | `pipeline/align.py` | Word onsets from faster-whisper, matched to the script; sentence bounds are exact |
| timeline | `pipeline/timeline.py` | Cuts land 1 frame before each shot's first word, captions come from aligned words, and the tail is 0.45 s |
| music | `pipeline/music.py` | An original cue per episode (seeded by the title): E minor at 112 BPM (the key and tempo measured across all three references), pad, celesta and pluck bass, no drums. Or `--music FILE`: your own track, looped and faded to length |
| render | `pipeline/render.py` → `renderer/` | Three.js in headless Chromium, frame-exact, in parallel worker segments |
| mix | `pipeline/mix.py` | Voice at −14 LUFS, music 7 dB under (measured in references B and C), no ducking, true-peak limit at −1 dBTP, then AAC mux |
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

## Voice

The series voice is **ElevenLabs "Adam"** with one edit after generation: **1.4× speed with "Change audio pitch" on**,
as CapCut does it. That is a tape-style speed-up, so tempo, pitch and formants all rise together (+5.8 semitones).
The pipeline applies the same edit to whichever voice it uses (`voice.post` in `config/style.json`). Nothing else is
added: no EQ or compression.

| Provider | What it is | Same voice? |
|---|---|---|
| `kokoro` (default) | Open-source sound-alike: Kokoro `am_eric` + `am_liam` 50/50 → 1.4× pitch edit. Picked from the licensed Kokoro voices by pitch, brightness, pace and speaker similarity, with nothing trained on reference audio. Measured: 208 wpm articulation (reference 207), 178 wpm overall (180), F0 195 Hz (209–213), brightness within 2% | No. A sound-alike: speaker similarity 0.25, same voice is 0.65 or more |
| `elevenlabs` | Adam (`pNInz6obpgDQGcFmaJgB`) at web defaults, whole script in one request, then the 1.4× pitch edit | Yes. Needs an API key: `ELEVENLABS_API_KEY`, or a network secret for `api.elevenlabs.io` |
| `--voiceover FILE` | Narration you export yourself (e.g. Adam from the ElevenLabs website). Add `--voiceover-speed 1.4` for a raw download | Yes |

QC scores speaker identity for every episode with `pipeline/voice_match.py` (ECAPA-TDNN). The reference profile is
built once with `python -m pipeline.voice_match --reference ref.mp4 --save-profile` and kept in gitignored
`models/`. Held-out reference audio scores 0.88–0.96.

## Music

Every episode ships with a music bed. By default it is an original cue, so the video is safe to post anywhere.

The series track that runs under references A and C is somebody else's audio and is not bundled or extracted. To use it, or any other track:

- **In TikTok or CapCut** (the usual route): render with `--no-music`, upload, then tap the sound on the original video → *Use this sound*, or add it in CapCut. Set the sound level so the voice stays on top. The references sit the music about 7 dB under the voice.
- **A file you have rights to:** `python produce.py --name my-episode --from music --music track.mp3 [--music-offset 12.5]`. The track is looped with crossfades, faded in and out, and levelled 7 dB under the voice automatically.

## Credentials and integrations

| Need | How |
|---|---|
| Claude API (script writer) | `ant auth login` (browser sign-in), or `ANTHROPIC_API_KEY`. Not needed with `--storyboard` |
| ElevenLabs (series voice) | API key as `ELEVENLABS_API_KEY`, or a network secret for `api.elevenlabs.io`. The voice is Adam by default; `ELEVENLABS_VOICE_ID` overrides it. Uses `/v1/text-to-speech/{voice_id}/with-timestamps`. Commercial use needs a paid ElevenLabs plan |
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
- TikTok and CapCut built-in voices have no public API. If you switch to one, export the narration from the app
  (`--voiceover`).
