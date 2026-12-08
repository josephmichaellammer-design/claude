"""Voiceover: narration sentences -> one processed voice track plus exact sentence timings.

Providers
  kokoro      local, free, Apache-2.0 (offline stand-in, a different voice). Style blend am_eric 60% + am_fenrir 40%, rate auto-calibrated to
              the reference articulation rate (207 wpm), then a +3 semitone formant-preserving lift with Rubber Band.
  elevenlabs  the reference series' voice: ElevenLabs "Adam" (pNInz6obpgDQGcFmaJgB), whole script in one request,
              then sped up x1.4 WITH pitch change (CapCut speed, "Change audio pitch" on) - see style.json voice.post.
              Needs an ElevenLabs API key (ELEVENLABS_API_KEY, or a network secret for api.elevenlabs.io).
              Word timings come from /with-timestamps character alignment (whisper as fallback).

Sentences are synthesised one at a time and joined with the measured gap pattern of the reference
(0.43 s between sentences, 0.62 s before reveals, ~0.05 s when sentences run together).
"""
from __future__ import annotations

import base64
import json
import os
import re
import subprocess
import tempfile
from dataclasses import dataclass, field
from pathlib import Path

import numpy as np
import soundfile as sf

from .paths import MODELS, style
from .storyboard import words as split_words

SR = 48000
GAP = {"none": 0.06, "short": 0.25, "beat": None, "reveal": None}  # None -> from style
CAL_FILE = MODELS / "kokoro" / "calibration.json"


@dataclass
class Sentence:
    text: str
    words: list[str]
    gap_after: float
    shot_of_word: list[int] = field(default_factory=list)  # shot index for every word
    start: float = 0.0
    end: float = 0.0
    word_times: list[tuple[float, float]] | None = None  # filled by providers that return timings


# ----------------------------------------------------------------------------- text
SENT_END = re.compile(r"(?<=[.!?…])[\"”’)]*\s+")


def build_sentences(shots: list[dict]) -> list[Sentence]:
    """Split the narration into sentences, remembering which shot each word belongs to and the gap
    requested after each sentence (from the shot that ends it)."""
    vs = style()["voice"]
    gaps = dict(GAP, beat=vs["sentence_gap_s_measured"], reveal=vs["reveal_gap_s"])
    stream: list[tuple[str, int]] = []  # (token incl. punctuation, shot index)
    for i, s in enumerate(shots):
        for tok in s["say"].split():
            stream.append((tok, i))
    sentences, cur = [], []
    for k, (tok, si) in enumerate(stream):
        cur.append((tok, si))
        last = k == len(stream) - 1
        ends = bool(re.search(r"[.!?…]+[\"”’)]*$", tok)) or tok.endswith("...")
        if ends or last:
            text = " ".join(t for t, _ in cur)
            ws, owners = [], []
            for t, sidx in cur:
                for w in split_words(t):
                    ws.append(w)
                    owners.append(sidx)
            if ws:
                gap_kind = shots[cur[-1][1]].get("pause_after", "beat")
                # the shot's pause applies only if the shot ends with this sentence
                shot_ends_here = last or stream[k + 1][1] != cur[-1][1]
                g = gaps.get(gap_kind if shot_ends_here else "beat") or gaps["beat"]
                sentences.append(Sentence(text=text, words=ws, gap_after=g, shot_of_word=owners))
            cur = []
    if sentences:
        sentences[-1].gap_after = 0.0
    return sentences


def tts_text(s: str) -> str:
    """Light normalisation for the synthesiser (captions keep the original spelling)."""
    s = s.replace("…", "...").replace("—", ", ").replace("–", ", ")
    s = re.sub(r"\$(\d[\d,]*)(\.\d+)?", lambda m: m.group(0), s)
    return s


# ----------------------------------------------------------------------------- dsp helpers
def resample(a: np.ndarray, sr_in: int, sr_out: int = SR) -> np.ndarray:
    if sr_in == sr_out:
        return a.astype(np.float32)
    from scipy.signal import resample_poly
    from math import gcd
    g = gcd(sr_in, sr_out)
    return resample_poly(a, sr_out // g, sr_in // g).astype(np.float32)


def trim(a: np.ndarray, sr: int, top_db: float = 40, pad: float = 0.02) -> np.ndarray:
    import librosa
    _, (s, e) = librosa.effects.trim(a, top_db=top_db, frame_length=512, hop_length=128)
    p = int(pad * sr)
    return a[max(0, s - p):min(len(a), e + p)]


def _ffmpeg(args: list[str]):
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", *args], check=True)


def pitch_shift(a: np.ndarray, sr: int, semitones: float) -> np.ndarray:
    """Formant-preserving pitch shift with Rubber Band (R3 engine); duration is preserved."""
    if abs(semitones) < 1e-3:
        return a
    with tempfile.TemporaryDirectory() as d:
        i, o = f"{d}/in.wav", f"{d}/out.wav"
        sf.write(i, a, sr)
        subprocess.run(["rubberband", "-q", "-3", "--formant", "--pitch", str(semitones), i, o], check=True)
        b, _ = sf.read(o, dtype="float32")
    if b.ndim > 1:
        b = b.mean(axis=1)
    n = len(a)
    return np.pad(b, (0, max(0, n - len(b))))[:n]


def voice_chain(a: np.ndarray, sr: int) -> np.ndarray:
    """Broadcast-style narration polish: low-cut, slight mud cut, presence lift, gentle compression."""
    with tempfile.TemporaryDirectory() as d:
        i, o = f"{d}/in.wav", f"{d}/out.wav"
        sf.write(i, a, sr)
        _ffmpeg(["-i", i, "-af",
                 "highpass=f=75,equalizer=f=280:t=q:w=1.0:g=-2,equalizer=f=3600:t=q:w=1.3:g=2.5,"
                 "equalizer=f=9000:t=h:w=0.7:g=1.5,acompressor=threshold=0.1:ratio=2.5:attack=6:release=90:makeup=1.6",
                 "-ar", str(sr), "-ac", "1", o])
        b, _ = sf.read(o, dtype="float32")
    return b


# ----------------------------------------------------------------------------- providers
class KokoroTTS:
    def __init__(self):
        from kokoro_onnx import Kokoro
        cfg = style()["voice"]["kokoro"]
        k = MODELS / "kokoro"
        if not (k / "model.onnx").exists():
            raise FileNotFoundError(f"Kokoro model missing at {k}; run `python -m pipeline.setup_models`")
        self.k = Kokoro(str(k / "model.onnx"), str(k / "voices.npz"))
        V = np.load(k / "voices.npz")
        self.voice = sum(w * V[n] for n, w in cfg["blend"].items()).astype(np.float32)
        self.key = "+".join(f"{n}:{w}" for n, w in cfg["blend"].items())
        self.lang = cfg.get("lang", "en-us")
        self.pitch = cfg.get("pitch_semitones", 0.0)

    def calibrated_speed(self) -> float:
        try:
            return json.loads(CAL_FILE.read_text()).get(self.key, style()["voice"]["kokoro"].get("base_speed", 1.0))
        except FileNotFoundError:
            return style()["voice"]["kokoro"].get("base_speed", 1.0)

    def save_speed(self, sp: float):
        d = json.loads(CAL_FILE.read_text()) if CAL_FILE.exists() else {}
        d[self.key] = round(sp, 4)
        CAL_FILE.write_text(json.dumps(d, indent=1))

    def synth(self, text: str, speed: float) -> tuple[np.ndarray, int]:
        a, sr = self.k.create(tts_text(text), voice=self.voice, speed=speed, lang=self.lang, clause_pause=0.18)
        return trim(a, sr), sr

    def render(self, sentences: list[Sentence], log=print) -> np.ndarray:
        # the read is calibrated so that the rate is right AFTER the post speed-up (voice.post.kokoro.speed)
        post = float(style()["voice"].get("post", {}).get("kokoro", {}).get("speed", 1.0))
        target = style()["voice"]["target_articulation_wpm_measured"] / post
        self.key = f"{self.key}@{target:.1f}"
        speed = self.calibrated_speed()
        nwords = sum(len(s.words) for s in sentences)
        tried, best = [], None
        for attempt in range(5):
            clips = []
            for s in sentences:
                a, sr = self.synth(s.text, speed)
                clips.append(resample(a, sr))
            talk = sum(len(c) for c in clips) / SR
            wpm = nwords / talk * 60
            log(f"  kokoro speed {speed:.3f}: {wpm:.0f} wpm articulation (target {target:.0f})")
            tried.append((speed, wpm))
            if best is None or abs(wpm - target) < abs(best[1] - target):
                best = (speed, wpm, clips)
            if abs(wpm / target - 1) < 0.025:
                break
            if len(tried) >= 2:  # Kokoro's rate is not proportional to `speed`: fit a line through what we measured
                xs, ys = np.array([t[0] for t in tried]), np.array([t[1] for t in tried])
                k, b = np.polyfit(xs, ys, 1) if np.ptp(xs) > 1e-3 else (ys.mean() / xs.mean(), 0.0)
                nxt = (target - b) / k if k > 1e-6 else speed * target / wpm
            else:
                nxt = speed * target / wpm
            speed = float(np.clip(nxt, 0.5, 1.6))
        speed, wpm, clips = best
        self.save_speed(speed)
        track, t = [], 0.0
        for s, c in zip(sentences, clips):
            s.start, s.end = t, t + len(c) / SR
            track += [c, np.zeros(int(round(s.gap_after * SR)), np.float32)]
            t = s.end + s.gap_after
        voice = np.concatenate(track)
        voice = pitch_shift(voice, SR, self.pitch)
        return voice


class ElevenLabsTTS:
    """ElevenLabs voice (default: Adam, the reference series' voice). The key comes from ELEVENLABS_API_KEY, or is
    injected by the network proxy when it was saved as a network secret for api.elevenlabs.io."""
    URL = "https://api.elevenlabs.io/v1/text-to-speech/{voice}/with-timestamps"

    def __init__(self):
        cfg = style()["voice"]["elevenlabs"]
        self.key = os.environ.get("ELEVENLABS_API_KEY") or "proxy-injected"
        self.voice_id = os.environ.get(cfg.get("voice_id_env", "ELEVENLABS_VOICE_ID")) or cfg["voice_id"]
        self.cfg = cfg

    def _call(self, text: str, prev: str = "", nxt: str = "") -> tuple[np.ndarray, int, dict]:
        import urllib.error
        import urllib.request
        body = {"text": text, "model_id": self.cfg["model_id"],
                "voice_settings": {"stability": self.cfg["stability"], "similarity_boost": self.cfg["similarity_boost"],
                                   "style": self.cfg["style"], "use_speaker_boost": self.cfg["use_speaker_boost"],
                                   "speed": self.cfg["speed"]}}
        if prev:
            body["previous_text"] = prev
        if nxt:
            body["next_text"] = nxt
        req = urllib.request.Request(self.URL.format(voice=self.voice_id) + "?output_format=" + self.cfg.get("output_format", "mp3_44100_128"),
                                     data=json.dumps(body).encode(), method="POST",
                                     headers={"xi-api-key": self.key, "Content-Type": "application/json"})
        try:
            with urllib.request.urlopen(req, timeout=180) as r:
                res = json.loads(r.read())
        except urllib.error.HTTPError as e:
            detail = e.read().decode(errors="replace")[:400]
            raise RuntimeError(f"ElevenLabs HTTP {e.code}: {detail}") from None
        with tempfile.TemporaryDirectory() as d:
            Path(f"{d}/a.mp3").write_bytes(base64.b64decode(res["audio_base64"]))
            _ffmpeg(["-i", f"{d}/a.mp3", "-ar", str(SR), "-ac", "1", f"{d}/a.wav"])
            a, sr = sf.read(f"{d}/a.wav", dtype="float32")
        return a, sr, res.get("alignment") or {}

    @staticmethod
    def _word_times(alignment: dict, n_words: int, offset: float) -> list[tuple[float, float]] | None:
        ch = alignment.get("characters") or []
        st, en = alignment.get("character_start_times_seconds") or [], alignment.get("character_end_times_seconds") or []
        out, cur = [], None
        for c, s, e in zip(ch, st, en):
            if re.match(r"[A-Za-z0-9$%'’\-]", c):
                cur = [s, e] if cur is None else [cur[0], e]
            elif cur is not None:
                out.append((cur[0] + offset, cur[1] + offset))
                cur = None
        if cur is not None:
            out.append((cur[0] + offset, cur[1] + offset))
        return out if len(out) == n_words else None

    def render_full(self, sentences: list[Sentence], log=print) -> tuple[np.ndarray, list[tuple[float, float]] | None]:
        """The whole narration in one request, the way the web app is used: natural pauses and flow."""
        text = " ".join(tts_text(s.text) for s in sentences)
        if len(text) > 9500:
            raise RuntimeError(f"narration is {len(text)} characters; one request takes up to ~10k")
        a, sr, al = self._call(text)
        n = sum(len(s.words) for s in sentences)
        log(f"  elevenlabs: {len(text)} characters -> {len(a) / sr:.1f} s (voice {self.voice_id}, {self.cfg['model_id']})")
        return a, self._word_times(al, n, 0.0)

    def render(self, sentences: list[Sentence], log=print) -> np.ndarray:
        """Sentence-by-sentence mode (style voice.elevenlabs.whole_script = false): house gaps, per-sentence timing."""
        track, t = [], 0.0
        for i, s in enumerate(sentences):
            prev = " ".join(x.text for x in sentences[max(0, i - 2):i])
            nxt = " ".join(x.text for x in sentences[i + 1:i + 2])
            a, sr, al = self._call(s.text, prev, nxt)
            import librosa
            _, (b, e) = librosa.effects.trim(a, top_db=40, frame_length=512, hop_length=128)
            b = max(0, b - int(0.02 * sr))
            clip = a[b:e]
            s.start, s.end = t, t + len(clip) / sr
            s.word_times = self._word_times(al, len(s.words), t - b / sr)
            track += [clip, np.zeros(int(round(s.gap_after * SR)), np.float32)]
            t = s.end + s.gap_after
            log(f"  elevenlabs sentence {i + 1}/{len(sentences)}")
        return np.concatenate(track)


def render_voice(shots: list[dict], out_dir: Path, provider: str | None = None, log=print) -> dict:
    """Synthesise the narration for directed shots. Writes voice.wav and voice.json (sentence + word timings)."""
    vs = style()["voice"]
    provider = provider or vs.get("provider", "kokoro")
    sentences = build_sentences(shots)
    log(f"voice: {provider}, {len(sentences)} sentences, {sum(len(s.words) for s in sentences)} words")
    post = vs.get("post", {}).get(provider, {})
    speed = float(post.get("speed", 1.0))
    if provider == "elevenlabs" and vs["elevenlabs"].get("whole_script", True):
        from .voiceover import finish, varispeed, _speech_edges
        from .align import transcribe_words, _fit_sentence
        raw, times = ElevenLabsTTS().render_full(sentences, log=log)
        a = varispeed(raw, speed)  # CapCut speed with "Change audio pitch" on
        on, off = _speech_edges(a, 0, len(a) / SR)
        lead = max(0.0, on - 0.03)
        a = a[int(lead * SR): int((off + 0.05) * SR)]
        if times:
            times = [(x / speed - lead, y / speed - lead) for x, y in times]
            src = "elevenlabs character alignment"
        else:  # tokenisation mismatch: fall back to ASR over the processed track
            with tempfile.TemporaryDirectory() as d:
                sf.write(f"{d}/v.wav", a, SR)
                asr = transcribe_words(f"{d}/v.wav", " ".join(s.text for s in sentences))
            times = _fit_sentence([w for s in sentences for w in s.words], asr, 0.0, len(a) / SR)
            src = "whisper"
        if post.get("chain"):
            a = voice_chain(a, SR)
        log(f"  post: speed x{speed} with pitch change -> {len(a) / SR:.1f} s; word timings from {src}")
        meta = {"provider": provider, "voice_id": ElevenLabsTTS().voice_id, "model_id": vs["elevenlabs"]["model_id"],
                "post_speed": speed, "pitch_follows_speed": True, "timing_source": src}
        return finish(a, sentences, times, out_dir, vs["elevenlabs"].get("gaps", "keep"), meta, log)
    eng = ElevenLabsTTS() if provider == "elevenlabs" else KokoroTTS()
    for s in sentences:  # pauses are inserted before the speed-up, so pre-stretch them to land on the measured gaps
        s.gap_after *= speed
    voice = eng.render(sentences, log=log)
    if speed != 1.0:
        from .voiceover import varispeed
        voice = varispeed(voice, speed)
        for s in sentences:
            s.start, s.end, s.gap_after = s.start / speed, s.end / speed, s.gap_after / speed
            s.word_times = [(x / speed, y / speed) for x, y in s.word_times] if s.word_times else None
    if post.get("chain", provider == "kokoro"):
        voice = voice_chain(voice, SR)
    out_dir.mkdir(parents=True, exist_ok=True)
    sf.write(out_dir / "voice.wav", voice, SR, subtype="PCM_24")
    meta = {"provider": provider, "sr": SR, "duration": len(voice) / SR, "post_speed": speed,
            "sentences": [{"text": s.text, "words": s.words, "shot_of_word": s.shot_of_word, "start": round(s.start, 4),
                           "end": round(s.end, 4), "gap_after": s.gap_after, "word_times": s.word_times} for s in sentences]}
    (out_dir / "voice.json").write_text(json.dumps(meta, indent=1))
    return meta


if __name__ == "__main__":
    import sys
    if "--selftest" in sys.argv:
        prov = sys.argv[-1] if sys.argv[-1] != "--selftest" else "kokoro"
        demo = [{"say": "In this town, there's a second sun.", "pause_after": "beat"},
                {"say": "It only comes out on Tuesdays.", "pause_after": "reveal"}]
        d = Path(tempfile.mkdtemp())
        m = render_voice(demo, d, provider=prov)
        print(json.dumps(m, indent=1)[:800], "\n->", d / "voice.wav")
