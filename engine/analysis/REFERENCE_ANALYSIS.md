# Phase 1: Reference Video Analysis

**Source:** uploaded TikTok, `vid:v26044gc0000dc9evpvog65rk76m9ok0`
**Container:** MP4 (H.264 High + AAC-LC 44.1 kHz stereo 128 kbps), 576×1024, 30 fps CFR, 133.43 s
**Creator content:** 0.00–128.95 s. The last 4.5 s (129–133.4 s) is TikTok's own outro card and is not part of the production.

**How it was measured.** I didn't watch this the way a person would. Every claim below comes from one of these methods:
- frame extraction (every second, every shot midpoint, and frame-by-frame around cuts)
- ffmpeg scene detection (threshold 0.25)
- ORB feature tracking for camera motion
- pixel measurement of the captions
- k-means color clustering
- faster-whisper (small.en) for the transcript and word timestamps
- librosa pYIN for pitch and LPC for formants
- side-channel (L−R) isolation of the music
- EBU R128 loudness

Anything marked **(est.)** is an informed estimate, not a measurement.

---

## 1. Visual identity

### 1.1 Animation style and rendering
- **Style:** 3D "blocky avatar" world, the toy-like, game-avatar look popular in Roblox-style story animations. Everything is built from beveled boxes, cylinders and spheres. There are no organic meshes except chunky hair "caps" and blob trees.
- **Rendering (est.):** an offline or real-time PBR renderer (Blender EEVEE-class). Visible features:
  - soft shadow maps with a wide penumbra
  - screen-space ambient occlusion in corners and under furniture
  - screen-space reflections on wet roads and the pool
  - shallow depth of field on close-ups and inserts
  - subtle bloom on lamps and headlights
  - atmospheric haze or fog layer between the two towns
  - filmic tone mapping, with no crushed blacks
- **Materials:** mostly matte (roughness ≈ 0.6–0.9). Glass is reflective. The car and watch are metallic gold. Fabric has *texture-painted* detail: stitching lines, pockets, drawstrings, ribbed cuffs. Hair carries a mottled noise texture.
- **Consistency:** the hero's outfit, hair and colors never change except for the story-driven suit. Every face is a 2D decal on the front of the cube head.

### 1.2 Character design
| Element | Spec (measured from frames; proportions est.) |
|---|---|
| Head | Rounded cube, ~1.15–1.25× torso depth, bevel ≈ 8–10% of edge. Off-white/pale skin `#E9E4DE`–`#F0E6DC` (lit) |
| Torso | 2 w × 2 h × 1 d units; hoodie teal `#1FA7C0`–`#0883AB`, yellow accent band `#E8B92A`, drawstrings, kangaroo pocket |
| Arms | 1 × 2 × 1; sleeves teal, ribbed yellow cuff; hands are box ends in skin color |
| Legs | 1 × 2 × 1; denim `#2F4F9A` with stitch lines; shoes red `#DA2629` + white sole band |
| Hair | Chunky sculpted "quiff" cap, auburn `#8A4A26`–`#784817`, noisy texture, overhangs the forehead |
| Face decal | Black oval eyes (≈12% of head width) with 1–2 white specular dots; thin brows; small line mouth. Swappable expressions: **neutral, smug, worried (wavy mouth + sweat drop), shocked (O mouth, ringed eyes), happy (^^ closed eyes, open smile, blush), starry (blue glossy eyes)** |
| Supporting cast | Same rig and proportions. Different hair caps (white fluffy for the old millionaire), accessories (round purple glasses, mustache, gold chain), outfits (suit, firefighter, school blazer) |

### 1.3 Color palette (k-means on representative frames; lit values)
| Role | HEX |
|---|---|
| Sky top / mid | `#5C8FC4`, `#6D91C0`, `#97ABC7` |
| Haze between towns | `#A0A0BC`, `#B7B5C3`, `#CBC1C8` (lavender-grey) |
| Grass | `#59766E` (aerial, hazed), `#4BA52F` (near) |
| Road / asphalt | `#2B3448`, `#102D5B` (wet) |
| Building accents | pink `#E26BA0`, cobalt `#2A70B3`, red `#C9343A`, yellow `#E8C94A`, teal `#3BB0A8` |
| Wood deck / floor | `#974C37`, `#804834` |
| Hero hoodie | `#0883AB` / `#1FA7C0` + `#D5B22D` |
| Pool water | `#087FC7`, `#1065A2` |
| Caption fill | **`#E2FD08`** (measured; lime-yellow) |

Frame statistics: mean saturation 0.46–0.71 and mean value 0.61–0.69 (HSV). The 5th to 95th percentile value range is about 0.3 to 0.86, so the image is **high-key and saturated, with no true blacks**.

### 1.4 Backgrounds and environments
- **Signature world feature:** an entire second town hangs **upside-down above** the town, separated by a lavender haze band. It appears in about 40% of shots and is the visual "hook" that is always on screen.
- **Sets used:**
  - aerial town grid (instanced houses, roads, blob trees)
  - colorful row-house street (awnings, lamps, puddles)
  - rooftop deck with the red telescope (the hero's "home base")
  - classroom
  - fire station
  - bedroom (day and night variants)
  - snack shop
  - backyard
  - modern white mansion (aerial)
  - pool deck
  - mansion interior with chandelier
  - yacht at sea
- **Lighting:** a bright sun with a soft key and sky fill for day; a purple/orange gradient sky for the sunset shot; deep blue with a lamp for night. There is no rim-light stylization.

### 1.5 Typography (captions)
| Property | Measured value |
|---|---|
| Mode | **One word at a time**, centered |
| Vertical position | Text center at **74.2–74.8% of frame height** (≈ y 1428 px at 1920) |
| Size | Ascender-to-descender ≈ 48/1024 of frame height → **≈ 90 px at 1920**. Normal words ≈ 64–70 px cap height |
| Font | Heavy geometric sans: single-story "a", angled "t" terminal, straight "y" tail. Closest OFL match: **Outfit ExtraBold/Black** (alternates: Urbanist Black, Poppins ExtraBold) |
| Fill | `#E2FD08` |
| Outline | Black, ≈ 6–7 px at 1080 width |
| Shadow | Soft black drop shadow, ~4 px down, ~6 px blur, ~50% opacity (est.) |
| Case | Lowercase, except "I", proper nouns ("Lamborghini") and numerals ("$12", "24", "$200") |
| Punctuation | Stripped (apostrophes kept: "wouldn't") |
| Entrance | **Damped spring pop**, measured per frame: scale 0.55 → **1.38** → 1.16 → 0.86 → 0.95 → 1.06 → 1.00 over ~7 frames. Period ≈ 133 ms, damping ratio ζ ≈ 0.28. No exit animation |
| Persistence | The previous word stays on screen through pauses until the next word pops. The frame is never caption-less while narration runs |

### 1.6 Camera, framing and composition
- **Aspect:** native 9:16. Subjects are **center-framed** horizontally. The face or eye line typically sits in the upper-middle third, clear of the caption at 74%.
- **Angles:** a pronounced bias to **low angles looking up** (so the upside-down town stays visible), plus top-down aerials and eye-level close-ups.
- **Shot-size mix (57 shots):**

  | Shot size | Count | Share |
  |---|---|---|
  | Extreme wide / aerial | 6 | 10% |
  | Wide | 17 | 30% |
  | Medium / medium close-up | 16 | 28% |
  | Close-up / extreme close-up face | 11 | 19% |
  | Prop insert | 7 | 12% |

- **Camera motion (ORB tracking, first to last frame of each shot):**
  - **43 of 57 shots push in**, 9 pull out, and 5 are near-static
  - median scale change is **+2.7% per second**
  - typical range is +1.5 to +6.5%/s
  - dramatic punch-ins run at +10 to +14%/s (shot 24 "bank account", shot 57 the final line)
  - lateral pan is almost nonexistent (median 0.2% of frame per second)
  - large moves occur only on establishing shots: the opening crane, the shot-2 tilt-down at 20%/s, and a shot-20 truck at 5%/s
- **Lens (est.):** about 35 mm equivalent for wides and about 50–85 mm for close-ups, with visible background blur.

### 1.7 Animation and motion
- **Frame rate:** 30 fps, animated **on ones** (every frame changes, with no held drawings).
- **Character motion:** rigid limb rotation about the shoulder, hip and neck pivots, in the style of game avatars. There is no squash and stretch and no secondary deformation. Loops observed:
  - jump-celebrate with hands on head (cycle ≈ 0.75 s)
  - scrubbing (≈ 0.6 s)
  - telescope-peer (static lean)
  - wave
  - sit, sleep, walk and dig loops
- **Expressions** change between shots, not within them (blinks excepted).
- **Transitions:** **100% hard cuts.** There are no crossfades, whips or zoom transitions. Cuts land on or just before a word onset, usually at clause boundaries.
- **Visual effects:**
  - rain streaks
  - fire with a glow
  - water caustics and reflections
  - bloom on headlights
  - sparkle on the diamond watch
  - haze between the two towns

### 1.8 Pacing
| Metric | Value |
|---|---|
| Shots | 57 in 128.95 s |
| Mean shot length | **2.26 s** (median 2.13, min 0.87, max 5.27) |
| Shots per sentence | ≈ 1.5 |
| Longest holds | Reveal and punchline lines (5.27 s on the "millionaire's house" realization) |
| Shortest | The final rapid beat: 0.93 s and 0.87 s before the closing 2.05 s push-in |

---

## 2. Voice and audio

### 2.1 Narrator
| Property | Measured / estimated |
|---|---|
| Gender / age | Male vocal tract (F3 ≈ 2650 Hz, male range), young adult. Speaks in a raised, excited register **(est.)** |
| Pitch | F0 median **213 Hz** (bimodal: ~160 Hz base, 200–290 Hz on stressed words); p10 137 Hz, p90 290 Hz |
| Expressiveness | Pitch spread σ = **4.9 semitones** (very animated; neutral reading is about 2–3 st). Rises on key nouns ("upside", "everything", "incredible") reach 300–340 Hz |
| Accent | General American **(est.)** |
| Texture | Bright, close-mic'd, dry (no audible room). Strong sibilance at 5–10 kHz. Dense, compressed level |
| Overall rate | **180 words/min**; **207 wpm** within sentences (5.1 syllables/s) |
| Sentences | 38; mean 9.9 words (2–18); mean duration 2.88 s |
| Pauses | Between sentences **mean 0.43 s** (0.28–0.72; longer before reveals). Inside sentences, commas give 0.15–0.25 s. Some sentences run back-to-back with 0 s gap for momentum |
| Delivery | Storyteller "can you believe this" energy. Rising intonation on setups, a falling deadpan on punchlines, and exclamatory emphasis on money and luxury words |

### 2.2 Music
| Property | Measured |
|---|---|
| Presence | A constant bed under the entire video (side-channel level is a flat −40 dB across all 10-s windows) |
| Ducking | **None.** Music and speech envelopes are uncorrelated (r = 0.03), so the level does not dip under speech |
| Level | About **10 dB below the voice** (voice RMS −22.7 dBFS; bed about −32 dBFS) |
| Character | Soft, sustained, legato melodic tones, 330–1050 Hz (E4–C6), nearly no percussion (harmonic:percussive energy 27:1). Notes change every ~0.5 s; tempo feel ~108–120 BPM |
| Key | **A minor** (Krumhansl r = 0.80) with G♯ present (harmonic minor, "curious/mysterious" color) |
| Stereo | Wide stereo music under a centered, mono voice |

### 2.3 Sound effects
**None detected.** There is no phone ring at "my phone rang", no whoosh on cuts and no pop on captions. Onset analysis outside speech found no transients before TikTok's outro. The mix is **voice + music bed only**, and this restraint is part of the style.

### 2.4 Mix and master
| Property | Measured |
|---|---|
| Integrated loudness | −22 LUFS as served (low for TikTok; the platform normalizes) |
| Peak | Reaches 0 dBFS |
| Voice | Full bandwidth to ~11.7 kHz (AAC limit). Bright presence, no reverb |

### 2.5 Recommended TTS (licensed or authorized)
| Option | Recommendation |
|---|---|
| **Premium (closest timbre)** | ElevenLabs `eleven_multilingual_v2` or a newer model via `/v1/text-to-speech/{voice}/with-timestamps`, with a licensed library or Voice Design voice briefed as *"young American male, bright, energetic storyteller, close-mic, slightly raised pitch"*. Settings: stability 0.35–0.45, similarity 0.75, style 0.35–0.5, speaker boost on, speed 1.05–1.1 |
| **Local (free, Apache-2.0)** | Kokoro-82M with a style blend of **am_eric 60% + am_fenrir 40%**, rate auto-calibrated to 207 wpm, then a **+3 semitone formant-preserving lift** (Rubber Band R3). Measured result: F0 177 Hz, σ 4.05 st |

The local blend was chosen by an objective test: I synthesized the reference's own first eight sentences with eight male voices and ranked them by distance to the reference's pitch, expressiveness and rate.

---

## 3. Storytelling and retention

### 3.1 Script architecture (with timestamps)
| # | Beat | Time | Function |
|---|---|---|---|
| 1 | **Hook / premise** | 0.0–3.8 | "In this town, there's another town hanging upside down above us." An impossible world, stated plainly in the first breath |
| 2 | **The rule** | 4.1–9.0 | "Everything that happens up there happens down here exactly 24 hours later." A concrete, testable rule |
| 3 | **World montage ×3** | 9.5–24.2 | Society adapts: everyone has a telescope; weather forecasting; students cheat on exams; firefighters pre-empt fires. Escalating specificity, one literal visual per example |
| 4 | **Inciting incident** | 24.7–27.4 | "But yesterday, something incredible happened." A pattern-interrupt line on a cut to the protagonist |
| 5 | **Personal vision** | 27.4–41.9 | Detailed luxury list (golden car, suit, diamond watch, mansion with 3 pools). Each item becomes a visual that is later paid off |
| 6 | **Stakes and contrast** | 42.4–50.9 | "Tomorrow I was going to be a millionaire. But I only had $12." Followed by a rhetorical question |
| 7 | **Attempts montage ×3** | 51.4–61.6 | Lottery, buried treasure, rare coins. A rule of three ending in "But nothing worked." |
| 8 | **Reinforcement** | 62.2–71.7 | Looks again: future self at the pool with a cocktail. Raises anticipation ("so excited I couldn't sleep") |
| 9 | **Reality check and turn** | 72.2–88.0 | "Still $12." Then "suddenly, my phone rang." A job offer from a millionaire |
| 10 | **Twist payoff** | 88.5–110.2 | Every vision detail is re-explained mundanely: uniform = suit, moving his car, wearing the watch so it won't get wet, orange juice = cocktail. Uses **identical callback shots** |
| 11 | **Realization / punchline** | 110.6–117.6 | "I wasn't going to become a millionaire. I was going to clean a millionaire's house." Parallel structure, longest hold (5.27 s) |
| 12 | **Button / tag** | 118.2–128.9 | Looks once more, then an escalation (a massive yacht), then "Wait, please don't tell me I have to clean that too." Fast cuts, final push-in, **hard end with no call to action** (loops cleanly) |

### 3.2 Style and retention techniques
- **First-person, past tense, conversational.** Short declaratives and almost no subordinate clauses. Vocabulary sits at roughly a 5th-grade reading level.
- **Humor:** dramatic irony (the viewer may suspect the twist), literal-minded logic, and an understated punchline delivered deadpan.
- **Open loops:**
  - "something incredible happened" (24 s)
  - "How was I supposed to…?" (48 s)
  - "Then, suddenly…" (77 s)
  - "That's when I finally realized…" (110 s)
- **Pattern interrupts:**
  - a new shot every 2.3 s
  - an expression change on every close-up
  - a one-word caption pop every ~330 ms
  - "But…" pivots at 24, 45, 60, 75 and 118 s
- **Numbers as anchors:** 24 hours, $12, three pools, $200.
- **Setup and payoff density:** five visual callbacks in the twist reward rewatching.
- **Ending:** a tag joke that re-opens the premise, which invites the "part 2" feeling and loops cleanly into the hook.

---

## 4. Timestamped breakdown (all 57 shots)

Camera column: + is push-in and − is pull-out, as the % scale change per second measured by feature tracking.

| # | Time (s) | Shot | Visual | Camera | Narration |
|---|---|---|---|---|---|
| 1 | 0.00–2.30 | EWS aerial | Town below, inverted town above, lavender haze between, clouds | crane in, +24%/s | "In this town, there's another town hanging" |
| 2 | 2.30–4.13 | MS low | Hero at crosswalk looking up; inverted town fills the top | tilt down, 20%/s | "upside down above us." |
| 3 | 4.13–5.80 | WS | Pedestrians from behind on a sidewalk, striped awning | static | "And everything that happens up there" |
| 4 | 5.80–7.00 | WS low | Street, taxi, wet road reflecting the upper town | static | "happens down here" |
| 5 | 7.00–9.53 | EWS | Between the towns: both grids and the haze | truck/roll | "exactly 24 hours later." |
| 6 | 9.53–10.97 | WS low | Crowd at blue telescopes on a deck | static | "Everyone owns a telescope to" |
| 7 | 10.97–12.30 | CU | Old man with glasses at a telescope | +1.6%/s | "observe their future." |
| 8 | 12.30–13.97 | WS | Rain pouring from the upper town onto the street | +1.3%/s | "If it rains in the town above," |
| 9 | 13.97–16.37 | WS | Street, puddles, woman waving | +2.4%/s | "we know it'll rain here tomorrow." |
| 10 | 16.37–18.47 | MS | Classroom: student at desk, another at a window telescope | +4.3%/s | "Students watch their future selves…" |
| 11 | 18.47–20.87 | CU | Smug student, exam paper in foreground | +4.0%/s | "…questions will appear on their exams." |
| 12 | 20.87–22.47 | WS low | Fire Station 1, truck, firefighters; burning building above | +1.4%/s | "firefighters already know" |
| 13 | 22.47–24.77 | WS | Same station, fire in the upper town | +1.5%/s | "which buildings will catch fire tomorrow." |
| 14 | 24.77–27.43 | WS | Hero on rooftop deck at the red telescope | +0.4%/s | "yesterday, something incredible happened." |
| 15 | 27.43–29.20 | MCU side | Hero peering into the telescope | +6.4%/s | "I was looking through my telescope" |
| 16 | 29.20–33.17 | MS low | Future self in a golden sports car (upper town as sky) | −2.4%/s | "…driving a golden Lamborghini." |
| 17 | 33.17–34.77 | CU | Future self, suit and tie, smug | −2.1%/s | "He was wearing an expensive suit" |
| 18 | 34.77–36.40 | Insert | Diamond watch macro, sparkle | +2.7%/s | "and a diamond watch." |
| 19 | 36.40–38.70 | EWS aerial | White modern mansion, driveway, beach | −1.3%/s | "Then he parked in front of a massive mansion" |
| 20 | 38.70–40.57 | EWS aerial | Mansion with pools, palms | truck 5%/s | "with three swimming pools." |
| 21 | 40.57–42.40 | MS | Hero arms wide, shocked-happy | +6.6%/s | "I couldn't believe my eyes." |
| 22 | 42.40–45.37 | WS | Hero jump-celebrating, hands on head | static | "Tomorrow, I was going to be a millionaire." |
| 23 | 45.37–47.37 | MS | Hero on bed with phone, worried | +4.5%/s | "But I only had $12 in my" |
| 24 | 47.37–48.33 | Insert | Phone: BALANCE $12.00 (red) | **+14%/s punch** | "bank account." |
| 25 | 48.33–51.47 | ECU | Worried face, sweat drop | +1.9%/s | "How was I supposed to become rich in just 24 hours?" |
| 26 | 51.47–53.60 | MS | Hero at SNACKS counter, buying a ticket | +3.8%/s | "immediately bought a lottery ticket." |
| 27 | 53.60–55.97 | WS low | Backyard, metal detector, upper town overhead | static | "Then I searched my backyard for buried treasure." |
| 28 | 55.97–58.43 | MS high | Hero with magnifying glass over coins | +2.9%/s | "I even checked every single coin in my house" |
| 29 | 58.43–60.57 | Insert | Coins scattered, shallow DOF | +6.2%/s | "to see if any of them were rare." |
| 30 | 60.57–62.20 | CU | Frustrated face | +4.1%/s | "But nothing worked." |
| 31 | 62.20–64.73 | MCU | Telescope at sunset, purple-orange sky | +4.4%/s | "That evening, I looked through my telescope again." |
| 32 | 64.73–67.53 | WS | Future self on a pool lounger | +3.1%/s | "My future self was relaxing next to a swimming pool," |
| 33 | 67.53–69.60 | Insert | Cocktail glass, orange slice, straw | +6.2%/s | "drinking an expensive cocktail." |
| 34 | 69.60–72.17 | MS | Night bedroom, hero awake and grinning | +0.5%/s | "I was so excited that I couldn't sleep." |
| 35 | 72.17–75.43 | WS | Morning bedroom, hero checks phone | +2.1%/s | "The next morning, I woke up and checked my bank account." |
| 36 | 75.43–76.83 | Insert | BALANCE $12.00 (**callback to 24**) | +7.0%/s | "Still $12. Then," |
| 37 | 76.83–79.10 | CU | Surprised, open mouth | +2.8%/s | "suddenly, my phone rang." |
| 38 | 79.10–82.37 | CU | Old millionaire: white hair, purple glasses, mustache, gold chain | +1.8%/s | "A millionaire in our town needed someone to clean his mansion." |
| 39 | 82.37–85.20 | CU | Hero starry-eyed | +2.0%/s | "He offered me $200 for a single day." |
| 40 | 85.20–88.57 | CU | Hero ^^ happy | +2.0%/s | "I desperately needed money, so I accepted." |
| 41 | 88.57–89.97 | WS | Hero walking to the mansion, upper town above | static | "When I arrived, I immediately" |
| 42 | 89.97–91.60 | CU | Shocked recognition | +5.8%/s | "recognized the mansion." |
| 43 | 91.60–94.37 | EWS aerial | **Callback to 19** | roll | "It was the exact same one I had seen yesterday." |
| 44 | 94.37–96.07 | WS | Millionaire hands over a black uniform, chandelier | +3.8%/s | "The millionaire gave me a uniform that" |
| 45 | 96.07–97.93 | MCU | Hero starry-eyed | +3.6%/s | "looked like an expensive suit." |
| 46 | 97.93–101.67 | MS low | **Callback to 16** (hero driving the golden car) | −1.9%/s | "Then he asked me to move his golden Lamborghini into the garage." |
| 47 | 101.67–103.60 | Insert | Watch on wrist (**callback to 18**) | +5.8%/s | "He even let me wear his diamond watch" |
| 48 | 103.60–106.27 | MS | Hero in suit scrubbing, bucket | +4.7%/s | "while I cleaned his bedroom so it wouldn't get wet." |
| 49 | 106.27–108.67 | WS | **Callback to 32** (pool lounger) | +1.2%/s | "During my lunch break, I sat next to the swimming pool" |
| 50 | 108.67–110.60 | Insert | **Callback to 33**: glass of OJ | +6.5%/s | "and drank a glass of orange juice." |
| 51 | 110.60–112.97 | CU | Realization, dawning dread | +3.9%/s | "That's when I finally realized what had happened." |
| 52 | 112.97–118.23 | WS | Pool, hero in uniform, long hold | −1.4%/s | "I wasn't going to become a millionaire. I was going to clean a millionaire's house." |
| 53 | 118.23–121.50 | MCU side | Telescope, disappointed | +2.8%/s | "Disappointed, I looked through my telescope one more time." |
| 54 | 121.50–125.10 | WS | Future self on a massive yacht | +0.2%/s | "And suddenly, I saw my future self driving a massive private" |
| 55 | 125.10–126.03 | EWS | Yacht at sea, wake | roll | "yacht. Wait," |
| 56 | 126.03–126.90 | MS | Shocked | +6.9%/s | "please" |
| 57 | 126.90–128.95 | MCU | Worried face, **final push +10.7%/s** | punch | "don't tell me I have to clean that too." |

---

## 5. Production signature (summary)

The "feel" comes down to the following:
- a toy-like blocky 3D world, rendered with soft, high-key, saturated lighting
- one impossible rule that is always visible on screen
- hard cuts every ~2.3 s, each with a slow push-in
- literal B-roll for nearly every concrete noun
- huge lime-yellow single-word captions that spring-pop at 74% height
- an excited young male storyteller at ~207 wpm with ~0.43 s sentence gaps
- a quiet, mysterious minor-key bed about 10 dB under the voice, with no SFX
- a premise, montage, wish, failed-attempts, twist, tag structure whose payoff reuses earlier shots
