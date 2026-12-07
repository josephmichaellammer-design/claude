"""Mix and master: voice + music bed (+ optional SFX) -> 48 kHz stereo master, then mux with the picture.

Targets (style.audio): voice at -14 LUFS integrated (platform loudness target), music bed 10 dB under the
voice measured as integrated loudness (the reference's measured offset), no ducking (the reference's music
and speech envelopes are uncorrelated), true peak <= -1 dBTP via a look-ahead limiter on 4x-oversampled peaks.
"""
from __future__ import annotations

import subprocess
from pathlib import Path

import numpy as np
import pyloudnorm as pyln
import soundfile as sf
from scipy.ndimage import minimum_filter1d
from scipy.signal import resample_poly, lfilter

from .paths import style

SR = 48000


def lufs(x: np.ndarray, sr: int = SR) -> float:
    return float(pyln.Meter(sr).integrated_loudness(x))


def true_peak_db(x: np.ndarray) -> float:
    up = resample_poly(x, 4, 1, axis=0)
    return float(20 * np.log10(np.abs(up).max() + 1e-12))


def limiter(x: np.ndarray, ceiling_db: float = -1.0, lookahead: float = 0.005, release: float = 0.08) -> np.ndarray:
    """Look-ahead brickwall limiter on 4x-oversampled, stereo-linked peaks.
    Gain = box-smoothed sliding minimum of the required gain (provably <= the requirement at every peak),
    with a one-pole release so recovery is smooth."""
    ceil = 10 ** (ceiling_db / 20) * 0.985
    up = np.abs(resample_poly(x, 4, 1, axis=0)).max(axis=1)
    m = len(x)
    up = np.pad(up, (0, max(0, 4 * m - len(up))))[: 4 * m]
    peak = up.reshape(m, 4).max(axis=1)
    need = np.minimum(1.0, ceil / np.maximum(peak, 1e-9))
    w = 2 * max(1, int(lookahead * SR)) + 1
    g = minimum_filter1d(need, size=w, mode="nearest")
    g = np.convolve(np.pad(g, (w // 2, w // 2), mode="edge"), np.ones(w) / w, mode="valid")
    a = np.exp(-1.0 / (release * SR))
    rel = lfilter([1 - a], [1, -a], g, zi=[g[0] * a])[0]
    g = np.minimum(g, rel)
    return x * g[:, None]


def master(voice_path: Path, music: np.ndarray | None, sfx: np.ndarray | None, out_path: Path, duration: float) -> dict:
    au = style()["audio"]
    v, sr = sf.read(str(voice_path), dtype="float32")
    assert sr == SR, f"voice must be {SR} Hz"
    if v.ndim > 1:
        v = v.mean(axis=1)
    n = int(round(duration * SR))
    v = np.pad(v, (0, max(0, n - len(v))))[:n]
    v_l = lufs(np.stack([v, v], axis=1))  # measure as the centred stereo signal it becomes (+3 dB vs mono)
    v *= 10 ** ((au["voice_lufs"] - v_l) / 20)
    voice_st = np.stack([v, v], axis=1)
    mix = voice_st.copy()
    report = {"voice_lufs_raw": round(v_l, 2)}
    if music is not None:
        m = np.pad(music, ((0, max(0, n - len(music))), (0, 0)))[:n]
        m_l = lufs(m)
        target = au["voice_lufs"] - au["music_below_voice_db_measured"]
        m *= 10 ** ((target - m_l) / 20)
        mix += m
        report["music_lufs"] = round(lufs(m), 2)
    if sfx is not None and np.abs(sfx).max() > 0:
        s = np.pad(sfx, (0, max(0, n - len(sfx))))[:n]
        s = s / (np.abs(s).max() or 1) * 10 ** (-8 / 20)
        mix += np.stack([s, s], axis=1)
    mix = limiter(mix, au["true_peak_db"])
    report.update({"master_lufs": round(lufs(mix), 2), "master_true_peak_db": round(true_peak_db(mix), 2),
                   "voice_lufs": round(lufs(np.stack([v, v], axis=1)), 2)})
    sf.write(str(out_path), mix.astype(np.float32), SR, subtype="PCM_24")
    return report


def mux(video_path: Path, audio_path: Path, out_path: Path) -> None:
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", str(video_path), "-i", str(audio_path),
                    "-map", "0:v:0", "-map", "1:a:0", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-ar", "48000",
                    "-shortest", "-movflags", "+faststart", str(out_path)], check=True)
