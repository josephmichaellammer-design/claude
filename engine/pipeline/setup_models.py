"""Download the local models (one time, ~420 MB):
  - Kokoro-82M v1.0 ONNX (Apache-2.0) + the voice style vectors used by the series voice blend
  - faster-whisper small.en (MIT) for word alignment
Usage: python -m pipeline.setup_models
"""
from __future__ import annotations

import urllib.request
from pathlib import Path

import numpy as np

from .paths import MODELS

HF = "https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/main"
VOICES = ["am_eric", "am_fenrir", "am_adam", "am_echo", "am_liam", "am_michael", "am_onyx", "am_puck",
          "af_heart", "af_bella", "af_nicole", "af_sky"]


def fetch(url: str, dst: Path):
    if dst.exists() and dst.stat().st_size > 0:
        return
    dst.parent.mkdir(parents=True, exist_ok=True)
    print(f"downloading {url}")
    tmp = dst.with_suffix(dst.suffix + ".part")
    urllib.request.urlretrieve(url, tmp)
    tmp.rename(dst)


def main():
    k = MODELS / "kokoro"
    fetch(f"{HF}/onnx/model.onnx", k / "model.onnx")
    for v in VOICES:
        fetch(f"{HF}/voices/{v}.bin", k / "voices" / f"{v}.bin")
    np.savez(k / "voices.npz", **{v: np.fromfile(k / "voices" / f"{v}.bin", dtype=np.float32).reshape(-1, 1, 256) for v in VOICES})
    print("kokoro ready:", k)
    from faster_whisper import WhisperModel
    WhisperModel("small.en", device="cpu", compute_type="int8")
    print("faster-whisper small.en ready")


if __name__ == "__main__":
    main()
