"""Picture: drive the headless Three.js renderer (renderer/render.mjs) over a project directory."""
from __future__ import annotations

import os
import shutil
import subprocess
from pathlib import Path

from .paths import RENDERER


def ensure_renderer() -> None:
    if not shutil.which("node"):
        raise RuntimeError("node (v18+) is required for the renderer")
    if not (RENDERER / "node_modules" / "three").exists():
        subprocess.run(["npm", "install", "--no-audit", "--no-fund"], cwd=RENDERER, check=True)


def render(project: Path, out: Path | None = None, workers: int | None = None, stills: list[int] | None = None,
           frm: int | None = None, to: int | None = None) -> Path:
    ensure_renderer()
    workers = workers or max(1, min(4, (os.cpu_count() or 2)))
    cmd = ["node", str(RENDERER / "render.mjs"), "--project", str(project)]
    if stills:
        cmd += ["--stills", ",".join(str(s) for s in stills)]
    else:
        out = out or project / "video_silent.mp4"
        cmd += ["--out", str(out), "--workers", str(workers)]
        if frm is not None:
            cmd += ["--from", str(frm)]
        if to is not None:
            cmd += ["--to", str(to)]
    subprocess.run(cmd, check=True)
    return out or project / "stills"
