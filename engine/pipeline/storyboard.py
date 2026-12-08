"""Storyboard schema (what the script writer produces) and the auto-director that turns it into
renderer-ready shot specs.

The storyboard is creative intent: narration split into shots (`say`), with set, actors, props,
camera size and effects chosen from the renderer's vocabulary. The director:
  * resolves the cast from the series cast bible (hero is always the canonical look)
  * expands callbacks (identical repeat shots, a signature device of the reference)
  * places actors and props, maps facing and walk targets to world coordinates
  * fills camera defaults (subject, slow push-in) and enforces coverage variety
  * splits over-long shots so no shot carries more than ~15 words (about 4.5 s at 207 wpm)
Timing is added later by timeline.py, after the voiceover is aligned.
"""
from __future__ import annotations

import copy
import hashlib
import re
from typing import List, Literal, Optional

from pydantic import BaseModel, Field

from .paths import characters, style
from .vocab import vocab

V = vocab()


def _lit(values):
    return Literal[tuple(values)]  # type: ignore[valid-type]


SetName = _lit(V["sets"])
Action = _lit(V["actions"])
Expression = _lit(V["expressions"])
PropName = _lit(V["props"])
Lighting = _lit(V["lighting"])
Sky = _lit(V["sky_features"])
Weather = _lit(V["weather"])
ShotSize = _lit(V["shot_sizes"])
Move = _lit(V["camera_moves"])
Side = _lit(V["camera_sides"])
Angle = _lit(V["camera_angles"])
FX = _lit(V["fx"])
HairStyle = _lit(V["hair_styles"])
TopStyle = _lit(V["top_styles"])
BottomStyle = _lit(V["bottom_styles"])
Accessory = _lit(V["accessories"])
ScreenKind = _lit(V["screen_kinds"])
Preset = _lit([k for k in characters() if not k.startswith("_")])
Mood = Literal["storytime", "mysterious", "upbeat", "tense", "dreamy", "triumphant", "sad"]

HOLDABLE = ["phone", "coin", "money_stack", "lottery_ticket", "magnifying_glass", "cocktail", "juice_glass", "mug",
            "bucket", "mop", "broom", "shovel", "metal_detector", "book", "briefcase", "gift", "trophy", "pizza", "burger"]
Holdable = _lit([h for h in HOLDABLE if h in V["props"]])
SEATS = {"bed", "sofa", "chair", "lounge_chair", "sports_car", "car", "bench", "desk"}
SMALL = {"coin", "coins", "money_stack", "treasure_chest", "lottery_ticket", "magnifying_glass", "cocktail", "juice_glass",
         "mug", "bucket", "watch", "book", "laptop", "trophy", "gift", "pizza", "burger", "cake", "briefcase", "crate",
         "phone", "clock", "sparkle", "fire"}


# ----------------------------------------------------------------------------- schema
class ScreenSpec(BaseModel):
    """Content shown on a phone / big_screen / tv / laptop screen."""
    kind: ScreenKind = Field(description="balance = bank-app balance; call = incoming call; message = chat bubble; card = title card")
    title: Optional[str] = Field(None, description="small header, e.g. 'Balance', 'Incoming call', 'Mom'")
    value: Optional[str] = Field(None, description="the big text, e.g. '$12.00', 'Unknown number', 'Where are you??'")
    value_color: Optional[str] = Field(None, description="hex color of the big text, e.g. '#E2453A' for bad news")


class LookSpec(BaseModel):
    """Appearance of a new one-off character (only when no preset fits)."""
    skin: str = Field(description="hex skin tone")
    hair_style: HairStyle
    hair_color: str
    top_style: TopStyle
    top_color: str
    top_accent: Optional[str] = None
    bottom_style: BottomStyle
    bottom_color: str
    shoes: str
    accessories: List[Accessory] = []


class CastSpec(BaseModel):
    id: str = Field(description="short id used in shots, e.g. 'hero', 'rich_old_man', 'alien'")
    preset: Optional[Preset] = Field(None, description="cast-bible preset; 'hero' is always the narrator")
    look: Optional[LookSpec] = Field(None, description="only for characters without a preset")


class ActorSpec(BaseModel):
    id: str = Field(description="cast id")
    action: Action
    expression: Expression
    outfit: Optional[str] = Field(None, description="named outfit of the cast member (see cast bible), e.g. 'suit'")
    holding: Optional[Holdable] = None
    holding_screen: Optional[ScreenSpec] = Field(None, description="screen content if holding a phone")
    on: Optional[str] = Field(None, description="id of a prop in this shot to sit/lie/drive on (bed, sofa, chair, sports_car...)")
    position: Optional[Literal["center", "left", "right", "back_left", "back_right", "background"]] = None
    facing: Optional[Literal["camera", "left", "right", "partner", "away", "profile_left", "profile_right"]] = None
    walk_to: Optional[Literal["left", "right", "camera", "away"]] = None


class PropSpec(BaseModel):
    name: PropName
    id: Optional[str] = Field(None, description="unique id when referenced by camera.subject or actor.on")
    placement: Optional[Literal["auto", "center", "left", "right", "front", "behind", "far_left", "far_right"]] = None
    near: Optional[str] = Field(None, description="actor id to place this prop next to")
    color: Optional[str] = None
    text: Optional[str] = Field(None, description="text for a 'sign' prop")
    screen: Optional[ScreenSpec] = None


class CameraSpec(BaseModel):
    size: ShotSize = Field(description="EWS aerial/establishing, WS wide, FS full body, MS waist up, MCU chest up, CU face, ECU eyes, INSERT prop close-up")
    subject: Optional[str] = Field(None, description="actor id or prop id to frame; omit for set establishing views")
    move: Optional[Move] = Field(None, description="default push_in (slow). punch_in for shock/reveal lines")
    side: Optional[Side] = None
    angle: Optional[Angle] = None
    look_up: Optional[bool] = Field(None, description="low camera tilted up so the sky feature is visible")
    view: Optional[str] = Field(None, description="named set view for subject-less establishing shots")


class ShotSpec(BaseModel):
    say: str = Field(description="exact narration words spoken during this shot (3-14 words)")
    set: SetName
    lighting: Optional[Lighting] = None
    sky_feature: Optional[Sky] = None
    weather: Optional[Weather] = None
    sign_text: Optional[str] = Field(None, description="storefront sign for building_front/shop sets")
    actors: List[ActorSpec] = []
    props: List[PropSpec] = []
    camera: CameraSpec
    fx: List[FX] = []
    pause_after: Optional[Literal["none", "short", "beat", "reveal"]] = Field(
        None, description="pause after this shot's last word: none (run-on momentum), short, beat (default sentence gap), reveal (dramatic)")
    callback_of: Optional[int] = Field(None, description="index of an earlier shot whose visuals this shot repeats exactly")
    sfx: Optional[Literal["whoosh", "pop", "ding", "cash", "boom", "riser", "ring"]] = Field(
        None, description="optional sound effect on the cut (the house style uses none; only if it adds a joke)")


class Storyboard(BaseModel):
    title: str
    logline: str = Field(description="one-sentence premise")
    world_sky_feature: Sky = Field(description="the impossible element that defines this video's world, or none")
    music_mood: Mood = "storytime"
    cast: List[CastSpec]
    shots: List[ShotSpec]


# ----------------------------------------------------------------------------- helpers
FACING_DEG = {"camera": 0, "left": -40, "right": 40, "away": 180, "profile_left": -85, "profile_right": 85}
POS = {"center": (0, 0), "left": (-2.4, 0), "right": (2.4, 0), "back_left": (-3.2, -4.5), "back_right": (3.2, -4.5), "background": (0, -7)}
PLACE = {"center": (0, 0), "left": (-3.4, -1), "right": (3.4, -1), "front": (0, 2.6), "behind": (0, -4.2),
         "far_left": (-7, -8), "far_right": (7, -8)}
SIZE_ROT = {"CU": "MS", "MS": "CU", "MCU": "WS", "ECU": "MS", "FS": "MCU", "WS": "CU", "EWS": "MS", "INSERT": "MCU"}
WORD_RE = re.compile(r"[A-Za-z0-9$%'’\-]+")


def words(text: str) -> list[str]:
    return WORD_RE.findall(text)


def resolve_cast(sb: Storyboard) -> dict:
    """Cast ids -> renderer look specs. Hero is locked to the cast bible for series consistency."""
    bible = characters()
    cast: dict[str, dict] = {"hero": copy.deepcopy(bible["hero"])}
    for c in sb.cast:
        if c.id == "hero" or c.preset == "hero":
            continue
        if c.preset and c.preset in bible:
            cast[c.id] = copy.deepcopy(bible[c.preset])
        elif c.id in bible:
            cast[c.id] = copy.deepcopy(bible[c.id])
        elif c.look:
            L = c.look
            cast[c.id] = {"skin": L.skin, "hair": {"style": L.hair_style, "color": L.hair_color},
                          "top": {"style": L.top_style, "color": L.top_color, **({"accent": L.top_accent} if L.top_accent else {})},
                          "bottom": {"style": L.bottom_style, "color": L.bottom_color, "shoes": L.shoes},
                          "accessories": list(L.accessories)}
        else:  # deterministic fallback look so an unknown id still renders consistently
            h = int(hashlib.md5(c.id.encode()).hexdigest(), 16)
            pal = ["#E2453A", "#3E7BE6", "#5DBB63", "#F2C230", "#E26BA0", "#7A4FB0"]
            cast[c.id] = {"skin": ["#F1E7DD", "#D9A27A", "#8D5A3B", "#F3D9C4"][h % 4],
                          "hair": {"style": ["short", "spiky", "bob", "ponytail"][h // 4 % 4], "color": ["#2A1A12", "#6B3A1E", "#E0B34A"][h // 16 % 3]},
                          "top": {"style": "tshirt", "color": pal[h // 64 % 6]}, "bottom": {"style": "jeans", "color": "#34405E", "shoes": "#1A1A1A"}}
    for c in cast.values():
        c.pop("role", None)
    return cast


def _split_text(text: str) -> tuple[str, str] | None:
    """Split an over-long line near its middle, preferring punctuation, then conjunctions."""
    w = text.split()
    if len(w) < 8:
        return None
    mid = len(w) / 2
    best, score = None, 1e9
    for i in range(3, len(w) - 2):
        prev = w[i - 1]
        s = abs(i - mid)
        if prev[-1] in ",;:":
            s -= 3
        elif w[i].lower() in {"and", "but", "so", "because", "then", "when", "which", "while", "until"}:
            s -= 2
        else:
            s += 2
        if s < score:
            best, score = i, s
    return " ".join(w[:best]), " ".join(w[best:])


def _screen(s: Optional[ScreenSpec]) -> Optional[dict]:
    return None if s is None else {k: v for k, v in s.model_dump().items() if v is not None}


# ----------------------------------------------------------------------------- director
def direct(sb: Storyboard) -> dict:
    """Return {'cast', 'sets', 'shots', 'world', 'title', 'music_mood'} with renderer-ready shots (untimed).
    Each shot keeps 'say' (narration) and 'pause_after' for the voice/timeline stages."""
    st = style()
    max_words = st["pacing"].get("max_words_per_shot", 15)
    cast = resolve_cast(sb)
    # 1. callbacks: copy visuals of an earlier shot, keep the new narration
    shots: list[ShotSpec] = []
    for i, s in enumerate(sb.shots):
        if s.callback_of is not None and 0 <= s.callback_of < i:
            src = sb.shots[s.callback_of]
            s = src.model_copy(update={"say": s.say, "pause_after": s.pause_after, "callback_of": s.callback_of}, deep=True)
        shots.append(s)
    # 2. split over-long shots into coverage pairs (same scene, alternate size)
    split: list[ShotSpec] = []
    for s in shots:
        queue = [s]
        while queue:
            cur = queue.pop(0)
            parts = _split_text(cur.say) if len(words(cur.say)) > max_words else None
            if not parts:
                split.append(cur)
                continue
            a = cur.model_copy(update={"say": parts[0], "pause_after": "none"}, deep=True)
            b = cur.model_copy(update={"say": parts[1]}, deep=True)
            b.camera.size = SIZE_ROT.get(cur.camera.size, "MS") if cur.camera.subject or cur.actors else cur.camera.size
            if b.camera.size == "INSERT" or (b.camera.size in ("CU", "ECU", "MCU", "MS", "FS") and not (cur.actors or cur.camera.subject)):
                b.camera.size = cur.camera.size
            queue[:0] = [a, b]
    out_shots, sets = [], {}
    sky_default = sb.world_sky_feature
    prev = None
    pull_count_since = 0
    for idx, s in enumerate(split):
        set_key = s.set + (f"#{s.sign_text}" if s.sign_text else "") + (f"@{s.weather}" if s.weather and s.weather != "none" else "")
        if set_key not in sets:
            spec = {"type": s.set}
            if s.sign_text:
                spec["sign"] = s.sign_text
            if s.weather and s.weather != "none":
                spec["weather"] = s.weather
            sets[set_key] = spec
        # actors
        n = len(s.actors)
        default_slots = {1: [(0, 0)], 2: [(-2.1, 0), (2.1, 0)]}.get(n, [(-3.4, 0), (0, 0), (3.4, 0), (-6.5, 0), (6.5, 0)])
        seat_ids = {a.on for a in s.actors if a.on}
        actors, actor_xz = [], {}
        for i, a in enumerate(s.actors):
            if a.id not in cast:
                cast[a.id] = resolve_cast(Storyboard(title="", logline="", world_sky_feature="none", cast=[CastSpec(id=a.id)], shots=[]))[a.id]
            x, z = POS[a.position] if a.position else default_slots[min(i, len(default_slots) - 1)]
            actor_xz[a.id] = (x, z)
            r = {"id": a.id, "action": a.action, "expression": a.expression}
            if a.outfit and a.outfit in cast[a.id].get("outfits", {}):
                r["outfit"] = a.outfit
            if a.position or n > 5:
                r["pos"] = [x, z]
            if a.facing == "partner":
                r["facing"] = 40 if x < 0 else -40 if x > 0 else 0
            elif a.facing:
                r["facing"] = FACING_DEG[a.facing]
            if a.on:
                r["on"] = a.on
            if a.holding:
                r["holding"] = {"name": a.holding, "opts": {"screen": _screen(a.holding_screen)} if a.holding_screen else {}}
            if a.walk_to:
                tx, tz = {"left": (x - 6, z), "right": (x + 6, z), "camera": (x, z + 5), "away": (x, z - 7)}[a.walk_to]
                r["move_to"] = [tx, tz]
                if a.action not in ("walk", "run", "sneak"):
                    r["action"] = "walk"
                if "facing" not in r:
                    r["facing"] = {"left": -90, "right": 90, "camera": 0, "away": 180}[a.walk_to]
            if cast[a.id].get("scale"):
                r["scale"] = cast[a.id]["scale"]
            actors.append(r)
        # props
        props, far_toggle = [], 0
        cam_subject = s.camera.subject
        for p in s.props:
            pid = p.id or p.name
            r = {"name": p.name, "id": pid}
            opts = {}
            if p.color:
                opts["color"] = p.color
            if p.text:
                opts["text"] = p.text
            if p.screen:
                opts["screen"] = _screen(p.screen)
            if opts:
                r["opts"] = opts
            sitter = next((a for a in s.actors if a.on == pid), None)
            place = p.placement if p.placement and p.placement != "auto" else None
            if sitter:
                x, z = actor_xz[sitter.id]
                r["pos"] = [x, 0, z]
            elif place:
                x, z = PLACE[place]
                r["pos"] = [x, 0, z]
            elif p.near:
                r["near"] = p.near
                r["side"] = "right"
            elif cam_subject == pid or (s.camera.size == "INSERT" and not s.actors):
                r["pos"] = [0, 0, 0]
            elif p.name == "telescope" and any(a.action == "telescope" for a in s.actors):
                pass  # renderer auto-places the scope at the actor's eyepiece
            elif p.name in SMALL and s.actors:
                r["near"] = s.actors[0].id
                r["side"] = "right"
            elif s.actors:
                x, z = PLACE["far_right" if far_toggle % 2 == 0 else "far_left"]
                far_toggle += 1
                r["pos"] = [x, 0, z]
            else:
                r["pos"] = [0, 0, 0]
            if p.name in SEATS and pid not in seat_ids and "pos" in r and not place and r["pos"] != [0, 0, 0]:
                r["pos"] = [r["pos"][0], 0, min(r["pos"][2], -4.0)]
            props.append(r)
        # camera
        cam = {k: v for k, v in s.camera.model_dump().items() if v is not None}
        views = V["set_views"].get(s.set, [])
        if cam.get("view") and cam["view"] not in views:
            cam.pop("view")
        subj = cam.get("subject")
        valid_ids = {a.id for a in s.actors} | {p["id"] for p in props}
        if subj and subj not in valid_ids:
            subj = None
            cam.pop("subject")
        if not subj and not cam.get("view"):
            if s.camera.size == "EWS" and views:
                cam["view"] = "aerial" if "aerial" in views else views[0]
            elif s.actors:
                cam["subject"] = s.actors[0].id
            elif props:
                cam["subject"] = props[0]["id"]
            elif views:
                cam["view"] = views[0]
        if "move" not in cam:
            mm = st["camera"].get("move_mix", {})
            nwords = len(words(s.say))
            if nwords <= mm.get("static_max_words", 2) and cam.get("size") not in ("EWS",):
                cam["move"] = "static"
            elif cam.get("size") in ("WS", "FS", "EWS") and pull_count_since >= mm.get("pull_every", 6) - 1:
                cam["move"] = "pull_out"
            else:
                cam["move"] = "push_in"
        pull_count_since = 0 if cam["move"] == "pull_out" else pull_count_since + 1
        sky = s.sky_feature if s.sky_feature is not None else None
        # look_up framing only makes sense with something in the sky
        if cam.get("look_up") and (sky or sky_default) in (None, "none"):
            cam.pop("look_up")
        shot = {"set": set_key, "actors": actors, "props": props, "camera": cam,
                "say": s.say.strip(), "pause_after": s.pause_after or "beat"}
        if s.lighting:
            shot["lighting"] = s.lighting
        if sky is not None:
            shot["sky_feature"] = sky
        if s.fx:
            fx = []
            for f in s.fx:
                d = {"type": f}
                if f == "sparkle":
                    tgt = next((p["id"] for p in props if p["name"] in ("watch", "coin", "trophy", "money_stack", "treasure_chest")), None)
                    if tgt:
                        d["on"] = tgt
                if f in ("zzz", "question", "exclamation", "hearts", "anger", "idea") and actors:
                    d["on"] = cam.get("subject") if cam.get("subject") in {x["id"] for x in actors} else actors[0]["id"]
                    if f == "zzz":  # the z's belong to whoever is asleep, not to whoever is framed
                        d["on"] = next((x["id"] for x in actors if x.get("action") in ("sleep", "lie_awake")), d["on"])
                fx.append(d)
            shot["fx"] = fx
        if s.callback_of is not None:
            shot["callback_of"] = s.callback_of
        if s.sfx:
            shot["sfx"] = s.sfx
        # 3. coverage variety: never cut between two near-identical framings
        if prev and prev["set"] == shot["set"] and prev["camera"].get("size") == cam.get("size") \
                and prev["camera"].get("subject") == cam.get("subject") and prev["camera"].get("view") == cam.get("view") \
                and "callback_of" not in shot:
            if cam.get("size") in SIZE_ROT and (cam.get("subject")):
                cam["size"] = SIZE_ROT[cam["size"]]
                if cam["size"] == "INSERT":
                    cam["size"] = "MCU"
            elif cam.get("view"):
                alt = [v for v in views if v != cam["view"]]
                if alt:
                    cam["view"] = alt[0]
                else:
                    cam["move"] = "pull_out" if cam.get("move") != "pull_out" else "push_in"
        out_shots.append(shot)
        prev = shot
    return {"title": sb.title, "logline": sb.logline, "music_mood": sb.music_mood,
            "world": {"sky_feature": sb.world_sky_feature}, "cast": cast, "sets": sets, "shots": out_shots}


def load(path) -> Storyboard:
    from .paths import read_json
    return Storyboard.model_validate(read_json(path))


def lint(sb: Storyboard) -> list[str]:
    """Human-readable warnings about a storyboard (does not modify it)."""
    w = []
    st = style()["pacing"]
    ids = {c.id for c in sb.cast} | {"hero"}
    if not sb.shots:
        return ["storyboard has no shots"]
    total = sum(len(words(s.say)) for s in sb.shots)
    est = total / (st.get("target_overall_wpm", 180) / 60)
    if est < 25:
        w.append(f"narration is short ({total} words ~ {est:.0f}s); the format works best at 45-130s")
    if est > 150:
        w.append(f"narration is long ({total} words ~ {est:.0f}s)")
    for i, s in enumerate(sb.shots):
        n = len(words(s.say))
        if n == 0:
            w.append(f"shot {i}: empty 'say'")
        for a in s.actors:
            if a.id not in ids:
                w.append(f"shot {i}: actor '{a.id}' not in cast (a default look will be generated)")
            if a.on and a.on not in {p.id or p.name for p in s.props}:
                w.append(f"shot {i}: actor '{a.id}' is on '{a.on}' but no such prop in the shot")
        if s.camera.size == "INSERT" and not s.props:
            w.append(f"shot {i}: INSERT shot without a prop")
        if s.callback_of is not None and not (0 <= s.callback_of < i):
            w.append(f"shot {i}: callback_of {s.callback_of} must point to an earlier shot")
    return w


# ----------------------------------------------------------------------------- strict LLM schema
# Structured outputs allow at most 24 optional and 16 union-typed parameters per request, so the schema the
# model fills has NO optional fields and NO unions: every field is required, and "not set" is an explicit
# enum value ("default"/"none"/"auto"), an empty string, or -1. `to_storyboard` maps it onto the flexible
# Storyboard above (which hand-written storyboards can use directly).
def _lit_plus(values, *extra):
    return Literal[tuple(list(extra) + [v for v in values if v not in extra])]  # type: ignore[valid-type]


class LLMLook(BaseModel):
    skin: str = Field(description="hex skin tone")
    hair_style: HairStyle
    hair_color: str
    top_style: TopStyle
    top_color: str
    top_accent: str = Field(description="hex accent colour or empty string")
    bottom_style: BottomStyle
    bottom_color: str
    shoes: str
    accessories: List[Accessory]


class LLMCast(BaseModel):
    id: str = Field(description="short id used in shots; 'hero' is the narrator")
    preset: _lit_plus([k for k in characters() if not k.startswith("_")], "custom") = Field(
        description="cast-bible preset, or 'custom' to use custom_look")
    custom_look: LLMLook = Field(description="only read when preset is 'custom'; otherwise fill with any valid values")


ScreenKindOrNone = _lit_plus(V["screen_kinds"], "none")


class LLMActor(BaseModel):
    id: str
    action: Action
    expression: Expression
    outfit: str = Field(description="named outfit from the cast bible, or empty string")
    holding: _lit_plus(list(Holdable.__args__), "none")
    screen_kind: ScreenKindOrNone = Field(description="screen content if holding a phone, else none")
    screen_title: str = Field(description="small header text on the screen, or empty")
    screen_value: str = Field(description="big text on the screen, e.g. '$12.00', or empty")
    on: str = Field(description="id of a prop in this shot to sit/lie/drive on, or empty")
    position: Literal["auto", "center", "left", "right", "back_left", "back_right", "background"]
    facing: Literal["camera", "left", "right", "partner", "away", "profile_left", "profile_right"]
    walk_to: Literal["none", "left", "right", "camera", "away"]


class LLMProp(BaseModel):
    name: PropName
    id: str = Field(description="unique id if referenced by camera.subject or actor.on, else empty")
    placement: Literal["auto", "center", "left", "right", "front", "behind", "far_left", "far_right"]
    near: str = Field(description="actor id to place this prop next to, or empty")
    color: str = Field(description="hex colour or empty")
    text: str = Field(description="text for a 'sign' prop, or empty")
    screen_kind: ScreenKindOrNone
    screen_title: str
    screen_value: str


class LLMCamera(BaseModel):
    size: ShotSize
    subject: str = Field(description="actor id or prop id to frame, or empty for a set establishing view")
    move: _lit_plus(V["camera_moves"], "default") = Field(description="default = slow push-in; punch_in for shock lines")
    side: _lit_plus(V["camera_sides"], "default")
    angle: _lit_plus(V["camera_angles"], "default")
    look_up: bool = Field(description="low camera tilted up so the sky feature is visible")
    view: str = Field(description="named set view for subject-less establishing shots, or empty")


class LLMShot(BaseModel):
    say: str = Field(description="exact narration words spoken during this shot (3-14 words)")
    set: SetName
    lighting: _lit_plus(V["lighting"], "default")
    sky_feature: _lit_plus(V["sky_features"], "default") = Field(description="default = the episode's world_sky_feature")
    weather: Weather
    sign_text: str = Field(description="storefront sign for building_front/shop, or empty")
    actors: List[LLMActor]
    props: List[LLMProp]
    camera: LLMCamera
    fx: List[FX]
    pause_after: Literal["beat", "none", "short", "reveal"] = Field(
        description="pause after this shot's last word: beat = normal sentence gap; reveal = dramatic; none = run on")
    callback_of: int = Field(description="index of an earlier shot whose visuals this shot repeats exactly, or -1")
    sfx: Literal["none", "whoosh", "pop", "ding", "cash", "boom", "riser", "ring"]


class LLMStoryboard(BaseModel):
    title: str
    logline: str = Field(description="one-sentence premise")
    world_sky_feature: Sky
    music_mood: Mood
    cast: List[LLMCast]
    shots: List[LLMShot]


def _scr(kind, title, value):
    if kind == "none":
        return None
    return ScreenSpec(kind=kind, title=title or None, value=value or None,
                      value_color="#E2453A" if value and re.match(r"^-?\$?0*(\d{1,2})(\.\d+)?$", value.replace(",", "")) else None)


def to_storyboard(m: LLMStoryboard) -> Storyboard:
    cast = []
    for c in m.cast:
        if c.preset == "custom" and c.id != "hero":
            L = c.custom_look
            cast.append(CastSpec(id=c.id, look=LookSpec(skin=L.skin, hair_style=L.hair_style, hair_color=L.hair_color,
                                                        top_style=L.top_style, top_color=L.top_color, top_accent=L.top_accent or None,
                                                        bottom_style=L.bottom_style, bottom_color=L.bottom_color, shoes=L.shoes,
                                                        accessories=L.accessories)))
        else:
            cast.append(CastSpec(id=c.id, preset=c.preset if c.preset != "custom" else "hero"))
    shots = []
    for s in m.shots:
        actors = [ActorSpec(id=a.id, action=a.action, expression=a.expression, outfit=a.outfit or None,
                            holding=None if a.holding == "none" else a.holding,
                            holding_screen=_scr(a.screen_kind, a.screen_title, a.screen_value) if a.holding == "phone" else None,
                            on=a.on or None, position=None if a.position == "auto" else a.position,
                            facing=None if a.facing == "camera" else a.facing,
                            walk_to=None if a.walk_to == "none" else a.walk_to) for a in s.actors]
        props = [PropSpec(name=p.name, id=p.id or None, placement=None if p.placement == "auto" else p.placement,
                          near=p.near or None, color=p.color or None, text=p.text or None,
                          screen=_scr(p.screen_kind, p.screen_title, p.screen_value)) for p in s.props]
        c = s.camera
        cam = CameraSpec(size=c.size, subject=c.subject or None, move=None if c.move == "default" else c.move,
                         side=None if c.side == "default" else c.side, angle=None if c.angle == "default" else c.angle,
                         look_up=c.look_up or None, view=c.view or None)
        shots.append(ShotSpec(say=s.say, set=s.set, lighting=None if s.lighting == "default" else s.lighting,
                              sky_feature=None if s.sky_feature == "default" else s.sky_feature,
                              weather=None if s.weather == "none" else s.weather, sign_text=s.sign_text or None,
                              actors=actors, props=props, camera=cam, fx=list(s.fx),
                              pause_after=None if s.pause_after == "beat" else s.pause_after,
                              callback_of=None if s.callback_of < 0 else s.callback_of,
                              sfx=None if s.sfx == "none" else s.sfx))
    return Storyboard(title=m.title, logline=m.logline, world_sky_feature=m.world_sky_feature, music_mood=m.music_mood,
                      cast=cast, shots=shots)
