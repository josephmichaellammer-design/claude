"""Filesystem layout and config loading shared by every stage."""
from __future__ import annotations
import json
from functools import lru_cache
from pathlib import Path

ENGINE = Path(__file__).resolve().parent.parent
CONFIG = ENGINE / "config"
RENDERER = ENGINE / "renderer"
RENDER_JS = RENDERER / "web" / "js"
MODELS = ENGINE / "models"
PROJECTS = ENGINE / "projects"
ANALYSIS = ENGINE / "analysis"


@lru_cache(maxsize=None)
def style() -> dict:
    return json.loads((CONFIG / "style.json").read_text())


@lru_cache(maxsize=None)
def characters() -> dict:
    return json.loads((CONFIG / "characters.json").read_text())


def write_json(path: Path, data) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, indent=1, ensure_ascii=False))


def read_json(path: Path):
    return json.loads(Path(path).read_text())
