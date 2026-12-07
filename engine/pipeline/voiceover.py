"""Bring-your-own voiceover: narration exported from the app that owns the voice, used untouched.

Built-in voices in TikTok and CapCut (and any voice you can only reach in its own app) have no public API.
To get that exact voice:

  1. python produce.py --topic "..." --until direct      -> projects/<name>/narration.txt
  2. Paste narration.txt into the app's text-to-speech, pick the voice, export the audio (or the video;
     add --voiceover-isolate if the export has music under it).
  3. python produce.py --name <name> --voiceover export.m4a

The timbre is not processed: no pitch shift, no EQ, no compression. The mix stage only applies one static gain
(to -14 LUFS) and a true-peak limiter, so the voice is the app's voice.

Timing: faster-whisper word timestamps over the whole file, matched to the script with difflib, unmatched words
interpolated. With --voiceover-gaps house, the silences between sentences (and only those) are re-cut to the
reference's measured pattern (0.43 s, 0.62 s before reveals); speech samples are never stretched.
"""
from __future__ import annotations

import difflib
import json
import subprocess
import tempfile
from pathlib import Path

import numpy as np
import soundfile as sf

from .align import _fit_sentence, norm, transcribe_words
from .tts import SR, build_sentences

MIN_MATCH = 0.80  # below this share of script words found in the audio, the export does not read the script


def decode(path: Path, isolate: bool = False, work: Path | None = None) -> np.ndarray:
    """Any audio/video file -> mono float32 at 48 kHz (optionally Demucs vocal stem first)."""
    src = Path(path)
    if isolate:
        from .voice_match import isolate_vocals
        src = isolate_vocals(src, Path(work or tempfile.mkdtemp(prefix="vo_")) / "demucs")
    with tempfile.TemporaryDirectory() as d:
        o = f"{d}/v.wav"
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", str(src), "-vn", "-ac", "1", "-ar", str(SR),
                        "-c:a", "pcm_f32le", o], check=True)
        a, _ = sf.read(o, dtype="float32")
    return a


def _envelope_db(a: np.ndarray, hop: int) -> np.ndarray:
    n = len(a) // hop
    fr = a[: n * hop].reshape(n, hop)
    rms = np.sqrt((fr ** 2).mean(1) + 1e-12)
    return 20 * np.log10(rms / (rms.max() + 1e-12))


def _silences(a: np.ndarray, floor_db: float = -42, min_len: float = 0.07) -> list[tuple[float, float]]:
    """(start, end) of every pause at least min_len long (10 ms frames, level relative to the loudest frame)."""
    hop = SR // 100
    quiet = _envelope_db(a, hop) < floor_db
    out, i, n = [], 0, len(quiet)
    while i < n:
        if quiet[i]:
            j = i
            while j < n and quiet[j]:
                j += 1
            if (j - i) * hop / SR >= min_len:
                out.append((i * hop / SR, j * hop / SR))
            i = j
        else:
            i += 1
    return out


def _speech_edges(a: np.ndarray, t0: float, t1: float, floor_db: float = -45) -> tuple[float, float]:
    """Tighten [t0, t1] to the first/last frame above floor_db (10 ms frames)."""
    hop = SR // 100
    i0, i1 = max(0, int(t0 * SR)), min(len(a), int(t1 * SR))
    if i1 - i0 < 2 * hop:
        return t0, t1
    env = _envelope_db(a, hop)
    seg = env[i0 // hop: i1 // hop]
    on = np.where(seg > floor_db)[0]
    if not len(on):
        return t0, t1
    return (i0 // hop + on[0]) * hop / SR, (i0 // hop + on[-1] + 1) * hop / SR


def varispeed(a: np.ndarray, factor: float, sr: int = SR) -> np.ndarray:
    """Speed change WITH pitch change (CapCut speed + "Change audio pitch" on, i.e. tape speed):
    tempo, pitch and formants all scale by `factor`. 1.4 -> 1/1.4 the duration, +5.8 semitones."""
    if abs(factor - 1.0) < 1e-6:
        return a
    from math import gcd
    from scipy.signal import resample_poly
    src = int(round(sr * factor))
    g = gcd(src, sr)
    return resample_poly(a, sr // g, src // g).astype(np.float32)


def import_voiceover(path, shots: list[dict], out_dir: Path, isolate: bool = False, gaps: str = "keep",
                     force: bool = False, speed: float = 1.0, log=print) -> dict:
    """Use an exported narration. speed > 1 applies the pitch-changing speed-up (for a raw, unsped export)."""
    sents = build_sentences(shots)
    a = varispeed(decode(Path(path), isolate, out_dir / "voiceover_work"), speed)
    lead = _speech_edges(a, 0, len(a) / SR)
    a = a[max(0, int((lead[0] - 0.03) * SR)): int((lead[1] + 0.05) * SR)]
    dur = len(a) / SR
    with tempfile.TemporaryDirectory() as d:
        sf.write(f"{d}/v.wav", a, SR)
        script = [w for s in sents for w in s.words]
        asr = transcribe_words(f"{d}/v.wav", " ".join(s.text for s in sents))
    sm = difflib.SequenceMatcher(None, [norm(w) for w in script], [norm(w[0]) for w in asr], autojunk=False)
    matched = sum(b.size for b in sm.get_matching_blocks())
    share = matched / max(1, len(script))
    log(f"voiceover: {dur:.1f} s, whisper heard {len(asr)} words, {matched}/{len(script)} script words matched ({share:.0%})")
    if share < MIN_MATCH and not force:
        heard = " ".join(w for w, _, _ in asr)[:400]
        raise SystemExit(f"The voiceover does not read the script ({share:.0%} of words found, need {MIN_MATCH:.0%}).\n"
                         f"Heard: {heard}\nRe-export it from narration.txt, or pass --voiceover-force.")
    times = _fit_sentence(script, asr, 0.0, dur)
    meta = {"provider": "import", "source": Path(path).name, "isolated": isolate, "speed": speed, "script_match": round(share, 3)}
    return finish(a, sents, times, out_dir, gaps, meta, log)


def finish(a: np.ndarray, sents, times: list[tuple[float, float]], out_dir: Path, gaps: str, meta: dict, log=print) -> dict:
    """Given one continuous narration track and a time for every script word: find each sentence's edges in the
    real silences, optionally re-cut the pauses, and write voice.wav + voice.json (word_times included)."""
    dur = len(a) / SR
    k = 0
    for s in sents:
        s.word_times = [(float(x), float(y)) for x, y in times[k:k + len(s.words)]]
        k += len(s.words)
    runs = _silences(a)
    on, off = _speech_edges(a, 0, dur)
    sents[0].start, sents[-1].end = on, off
    for s, n in zip(sents, sents[1:]):
        lo, hi = s.word_times[-1][0], n.word_times[0][1]  # between the last word's onset and the next word's end
        cand = [(e - b, b, e) for b, e in runs if b < hi and e > lo]
        if cand:
            _, b, e = max(cand)
            s.end, n.start = max(b, lo), min(e, hi)
        else:  # run-on read: no pause in the audio
            s.end = n.start = (s.word_times[-1][1] + n.word_times[0][0]) / 2
    for s in sents:  # keep every word inside its sentence window
        s.word_times = [(min(max(x, s.start), s.end), min(max(y, s.start), s.end)) for x, y in s.word_times]
    if gaps == "house":
        a = _repace(a, sents)
        log("voice: sentence gaps re-cut to the house pattern (speech untouched)")
    else:
        for i, s in enumerate(sents[:-1]):
            s.gap_after = round(float(max(0.0, sents[i + 1].start - s.end)), 3)
        sents[-1].gap_after = 0.0
    out_dir.mkdir(parents=True, exist_ok=True)
    sf.write(out_dir / "voice.wav", a, SR, subtype="PCM_24")
    meta = {**meta, "gaps": gaps, "sr": SR, "duration": len(a) / SR,
            "sentences": [{"text": s.text, "words": s.words, "shot_of_word": s.shot_of_word, "start": round(s.start, 4),
                           "end": round(s.end, 4), "gap_after": s.gap_after,
                           "word_times": [(round(x, 4), round(y, 4)) for x, y in s.word_times]} for s in sents]}
    (out_dir / "voice.json").write_text(json.dumps(meta, indent=1))
    return meta


def _repace(a: np.ndarray, sents) -> np.ndarray:
    """Rebuild the track with the house gaps: each sentence's own samples are copied exactly, silence between."""
    fade = int(0.004 * SR)
    track, t = [np.zeros(int(0.03 * SR), np.float32)], 0.03
    for s in sents:
        i0, i1 = int(s.start * SR), int(s.end * SR)
        clip = a[i0:i1].copy()
        if len(clip) > 2 * fade:
            ramp = np.linspace(0, 1, fade, dtype=np.float32)
            clip[:fade] *= ramp
            clip[-fade:] *= ramp[::-1]
        shift = t - s.start
        s.word_times = [(x + shift, y + shift) for x, y in s.word_times]
        s.start, s.end = t, t + len(clip) / SR
        track += [clip, np.zeros(int(round(s.gap_after * SR)), np.float32)]
        t = s.end + s.gap_after
    track.append(np.zeros(int(0.05 * SR), np.float32))
    return np.concatenate(track)
