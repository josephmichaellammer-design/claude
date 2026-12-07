"""Identify which stock voice a reference narrator uses, objectively.

1. Isolate the narrator from the music with Demucs (htdemucs, vocals stem).
2. Embed 6 s speech chunks with ECAPA-TDNN (speechbrain/spkrec-ecapa-voxceleb, trained for speaker verification).
3. Calibrate: chunk-vs-chunk similarity of the reference with itself is what "same voice" scores
   (about 0.75-0.85 on the series reference). Different voices typically score below 0.45.
4. Rank candidates: local audio files and/or the ElevenLabs Voice Library (needs ELEVENLABS_API_KEY).

  python -m pipeline.voice_match --reference ref.mp4 --candidates dir_of_samples/
  python -m pipeline.voice_match --reference ref.mp4 --elevenlabs-library --pages 20
  python -m pipeline.voice_match --reference ref.mp4 --test-tts out.wav   # score our own synthesis
  python -m pipeline.voice_match --reference ref.mp4 --save-profile        # store the profile QC scores against
  python -m pipeline.voice_match --candidates auditions/                    # rank app exports against the stored profile

Validated here: held-out 8/16/30 s of the reference narrator (AAC 96k) scored 0.876/0.930/0.964 against a profile
built from the other half; Kokoro voices scored <= 0.39 and all 21 ElevenLabs default voices <= 0.19.

Requires: torch, torchaudio, speechbrain, demucs (pip install -r requirements-voice.txt).
"""
from __future__ import annotations

import argparse
import json
import os
import subprocess
import tempfile
import urllib.parse
import urllib.request
from functools import lru_cache
from pathlib import Path

import numpy as np

from .paths import MODELS

SR = 16000
SAME_VOICE_MIN = 0.65  # conservative; the reference's own chunks score ~0.75-0.85 with each other
PROFILE = MODELS / "voice_profile.npz"  # gitignored: derived from the reference, never committed


@lru_cache(maxsize=1)
def _encoder():
    from speechbrain.inference.speaker import EncoderClassifier
    return EncoderClassifier.from_hparams(source="speechbrain/spkrec-ecapa-voxceleb", savedir=str(MODELS / "ecapa"),
                                          run_opts={"device": "cpu"})


def load16(path) -> np.ndarray:
    """Any audio/video file -> mono float32 at 16 kHz (decoded by ffmpeg, so m4a/aac/mp4 work too)."""
    r = subprocess.run(["ffmpeg", "-loglevel", "error", "-i", str(path), "-vn", "-ac", "1", "-ar", str(SR),
                        "-f", "f32le", "-"], capture_output=True, check=True)
    return np.frombuffer(r.stdout, np.float32).copy()


def embed(a: np.ndarray) -> np.ndarray:
    import torch
    with torch.no_grad():
        e = _encoder().encode_batch(torch.tensor(a)[None].float()).squeeze().numpy()
    return e / np.linalg.norm(e)


def speech_only(a: np.ndarray, top_db: float = 30) -> np.ndarray:
    import librosa
    iv = librosa.effects.split(a, top_db=top_db)
    return np.concatenate([a[s:e] for s, e in iv]) if len(iv) else a


def isolate_vocals(media: Path, out_dir: Path, seconds: float | None = None) -> Path:
    """Demucs vocal stem of any audio/video file (cached in out_dir)."""
    out_dir.mkdir(parents=True, exist_ok=True)
    mix = out_dir / "mix.wav"
    voc = out_dir / "htdemucs" / "mix" / "vocals.wav"
    if voc.exists():
        return voc
    cmd = ["ffmpeg", "-loglevel", "error", "-y", "-i", str(media), "-vn", "-ac", "2", "-ar", "44100"]
    if seconds:
        cmd += ["-t", str(seconds)]
    subprocess.run(cmd + [str(mix)], check=True)
    subprocess.run(["python3", "-m", "demucs", "--two-stems", "vocals", "-n", "htdemucs", "-o", str(out_dir), str(mix)], check=True)
    return voc


def reference_profile(media: Path, work: Path, seconds: float | None = None, isolate: bool = True) -> dict:
    src = isolate_vocals(media, work, seconds) if isolate else media
    sp = speech_only(load16(src))
    L = 6 * SR
    chunks = [sp[i:i + L] for i in range(0, len(sp) - L, L)][:30]
    E = np.array([embed(c) for c in chunks])
    pair = [float(E[i] @ E[j]) for i in range(len(E)) for j in range(i + 1, len(E))]
    m = E.mean(0)
    m /= np.linalg.norm(m)
    return {"centroid": m, "chunks": E, "self_median": float(np.median(pair)), "self_p10": float(np.percentile(pair, 10))}


def score(profile: dict, audio: np.ndarray) -> float:
    a = speech_only(audio, 35)
    if len(a) < SR:
        return float("nan")
    # long candidates: average chunk embeddings like the reference
    if len(a) > 8 * SR:
        L = 6 * SR
        es = np.array([embed(a[i:i + L]) for i in range(0, len(a) - L + 1, L)][:10])
        e = es.mean(0)
        e /= np.linalg.norm(e)
    else:
        e = embed(a)
    return float(e @ profile["centroid"])


def save_profile(prof: dict, path: Path = PROFILE):
    path.parent.mkdir(parents=True, exist_ok=True)
    np.savez(path, centroid=prof["centroid"], self_median=prof["self_median"], self_p10=prof["self_p10"])


def load_profile(path: Path = PROFILE) -> dict | None:
    if not Path(path).exists():
        return None
    z = np.load(path)
    return {"centroid": z["centroid"], "self_median": float(z["self_median"]), "self_p10": float(z["self_p10"])}


def identity(wav, prof: dict | None = None) -> dict | None:
    """Speaker similarity of a narration file to the stored reference profile (None if no profile)."""
    prof = prof or load_profile()
    if prof is None:
        return None
    s = score(prof, load16(wav))
    return {"similarity": round(s, 3), "same_voice_baseline": round(prof["self_median"], 3),
            "same_voice_p10": round(prof["self_p10"], 3), "match": bool(s >= SAME_VOICE_MIN)}


# ----------------------------------------------------------------------------- ElevenLabs library
def _el_get(path: str, params: dict) -> dict:
    key = os.environ.get("ELEVENLABS_API_KEY", "proxy-injected")
    url = "https://api.elevenlabs.io" + path + "?" + urllib.parse.urlencode({k: v for k, v in params.items() if v is not None})
    req = urllib.request.Request(url, headers={"xi-api-key": key, "Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.loads(r.read())


def elevenlabs_library(pages: int = 10, page_size: int = 100, **filters) -> list[dict]:
    """Shared Voice Library listing (male English voices by popularity unless filters say otherwise)."""
    params = {"page_size": page_size, "gender": "male", "language": "en", "sort": "usage_character_count_1y"}
    params.update(filters)
    out = []
    for p in range(pages):
        d = _el_get("/v1/shared-voices", {**params, "page": p})
        out += d.get("voices", [])
        if not d.get("has_more"):
            break
    return out


def elevenlabs_default_voices() -> list[dict]:
    return _el_get("/v1/voices", {}).get("voices", [])


def fetch_preview(url: str, dst: Path) -> Path | None:
    if dst.exists():
        return dst
    try:
        with urllib.request.urlopen(url, timeout=60) as r:
            dst.write_bytes(r.read())
        return dst
    except Exception:
        return None


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--reference", help=f"reference video/audio (default: the profile stored at {PROFILE})")
    ap.add_argument("--seconds", type=float, help="only use the first N seconds (skip outros)")
    ap.add_argument("--no-isolate", action="store_true", help="reference is already a clean voice track")
    ap.add_argument("--candidates", help="directory of candidate voice samples (wav/mp3/m4a)")
    ap.add_argument("--elevenlabs-default", action="store_true")
    ap.add_argument("--elevenlabs-library", action="store_true")
    ap.add_argument("--pages", type=int, default=10)
    ap.add_argument("--filters", default="{}", help='extra JSON filters for the library, e.g. {"age":"young","accent":"american"}')
    ap.add_argument("--test-tts", nargs="*", help="score these synthesized files against the reference")
    ap.add_argument("--work", default=None, help="cache directory")
    ap.add_argument("--top", type=int, default=25)
    ap.add_argument("--save-profile", action="store_true", help=f"store the reference profile at {PROFILE} for QC")
    a = ap.parse_args()
    work = Path(a.work or tempfile.mkdtemp(prefix="voicematch_"))
    if a.reference:
        prof = reference_profile(Path(a.reference), work / "ref", a.seconds, isolate=not a.no_isolate)
    else:
        prof = load_profile()
        if prof is None:
            ap.error(f"no stored profile at {PROFILE}: pass --reference once (add --save-profile to keep it)")
    print(f"reference: same-voice baseline {prof['self_median']:.3f} (p10 {prof['self_p10']:.3f}); match threshold {SAME_VOICE_MIN}")
    if a.save_profile:
        save_profile(prof)
        print(f"profile saved: {PROFILE}")
    rows = []
    if a.candidates:
        for p in sorted(Path(a.candidates).glob("*")):
            if p.suffix.lower() in (".wav", ".mp3", ".m4a", ".ogg", ".flac"):
                rows.append((score(prof, load16(p)), p.stem, "file", ""))
    lib = []
    if a.elevenlabs_default:
        lib += [{"voice_id": v["voice_id"], "name": v["name"], "preview_url": v.get("preview_url"), "src": "elevenlabs-default"} for v in elevenlabs_default_voices()]
    if a.elevenlabs_library:
        lib += [{**v, "src": "elevenlabs-library"} for v in elevenlabs_library(a.pages, **json.loads(a.filters))]
    pv = work / "previews"
    pv.mkdir(parents=True, exist_ok=True)
    for i, v in enumerate(lib):
        if not v.get("preview_url"):
            continue
        f = fetch_preview(v["preview_url"], pv / f"{v['voice_id']}.mp3")
        if f:
            try:
                s = score(prof, load16(f))
            except Exception:
                continue
            rows.append((s, v.get("name", ""), v["src"], f"{v.get('public_owner_id', '')}/{v['voice_id']}"))
        if (i + 1) % 50 == 0:
            print(f"  scored {i + 1}/{len(lib)}", flush=True)
    for f in a.test_tts or []:
        rows.append((score(prof, load16(f)), Path(f).name, "tts-test", ""))
    rows = [r for r in rows if r[0] == r[0]]
    rows.sort(reverse=True)
    for s, n, src, vid in rows[: a.top]:
        flag = "  <-- MATCH" if s >= SAME_VOICE_MIN else ""
        print(f"{s:6.3f}  {n[:40]:40s} {src:18s} {vid}{flag}")
    (work / "ranking.json").write_text(json.dumps([{"score": s, "name": n, "source": src, "id": vid} for s, n, src, vid in rows], indent=1))
    print(f"full ranking: {work / 'ranking.json'}")


if __name__ == "__main__":
    main()
