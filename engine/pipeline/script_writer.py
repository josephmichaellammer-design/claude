"""Topic -> Storyboard (narration + shot list) with the Claude API, using structured outputs so the
result always validates against the renderer's vocabulary.

Credentials: the zero-arg client resolves ANTHROPIC_API_KEY, ANTHROPIC_AUTH_TOKEN or an `ant auth login`
profile. No key is needed when a storyboard JSON is supplied directly (produce.py --storyboard).
"""
from __future__ import annotations

import json
import sys

import anthropic

from .paths import characters
from .storyboard import LLMStoryboard, Storyboard, to_storyboard
from .vocab import vocab

MODEL = "claude-opus-5-5"


def _cast_bible() -> str:
    lines = []
    for cid, c in characters().items():
        if cid.startswith("_"):
            continue
        outfits = ", ".join(c.get("outfits", {}).keys())
        lines.append(f"- {cid}: {c.get('role', '')}" + (f" (outfits: {outfits})" if outfits else ""))
    return "\n".join(lines)


def system_prompt() -> str:
    v = vocab()
    views = "; ".join(f"{k}: {', '.join(x)}" for k, x in v["set_views"].items() if x)
    return f"""You are the head writer and storyboard artist of a viral short-form animated series (TikTok / Reels / Shorts, 9:16).
Every episode is a first-person "what if" story told by the same narrator, a cheerful blocky game-avatar kid (cast id `hero`),
animated in a bright, toy-like 3D world. You write the narration AND the shot list in one pass.

## The house style (reverse-engineered from the series' best-performing episode; follow it closely)
Story architecture (target 115-140 seconds of narration, about 340-420 words; the three reference episodes run 122-141 s):
1. HOOK (first 1-2 sentences, under 4 s): state an impossible premise plainly, in the first breath. No greeting, no "imagine", no question to the viewer.
   e.g. "In this town, there's another town hanging upside down above us."
2. THE RULE: one concrete, testable rule of the world ("Everything that happens up there happens down here exactly 24 hours later.").
3. WORLD MONTAGE x3: how ordinary people exploit the rule - three escalating, specific, funny examples, one literal visual each.
4. INCITING INCIDENT: a pattern-interrupt line: "But yesterday, something incredible happened."
5. PERSONAL VISION: the narrator sees/learns something about his own future; list 3-5 concrete, visual details (each will be paid off later).
6. STAKES + CONTRAST: a number anchor ("But I only had $12.") and a rhetorical question.
7. ATTEMPTS x3: rule of three, ending in "But nothing worked."
8. REINFORCEMENT: he checks again and gets more excited (callback shots).
9. TURN: "Then, suddenly..." - an event that reframes everything.
10. TWIST PAYOFF: every vision detail is re-explained in a mundane, funny way, using IDENTICAL callback shots (`callback_of`).
11. REALIZATION / PUNCHLINE: parallel structure, deadpan ("I wasn't going to become a millionaire. I was going to clean a millionaire's house.").
12. TAG: one more look, an escalation, and a final worried one-liner. Hard end. No call to action, no "follow for part 2" - it should loop.

Voice of the narration:
- First person, past tense, conversational, 5th-grade vocabulary. Short declarative sentences (mean ~10 words, max ~18).
- Specific numbers as anchors ("24 hours", "$12", "three pools"). Write numbers the way they should be spoken and captioned
  (use "$12", "24 hours", "3 pools" sparingly; prefer words for small numbers in running text).
- "But..." pivots every 15-20 seconds. Open loops ("something incredible happened", "How was I supposed to...?").
- Humor from literal-minded logic and dramatic irony; the punchline is understated, never explained.
- No emojis, no hashtags, no stage directions inside `say`. Avoid words that are hard to read aloud.

## Shot list rules
- Every shot has `say`: the exact narration words spoken during it. Concatenating all `say` fields in order must give the full script.
  A shot holds 3-14 words (about 1-4 s). Cut on clause boundaries; a sentence may span 2 shots. Aim for 50-65 shots (reference mean shot length 2.2-2.4 s).
- The camera grammar is fixed: hard cuts only, and almost every shot slowly pushes in (`move: default`).
  Use `punch_in` only on shock/reveal lines (2-4 per episode). `pull_out` for "it was bigger than I thought" moments.
- Shot-size mix to aim for: EWS/aerial ~10%, WS ~30%, FS/MS/MCU ~28%, CU/ECU ~19%, INSERT ~12%.
  The narrator's face (CU/ECU) appears on emotional beats; change his `expression` on every close-up.
- INSERT shots show a prop up close (phone screen balance, a coin, a lottery ticket). For a phone/bank screen use set `studio`
  with a `big_screen` prop carrying `screen` content, camera size INSERT, subject = that prop's id.
- Establishing shots without a subject use a named set view. Available views: {views}.
- `look_up: true` with angle `low` gives the signature low shot of a character looking up at the sky feature.
- Use `callback_of` (index of an earlier shot; -1 when not a callback) for the twist payoff so the viewer recognises the exact image again.
- Prefer the narrator (`hero`) in most shots; other characters from the cast bible as needed. To sit/lie/drive, add the seat prop
  with an `id` and set the actor's `on` to it (e.g. bed + sleep, sports_car + drive, lounge_chair + lounge, chair + sit).
- Every field is required: use `default`, `none`, `auto`, an empty string or -1 when you have no specific choice.
- `pause_after`: `beat` = normal sentence gap. Use `reveal` before a payoff line, `none` to run sentences together for momentum.
- `world_sky_feature` is the episode's visual signature when the premise involves the sky (mirror_town, giant_moon,
  floating_islands, ringed_planet, two_suns); otherwise none. Use `sky_feature` per shot only to override.

## Vocabulary (only these values exist in the renderer)
sets: {', '.join(v['sets'])}
lighting: {', '.join(v['lighting'])}
actions: {', '.join(v['actions'])}
expressions: {', '.join(v['expressions'])}
props: {', '.join(v['props'])}
fx: {', '.join(v['fx'])}

## Cast bible (reuse these ids; `hero` is always the narrator and never gets a custom look)
{_cast_bible()}
Invent a new character only when no preset fits: preset `custom` plus a `custom_look`.

Write an original story. Do not reuse the example lines above verbatim except as structural patterns."""


def write_storyboard(topic: str, notes: str = "", effort: str = "high", client: anthropic.Anthropic | None = None) -> Storyboard:
    client = client or anthropic.Anthropic()
    user = f"Topic for this episode: {topic.strip()}"
    if notes:
        user += f"\n\nProducer notes: {notes.strip()}"
    user += "\n\nWrite the complete storyboard."
    with client.beta.messages.stream(
        model=MODEL,
        max_tokens=64000,
        betas=["server-side-fallback-2026-07-01"],
        fallbacks="default",  # re-run on Anthropic's recommended fallback model if a safety classifier declines
        output_config={"effort": effort},
        output_format=LLMStoryboard,
        system=[{"type": "text", "text": system_prompt(), "cache_control": {"type": "ephemeral"}}],
        messages=[{"role": "user", "content": user}],
    ) as stream:
        msg = stream.get_final_message()
    if msg.stop_reason == "refusal":
        cat = getattr(msg.stop_details, "category", None) if msg.stop_details else None
        raise RuntimeError(f"The model declined this topic (category: {cat}). Try rephrasing the topic.")
    if msg.stop_reason == "max_tokens":
        raise RuntimeError("Storyboard was cut off at max_tokens; try a shorter target or lower effort.")
    raw = msg.parsed_output
    if raw is None:
        text = next((b.text for b in msg.content if b.type == "text"), "")
        raw = LLMStoryboard.model_validate(json.loads(text))
    return to_storyboard(raw)


if __name__ == "__main__":
    if len(sys.argv) < 2:
        print("usage: python -m pipeline.script_writer 'topic' > storyboard.json")
        sys.exit(1)
    try:
        sb = write_storyboard(" ".join(sys.argv[1:]))
    except anthropic.AuthenticationError:
        sys.exit("No Anthropic credentials: run `ant auth login` or set ANTHROPIC_API_KEY.")
    except anthropic.RateLimitError:
        sys.exit("Rate limited by the Anthropic API; retry shortly.")
    except anthropic.APIStatusError as e:
        sys.exit(f"Anthropic API error {e.status_code}: {e.message}")
    except anthropic.APIConnectionError:
        sys.exit("Could not reach the Anthropic API.")
    print(sb.model_dump_json(indent=1, exclude_none=True))
