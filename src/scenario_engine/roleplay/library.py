"""周の記録を発言・行動の1件ずつに分け、使える場面の札を付けて候補集にする。"""

from __future__ import annotations

import hashlib
import json
import random
from collections.abc import Iterable

from scenario_engine.roleplay.llm import ChatModel
from scenario_engine.roleplay.pack import FREE, TAKEN, Act, OddReply, Pack
from scenario_engine.roleplay.simulate import RoleActor, line_problem, normalize
from scenario_engine.roleplay.state import RelationState

LIBRARY_VERSION = 1
YES_NO = {
    "type": "object",
    "properties": {"n": {"type": "integer", "enum": [0, 1]}},
    "required": ["n"],
}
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
        seed: 乱数の種。

    Returns:
        候補。使える台詞が得られなければ None。
    """
    rng = random.Random(seed)
    state = state_for_slot(pack, slot)
    if act not in state.allowed(slot["speaker"], slot["to"], slot["previous"]):
        raise ValueError(f"この場面では使えない行動です: {act.id}")
    history = []
    if slot["previous"] is not None:
        previous = pack.cue(slot["previous"])
        history.append(
            {
                "kind": "line",
                "speaker": slot["to"],
                "to": slot["speaker"],
                "text": f"（{previous.label}。{previous.hint}。詳しい内容は分からないので、"
                "どんな内容にも通じる返事にし、具体的な話題には触れない）",
            }
        )
    # 気分は渡さない。行動が決まっているので、「けんか腰」で「謝る」のような食い違いが起きる
    move = actor.choose([(act, slot["to"])], state, history, rng)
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
    if slot["status"] not in pack.statuses:
        raise ValueError(f"未知の関係の状態です: {slot['status']!r}")
    if slot["status"] == TAKEN:
        third = next((c.id for c in pack.cast if c.id not in pair), None)
        if third is None:
            raise ValueError("役が2人だけの設定では taken は起きません")
        bond = next(bond.id for bond in pack.bonds if bond.exclusive)
        state.bonds[frozenset((slot["speaker"], third))] = bond
    elif slot["status"] != FREE:
        state.bonds[frozenset(pair)] = slot["status"]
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


def fits_act(pack: Pack, judge: ChatModel, candidate: dict) -> bool:
    """台詞が札の行動に合うかを、演じた役とは別のモデルに判定させる。

    Raises:
        ModelError: 判定するモデルの呼び出しに失敗した。
    """
    examples: tuple[str, ...] = ()
    if candidate["kind"] == "odd":
        odd = next(odd for odd in pack.odd_replies if odd.id == candidate["stage"])
        label, hint = odd.label, odd.hint
    else:
        act = pack.act(candidate["act"])
        label, hint, examples = act.label, act.hint, act.examples
    listed = "".join(f"「{text}」" for text in examples)
    answer = judge.ask(
        "台詞の検査をする。台詞が、指定された行動として自然に通じれば1、"
        "別の行動に聞こえる、または意味が通らなければ0を返す。"
        'JSONだけを返す。形式: {"n": 0か1}',
        f"行動: {label}（{hint}）\n"
        + (f"この行動の例: {listed}\n" if listed else "")
        # 台詞を最後に置く。前半が同じになり、モデルが使い回せて速い
        + f"{pack.character(candidate['to']).name}に向けた台詞: 「{candidate['text']}」",
        YES_NO,
    )
    return answer.get("n") == 1


def fits_any_topic(pack: Pack, judge: ChatModel, candidate: dict) -> bool:
    """返事が、元の周だけの話題に触れていないかを判定させる。

    候補は別の周の会話に混ざるので、相手が何を言っても通じる返事だけを残す。

    Raises:
        ModelError: 判定するモデルの呼び出しに失敗した。
    """
    previous = pack.cue(candidate["previous"])
    answer = judge.ask(
        "返事の検査をする。相手がした行動の種類だけが分かっていて、具体的に何を言ったかは分からない。"
        "返事がどんな内容に対しても通じるなら1を返す。"
        "天気・授業・食べ物・場所・持ち物・ほかの人など、相手が言ったか分からない具体的な話題に"
        '触れていれば0を返す。JSONだけを返す。形式: {"n": 0か1}',
        f"相手の行動: {previous.label}（{previous.hint}）\n返事: 「{candidate['text']}」",
        YES_NO,
    )
    return answer.get("n") == 1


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
