"""Word-level timing for every script word.

Sentence boundaries are exact (we placed every sentence ourselves). Inside each sentence, word onsets come from
faster-whisper word timestamps matched to the script with difflib; words whisper missed or misheard are
interpolated between matched neighbours by character length. Providers that return timings (ElevenLabs) skip ASR.
"""
from __future__ import annotations

import difflib
import re
from functools import lru_cache

import numpy as np
import soundfile as sf

WHISPER_MODEL = "small.en"


def norm(w: str) -> str:
    w = w.lower().replace("’", "'")
    w = re.sub(r"[^a-z0-9']", "", w)
    return w.strip("'")


@lru_cache(maxsize=1)
def _model():
    from faster_whisper import WhisperModel
    return WhisperModel(WHISPER_MODEL, device="cpu", compute_type="int8")


def transcribe_words(wav_path, prompt: str = "") -> list[tuple[str, float, float]]:
    a, sr = sf.read(str(wav_path), dtype="float32")
    if a.ndim > 1:
        a = a.mean(axis=1)
    if sr != 16000:
        from scipy.signal import resample_poly
        from math import gcd
        g = gcd(sr, 16000)
        a = resample_poly(a, 16000 // g, sr // g).astype(np.float32)
    segs, _ = _model().transcribe(a, language="en", word_timestamps=True, beam_size=5, vad_filter=False,
                                  initial_prompt=prompt[-800:] if prompt else None, condition_on_previous_text=False)
    out = []
    for s in segs:
        for w in s.words or []:
            out.append((w.word.strip(), float(w.start), float(w.end)))
    return out


def _fit_sentence(script: list[str], asr: list[tuple[str, float, float]], t0: float, t1: float) -> list[tuple[float, float]]:
    n = len(script)
    starts: list[float | None] = [None] * n
    ends: list[float | None] = [None] * n
    a = [norm(w) for w in script]
    b = [norm(w) for w, _, _ in asr]
    sm = difflib.SequenceMatcher(None, a, b, autojunk=False)
    for blk in sm.get_matching_blocks():
        for k in range(blk.size):
            i, j = blk.a + k, blk.b + k
            starts[i], ends[i] = asr[j][1], asr[j][2]
    # partial matches inside replace blocks of equal length (e.g. '12' vs 'twelve' keeps position)
    for tag, i1, i2, j1, j2 in sm.get_opcodes():
        if tag == "replace" and (i2 - i1) == (j2 - j1):
            for k in range(i2 - i1):
                starts[i1 + k], ends[i1 + k] = asr[j1 + k][1], asr[j1 + k][2]
    # clamp to the sentence window and enforce monotonic onsets
    last = t0
    for i in range(n):
        if starts[i] is not None:
            s = min(max(starts[i], t0, last), t1)
            if s < last:
                starts[i] = None
                continue
            starts[i] = s
            last = s
    # interpolate the gaps by character length
    anchors = [(-1, t0)] + [(i, starts[i]) for i in range(n) if starts[i] is not None] + [(n, t1)]
    for (ia, ta), (ib, tb) in zip(anchors, anchors[1:]):
        gap = list(range(ia + 1, ib))
        if not gap:
            continue
        # time from the anchor word's onset is shared by the anchor word itself and the gap words
        seq = ([ia] if ia >= 0 else []) + gap
        weights = [max(1, len(a[i])) + 1 for i in seq]
        tot = sum(weights)
        t = ta
        for i, w in zip(seq, weights):
            if i != ia:
                starts[i] = t
            t += (tb - ta) * w / tot
    for i in range(n):
        nxt = starts[i + 1] if i + 1 < n else t1
        e = ends[i] if ends[i] is not None else nxt
        ends[i] = float(min(max(e, starts[i] + 0.05), max(nxt, starts[i] + 0.05)))
    return [(float(s), float(e)) for s, e in zip(starts, ends)]


def align(voice_meta: dict, wav_path, log=print) -> list[dict]:
    """Return [{'text','start','end','shot','sentence'}] for every script word in order."""
    sents = voice_meta["sentences"]
    need_asr = any(s.get("word_times") is None for s in sents)
    asr = []
    if need_asr:
        prompt = " ".join(s["text"] for s in sents)
        asr = transcribe_words(wav_path, prompt)
        log(f"align: whisper returned {len(asr)} words for {sum(len(s['words']) for s in sents)} script words")
    out = []
    matched = total = 0
    for si, s in enumerate(sents):
        if s.get("word_times"):
            times = [tuple(x) for x in s["word_times"]]
        else:
            win = [w for w in asr if s["start"] - 0.12 <= (w[1] + w[2]) / 2 <= s["end"] + 0.12]
            times = _fit_sentence(s["words"], win, s["start"], s["end"])
            sm = difflib.SequenceMatcher(None, [norm(x) for x in s["words"]], [norm(w[0]) for w in win], autojunk=False)
            matched += sum(b.size for b in sm.get_matching_blocks())
            total += len(s["words"])
        for w, (a, b), shot in zip(s["words"], times, s["shot_of_word"]):
            out.append({"text": w, "start": round(a, 4), "end": round(b, 4), "shot": shot, "sentence": si})
    if total:
        log(f"align: {matched}/{total} words matched exactly ({matched / total:.0%}); the rest interpolated")
    return out
