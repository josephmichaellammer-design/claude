# Finding the exact stock voice

The reference narrator is not one of Kokoro's voices or any of the 21 ElevenLabs default voices. Speaker-ID scores
against the reference were 0.39 or lower, and the same voice scores 0.75 or higher. It needs to be auditioned in the
app it came from: TikTok or CapCut text-to-speech, or the ElevenLabs Voice Library.

## 1. Generate auditions

In the app, generate this paragraph once per candidate voice and export each one as audio or video. Name each
file after the voice, for example `capcut_trickster.m4a` or `tiktok_story_teller.mp4`.

> So there I was, standing in the rain with exactly twelve dollars to my name. Then a strange old man knocked on
> my door. He said, kid, you're going to be rich. I laughed. Big mistake. Because by Tuesday, I owned the whole town.

Use at least 8 seconds of speech. Do not add music; if the export has music, it is separated automatically.

## 2. Rank them against the reference

```
python -m pipeline.voice_match --candidates path/to/auditions/
```

A score of **0.65 or more is flagged MATCH**. The same voice scores about 0.75–0.95 here. Different voices score
below 0.45.

## 3. Produce with that voice, untouched

```
python produce.py --topic "..." --until direct          # writes projects/<name>/narration.txt
# paste narration.txt into the app's text-to-speech with the matched voice and export it
python produce.py --name <name> --voiceover export.m4a  # add --voiceover-isolate if it has music
```

The voice track is not pitch-shifted, EQ'd or compressed. Its only processing is one static gain to −14 LUFS and a
true-peak limiter. Every cut and caption is timed to that file. QC reports the speaker-identity score for every
episode.

If the voice is an ElevenLabs library voice, set `ELEVENLABS_API_KEY` and `ELEVENLABS_VOICE_ID` and use
`--voice elevenlabs`. That synthesises directly, with no export step. To search the library automatically with a key:
`python -m pipeline.voice_match --elevenlabs-library --pages 20`.
