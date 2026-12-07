"""Procedural sound effects (all original). The reference uses NONE - voice + music only - so these are
off by default (style.audio.sfx_enabled = false) and only play on shots that request one."""
from __future__ import annotations

import numpy as np
from scipy.signal import butter, sosfilt

SR = 48000


def _env(n, a, r):
    t = np.arange(n) / SR
    return np.minimum(1, t / max(a, 1e-4)) * np.exp(-t / r)


def whoosh(d=0.45):
    n = int(d * SR); t = np.arange(n) / SR
    noise = np.random.default_rng(1).standard_normal(n)
    out = np.zeros(n)
    for k, f in enumerate(np.geomspace(400, 4000, 12)):  # swept band-pass bank
        w = np.exp(-((t / d - k / 12) ** 2) / 0.01)
        out += sosfilt(butter(2, [f * 0.8, f * 1.25], "bandpass", fs=SR, output="sos"), noise) * w
    return out / np.abs(out).max() * np.sin(np.pi * t / d)


def pop(d=0.12):
    n = int(d * SR); t = np.arange(n) / SR
    f = 900 * np.exp(-t * 18) + 300
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * _env(n, 0.002, 0.03)


def ding(d=1.2, f=1568):
    n = int(d * SR); t = np.arange(n) / SR
    return (np.sin(2 * np.pi * f * t) + 0.4 * np.sin(2 * np.pi * f * 2.76 * t) * np.exp(-t * 4)) * _env(n, 0.002, 0.35)


def cash(d=0.9):
    a = ding(d, 2093) * 0.7
    b = np.pad(ding(d - 0.08, 2637), (int(0.08 * SR), 0))[: len(a)] * 0.6
    n = len(a); noise = np.random.default_rng(2).standard_normal(n) * _env(n, 0.001, 0.05) * 0.3
    return a + b + sosfilt(butter(2, 3000, "highpass", fs=SR, output="sos"), noise)


def boom(d=1.4):
    n = int(d * SR); t = np.arange(n) / SR
    f = 70 * np.exp(-t * 1.5) + 35
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * _env(n, 0.003, 0.5)
    noise = sosfilt(butter(2, 400, "lowpass", fs=SR, output="sos"), np.random.default_rng(3).standard_normal(n)) * _env(n, 0.002, 0.15)
    return body + noise * 0.6


def riser(d=1.2):
    n = int(d * SR); t = np.arange(n) / SR
    f = 200 * (8 ** (t / d))
    tone = np.sin(2 * np.pi * np.cumsum(f) / SR) * 0.4
    noise = sosfilt(butter(2, 2000, "highpass", fs=SR, output="sos"), np.random.default_rng(4).standard_normal(n)) * 0.3
    return (tone + noise) * (t / d) ** 2


def ring(d=1.6):
    n = int(d * SR); t = np.arange(n) / SR
    tone = np.sin(2 * np.pi * 1400 * t) + np.sin(2 * np.pi * 1750 * t)
    gate = ((t * 12) % 1 < 0.5) * (t < 0.8)
    return tone * gate * 0.4


SFX = {"whoosh": whoosh, "pop": pop, "ding": ding, "cash": cash, "boom": boom, "riser": riser, "ring": ring}


def render_track(events: list[tuple[float, str]], duration: float) -> np.ndarray:
    """events: [(time_s, name)] -> mono track; whoosh/riser are placed so they peak on the cut."""
    out = np.zeros(int(duration * SR) + SR)
    for t, name in events:
        if name not in SFX:
            continue
        s = SFX[name]()
        offset = {"whoosh": -0.22, "riser": -1.1}.get(name, 0.0)
        i = max(0, int((t + offset) * SR))
        seg = s[: len(out) - i]
        out[i:i + len(seg)] += seg / (np.abs(s).max() or 1)
    return out[: int(duration * SR)].astype(np.float32)
