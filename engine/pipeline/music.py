"""Original procedural underscore (no samples, no licensing issues).

Matched to the reference bed's measured character: soft sustained harmonic tones in E4-C6 changing every
~0.5 s, ~112 BPM feel, A minor with a raised 7th (G#) for the "curious / mysterious" colour, no drums,
wide stereo under a centred voice. Each mood is a key + progression + tempo; the seed (derived from the
topic) varies the melody so every episode gets its own cue while the series keeps one sound.

Layers: warm detuned pad, FM celesta arpeggio (the lead colour), Karplus-Strong pluck bass, soft glass
counter-melody on long notes, all through a synthetic stereo plate reverb.
"""
from __future__ import annotations

import hashlib

import numpy as np
from scipy.signal import fftconvolve, lfilter, butter, sosfilt

SR = 48000
NOTE = {n: i for i, n in enumerate(["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"])}

# mood -> (bpm, [(root, quality), ...] one chord per bar)
MOODS = {
    "storytime":  (112, [("E", "m"), ("C", "M"), ("G", "M"), ("D", "M"), ("E", "m"), ("C", "M"), ("A", "m"), ("B", "M")]),  # E-centred, 112 bpm: the key/tempo measured across the references
    "mysterious": (112, [("A", "m"), ("F", "M"), ("D", "m"), ("E", "M"), ("A", "m"), ("F", "M"), ("G", "M"), ("E", "M")]),
    "upbeat":     (120, [("C", "M"), ("G", "M"), ("A", "m"), ("F", "M")]),
    "tense":      (100, [("D", "m"), ("A#", "M"), ("G", "m"), ("A", "M")]),
    "dreamy":     (96,  [("F", "M7"), ("E", "m7"), ("D", "m7"), ("C", "M7")]),
    "triumphant": (116, [("D", "M"), ("A", "M"), ("B", "m"), ("G", "M")]),
    "sad":        (84,  [("A", "m"), ("F", "M"), ("C", "M"), ("G", "M")]),
}
QUAL = {"m": [0, 3, 7], "M": [0, 4, 7], "m7": [0, 3, 7, 10], "M7": [0, 4, 7, 11]}


def midi_hz(m: float) -> float:
    return 440.0 * 2 ** ((m - 69) / 12)


def chord_midis(root: str, qual: str, octave: int) -> list[int]:
    base = 12 * (octave + 1) + NOTE[root]
    return [base + i for i in QUAL[qual]]


def adsr(n: int, a: float, d: float, s: float, r: float, sr: int = SR) -> np.ndarray:
    a_n, d_n, r_n = int(a * sr), int(d * sr), int(r * sr)
    s_n = max(0, n - a_n - d_n - r_n)
    env = np.concatenate([np.linspace(0, 1, max(a_n, 1)), np.linspace(1, s, max(d_n, 1)), np.full(s_n, s),
                          np.linspace(s, 0, max(r_n, 1))])
    return np.pad(env, (0, max(0, n - len(env))))[:n]


def pad_voice(f: float, n: int, detune: float, rng) -> np.ndarray:
    t = np.arange(n) / SR
    out = np.zeros(n)
    for k, cents in enumerate([-detune, 0, detune]):
        ff = f * 2 ** (cents / 1200)
        ph = rng.uniform(0, 2 * np.pi)
        for h in range(1, 7):  # band-limited soft saw
            out += np.sin(2 * np.pi * ff * h * t + ph * h) / (h ** 1.6)
    return out / 3


def fm_bell(f: float, n: int, vel: float) -> np.ndarray:
    t = np.arange(n) / SR
    idx = 2.2 * np.exp(-t * 6.0)
    mod = np.sin(2 * np.pi * f * 3.5 * t) * idx
    car = np.sin(2 * np.pi * f * t + mod) + 0.25 * np.sin(2 * np.pi * f * 2 * t + mod * 0.5)
    env = np.exp(-t * 2.6) * (1 - np.exp(-t * 900))
    return car * env * vel


def ks_pluck(f: float, n: int, rng, decay: float = 0.996) -> np.ndarray:
    N = max(2, int(SR / f))
    x = np.zeros(n)
    x[:N] = rng.uniform(-1, 1, N)
    x[:N] = lfilter([0.5, 0.5], [1], x[:N])
    a = np.zeros(N + 2)
    a[0] = 1
    a[N] = -decay * 0.5
    a[N + 1] = -decay * 0.5
    y = lfilter([1], a, x)
    return y * np.exp(-np.arange(n) / SR * 1.8)


def glass(f: float, n: int) -> np.ndarray:
    t = np.arange(n) / SR
    vib = 1 + 0.004 * np.sin(2 * np.pi * 5.2 * t) * np.clip(t / 0.4, 0, 1)
    ph = 2 * np.pi * f * np.cumsum(vib) / SR
    tone = np.sin(ph) + 0.18 * np.sin(2 * ph) + 0.06 * np.sin(3 * ph)
    return tone * adsr(n, 0.12, 0.3, 0.75, 0.35)


def plate_ir(seconds: float = 2.2, rng=None) -> np.ndarray:
    rng = rng or np.random.default_rng(7)
    n = int(seconds * SR)
    t = np.arange(n) / SR
    ir = rng.standard_normal((n, 2)) * np.exp(-t * 6.9 / seconds)[:, None]
    sos = butter(2, 5500, "lowpass", fs=SR, output="sos")
    ir = sosfilt(sos, ir, axis=0)
    ir[: int(0.018 * SR)] = 0  # pre-delay
    return ir / np.sqrt((ir ** 2).sum(axis=0, keepdims=True))


def compose(duration: float, mood: str = "mysterious", seed: str | int = 0) -> np.ndarray:
    """Return a stereo float32 array (n, 2) at 48 kHz, peak-normalised to -3 dBFS."""
    bpm, prog = MOODS.get(mood, MOODS["mysterious"])
    h = int(hashlib.md5(str(seed).encode()).hexdigest()[:8], 16)
    rng = np.random.default_rng(h)
    beat = 60.0 / bpm
    bar = 4 * beat
    total = int((duration + 2.5) * SR)
    L = np.zeros(total)
    R = np.zeros(total)
    nbars = int(np.ceil((duration + 2.5) / bar))
    # rotate the progression per episode for variety
    rot = h % len(prog)
    prog = prog[rot:] + prog[:rot]

    def add(sig, start_s, gain_l, gain_r):
        i = int(start_s * SR)
        if i >= total:
            return
        seg = sig[: total - i]
        L[i:i + len(seg)] += seg * gain_l
        R[i:i + len(seg)] += seg * gain_r

    melody_prev = None
    for b in range(nbars):
        root, qual = prog[b % len(prog)]
        t0 = b * bar
        # pad: chord in octave 3-4, slow swell, one per bar with overlap
        n = int((bar + 0.9) * SR)
        env = adsr(n, 0.45, 0.4, 0.8, 0.9)
        for k, m in enumerate(chord_midis(root, qual, 3)[:3] + [chord_midis(root, qual, 4)[0]]):
            sig = pad_voice(midi_hz(m), n, 9 + 3 * k, rng) * env
            sig = sosfilt(butter(2, 1400, "lowpass", fs=SR, output="sos"), sig)
            add(sig * 0.055, t0, 0.8 - 0.15 * (k % 2), 0.65 + 0.15 * (k % 2))
        # bass pluck: beats 1 and 3, sometimes the and-of-2
        bm = chord_midis(root, qual, 2)[0]
        for bt in [0, 2] + ([1.5] if rng.random() < 0.45 else []):
            add(ks_pluck(midi_hz(bm), int(1.6 * SR), rng) * 0.32, t0 + bt * beat, 0.72, 0.72)
        # celesta arpeggio: eighth notes from chord tones in octave 5-6 (E4-C6 band), sparse rests
        tones = sorted(set(chord_midis(root, qual, 4) + chord_midis(root, qual, 5)))
        tones = [m for m in tones if 64 <= m <= 86]
        if mood == "mysterious" and root == "E":
            tones = sorted(set(tones + [68, 80]))  # G#: harmonic-minor colour
        pattern_seed = rng.integers(0, 4)
        for e in range(8):
            if rng.random() < (0.22 if e % 2 else 0.08):
                continue
            idx = (e + pattern_seed) % len(tones) if rng.random() < 0.7 else rng.integers(0, len(tones))
            m = tones[idx]
            vel = 0.85 if e % 2 == 0 else 0.6
            pan = 0.35 + 0.3 * ((e % 4) / 3)
            add(fm_bell(midi_hz(m), int(1.4 * SR), vel) * 0.11, t0 + e * beat / 2, 1 - pan + 0.35, pan + 0.35)
        # glass counter-melody: two long notes per bar, step-wise from the previous note
        for half in range(2):
            cand = [m for m in chord_midis(root, qual, 5) if 69 <= m <= 84] or chord_midis(root, qual, 5)
            if melody_prev is not None:
                cand.sort(key=lambda m: abs(m - melody_prev))
                m = cand[0] if rng.random() < 0.7 else cand[min(1, len(cand) - 1)]
            else:
                m = cand[rng.integers(0, len(cand))]
            melody_prev = m
            if rng.random() < 0.8:
                add(glass(midi_hz(m), int(2 * beat * SR)) * 0.05, t0 + half * 2 * beat, 0.6, 0.6)
    dry = np.stack([L, R], axis=1)
    wet = np.stack([fftconvolve(dry[:, c], plate_ir(2.4, np.random.default_rng(11 + c))[:, c])[:total] for c in range(2)], axis=1)
    mix = dry * 0.72 + wet * 0.5
    mix = sosfilt(butter(2, 70, "highpass", fs=SR, output="sos"), mix, axis=0)
    mix = sosfilt(butter(2, 5200, "lowpass", fs=SR, output="sos"), mix, axis=0)  # keep the bed out of the voice presence band
    n = int(duration * SR)
    mix = mix[:n]
    fade_in, fade_out = int(0.25 * SR), int(min(1.2, duration / 4) * SR)
    mix[:fade_in] *= np.linspace(0, 1, fade_in)[:, None]
    mix[-fade_out:] *= np.linspace(1, 0, fade_out)[:, None] ** 1.5
    peak = np.abs(mix).max() or 1.0
    return (mix / peak * 10 ** (-3 / 20)).astype(np.float32)


if __name__ == "__main__":
    import sys
    import soundfile as sf
    mood = sys.argv[1] if len(sys.argv) > 1 else "mysterious"
    out = sys.argv[2] if len(sys.argv) > 2 else f"music_{mood}.wav"
    sf.write(out, compose(30, mood, seed="demo"), SR, subtype="PCM_24")
    print(out)


def load_track(path, duration: float, offset: float = 0.0, sr: int = SR) -> np.ndarray:
    """A music file the user has rights to -> stereo float at `sr`, looped with a 2 s crossfade to cover
    `duration`, 0.4 s fade-in and 2 s fade-out. Level is set later by the mixer (style.audio)."""
    import subprocess
    r = subprocess.run(["ffmpeg", "-loglevel", "error", "-ss", f"{offset:.3f}", "-i", str(path), "-vn", "-ac", "2", "-ar", str(sr), "-f", "f32le", "-"],
                       capture_output=True, check=True)
    a = np.frombuffer(r.stdout, np.float32).reshape(-1, 2).copy()
    if not len(a):
        raise ValueError(f"no audio decoded from {path}")
    n, xf = int(duration * sr), int(2.0 * sr)
    out = a
    while len(out) < n:
        k = min(xf, len(out) // 2, len(a) // 2)
        ramp = np.linspace(0, 1, k, dtype=np.float32)[:, None]
        out = np.concatenate([out[:-k], out[-k:] * (1 - ramp) + a[:k] * ramp, a[k:]])
    out = out[:n]
    fi, fo = int(0.4 * sr), int(2.0 * sr)
    out[:fi] *= np.linspace(0, 1, fi, dtype=np.float32)[:, None]
    out[-fo:] *= np.linspace(1, 0, fo, dtype=np.float32)[:, None]
    return out
