"""Directed shots + aligned words -> timeline.json consumed by the renderer.

Cut rule (measured on the reference): every cut lands one frame before the first word of the new shot,
so the picture change leads the sound. Shots shorter than `merge_shots_shorter_than` are folded into the
previous shot. The last word's caption persists through pauses; the video ends `tail_after_last_word_s` after
the final word (hard end, no outro).
"""
from __future__ import annotations

import re

from .paths import style

KEEP_CHARS = re.compile(r"[^A-Za-z0-9$%'’\-]")


def caption_text(w: str, keep_case: set[str]) -> str:
    w = KEEP_CHARS.sub("", w).replace("’", "'").strip("-'")
    if w in keep_case:
        return w
    return w.lower()


def build(directed: dict, words: list[dict], quality: str = "standard") -> dict:
    st = style()
    fps = st["video"]["fps"]
    pc = st["pacing"]
    lead = pc["cut_lead_frames"] / fps
    q = lambda t: round(t * fps) / fps  # noqa: E731

    shots = directed["shots"]
    first_word = {}
    for w in words:
        first_word.setdefault(w["shot"], w["start"])
    duration = q(words[-1]["end"] + pc["tail_after_last_word_s"]) if words else 3.0

    # shot start times from first-word onsets
    starts = []
    for i, s in enumerate(shots):
        if i not in first_word:
            continue
        starts.append((i, 0.0 if not starts else max(0.0, q(first_word[i] - lead))))
    # fold too-short shots into their predecessor
    min_len = pc.get("merge_shots_shorter_than", 0.6)
    changed = True
    while changed and len(starts) > 1:
        changed = False
        for k in range(1, len(starts)):
            end = starts[k + 1][1] if k + 1 < len(starts) else duration
            if end - starts[k][1] < min_len:
                del starts[k]
                changed = True
                break
    out = []
    for k, (i, t0) in enumerate(starts):
        t1 = starts[k + 1][1] if k + 1 < len(starts) else duration
        s = dict(shots[i])
        s["start"], s["end"] = round(t0, 4), round(t1, 4)
        s["index"] = i
        out.append(s)

    keep = set(st["captions"].get("keep_case", []))
    caps = []
    for w in words:
        t = caption_text(w["text"], keep) if st["captions"].get("lowercase", True) else w["text"]
        if t:
            caps.append({"t": round(w["start"], 4), "text": t})

    return {
        "fps": fps,
        "width": st["video"]["width"],
        "height": st["video"]["height"],
        "quality": quality,
        "duration": duration,
        "title": directed.get("title", ""),
        "world": directed.get("world", {}),
        "cast": directed["cast"],
        "sets": directed["sets"],
        "prop_defs": directed.get("prop_defs", {}),
        "shots": out,
        "captions": caps,
        "jpeg_quality": 0.94,
        "style": st,
    }
