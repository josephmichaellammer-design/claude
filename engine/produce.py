#!/usr/bin/env python3
"""One command: topic (or storyboard) -> finished 9:16 MP4 with voice, music, captions and a QC scorecard.

  python produce.py --topic "a town where gravity turns off every Sunday"
  python produce.py --storyboard my_storyboard.json --name my-episode
  python produce.py --name my-episode --from render          # re-run from a stage
  python produce.py --name my-episode --preview 0,90,300     # stills only, for a quick look

Exact app voice (TikTok / CapCut built-in voices have no API):
  python produce.py --topic "..." --until direct              # writes projects/<name>/narration.txt
  # paste narration.txt into the app's text-to-speech, export the audio, then:
  python produce.py --name <name> --voiceover export.m4a      # voice used untouched, everything synced to it

Stages (each writes into projects/<name>/ and is skipped if its output exists, unless --from is earlier):
  storyboard -> direct -> voice -> align -> timeline -> music -> render -> mix -> qc
"""
from __future__ import annotations

import argparse
import json
import re
import shutil
import sys
import time
from pathlib import Path

ENGINE = Path(__file__).resolve().parent
sys.path.insert(0, str(ENGINE))

from pipeline.paths import PROJECTS, read_json, write_json, style  # noqa: E402

STAGES = ["storyboard", "direct", "voice", "align", "timeline", "music", "render", "mix", "qc"]
OUTPUT = {"storyboard": "storyboard.json", "direct": "directed.json", "voice": "voice.json", "align": "words.json",
          "timeline": "timeline.json", "music": "music.wav", "render": "video_silent.mp4", "mix": "final.mp4", "qc": "qc.json"}


def slugify(s: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")[:48] or "episode"


def write_narration(directed: dict, path: Path):
    """The exact narration to paste into an app's text-to-speech (TikTok / CapCut / ElevenLabs web)."""
    from pipeline.tts import build_sentences
    sents = build_sentences(directed["shots"])
    full = " ".join(s.text for s in sents)
    path.write_text(f"{full}\n\n# --- one sentence per line (for apps with a per-clip character limit) ---\n"
                    + "\n".join(s.text for s in sents) + "\n")


def log(msg: str):
    print(f"[{time.strftime('%H:%M:%S')}] {msg}", flush=True)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--topic", help="episode topic / premise (uses the Claude API to write the storyboard)")
    ap.add_argument("--notes", default="", help="extra producer notes for the writer")
    ap.add_argument("--storyboard", help="use an existing storyboard JSON instead of calling the API")
    ap.add_argument("--name", help="project folder name (default: from topic/title)")
    ap.add_argument("--quality", default="standard", choices=["draft", "standard", "high"])
    ap.add_argument("--voice", choices=["kokoro", "elevenlabs"],
                    help="TTS provider (default from style.json: elevenlabs = Adam x1.4 with pitch change; kokoro = free stand-in)")
    ap.add_argument("--voiceover", help="use this exported narration (audio or video file) instead of TTS")
    ap.add_argument("--voiceover-isolate", action="store_true", help="strip music from the voiceover with Demucs first")
    ap.add_argument("--voiceover-gaps", choices=["keep", "house"], default="keep",
                    help="keep the app's pauses, or re-cut sentence gaps to the reference pattern (speech untouched)")
    ap.add_argument("--voiceover-force", action="store_true", help="accept a voiceover that doesn't match the script well")
    ap.add_argument("--voiceover-speed", type=float, default=1.0,
                    help="speed-up WITH pitch change for a raw export (1.4 for a plain ElevenLabs Adam download)")
    ap.add_argument("--workers", type=int, help="parallel render processes (default: min(4, cpus))")
    ap.add_argument("--from", dest="from_stage", choices=STAGES, help="force re-run from this stage onwards")
    ap.add_argument("--until", choices=STAGES, help="stop after this stage")
    ap.add_argument("--preview", help="comma-separated frame numbers: render stills after the timeline and stop")
    ap.add_argument("--sfx", action="store_true", help="enable optional SFX (the house style uses none)")
    ap.add_argument("--no-music", action="store_true")
    ap.add_argument("--music", help="use this music file (one you have rights to) as the bed instead of the original score")
    ap.add_argument("--music-offset", type=float, default=0.0, help="start the --music file this many seconds in")
    a = ap.parse_args()

    if not (a.topic or a.storyboard or a.name):
        ap.error("give --topic, --storyboard or --name of an existing project")
    name = a.name or slugify(a.topic or Path(a.storyboard).stem)
    P = PROJECTS / name
    P.mkdir(parents=True, exist_ok=True)
    force_from = STAGES.index(a.from_stage) if a.from_stage else len(STAGES)
    stop = STAGES.index(a.until) if a.until else len(STAGES) - 1
    if a.storyboard and force_from > 0 and Path(a.storyboard).resolve() != (P / "storyboard.json").resolve():
        shutil.copy(a.storyboard, P / "storyboard.json")
        force_from = min(force_from, 1)
    if a.voiceover:
        if not Path(a.voiceover).exists():
            ap.error(f"voiceover file not found: {a.voiceover}")
        force_from = min(force_from, STAGES.index("voice"))

    def todo(stage: str) -> bool:
        i = STAGES.index(stage)
        return i <= stop and (i >= force_from or not (P / OUTPUT[stage]).exists())

    t_all = time.time()
    # 1 storyboard -------------------------------------------------------------------------
    from pipeline import storyboard as SB
    if todo("storyboard"):
        if not a.topic:
            sys.exit("no storyboard.json in the project and no --topic given")
        import anthropic
        from pipeline.script_writer import write_storyboard
        log(f"writing storyboard for: {a.topic}")
        try:
            sb = write_storyboard(a.topic, a.notes)
        except anthropic.AuthenticationError:
            sys.exit("No Anthropic credentials. Run `ant auth login` or set ANTHROPIC_API_KEY, or pass --storyboard.")
        except anthropic.APIStatusError as e:
            sys.exit(f"Anthropic API error {e.status_code}: {e.message}")
        except anthropic.APIConnectionError:
            sys.exit("Could not reach the Anthropic API.")
        write_json(P / "storyboard.json", sb.model_dump(exclude_none=True))
    sb = SB.load(P / "storyboard.json")
    for w in SB.lint(sb):
        log(f"lint: {w}")
    # 2 direct ------------------------------------------------------------------------------
    if todo("direct"):
        directed = SB.direct(sb)
        write_json(P / "directed.json", directed)
        log(f"directed {len(directed['shots'])} shots, cast: {', '.join(directed['cast'])}")
    directed = read_json(P / "directed.json")
    if not (P / "narration.txt").exists() or todo("direct"):
        write_narration(directed, P / "narration.txt")
    # 3 voice -------------------------------------------------------------------------------
    if todo("voice"):
        if a.voiceover:
            from pipeline.voiceover import import_voiceover
            import_voiceover(a.voiceover, directed["shots"], P, isolate=a.voiceover_isolate, gaps=a.voiceover_gaps,
                             force=a.voiceover_force, speed=a.voiceover_speed, log=log)
        else:
            from pipeline.tts import render_voice
            render_voice(directed["shots"], P, provider=a.voice, log=log)
    vmeta = read_json(P / "voice.json")
    if a.voiceover or vmeta.get("provider") == "import":
        from pipeline.voice_match import identity, PROFILE
        try:
            idn = identity(P / "voice.wav")
        except Exception as e:  # speechbrain not installed etc.
            idn, PROFILE = None, f"{PROFILE} (voice-match unavailable: {e})"
        if idn:
            verdict = "SAME VOICE" if idn["match"] else "DIFFERENT VOICE - check the voice you picked in the app"
            log(f"voice identity vs reference: {idn['similarity']} (same-voice range {idn['same_voice_p10']}-{idn['same_voice_baseline']}): {verdict}")
        else:
            log(f"voice identity not checked: no reference profile at {PROFILE}")
    # 4 align -------------------------------------------------------------------------------
    if todo("align"):
        from pipeline.align import align
        write_json(P / "words.json", align(vmeta, P / "voice.wav", log=log))
    words = read_json(P / "words.json")
    # 5 timeline ----------------------------------------------------------------------------
    if todo("timeline"):
        from pipeline.timeline import build
        tl = build(directed, words, a.quality)
        write_json(P / "timeline.json", tl)
        log(f"timeline: {tl['duration']:.2f} s, {len(tl['shots'])} shots, {len(tl['captions'])} caption words")
    tl = read_json(P / "timeline.json")
    if tl.get("quality") != a.quality and a.from_stage is None and todo("render"):
        tl["quality"] = a.quality
        write_json(P / "timeline.json", tl)
    if a.preview:
        from pipeline.render import render
        render(P, stills=[int(x) for x in a.preview.split(",")])
        log(f"stills written to {P / 'stills'}")
        return
    # 6 music -------------------------------------------------------------------------------
    import numpy as np
    import soundfile as sf
    if a.music or todo("music"):
        from pipeline.music import compose, load_track, SR
        if a.music:
            mus = load_track(a.music, tl["duration"], a.music_offset)
            log(f"music: {Path(a.music).name} (from {a.music_offset:.1f} s), looped/faded to {tl['duration']:.1f} s")
        else:
            mood = directed.get("music_mood") or style()["audio"]["music"]["default_mood"]
            mus = compose(tl["duration"], mood, seed=directed.get("title", name))
            log(f"music: original '{mood}' cue, {tl['duration']:.1f} s")
        sf.write(P / "music.wav", mus, SR, subtype="PCM_24")
    # 7 render ------------------------------------------------------------------------------
    if todo("render"):
        from pipeline.render import render
        t0 = time.time()
        log(f"rendering {int(tl['duration'] * tl['fps'])} frames at '{tl['quality']}' quality ...")
        render(P, workers=a.workers)
        log(f"render done in {(time.time() - t0) / 60:.1f} min")
    # 8 mix + mux ---------------------------------------------------------------------------
    if todo("mix"):
        from pipeline.mix import master, mux
        music = None if a.no_music else sf.read(P / "music.wav", dtype="float32")[0]
        sfx = None
        if a.sfx or style()["audio"].get("sfx_enabled"):
            from pipeline.sfx import render_track
            ev = [(s["start"], s["sfx"]) for s in tl["shots"] if s.get("sfx")]
            sfx = render_track(ev, tl["duration"]) if ev else None
        rep = master(P / "voice.wav", music, sfx, P / "mix.wav", tl["duration"])
        write_json(P / "mix.json", rep)
        mux(P / "video_silent.mp4", P / "mix.wav", P / "final.mp4")
        log(f"mix: voice {rep['voice_lufs']} LUFS, music {rep.get('music_lufs')} LUFS, master {rep['master_lufs']} LUFS / {rep['master_true_peak_db']} dBTP")
    # 9 qc ----------------------------------------------------------------------------------
    if todo("qc"):
        from pipeline.qc import evaluate
        r = evaluate(P)
        log("QC: " + ", ".join(f"{k} {v}" for k, v in r["scores"].items()))
    log(f"done in {(time.time() - t_all) / 60:.1f} min -> {P / 'final.mp4'}")


if __name__ == "__main__":
    main()
