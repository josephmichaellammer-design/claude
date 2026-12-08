# Master Production Blueprint

These are the rules every episode follows so that videos on any topic feel like one series. Each value is marked:

- **[M]** measured on the reference: frame tracking, ASR, pitch and loudness analysis (see `analysis/REFERENCE_ANALYSIS.md`)
- **[E]** an engineering estimate or design choice that reproduces a measured effect

`config/style.json` is the machine-readable copy of this document. The pipeline reads it, so changing a value there changes every future episode.

---

## 1. Series identity

The series is a first-person "what if" story told by one recurring narrator, a cheerful blocky game-avatar kid. He lives in a bright, toy-like 3D world where one impossible rule changes everything. Each episode:

1. states the impossible premise in the first breath;
2. escalates it through literal, funny visuals;
3. flips it with a deadpan twist that re-explains every earlier image.

**Never changes between episodes:**

- the narrator's look and voice
- the caption style
- the camera grammar
- the cut rhythm
- the music palette
- the mix

**Changes per episode:**

- the world rule and its sky signature
- sets and props
- supporting cast
- the music cue (same instrumentation, new melody)

## 2. Delivery format

| Item | Spec |
|---|---|
| Canvas | 1080×1920, 9:16, square pixels [M] |
| Frame rate | 30 fps constant, animated on ones [M] |
| Video | H.264 High, CRF 18, yuv420p, BT.709, `+faststart` [E] |
| Audio | AAC-LC 192 kb/s, 48 kHz stereo [E] |
| Loudness | −14 LUFS integrated, ≤ −1 dBTP [E: platform target]. The reference is served at −22 LUFS [M]; platforms normalise either way |
| Duration | 55–95 s target [E]. The reference runs 128.9 s [M]. Shorter suits the current algorithm, and the beat template scales |
| Ending | Hard cut on the last word plus 0.45 s [M]. No outro, no call to action |

## 3. Visual identity

### 3.1 Rendering look

- Stylised real-time 3D in a game-avatar aesthetic: rounded-box primitives and flat, saturated materials with soft PBR (roughness 0.8–0.95) [M]
- ACES filmic tone mapping, a soft-shadowed key sun, hemisphere sky fill, light distance haze, mild bloom on emissives, and depth of field on close-ups [M]
- Final grade: saturation ×1.20 and contrast ×1.02, so the mean HSV saturation lands at the reference's **0.45** and mean value at **0.65** [M target, E grade]
- High-key with no true blacks. Value p5 is about 0.34 and p95 about 0.85 [M]

### 3.2 Palette (HEX)

| Role | Colours |
|---|---|
| Sky gradient | `#5C8FC4` top → `#8DB3DF` mid → `#C9D6EA` horizon, haze `#B9B4C8` [M] |
| Ground | grass `#4FA63A`, far grass `#5E8F6A`, asphalt `#2E3646`, sidewalk `#C9CDD6`, wood `#9A5236` [M] |
| Building accents | `#E26BA0` `#2A70B3` `#C9343A` `#E8C94A` `#3BB0A8` `#8E6CC9` `#F08A3C` `#7BC4E8` [M] |
| Water | pool `#0A86CC` [M] |
| Caption fill | `#E2FD08` with a black stroke [M] |

### 3.3 The narrator (`hero`), locked for every episode

| Part | Spec |
|---|---|
| Body | Blocky rig, 5.4 units tall. Head is a 1.3-unit rounded cube, square torso, rigid limbs pivoting at shoulder, hip and neck [M proportions, E units] |
| Skin | `#F1E7DD`, a pale neutral |
| Hair | Brown quiff `#8A4A26` |
| Top | Teal hoodie `#1FA7C0` with mustard drawstrings and cuffs `#E8B92A` |
| Bottom | Blue jeans `#2F4F9A` |
| Shoes | Red sneakers `#DA2629` |
| Face | A 2D decal: dot eyes at 33% and 67% width, 52% height. 20 named expressions. Blinks are 3 frames, roughly every 3.4 s [M style, E cadence] |
| Outfits | Named overrides: suit, gold_suit, cleaner, pajamas, astronaut, chef, winter, student. The face and hair never change |

The supporting cast is in `config/characters.json`. The script writer reuses these ids, so a character keeps exactly the same look in every episode.

### 3.4 Worlds

- 18 set types (`renderer/web/js/world.js`), each with lighting presets: day, overcast, sunset, night, interior, interior_night.
- **The sky signature** is the premise made visible: mirror_town, giant_moon, floating_islands, ringed_planet or two_suns. It should appear in at least 25% of shots, usually through the low look-up angle [E from M].
- Background extras animate in loops; shadows are always on.

## 3b. Three-reference study (v2 look)

Two more episodes from the genre were measured: B (143 s, a different creator) and C (124 s, the same narrator as A, speaker similarity 0.95, and the same music track as A).

| | A | B | C |
|---|---|---|---|
| Shots / mean length | 58 / 2.30 s | 65 / 2.21 s | 51 / 2.43 s |
| Content length (no end card) | ~131 s | ~141 s | ~122 s |
| Mean saturation / value | 0.46 / 0.63 | 0.40 / 0.66 | 0.61 / 0.41 (moody) |
| Music under voice | 11.5 dB | 7.0 dB | 7.1 dB |
| Music key / tempo | E / ~112 | E / ~152 | E / ~161 (same track as A) |

What separates their picture from a flat render, and how the engine now does each one:

- **Close-ups keep the whole head.** The hair top sits at about 0.2 of frame height and the eyes at about 0.48, with shoulders filling the bottom. Implemented as CU 5.6 units, ECU 3.8 and MCU 7.0 of frame height, with the head centre at 0.45–0.47.
- **Wider lenses at closer range** give perspective instead of telephoto flatness: 38–50° vertical FOV.
- **Variety without direction:** a slight low angle by default (−4° to −8°) and a 3/4 azimuth that changes from cut to cut. Low and worm angles get a 4° dutch roll.
- **Shallow focus** on everything MS and tighter, with strong background blur on CUs and inserts.
- **Sunlight through a window.** Interiors get a spot light projecting a soft window-pane pattern across the back wall and the characters, so they cast shadows on the wall. Light is warm, with a softer fill.
- **Dressed rooms:** striped wallpaper, wainscot and chair rail, crown moulding, curtains on rods, framed art, rugs and lamps.
- **Exteriors:** big sun-shaded cumulus clouds, a deeper blue sky, and a proper suburban `house_front` (porch, door, shutters, lawn, hedges, trees) for "knock at my door" beats.
- **Grade:** bloom with a high threshold, a warm soft-light tint, and a vignette that darkens the corners. UI inserts skip bloom, DOF and the grade so their text stays crisp.
- **Length:** the writer now targets 115–140 s (340–420 words, 50–65 shots).

## 4. Camera grammar

| Shot | Use | Vertical FOV [E] | Frame height [E] | Head position from top [E] |
|---|---|---|---|---|
| EWS / aerial | establishing, scale | 50° | named set view | — |
| WS | place + action | 46° | 15 u | 30% |
| FS | full body action | 42° | 8.8 u | 22% |
| MS | waist up, most dialogue | 36° | 6.6 u | 29% |
| MCU | chest up | 32° | 4.7 u | 33% |
| CU | face, emotion | 28° | 3.5 u | 37% |
| ECU | eyes, shock | 26° | 2.45 u | 42% |
| INSERT | prop / screen | 30° | prop × 1.3 | centred |

- **Mix** [M]: EWS 10%, WS 30%, medium 28%, CU/ECU 19%, insert 12%.
- **Moves** [M]: 75% slow push-in at a median **+2.7% scale/s** (range 1.5–6.5%/s), 16% pull-out, 9% static. Punch-ins of +10 to +14%/s are kept for 2–4 shock or reveal lines per episode. There is almost no lateral pan.
- **Angles** [M]: a bias to low angles looking up, so the sky signature shows. Aerials look straight down or at about 45°. Close-ups are at eye level.
- **Composition** [M]: subjects are centred horizontally. Faces sit in the upper-middle third, always clear of the caption band at 74% height.
- **Depth of field** [M]: on CU, ECU, INSERT and MCU, with background blur at roughly 50–85 mm equivalent [E].

## 5. Animation

- Every frame changes (on ones) [M]. Motion is rigid-limb rotation with no squash and stretch [M].
- There are 48 looped actions, including:
  - celebrate jump with a cycle of about 0.75 s [M]
  - scrub at about 0.6 s [M]
  - walk, sit, sleep and dig loops
- Expressions change between shots, never within a shot (blinks excepted) [M]. **Every close-up gets a new expression** [M].
- Effects include rain, fire with glow, water caustics, sparkles, confetti, money rain, and icon pops (?, !, Z, ♥).

## 6. Editing

- **100% hard cuts** [M]. There are no dissolves, whips or zoom transitions.
- **Cut timing:** one frame before the first word of the new shot [M], on clause boundaries.
- **Shot length** [M]: mean 2.26 s, median 2.13, range 0.87–5.27. A shot carries 3–14 words, and the director splits longer ones into coverage pairs.
- **Coverage rule:** never cut between two near-identical framings. The director swaps the size, for example CU ↔ MS [E].
- **Callbacks:** the twist re-uses identical earlier shots (`callback_of`) [M: five callbacks in the reference].
- **Final run:** a fast cut burst (about 0.9 s shots), then a final push-in that ends on the last word [M].

## 7. Captions

| Property | Spec |
|---|---|
| Mode | One word at a time, lowercase. "I"-forms keep their case and punctuation is stripped [M] |
| Font | Outfit ExtraBold (800), OFL licence, 92 px at 1080 width. Long words shrink to fit 86% of the width [M style, E font match] |
| Colour | Fill `#E2FD08`, 7 px black stroke, soft drop shadow at 55% black with 10 px blur, offset (2, 5) [M] |
| Position | Centred, baseline band at **74.4%** of the height [M] |
| Animation | Pop keyframes over 9 frames: scale 0.55 → 1.38 → 1.16 → 0.86 → 0.95 → 1.05 → 1.02 → 0.99 → 1.0 [M] |
| Timing | Appears 1 frame before the word onset. The last word stays on screen through pauses [M] |

## 8. Voice

| Property | Reference [M] | Pipeline |
|---|---|---|
| Character | Young, excited male storyteller with bright presence and no reverb | Kokoro-82M (Apache-2.0) voice blend **am_eric 0.6 + am_fenrir 0.4** [E, chosen by measured pitch and variability] |
| Pitch | F0 median 213 Hz, σ 4.9 semitones | +3 semitone formant-preserving lift (Rubber Band R3), giving about 177–179 Hz and σ 4.7 [M on output] |
| Rate | 207 wpm articulation, 180 wpm overall | Auto-calibrated per episode to 207 ± 3.5%. The tested output measured 208 wpm |
| Gaps | 0.43 s between sentences (0.28–0.72), longer before reveals | 0.43 s by default, 0.62 s for reveals, 0.06 s for run-ons. Commas give 0.18 s |
| Processing | — | High-pass at 75 Hz, −2 dB at 280 Hz, +2.5 dB at 3.6 kHz, +1.5 dB high shelf, 2.5:1 compression |
| Premium option | — | ElevenLabs `/with-timestamps` with a voice you own or license: stability 0.40, similarity 0.75, style 0.40, speaker boost, speed 1.08 [E]. Written but untested here, because no key was available |
| Identity | ElevenLabs **Adam** (`pNInz6obpgDQGcFmaJgB`), web defaults, then **1.4× speed with pitch change** (CapCut 'Change audio pitch' on: tape-style, +5.8 st) [creator-confirmed] | Default provider: Adam, whole script in one request, 1.4× varispeed, no EQ or compression. QC scores speaker identity against the reference (ECAPA-TDNN; same voice ≥ 0.65; held-out reference audio 0.88–0.96). Free default: Kokoro am_eric + am_liam 50/50 sound-alike with the same 1.4× edit (pace 208/178 wpm, F0 195 Hz; speaker similarity 0.25, so a different voice) |

## 9. Music, SFX and mix

**Music** [M character, E synthesis] is an original procedural cue composed per episode (`pipeline/music.py`):

- A minor with a G♯ harmonic-minor colour, about 112 BPM, one chord per bar (Am–F–Dm–E–Am–F–G–E)
- A warm pad, an FM celesta arpeggio in the E4–C6 band, a Karplus-Strong pluck bass, a soft glass counter-melody, and a 2.4 s plate reverb
- No drums. The tested harmonic-to-percussive ratio is 39:1, against 27:1 measured on the reference
- Other moods (upbeat, tense, dreamy, triumphant, sad) keep the same instruments

**SFX:** none [M]. The reference has only voice and music, and that restraint is part of the style. Seven procedural SFX are available, but they are off unless a shot requests one.

**Mix:**

- voice at −14 LUFS integrated, centred
- music bed **10 dB under the voice** [M], wide stereo
- **no ducking** [M: the music and speech envelopes are uncorrelated, r = 0.03]
- a look-ahead true-peak limiter at −1 dBTP

## 10. Story template

The 12 beats below are measured on the reference. Proportions are of the total runtime.

| # | Beat | Share | Rule |
|---|---|---|---|
| 1 | Hook | 3% | State the impossible premise plainly in the first breath. No greeting |
| 2 | The rule | 4% | One concrete, testable rule |
| 3 | World montage ×3 | 11% | How people exploit the rule, escalating, with one literal visual each |
| 4 | Inciting line | 2% | "But yesterday, something incredible happened." |
| 5 | Personal vision | 11% | 3–5 concrete visual details, each paid off later |
| 6 | Stakes and contrast | 7% | A number anchor plus a rhetorical question |
| 7 | Attempts ×3 | 8% | A rule of three ending in "But nothing worked." |
| 8 | Reinforcement | 7% | Look again, more excited (callbacks) |
| 9 | Turn | 12% | "Then, suddenly…" |
| 10 | Twist payoff | 17% | Every vision detail re-explained mundanely, using identical callback shots |
| 11 | Punchline | 5% | Parallel structure, deadpan, the longest hold |
| 12 | Tag | 8% | One more look, an escalation, a worried one-liner, then a hard end |

**Writing rules:**

- First person, past tense, 5th-grade vocabulary.
- Sentences average 10 words, with a maximum of 18.
- Use a "But…" pivot every 15–20 s.
- Use specific numbers as anchors.
- Humour comes from literal logic and dramatic irony.
- Never explain the joke.

## 11. QC targets (Phase 5)

`pipeline/qc.py` measures each item with the same code that measured the reference.

| Category | Key targets |
|---|---|
| Visual | saturation 0.45, value 0.65, colourfulness 78, p5 0.34, p95 0.85, shot-size mix |
| Animation | in-shot motion energy (median 1.46, p90 4.17), push share 0.75, pull share 0.16 |
| Character | hero equals the bible, one fixed look per cast id |
| Voice | F0 213 Hz, σ 4.9 st, 207 / 180 wpm, gap 0.43 s, sentence length 9.9 words |
| Pacing | shot mean 2.26 s, median 2.13 s, all shots within 0.85–5.3 s, about 6.8 words per shot |
| Editing | every planned cut found in the render, no extra cuts, hard cuts only |
| Audio sync | cut-to-word error ≤ 1 frame, caption-to-word error ≈ 0, music 10 dB under, true peak ≤ −1 dBTP |
