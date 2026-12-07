"""Renderer vocabulary (sets, actions, expressions, props, ...) read straight from the JS sources,
so the storyboard schema, validator and LLM prompt can never drift from what the renderer supports."""
from __future__ import annotations
import re
from functools import lru_cache
from .paths import RENDER_JS


def _src(name: str) -> str:
    return (RENDER_JS / name).read_text()


def _object_keys(src: str, decl: str) -> list[str]:
    """Top-level keys of `export const DECL = { key: ..., key2: ... }` (2-space indented)."""
    start = src.index(f"export const {decl}")
    body = src[src.index("{", start) + 1:]
    keys, depth, i = [], 0, 0
    # walk characters tracking brace depth; keys are identifiers followed by ':' at depth 0
    tok = re.compile(r"\s*([a-z_][a-z0-9_]*)\s*:")
    while i < len(body):
        c = body[i]
        if depth == 0:
            if c == "}":
                break
            m = tok.match(body, i)
            if m and (i == 0 or body[i - 1] in "\n,{ "):
                keys.append(m.group(1))
                i = m.end()
                continue
        if c in "{([":
            depth += 1
        elif c in "})]":
            depth -= 1
        elif c in "'\"`":
            j = i + 1
            while j < len(body) and body[j] != c:
                j += 2 if body[j] == "\\" else 1
            i = j
        i += 1
    return list(dict.fromkeys(keys))


@lru_cache(maxsize=None)
def vocab() -> dict:
    chars, faces, props, world = _src("characters.js"), _src("faces.js"), _src("props.js"), _src("world.js")
    expressions = re.findall(r"'([a-z_]+)'", faces[faces.index("EXPRESSIONS"):faces.index("];", faces.index("EXPRESSIONS"))])
    sets = _object_keys(world, "SETS")
    # named camera views per set type
    views = {}
    for s in sets:
        m = re.search(rf"\n  {s}: \(o = \{{\}}\) => \{{(.*?)\n  \}},", world, re.S)
        block = m.group(1) if m else ""
        views[s] = re.findall(r"(\w+): \{ pos:", block)
    sky = re.findall(r"name === '([a-z_]+)'", world[world.index("getFeature"):])
    hb = chars[chars.index("  buildHair()"):chars.index("  buildAccessories()")]
    hair = sorted(set(re.findall(r"style === '([a-z_]+)'", hb)) | {"bald"})
    acc_block = chars[chars.index("buildAccessories"):]
    accessories = sorted(set(re.findall(r"(?:t|type) === '([a-z_]+)'", acc_block)) |
                         set(re.findall(r"case '([a-z_]+)'", acc_block)) |
                         set(re.findall(r"has\('([a-z_]+)'\)", acc_block)))
    tex = _src("textures.js")
    tb = tex[tex.index("export function torsoTex"):tex.index("export function armTex")]
    tops = list(dict.fromkeys(re.findall(r"st === '([a-z_]+)'", tb)))
    return {
        "sets": sets,
        "set_views": views,
        "lighting": _object_keys(world, "LIGHTING"),
        "sky_features": ["none"] + list(dict.fromkeys(sky)),
        "weather": ["none", "rain", "snow"],
        "actions": _object_keys(chars, "ACTIONS"),
        "expressions": expressions,
        "props": [p for p in _object_keys(props, "PROPS")],
        "hair_styles": hair,
        "accessories": accessories,
        "top_styles": tops,
        "bottom_styles": ["jeans", "shorts", "skirt", "plain"],
        "shot_sizes": ["EWS", "WS", "FS", "MS", "MCU", "CU", "ECU", "INSERT"],
        "camera_moves": ["push_in", "slow_push", "punch_in", "pull_out", "orbit_left", "orbit_right", "crane_up",
                         "crane_down", "tilt_up", "tilt_down", "truck_left", "truck_right", "drift", "static"],
        "camera_sides": ["front", "three_quarter_left", "three_quarter_right", "profile_left", "profile_right", "back", "ots_left", "ots_right"],
        "camera_angles": ["eye", "low", "worm", "high", "top", "overhead"],
        "fx": ["confetti", "money_rain", "sparkle", "fire", "zzz", "question", "exclamation", "hearts", "anger", "idea"],
        "screen_kinds": ["balance", "call", "message", "card"],
    }


if __name__ == "__main__":
    import json
    print(json.dumps(vocab(), indent=1))
