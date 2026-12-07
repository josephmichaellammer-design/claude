"""Objective picture statistics computed the same way for the reference and for generated videos:
colour (HSV saturation/value, colourfulness), cut detection -> shot lengths, and motion energy inside shots."""
from __future__ import annotations

import subprocess

import numpy as np

W, H = 180, 320


def frames(path: str, fps: float | None = None, start: float = 0.0, dur: float | None = None):
    cmd = ["ffmpeg", "-loglevel", "error", "-ss", str(start), "-i", path]
    if dur:
        cmd += ["-t", str(dur)]
    vf = f"scale={W}:{H}:flags=area" + (f",fps={fps}" if fps else "")
    cmd += ["-vf", vf, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"]
    p = subprocess.Popen(cmd, stdout=subprocess.PIPE)
    n = W * H * 3
    while True:
        b = p.stdout.read(n)
        if len(b) < n:
            break
        yield np.frombuffer(b, np.uint8).reshape(H, W, 3)
    p.wait()


def hsv_stats(f: np.ndarray) -> tuple[float, float]:
    x = f.astype(np.float32) / 255
    mx, mn = x.max(axis=2), x.min(axis=2)
    s = np.where(mx > 1e-6, (mx - mn) / np.maximum(mx, 1e-6), 0)
    return float(s.mean()), float(mx.mean())


def colorfulness(f: np.ndarray) -> float:
    r, g, b = [f[..., i].astype(np.float32) for i in range(3)]
    rg, yb = r - g, 0.5 * (r + g) - b
    return float(np.hypot(rg.std(), yb.std()) + 0.3 * np.hypot(rg.mean(), yb.mean()))


def analyze(path: str, crop_bottom: float = 0.0, max_seconds: float | None = None) -> dict:
    """crop_bottom: fraction of height to ignore (e.g. watermark / end cards)."""
    diffs, sats, vals, cols, vlo, vhi = [], [], [], [], [], []
    prev = None
    fps = 30.0
    for i, f in enumerate(frames(path, fps=fps, dur=max_seconds)):
        if crop_bottom:
            f = f[: int(H * (1 - crop_bottom))]
        g = f.astype(np.int16)
        if prev is not None:
            diffs.append(float(np.abs(g - prev).mean()))
        prev = g
        if i % 15 == 0:
            s, v = hsv_stats(f)
            sats.append(s)
            vals.append(v)
            cols.append(colorfulness(f))
            vv = f.max(axis=2).ravel() / 255
            vlo.append(float(np.percentile(vv, 5)))
            vhi.append(float(np.percentile(vv, 95)))
    d = np.array(diffs)
    # cut = a frame difference far above its local neighbourhood
    cuts = []
    for i in range(len(d)):
        lo, hi = max(0, i - 8), min(len(d), i + 9)
        local = np.median(np.r_[d[lo:i], d[i + 1:hi]]) if hi - lo > 1 else 0
        if d[i] > max(18.0, 3.5 * local + 6):
            if not cuts or i - cuts[-1] > 6:
                cuts.append(i)
    n = len(d) + 1
    bounds = [0] + [c + 1 for c in cuts] + [n]
    shots = np.diff(bounds) / fps
    inside = np.ones(len(d), bool)
    for c in cuts:
        inside[max(0, c - 1):c + 2] = False
    return {
        "duration": round(n / fps, 2),
        "shots": int(len(shots)),
        "shot_mean": round(float(shots.mean()), 3),
        "shot_median": round(float(np.median(shots)), 3),
        "shot_min": round(float(shots.min()), 3),
        "shot_max": round(float(shots.max()), 3),
        "cut_times": [round((c + 1) / fps, 3) for c in cuts],
        "motion_median": round(float(np.median(d[inside])), 3) if inside.any() else 0.0,
        "motion_p90": round(float(np.percentile(d[inside], 90)), 3) if inside.any() else 0.0,
        "saturation_mean": round(float(np.mean(sats)), 4),
        "value_mean": round(float(np.mean(vals)), 4),
        "colorfulness_mean": round(float(np.mean(cols)), 2),
        "value_p5": round(float(np.mean(vlo)), 3),
        "value_p95": round(float(np.mean(vhi)), 3),
    }


if __name__ == "__main__":
    import json
    import sys
    print(json.dumps(analyze(sys.argv[1], float(sys.argv[2]) if len(sys.argv) > 2 else 0.0,
                             float(sys.argv[3]) if len(sys.argv) > 3 else None), indent=1))
