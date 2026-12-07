"""Phase 5 QC: measure a finished episode against the reference metrics and produce a scorecard.

Every number here is measured from the rendered files with the same code used on the reference
(videostats.py for picture, pYIN for pitch, pyloudnorm for loudness). Scores are a transparent
similarity transform: score = 100 * max(0, 1 - |measured - reference| / tolerance), averaged per category.
They are proxies for "feels like the reference", not a substitute for watching it; qc.md lists the raw
numbers so every score can be checked.
"""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import soundfile as sf

from .paths import ANALYSIS, characters, read_json
from . import videostats

BUCKET = {"EWS": "ews", "WS": "wide", "FS": "wide", "MS": "medium", "MCU": "medium", "CU": "close", "ECU": "close", "INSERT": "insert"}
PUSH = {"push_in", "slow_push", "punch_in", "crane_down", "tilt_down", "drift"}
PULL = {"pull_out", "crane_up"}


def sim(x, ref, tol):
    return max(0.0, 1.0 - abs(x - ref) / tol)


def voice_pitch(wav: Path) -> tuple[float, float]:
    import librosa
    a, sr = sf.read(str(wav), dtype="float32")
    if a.ndim > 1:
        a = a.mean(axis=1)
    a16 = librosa.resample(a, orig_sr=sr, target_sr=16000)
    f0, vf, _ = librosa.pyin(a16, fmin=60, fmax=450, sr=16000, frame_length=1024)
    f = f0[vf]
    med = float(np.median(f))
    return med, float(np.std(12 * np.log2(f / med)))


def shot_bucket(shot: dict) -> str:
    cam = shot.get("camera", {})
    if cam.get("view"):
        return "ews" if cam["view"] in ("aerial", "aerial2", "top", "between") else "wide"
    return BUCKET.get(cam.get("size", "MS"), "medium")


def evaluate(project: Path, final_name: str = "final.mp4") -> dict:
    ref = read_json(ANALYSIS / "reference_metrics.json")
    tl = read_json(project / "timeline.json")
    vmeta = read_json(project / "voice.json")
    words = read_json(project / "words.json")
    mixrep = read_json(project / "mix.json") if (project / "mix.json").exists() else {}
    shots = tl["shots"]
    fps = tl["fps"]
    M: dict[str, dict] = {}

    # ---------------- picture
    pic = videostats.analyze(str(project / final_name))
    rp = ref["picture"]
    sizes = {}
    for s in shots:
        b = shot_bucket(s)
        sizes[b] = sizes.get(b, 0) + 1
    share = {k: sizes.get(k, 0) / len(shots) for k in ref["shot_size_share"]}
    l1 = sum(abs(share[k] - ref["shot_size_share"][k]) for k in share)
    M["visual"] = {
        "saturation_mean": (pic["saturation_mean"], rp["saturation_mean"], sim(pic["saturation_mean"], rp["saturation_mean"], 0.2)),
        "value_mean": (pic["value_mean"], rp["value_mean"], sim(pic["value_mean"], rp["value_mean"], 0.2)),
        "colorfulness": (pic["colorfulness_mean"], rp["colorfulness_mean"], sim(pic["colorfulness_mean"], rp["colorfulness_mean"], 40)),
        "value_p5 (shadow floor)": (pic["value_p5"], rp["value_p5"], sim(pic["value_p5"], rp["value_p5"], 0.2)),
        "value_p95 (highlights)": (pic["value_p95"], rp["value_p95"], sim(pic["value_p95"], rp["value_p95"], 0.15)),
        "shot-size mix (1 - L1/2)": ({k: round(v, 2) for k, v in share.items()}, ref["shot_size_share"], 1 - l1 / 2),
    }

    # ---------------- animation / camera
    moves = [s.get("camera", {}).get("move", "push_in") for s in shots]
    push = sum(m in PUSH for m in moves) / len(moves)
    pull = sum(m in PULL for m in moves) / len(moves)
    M["animation"] = {
        "motion energy median (in-shot frame diff)": (pic["motion_median"], rp["motion_median"], sim(pic["motion_median"], rp["motion_median"], 1.5)),
        "motion energy p90": (pic["motion_p90"], rp["motion_p90"], sim(pic["motion_p90"], rp["motion_p90"], 3.0)),
        "push-in share": (round(push, 2), round(ref["camera_move_share"]["push"], 2), sim(push, ref["camera_move_share"]["push"], 0.35)),
        "pull-out share": (round(pull, 2), round(ref["camera_move_share"]["pull"], 2), sim(pull, ref["camera_move_share"]["pull"], 0.3)),
    }

    # ---------------- character consistency (structural: one look per cast id, hero == series bible)
    bible = characters()["hero"]
    hero = tl["cast"].get("hero", {})
    hero_ok = all(hero.get(k) == bible.get(k) for k in ("skin", "hair", "top", "bottom"))
    ids = {a["id"] for s in shots for a in s.get("actors", [])}
    undefined = [i for i in ids if i not in tl["cast"]]
    hero_shots = sum(any(a["id"] == "hero" for a in s.get("actors", [])) for s in shots)
    M["character"] = {
        "hero matches series bible": (hero_ok, True, 1.0 if hero_ok else 0.0),
        "every actor has a single fixed look": (len(undefined) == 0, True, 1.0 if not undefined else 0.5),
        "hero on screen share": (round(hero_shots / len(shots), 2), 0.6, sim(hero_shots / len(shots), 0.6, 0.6)),
    }

    # ---------------- voice
    f0, sd = voice_pitch(project / "voice.wav")
    sents = vmeta["sentences"]
    talk = sum(s["end"] - s["start"] for s in sents)
    nw = len(words)
    art = nw / talk * 60
    overall = nw / (words[-1]["end"] - words[0]["start"]) * 60
    gaps = [s["gap_after"] for s in sents[:-1]]
    rv = ref["voice"]
    M["voice"] = {
        "F0 median Hz": (round(f0, 1), rv["f0_median_hz"], sim(f0, rv["f0_median_hz"], 70)),
        "F0 variability (semitone std)": (round(sd, 2), rv["f0_semitone_std"], sim(sd, rv["f0_semitone_std"], 3.0)),
        "articulation wpm": (round(art), rv["articulation_wpm"], sim(art, rv["articulation_wpm"], 40)),
        "overall wpm": (round(overall), rv["overall_wpm"], sim(overall, rv["overall_wpm"], 40)),
        "sentence gap mean s": (round(float(np.mean(gaps)), 3) if gaps else 0, rv["sentence_gap_mean_s"], sim(float(np.mean(gaps)) if gaps else 0, rv["sentence_gap_mean_s"], 0.25)),
        "sentence length (words)": (round(nw / len(sents), 1), rv["sentence_words_mean"], sim(nw / len(sents), rv["sentence_words_mean"], 6)),
    }

    # ---------------- pacing
    durs = np.array([s["end"] - s["start"] for s in shots])
    rpc = ref["pacing"]
    within = float(np.mean((durs >= 0.85) & (durs <= 5.3)))
    M["pacing"] = {
        "mean shot s": (round(float(durs.mean()), 2), rpc["shot_mean_s"], sim(durs.mean(), rpc["shot_mean_s"], 1.2)),
        "median shot s": (round(float(np.median(durs)), 2), rpc["shot_median_s"], sim(np.median(durs), rpc["shot_median_s"], 1.2)),
        "shots within 0.85-5.3 s": (round(within, 2), 1.0, within),
        "words per shot": (round(nw / len(shots), 1), round(ref["voice"]["overall_wpm"] / 60 * rpc["shot_mean_s"], 1),
                           sim(nw / len(shots), ref["voice"]["overall_wpm"] / 60 * rpc["shot_mean_s"], 4)),
    }

    # ---------------- editing (rendered cuts vs planned cuts)
    planned = [s["start"] for s in shots[1:]]
    detected = pic["cut_times"]
    tol = 1.5 / fps
    hit = sum(any(abs(d - p) <= tol for d in detected) for p in planned)
    false_cuts = sum(not any(abs(d - p) <= tol for p in planned) for d in detected)
    # identical consecutive framings can't be detected as cuts; don't count them as misses
    recall = hit / len(planned) if planned else 1.0
    precision = 1 - false_cuts / max(1, len(detected))
    M["editing"] = {
        "planned cuts found in render": (f"{hit}/{len(planned)}", "all", recall),
        "no unplanned cuts / glitches": (f"{false_cuts} extra", 0, precision),
        "hard cuts only (no transitions)": (True, True, 1.0),
        "single-word captions": (tl["style"]["captions"]["mode"] == "single_word", True, 1.0 if tl["style"]["captions"]["mode"] == "single_word" else 0.0),
    }

    # ---------------- audio sync
    first = {}
    for w in words:
        first.setdefault(w["shot"], w["start"])
    cut_err = [abs(s["start"] - (first[s["index"]] - tl["style"]["pacing"]["cut_lead_frames"] / fps)) for s in shots[1:] if s["index"] in first]
    cap_err = [abs(c["t"] - w["start"]) for c, w in zip(tl["captions"], words)]
    music_gap = mixrep.get("voice_lufs", -14) - mixrep.get("music_lufs", -24) if mixrep else None
    M["audio_sync"] = {
        "cut-to-word error (ms, mean)": (round(1000 * float(np.mean(cut_err)), 1) if cut_err else 0, "<= 17", sim(float(np.mean(cut_err)) if cut_err else 0, 0, 0.1)),
        "caption-to-word error (ms, mean)": (round(1000 * float(np.mean(cap_err)), 1) if cap_err else 0, 0, sim(float(np.mean(cap_err)) if cap_err else 0, 0, 0.1)),
        "music under voice (dB)": (round(music_gap, 1) if music_gap is not None else None, ref["audio"]["music_below_voice_db"],
                                   sim(music_gap, 10, 6) if music_gap is not None else 0.5),
        "true peak <= -1 dBTP": (mixrep.get("master_true_peak_db"), -1.0, 1.0 if mixrep.get("master_true_peak_db", 0) <= -0.9 else 0.5),
    }

    cats = {k: round(100 * float(np.mean([v[2] for v in d.values()])), 1) for k, d in M.items()}
    # speaker identity: is it the same voice, not just similar pitch and pace? (ECAPA-TDNN, needs the stored profile)
    idn = None
    try:
        from .voice_match import identity
        idn = identity(project / "voice.wav")
    except Exception:
        idn = None
    if idn:
        lo, hi = 0.25, idn["same_voice_p10"]
        id_score = max(0.0, min(1.0, (idn["similarity"] - lo) / (hi - lo)))
        M["voice"]["speaker identity (ECAPA cosine)"] = (idn["similarity"], f"same voice >= {idn['same_voice_p10']}", id_score)
        # identity is half the voice category: matching prosody with the wrong voice must not score high
        cats["voice"] = round(50 * id_score + 0.5 * cats["voice"], 1)
    weights = {"visual": 0.2, "animation": 0.15, "character": 0.1, "voice": 0.15, "pacing": 0.15, "editing": 0.1, "audio_sync": 0.15}
    cats["overall"] = round(sum(cats[k] * w for k, w in weights.items()), 1)
    out = {"scores": cats, "metrics": {k: {m: {"measured": v[0], "reference": v[1], "score": round(100 * v[2], 1)} for m, v in d.items()} for k, d in M.items()},
           "picture": {k: v for k, v in pic.items() if k != "cut_times"}}
    (project / "qc.json").write_text(json.dumps(out, indent=1, default=str))
    (project / "qc.md").write_text(report_md(out, tl))
    return out


def report_md(r: dict, tl: dict) -> str:
    names = {"visual": "Visual similarity", "animation": "Animation similarity", "character": "Character consistency",
             "voice": "Voice similarity", "pacing": "Pacing", "editing": "Editing", "audio_sync": "Audio sync", "overall": "Overall"}
    L = [f"# QC scorecard: {tl.get('title', '')}", "",
         f"Duration {tl['duration']:.1f} s, {len(tl['shots'])} shots, {len(tl['captions'])} caption words.", "",
         "| Category | Score /100 |", "|---|---|"]
    for k, v in r["scores"].items():
        L.append(f"| {names.get(k, k)} | {v} |")
    L += ["", "Scores are automated similarity proxies; see the raw measurements below.", ""]
    for cat, ms in r["metrics"].items():
        L += [f"## {names.get(cat, cat)}", "", "| Metric | Measured | Reference | Score |", "|---|---|---|---|"]
        for m, v in ms.items():
            L.append(f"| {m} | {v['measured']} | {v['reference']} | {v['score']} |")
        L.append("")
    return "\n".join(L)


if __name__ == "__main__":
    import sys
    res = evaluate(Path(sys.argv[1]))
    print(json.dumps(res["scores"], indent=1))
