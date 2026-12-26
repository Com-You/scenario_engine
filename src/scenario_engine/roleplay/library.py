"""周の記録を発言・行動の1件ずつに分け、使える場面の札を付けて候補集にする。"""

from __future__ import annotations

import hashlib
import json
import random
from collections.abc import Iterable

from scenario_engine.roleplay.pack import STATUSES, Act, OddReply, Pack
from scenario_engine.roleplay.simulate import RoleActor, line_problem, normalize
from scenario_engine.roleplay.state import RelationState

LIBRARY_VERSION = 1
SLOT_KEYS = ("speaker", "to", "previous", "band", "status")


def _candidate(kind: str, fields: dict, text: str, source: str, model: str) -> dict:
    tags = {key: fields[key] for key in sorted(fields)}
    digest = hashlib.sha256(
        json.dumps([kind, tags, normalize(text)], ensure_ascii=False, sort_keys=True).encode()
    ).hexdigest()
    return {
        "id": f"{kind}-{digest[:12]}",
        "kind": kind,
        **fields,
        "text": text,
        "source": source,
        "model": model,
    }


def candidates_from_run(pack: Pack, record: dict) -> list[dict]:
    """1周の記録から候補を取り出す。設定や品質に反する台詞は含めない。"""
    if record["pack"] != pack.id:
        raise ValueError(f"別のパックの記録です: {record['pack']!r}")
    found = []
    for event in record["events"]:
        if event["kind"] != "line":
            continue
        if line_problem(pack, event["speaker"], event["to"], event["text"]):
            continue
        fields = {key: event[key] for key in SLOT_KEYS} | {
            "act": event["act"],
            "scene": record["scene"],
        }
        source = f"run-{record['seed']}"
        found.append(_candidate("line", fields, event["text"], source, event["model"]))
    return found


def fill_slot(pack: Pack, actor: RoleActor, slot: dict, act: Act, seed: int) -> dict | None:
    """足りない場面の候補を、その役のLLMに演じさせて1件作る。

    Args:
        pack: 設定パック。
        actor: ``slot["speaker"]`` を担当する演者。
        slot: ``SLOT_KEYS`` を持つ、足りない場面。
        act: この場面で取らせる行動。
        seed: 気分を選ぶ乱数の種。

    Returns:
        候補。使える台詞が得られなければ None。
    """
    rng = random.Random(seed)
    state = state_for_slot(pack, slot)
    if act not in state.allowed(slot["speaker"], slot["to"], slot["previous"]):
        raise ValueError(f"この場面では使えない行動です: {act.id}")
    history = []
    if slot["previous"] is not None:
        previous = pack.act(slot["previous"])
        history.append(
            {
                "kind": "line",
                "speaker": slot["to"],
                "to": slot["speaker"],
                "text": f"（{previous.label}。{previous.hint}）",
            }
        )
    moods = pack.character(slot["speaker"]).moods
    mood = rng.choice(moods) if moods else ""
    move = actor.choose([(act, slot["to"])], state, history, rng, mood)
    if move is None:
        return None
    fields = {key: slot[key] for key in SLOT_KEYS} | {"act": act.id, "scene": pack.scene_id}
    return _candidate("line", fields, move.text, "fill", actor.model.name)


def state_for_slot(pack: Pack, slot: dict) -> RelationState:
    """札どおりの関係になった状態を作る。"""
    state = RelationState(pack, random.Random(0))
    band = next(band for band in pack.bands if band.id == slot["band"])
    pair = (slot["speaker"], slot["to"])
    state.feelings[pair] = (band.min + band.max) // 2
    if slot["status"] not in STATUSES:
        raise ValueError(f"未知の交際の状態です: {slot['status']!r}")
    if slot["status"] == "lovers":
        state.lovers.add(frozenset(pair))
    elif slot["status"] == "taken":
        third = next(c.id for c in pack.cast if c.id not in pair)
        state.lovers.add(frozenset((slot["speaker"], third)))
    return state


def odd_reply(pack: Pack, actor: RoleActor, odd: OddReply, seed: int) -> dict | None:
    """変な入力への反応を、段階ごとに1件作る。"""
    rng = random.Random(seed)
    player = next(c.id for c in pack.cast if c.is_player)
    act = Act(odd.id, odd.label, odd.hint, (), (), (), 0, odd.delta, None)
    history = [
        {
            "kind": "line",
            "speaker": player,
            "to": actor.role_id,
            "text": "（場の話と関係のない、意味の分からないことを言った）",
        }
    ]
    state = RelationState(pack, rng)
    move = actor.choose([(act, player)], state, history, rng)
    if move is None:
        return None
    fields = {"speaker": actor.role_id, "to": player, "stage": odd.id, "scene": pack.scene_id}
    return _candidate("odd", fields, move.text, "odd", actor.model.name)


def build_library(pack: Pack, candidates: Iterable[dict]) -> dict:
    """重複を除き、ゲームへ渡す1ファイル分の候補集にする。"""
    unique: dict[str, dict] = {}
    for candidate in candidates:
        unique.setdefault(candidate["id"], candidate)
    return {
        "version": LIBRARY_VERSION,
        "pack": pack.raw,
        "candidates": [unique[key] for key in sorted(unique)],
    }
