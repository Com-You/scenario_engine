"""候補プール統合の受け入れテスト（AC-19〜AC-26・AC-28）。

実装を読まず spec / design / 契約だけから書く独立検証。
"""

import ast
import copy
import dataclasses
import json
import re
from collections.abc import Mapping, Sequence
from pathlib import Path
from typing import Any

import pytest

from scenario_engine.pool import Candidate, CandidatePool, PendingQueue
from scenario_engine.pool.candidate import CandidateError
from scenario_engine.story import BeatPack, StoryRunner
from scenario_engine.world import WorldSimulator, part1_preset
from scenario_engine.world.actors import CharacterAgent
from scenario_engine.world.sim import WorldSettings

_GOLDEN_PATH = Path(__file__).resolve().parent / "fixtures" / "golden_pool_none.json"
_GOLDEN_SEED = 7
_POOL_SRC = Path(__file__).resolve().parents[1] / "src" / "scenario_engine" / "pool"
_REASON_VOCABULARY = {"no_candidates", "policy_none"}
_SUMMARY_ID = re.compile(r"（候補 (.+)）$")
_SENTINEL = "SENTINEL_SECRET_9f3a"
_ABSOLUTE_PATH = "C:\\Users\\secret\\candidates.json"


def _serialize_run(sim: WorldSimulator) -> dict[str, Any]:
    """比較用に tick・全 Episode フィールド・関係値・居場所を直列化する。"""
    return {
        "tick": sim.tick_count,
        "episodes": [dataclasses.asdict(episode) for episode in sim.episodes],
        "feelings": [
            {"from": from_id, "to": to_id, "axis": axis, "value": value}
            for (from_id, to_id, axis), value in sorted(sim.feelings.items())
        ],
        "locations": dict(sorted(sim.locations.items())),
    }


def _settings(seed: int = 5, character_count: int = 2, *, all_axes: bool = False) -> WorldSettings:
    """キャラ数・場所・軸を絞った検証用設定を作る。"""
    data = part1_preset(seed=seed).to_dict()
    data["characters"] = data["characters"][:character_count]
    data["places"] = ["部室"]
    if all_axes:
        for axis in data["axes"]:
            axis["enabled"] = True
    return WorldSettings.from_dict(data)


def _candidate(candidate_id: str, participants: list[str], **overrides: object) -> Candidate:
    """既定の 3 行（a / b / narrator）を持つ候補を作る。"""
    data: dict[str, object] = {
        "id": candidate_id,
        "participants": participants,
        "lines": [
            {"speaker": "a", "text": "Aの台詞"},
            {"speaker": "b", "text": "Bの台詞"},
            {"speaker": "narrator", "text": "地の文"},
        ],
    }
    data.update(overrides)
    return Candidate.from_dict(data)


class _RecordingPolicy:
    """結果を固定し、渡された候補 ID と文脈を記録するポリシー。"""

    def __init__(self, result: str | None = None) -> None:
        self.result = result
        self.calls = 0
        self.seen: list[list[str]] = []
        self.contexts: list[dict[str, Any]] = []

    def select(
        self, candidates: Sequence[Any], context: Mapping[str, Any] | None = None
    ) -> str | None:
        self.calls += 1
        self.seen.append([candidate.id for candidate in candidates])
        self.contexts.append(dict(context or {}))
        return self.result


class _Talker:
    """常に指定相手へ talk するだけの行動ダブル。"""

    def __init__(self, target: str) -> None:
        self.target = target

    def choose_action(self, ctx: dict[str, Any]) -> dict[str, Any]:
        return {"kind": "talk", "place": ctx["place"], "target": self.target}


class _RewritingWriter:
    """呼ばれたら全文を書き換える line_writer ダブル。"""

    stats = {"calls": 0, "ok": 0, "fallback": 0}

    def rewrite(self, char_id: str, pack: dict[str, Any], lines: list[Any]) -> list[str]:
        return [f"書き換え:{char_id}"] * len(lines)


def _install_talkers(sim: WorldSimulator, first: str, second: str) -> None:
    """2人を相互に talk する行動へ差し替える。"""
    sim.agents[first] = CharacterAgent(first, _Talker(second), "")  # type: ignore[arg-type]
    sim.agents[second] = CharacterAgent(second, _Talker(first), "")  # type: ignore[arg-type]


def _selected_candidate_ids(sim: WorldSimulator) -> list[str]:
    """Episode summary から候補 ID を出現順に取り出す。"""
    found: list[str] = []
    for episode in sim.episodes:
        match = _SUMMARY_ID.search(episode.summary)
        if match:
            found.append(match.group(1))
    return found


def test_pool無効時はgoldenと一致する() -> None:
    """pool 無効の 6tick と2tick延長が golden と完全一致し、pool/pending は None。"""
    golden = json.loads(_GOLDEN_PATH.read_text(encoding="utf-8"))
    sim = WorldSimulator(part1_preset(seed=_GOLDEN_SEED))
    sim.run(6)
    assert _serialize_run(sim) == golden["tick6"]
    sim.run(2)
    assert _serialize_run(sim) == golden["tick8"]
    state = sim.state_dict()
    assert state["pool"] is None
    assert state["pending"] is None


def test_pool無効時はpolicyを呼ばない() -> None:
    """pool=None なら policy を渡しても select は 0 回。"""
    policy = _RecordingPolicy("never")
    sim = WorldSimulator(part1_preset(seed=_GOLDEN_SEED), policy=policy)
    sim.run(6)
    assert policy.calls == 0


def test_ペア一致とcooldownとusedで絞り込まれる() -> None:
    """ペア一致・条件成立・cooldown外・未使用の候補だけが policy に渡る（ペア逆順も同じ）。"""
    a, b, c, d = "player", "minato", "akagi", "sena"
    pool = CandidatePool(
        [
            _candidate("valid-ab", [a, b]),
            _candidate("valid-ba", [b, a]),
            _candidate("other-cd", [c, d]),
            _candidate("cond", [a, b], conditions={"min_tick": 100}),
            _candidate("cool", [a, b], cooldown=5),
            _candidate("used", [a, b], max_uses=1),
        ]
    )
    pool.mark_used("cool", 0)
    pool.mark_used("used", 0)
    policy = _RecordingPolicy()
    sim = WorldSimulator(_settings(character_count=4), pool=pool, policy=policy)
    sim._interact(a, b, False)
    assert policy.seen[0] == ["valid-ab", "valid-ba"]
    sim._interact(b, a, False)
    assert policy.seen[1] == policy.seen[0]


def test_mark_used後は次の会話で除外される() -> None:
    """発火で mark_used された候補は max_uses=1 により次の会話で選ばれない。"""
    pool = CandidatePool([_candidate("cand-1", ["player", "minato"], max_uses=1)])
    policy = _RecordingPolicy("cand-1")
    sim = WorldSimulator(_settings(), pool=pool, policy=policy)
    episode = sim._interact("player", "minato", False)
    assert episode is not None
    assert "（候補 cand-1）" in episode.summary
    assert pool.to_state()["candidates"]["cand-1"]["used_count"] == 1
    policy.result = None
    sim._interact("player", "minato", False)
    assert policy.calls == 1
    assert policy.seen == [["cand-1"]]


def test_候補effectsはworldゲート経由でEpisodeに写像される() -> None:
    """effects は participants[0]→[1]、effects_reverse は逆、軸キー昇順、clamp は上下端。"""
    pool = CandidatePool(
        [
            _candidate(
                "cand-effects",
                ["player", "minato"],
                effects={"trust": -20, "affinity": 20},
                effects_reverse={"trust": 5, "affinity": -20},
            )
        ]
    )
    sim = WorldSimulator(
        _settings(all_axes=True), pool=pool, policy=_RecordingPolicy("cand-effects")
    )
    sim.locations["player"] = "部室"
    sim.locations["minato"] = "部室"
    sim.feelings[("player", "minato", "affinity")] = 90
    sim.feelings[("player", "minato", "trust")] = 10
    sim.feelings[("minato", "player", "affinity")] = 5
    sim.feelings[("minato", "player", "trust")] = 95
    episode = sim._interact("player", "minato", False)
    assert episode is not None
    assert [effect["axis"] for effect in episode.effects] == [
        "affinity",
        "trust",
        "affinity",
        "trust",
    ]
    assert [(effect["from"], effect["to"]) for effect in episode.effects] == [
        ("player", "minato"),
        ("player", "minato"),
        ("minato", "player"),
        ("minato", "player"),
    ]
    assert [effect["before"] for effect in episode.effects] == [90, 10, 5, 95]
    assert [effect["after"] for effect in episode.effects] == [100, 0, 0, 100]
    assert all(
        set(effect) == {"from", "to", "axis", "delta", "before", "after", "gated_romance"}
        for effect in episode.effects
    )
    assert sim.feeling("player", "minato", "affinity") == 100
    assert sim.feeling("player", "minato", "trust") == 0
    assert sim.feeling("minato", "player", "affinity") == 0
    assert sim.feeling("minato", "player", "trust") == 100


def test_候補のsets_flagsとspeakerとsummaryがEpisodeに写像される() -> None:
    """speaker は候補の並びで解決し、Episode は正準順・kind・summary・flags で記録される。"""
    pool = CandidatePool([_candidate("cand-map", ["player", "minato"], sets_flags=["pair-flag"])])
    sim = WorldSimulator(_settings(), pool=pool, policy=_RecordingPolicy("cand-map"))
    sim.locations["player"] = "部室"
    sim.locations["minato"] = "部室"
    sim.line_writer = _RewritingWriter()
    episode = sim._interact("player", "minato", False)
    assert episode is not None
    assert episode.kind == "interaction"
    assert episode.participants == ["minato", "player"]
    assert episode.witnesses == ["minato", "player"]
    assert episode.place == "部室"
    assert episode.summary == (
        f"部室で{sim.characters['minato'].name}と{sim.characters['player'].name}が話した"
        "（候補 cand-map）"
    )
    assert [line["speaker"] for line in episode.dialogue] == ["player", "minato", "narrator"]
    assert [line["text"] for line in episode.dialogue] == ["Aの台詞", "Bの台詞", "地の文"]
    assert episode.flags == ["pair-flag"]
    assert sim.flags[("minato", "player")] == {"pair-flag"}


def test_恋愛ゲートはgated_romanceを記録して値を変えない() -> None:
    """恋愛対象外のペアへの romance 効果は記録だけされ、値は動かない。"""
    pool = CandidatePool(
        [_candidate("cand-romance", ["player", "minato"], effects={"romance": 10})]
    )
    sim = WorldSimulator(
        _settings(all_axes=True), pool=pool, policy=_RecordingPolicy("cand-romance")
    )
    before = sim.feeling("player", "minato", "romance")
    episode = sim._interact("player", "minato", False)
    assert episode is not None
    assert episode.effects[0]["gated_romance"] is True
    assert episode.effects[0]["after"] == before
    assert sim.feeling("player", "minato", "romance") == before


def test_候補の未知キャラクターIDはCandidateError() -> None:
    """キャラクター集合に無い participant は発火前に CandidateError で拒否される。"""
    pool = CandidatePool([_candidate("cand-ghost", ["player", "minato"])])
    sim = WorldSimulator(_settings(), pool=pool, policy=_RecordingPolicy("cand-ghost"))
    del sim.characters["minato"]
    with pytest.raises(CandidateError):
        sim._interact("player", "minato", False)


def test_候補の未知軸はCandidateError() -> None:
    """有効軸に無い effects の軸は発火前に CandidateError で拒否される。"""
    pool = CandidatePool([_candidate("cand-axis", ["player", "minato"], effects={"luck": 5})])
    sim = WorldSimulator(_settings(), pool=pool, policy=_RecordingPolicy("cand-axis"))
    with pytest.raises(CandidateError):
        sim._interact("player", "minato", False)


@pytest.mark.parametrize(
    ("count", "expected_len", "expected_dropped", "last_is_none"),
    [(999, 999, 0, False), (1000, 1000, 0, False), (1001, 1000, 1, True)],
    ids=["N-1", "N", "N+1"],
)
def test_pendingは重複せず上限1000でdroppedされる(
    count: int, expected_len: int, expected_dropped: int, last_is_none: bool
) -> None:
    """max_items=1000 では 1000 件まで入り、1001 件目は dropped に数えて捨てる。"""
    queue = PendingQueue(max_items=1000, reason_vocabulary=_REASON_VOCABULARY)
    results = [queue.enqueue({"tick": index}, "no_candidates") for index in range(count)]
    assert len(queue.items()) == expected_len
    assert queue.dropped == expected_dropped
    assert (results[-1] is None) is last_is_none
    assert all(item is not None for item in results[:-1])


def test_pending満杯時は解決済みを退避し無ければdroppedする() -> None:
    """満杯でも最古の解決済みがいれば退避して入れ、無ければ None と dropped 加算。"""
    queue = PendingQueue(max_items=2)
    first = queue.enqueue({"tick": 0}, "no_candidates")
    second = queue.enqueue({"tick": 1}, "no_candidates")
    assert first is not None
    assert second is not None
    queue.resolve(first["id"], "approved")
    third = queue.enqueue({"tick": 2}, "no_candidates")
    assert third is not None
    assert [item["id"] for item in queue.items()] == [second["id"], third["id"]]
    assert queue.dropped == 0
    assert queue.enqueue({"tick": 3}, "no_candidates") is None
    assert queue.dropped == 1


def test_worldはpendingをpolicy_noneで重複排除する() -> None:
    """同じペア・理由は1件に畳まれ、pair は正準順で記録される。"""
    pool = CandidatePool([_candidate("cand-1", ["player", "minato"])])
    sim = WorldSimulator(_settings(), pool=pool, policy=_RecordingPolicy(None))
    sim._interact("minato", "player", False)
    sim._interact("player", "minato", False)
    items = sim.pending.items()
    assert len(items) == 1
    assert items[0]["reason"] == "policy_none"
    assert items[0]["context"]["pair"] == ["minato", "player"]


def test_worldは候補0件をno_candidatesで記録する() -> None:
    """ペア一致候補が無い会話は no_candidates で、正準ペアと tick が入る。"""
    sim = WorldSimulator(_settings(), pool=CandidatePool(), policy=_RecordingPolicy("x"))
    sim._interact("player", "minato", False)
    items = sim.pending.items()
    assert len(items) == 1
    assert items[0]["reason"] == "no_candidates"
    assert items[0]["context"]["pair"] == ["minato", "player"]
    assert items[0]["context"]["tick"] == 0


def test_worldはpendingから候補を自動生成しない() -> None:
    """pending が増えても pool に候補は追加されない（人の承認が前提）。"""
    pool = CandidatePool()
    sim = WorldSimulator(_settings(), pool=pool, policy=_RecordingPolicy("x"))
    sim._interact("player", "minato", False)
    assert sim.pending.items()
    assert pool.all() == []


def test_Beat発火tickはpoolを回さない() -> None:
    """Beat が成立した tick は policy 0回で、pool・pending・選択 RNG が不変、Episode は Beat。"""
    pool = CandidatePool([_candidate("cand-1", ["player", "minato"])])
    policy = _RecordingPolicy("cand-1")
    runner = StoryRunner(BeatPack.from_dict({"beats": [{"id": "beat-1", "kind": "fixed"}]}))
    sim = WorldSimulator(_settings(), story=runner, pool=pool, policy=policy)
    pool_before = pool.to_state()
    pending_before = sim.pending.to_state()
    rng_before = sim._pool_rng.getstate()
    episodes = sim.step()
    assert [episode.kind for episode in episodes] == ["fixed"]
    assert policy.calls == 0
    assert pool.to_state() == pool_before
    assert sim.pending.to_state() == pending_before
    assert sim._pool_rng.getstate() == rng_before


def test_例外時はpoolとpendingとRNGとペアフラグが巻き戻る(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """effects 適用後の失敗で feelings/pool/pending/RNG/フラグ/Episode/tick が発火前に戻る。"""
    first, second = "player", "minato"
    pool = CandidatePool(
        [
            _candidate(
                "cand-1",
                [first, second],
                effects={"affinity": 3},
                sets_flags=["rollback-flag"],
            )
        ]
    )
    policy = _RecordingPolicy("cand-1")
    sim = WorldSimulator(_settings(), pool=pool, policy=policy)
    _install_talkers(sim, first, second)
    original_record = sim._record

    def failing_record(*args: Any, **kwargs: Any) -> Any:
        original_record(*args, **kwargs)
        assert any("（候補 cand-1）" in episode.summary for episode in sim.episodes)
        raise RuntimeError("boom")

    monkeypatch.setattr(sim, "_record", failing_record)
    feelings_before = dict(sim.feelings)
    flags_before = {key: set(value) for key, value in sim.flags.items()}
    pool_before = pool.to_state()
    pending_before = sim.pending.to_state()
    pool_rng_before = sim._pool_rng.getstate()
    rng_before = sim.rng.getstate()
    with pytest.raises(RuntimeError):
        sim.step()
    assert policy.calls == 1
    assert sim.tick_count == 0
    assert sim.episodes == []
    assert sim.feelings == feelings_before
    assert sim.flags == flags_before
    assert pool.to_state() == pool_before
    assert sim.pending.to_state() == pending_before
    assert sim._pool_rng.getstate() == pool_rng_before
    assert sim.rng.getstate() == rng_before


def _pool_entry(**overrides: object) -> dict[str, object]:
    entry: dict[str, object] = {"used_count": 0, "last_used": None}
    entry.update(overrides)
    return entry


def _pool_state(entry: object) -> dict[str, object]:
    return {"candidates": {"c1": entry}}


_POOL_TAMPER_CASES = [
    pytest.param([], id="辞書でない"),
    pytest.param({**_pool_state(_pool_entry()), "extra": 1}, id="未知トップキー"),
    pytest.param(_pool_state(_pool_entry(extra=1)), id="未知キー"),
    pytest.param({"candidates": {"ghost": _pool_entry()}}, id="未知ID"),
    pytest.param({"candidates": {}}, id="ID欠落"),
    pytest.param(_pool_state(_pool_entry(used_count=-1)), id="used_countが負"),
    pytest.param(_pool_state(_pool_entry(used_count=True)), id="used_countがbool"),
    pytest.param(_pool_state(_pool_entry(used_count="x")), id="used_countが文字列"),
    pytest.param(_pool_state(_pool_entry(last_used=5)), id="used_count0でlast_used"),
    pytest.param(_pool_state(_pool_entry(used_count=1, last_used=True)), id="last_usedがbool"),
    pytest.param(_pool_state(_pool_entry(used_count=1, last_used=-1)), id="last_usedが負"),
]


@pytest.mark.parametrize("state", _POOL_TAMPER_CASES)
def test_pool状態の改竄は拒否される(state: object) -> None:
    """型・キー・ID集合・used_count/last_used の違反は CandidateError で状態不変。"""
    pool = CandidatePool([_candidate("c1", ["a1", "b1"])])
    before = pool.to_state()
    with pytest.raises(CandidateError):
        pool.from_state(state)
    assert pool.to_state() == before


def test_pool状態はlast_usedなしのused_countを受理する() -> None:
    """used_count>0 で last_used=None は外部 JSON 由来として正当。"""
    pool = CandidatePool([_candidate("c1", ["a1", "b1"])])
    pool.from_state({"candidates": {"c1": {"used_count": 3, "last_used": None}}})
    assert pool.to_state() == {"candidates": {"c1": {"used_count": 3, "last_used": None}}}


def _pending_item(**overrides: object) -> dict[str, object]:
    item: dict[str, object] = {
        "id": 1,
        "context": {"pair": ["a1", "b1"], "reason": "no_candidates", "tick": 0},
        "reason": "no_candidates",
        "status": "pending",
    }
    item.update(overrides)
    return item


def _pending_state(
    *items: dict[str, object], next_id: int = 2, dropped: int = 0
) -> dict[str, object]:
    return {"next_id": next_id, "items": list(items), "dropped": dropped}


def _resolved_items(count: int) -> list[dict[str, object]]:
    return [_pending_item(id=index, status="approved") for index in range(1, count + 1)]


_PENDING_TAMPER_CASES = [
    pytest.param([], id="辞書でない"),
    pytest.param({**_pending_state(), "extra": 1}, id="未知トップキー"),
    pytest.param({"next_id": 2, "items": {}}, id="itemsがリストでない"),
    pytest.param(_pending_state(*_resolved_items(1001), next_id=1002), id="items上限超過"),
    pytest.param(_pending_state(_pending_item(status="unknown")), id="status不正"),
    pytest.param(_pending_state(_pending_item(reason="other")), id="語彙外reason"),
    pytest.param(
        _pending_state(
            _pending_item(context={"pair": ["a1", "b1"], "reason": "policy_none", "tick": 0})
        ),
        id="context.reason不一致",
    ),
    pytest.param(_pending_state(_pending_item(id=0)), id="idが0"),
    pytest.param(_pending_state(_pending_item(id=True)), id="idがbool"),
    pytest.param(_pending_state(_pending_item(id=1), _pending_item(id=1)), id="id重複"),
    pytest.param(_pending_state(_pending_item(extra=1)), id="itemの未知キー"),
    pytest.param(
        _pending_state({"id": 1, "reason": "no_candidates", "status": "pending"}),
        id="itemのキー不足",
    ),
    pytest.param(_pending_state(_pending_item(context="x")), id="contextが辞書でない"),
    pytest.param(
        _pending_state(_pending_item(context={"pair": ["a1", "b1"], "reason": "no_candidates"})),
        id="contextのキー不足",
    ),
    pytest.param(
        _pending_state(
            _pending_item(
                context={"pair": ["a1", "b1"], "reason": "no_candidates", "tick": 0, "extra": 1}
            )
        ),
        id="contextの未知キー",
    ),
    pytest.param(
        _pending_state(
            _pending_item(context={"pair": ["b1", "a1"], "reason": "no_candidates", "tick": 0})
        ),
        id="pairが逆順",
    ),
    pytest.param(
        _pending_state(
            _pending_item(context={"pair": ["a1", "a1"], "reason": "no_candidates", "tick": 0})
        ),
        id="pairが同一",
    ),
    pytest.param(
        _pending_state(
            _pending_item(
                context={"pair": ["a1", "b1", "c1"], "reason": "no_candidates", "tick": 0}
            )
        ),
        id="pairが3件",
    ),
    pytest.param(
        _pending_state(
            _pending_item(context={"pair": ["a" * 201, "b1"], "reason": "no_candidates", "tick": 0})
        ),
        id="pairが201文字",
    ),
    pytest.param(
        _pending_state(
            _pending_item(context={"pair": [1, "b1"], "reason": "no_candidates", "tick": 0})
        ),
        id="pairが非文字列",
    ),
    pytest.param(
        _pending_state(
            _pending_item(context={"pair": ["a1", "b1"], "reason": "no_candidates", "tick": -1})
        ),
        id="tickが負",
    ),
    pytest.param(
        _pending_state(
            _pending_item(
                context={"pair": ["a1", "b1"], "reason": "no_candidates", "tick": 10**9 + 1}
            )
        ),
        id="tickが上限超過",
    ),
    pytest.param(
        _pending_state(
            _pending_item(context={"pair": ["a1", "b1"], "reason": "no_candidates", "tick": True})
        ),
        id="tickがbool",
    ),
    pytest.param(
        _pending_state(_pending_item(id=1), _pending_item(id=2), next_id=3),
        id="pendingのpairとreasonが重複",
    ),
    pytest.param(_pending_state(_pending_item(), next_id=1), id="next_idが最大id+1未満"),
    pytest.param(_pending_state(_pending_item(), next_id=True), id="next_idがbool"),
    pytest.param(_pending_state(_pending_item(), next_id=10**9 + 1), id="next_idが上限超過"),
    pytest.param(_pending_state(dropped=-1), id="droppedが負"),
    pytest.param(_pending_state(dropped=True), id="droppedがbool"),
    pytest.param(_pending_state(dropped=10**9 + 1), id="droppedが上限超過"),
]


@pytest.mark.parametrize("state", _PENDING_TAMPER_CASES)
def test_pending状態の改竄は拒否される(state: object) -> None:
    """型・キー・件数・ID・status・語彙・context・重複・next_id/dropped の違反は ValueError。"""
    queue = PendingQueue(max_items=1000, reason_vocabulary=_REASON_VOCABULARY)
    before = queue.to_state()
    with pytest.raises(ValueError):
        queue.from_state(state)
    assert queue.to_state() == before


def test_pending状態はpairとtickの上限ちょうどを受理する() -> None:
    """pair 各200文字・tick 10^9・next_id/dropped 10^9 は境界として受理される。"""
    queue = PendingQueue(max_items=1000, reason_vocabulary=_REASON_VOCABULARY)
    state = _pending_state(
        _pending_item(
            context={"pair": ["a" * 200, "b" * 200], "reason": "no_candidates", "tick": 10**9}
        ),
        next_id=10**9,
        dropped=10**9,
    )
    queue.from_state(state)
    assert queue.to_state() == state


def test_pending状態はitems上限ちょうど1000件を受理する() -> None:
    """max_items=1000 の queue は from_state で 1000 件を受け入れる。"""
    queue = PendingQueue(max_items=1000, reason_vocabulary=_REASON_VOCABULARY)
    queue.from_state(_pending_state(*_resolved_items(1000), next_id=1001))
    assert len(queue.items()) == 1000


def test_保存したpoolとpendingはfrom_stateで往復する(tmp_path: Path) -> None:
    """state_dict / save_run の pool・pending は同型の別インスタンスへ復元できる。"""
    pool = CandidatePool([_candidate("cand-1", ["player", "minato"], cooldown=5)])
    sim = WorldSimulator(_settings(), pool=pool, policy=_RecordingPolicy("cand-1"))
    sim._interact("player", "minato", False)
    sim._interact("minato", "player", False)
    state = sim.state_dict()
    restored_pool = CandidatePool(pool.all())
    restored_pool.from_state(state["pool"])
    assert restored_pool.to_state() == pool.to_state()
    restored_pending = PendingQueue(max_items=1000, reason_vocabulary=_REASON_VOCABULARY)
    restored_pending.from_state(state["pending"])
    assert restored_pending.to_state() == sim.pending.to_state()
    json_path, _markdown_path = sim.save_run(tmp_path)
    payload = json.loads(json_path.read_text(encoding="utf-8"))
    assert payload["state"]["pool"] == state["pool"]
    assert payload["state"]["pending"] == state["pending"]


def test_pair未知のpending復元はworldが拒否する() -> None:
    """pending の pair が characters に無い snapshot は ValueError で、部分復元も残さない。"""
    pool = CandidatePool([_candidate("cand-1", ["player", "minato"])])
    sim = WorldSimulator(_settings(), pool=pool, policy=_RecordingPolicy(None))
    sim._interact("player", "minato", False)
    snapshot = copy.deepcopy(sim._snapshot())
    pending_before = sim.pending.to_state()
    pool_before = pool.to_state()
    snapshot["pending"]["items"][0]["context"]["pair"] = [_SENTINEL, f"{_SENTINEL}_b"]
    with pytest.raises(ValueError) as info:
        sim._restore(snapshot)
    assert _SENTINEL not in str(info.value)
    assert sim.pending.to_state() == pending_before
    assert pool.to_state() == pool_before


def test_復元後もcooldownが継続する() -> None:
    """from_state で戻した used/last_used により、次の会話でも候補は除外される。"""
    pool = CandidatePool([_candidate("cand-1", ["player", "minato"], cooldown=5)])
    sim = WorldSimulator(_settings(), pool=pool, policy=_RecordingPolicy("cand-1"))
    sim._interact("player", "minato", False)
    saved = sim.state_dict()
    pool.from_state(saved["pool"])
    sim.pending.from_state(saved["pending"])
    after = _RecordingPolicy(None)
    sim.policy = after
    sim._interact("player", "minato", False)
    assert after.calls == 0
    assert sim.pending.items()[-1]["reason"] == "no_candidates"


def test_復元後もpendingの重複排除が継続する() -> None:
    """from_state で戻した pending と同じ (pair, reason) は再録されない。"""
    pool = CandidatePool([_candidate("cand-1", ["player", "minato"])])
    sim = WorldSimulator(_settings(), pool=pool, policy=_RecordingPolicy(None))
    sim._interact("player", "minato", False)
    saved = sim.state_dict()
    sim.pending.from_state(saved["pending"])
    sim._interact("minato", "player", False)
    items = sim.pending.items()
    assert len(items) == 1
    assert items[0]["context"]["pair"] == ["minato", "player"]


def _determinism_candidates() -> list[Candidate]:
    return [
        _candidate(f"cand-{index}", ["player", "minato"], weight=index) for index in range(1, 6)
    ]


def _deterministic_run(seed: int) -> tuple[tuple[str, ...], dict[str, Any]]:
    pool = CandidatePool(_determinism_candidates())
    sim = WorldSimulator(_settings(seed=seed), pool=pool)
    sim.run(20)
    state: dict[str, Any] = {
        "episodes": [dataclasses.asdict(episode) for episode in sim.episodes],
        "feelings": dict(sim.feelings),
        "locations": dict(sim.locations),
        "pool": pool.to_state(),
        "pending": sim.pending.to_state(),
        "tick": sim.tick_count,
        "pool_rng": sim._pool_rng.getstate(),
    }
    return tuple(_selected_candidate_ids(sim)), state


def test_決定性_同一seed一致と複数seedで選択列が変わる() -> None:
    """同一 seed は全状態が一致し、seed 1..3 の選択 ID 列は2種類以上になる。"""
    assert _deterministic_run(1) == _deterministic_run(1)
    sequences = [_deterministic_run(seed)[0] for seed in (1, 2, 3)]
    assert len(set(sequences)) >= 2


def test_専用RNGはsnapshotに含まれる() -> None:
    """選択専用 RNG は world RNG と別で、snapshot/restore で状態が戻る。"""
    sim = WorldSimulator(
        _settings(), pool=CandidatePool([_candidate("cand-1", ["player", "minato"])])
    )
    snapshot = sim._snapshot()
    before = sim._pool_rng.getstate()
    sim._pool_rng.random()
    assert sim._pool_rng.getstate() != before
    sim._restore(snapshot)
    assert sim._pool_rng.getstate() == before
    assert sim._pool_rng is not sim.rng


def test_poolとpolicyの組合せ決定表() -> None:
    """(None,None) は従来、(None,policy) は無視、(pool,None) は既定、(pool,policy) は指定を使う。"""
    settings = _settings()
    none_none = WorldSimulator(settings)
    none_none._interact("player", "minato", False)
    assert none_none.state_dict()["pool"] is None
    ignored = _RecordingPolicy("never")
    none_policy = WorldSimulator(settings, policy=ignored)
    none_policy._interact("player", "minato", False)
    assert ignored.calls == 0
    pool_only = WorldSimulator(
        settings, pool=CandidatePool([_candidate("cand-1", ["player", "minato"])])
    )
    pool_episode = pool_only._interact("player", "minato", False)
    assert pool_episode is not None
    assert "（候補 cand-1）" in pool_episode.summary
    fixed = _RecordingPolicy("cand-1")
    both = WorldSimulator(
        settings,
        pool=CandidatePool([_candidate("cand-1", ["player", "minato"])]),
        policy=fixed,
    )
    both_episode = both._interact("player", "minato", False)
    assert both_episode is not None
    assert "（候補 cand-1）" in both_episode.summary
    assert fixed.calls == 1


def test_policyの候補外IDはValueError() -> None:
    """policy が絞り込み結果に無い ID を返すと ValueError で、pool は変わらない。"""
    pool = CandidatePool([_candidate("cand-1", ["player", "minato"])])
    sim = WorldSimulator(_settings(), pool=pool, policy=_RecordingPolicy("ghost"))
    with pytest.raises(ValueError):
        sim._interact("player", "minato", False)
    assert pool.to_state() == {"candidates": {"cand-1": {"used_count": 0, "last_used": None}}}


def test_policyに渡す文脈は設計のキー集合() -> None:
    """選択文脈は place/time_label/tick/participants_here/flags のみで、集合は整列済み。"""
    policy = _RecordingPolicy("cand-1")
    sim = WorldSimulator(
        _settings(),
        pool=CandidatePool([_candidate("cand-1", ["player", "minato"])]),
        policy=policy,
    )
    sim._interact("minato", "player", False)
    context = policy.contexts[0]
    assert set(context) == {"place", "time_label", "tick", "participants_here", "flags"}
    assert context["participants_here"] == sorted(context["participants_here"])
    assert context["flags"] == sorted(context["flags"])


def test_エラーメッセージに入力値と絶対パスを出さない() -> None:
    """sentinel 文字列や絶対パスを含む入力でも、例外メッセージには漏らさない。"""
    pool = CandidatePool([_candidate("c1", ["a1", "b1"])])
    with pytest.raises(CandidateError) as unknown_id:
        pool.from_state({"candidates": {_SENTINEL: _pool_entry()}})
    assert _SENTINEL not in str(unknown_id.value)
    with pytest.raises(CandidateError) as bad_count:
        pool.from_state(_pool_state(_pool_entry(used_count=_SENTINEL)))
    assert _SENTINEL not in str(bad_count.value)
    queue = PendingQueue(max_items=1000, reason_vocabulary=_REASON_VOCABULARY)
    with pytest.raises(ValueError) as bad_context:
        queue.from_state(
            _pending_state(
                _pending_item(
                    context={"pair": [_ABSOLUTE_PATH, "b1"], "reason": "policy_none", "tick": 0}
                )
            )
        )
    assert _ABSOLUTE_PATH not in str(bad_context.value)


def _forbidden_source_calls(path: Path) -> list[str]:
    tree = ast.parse(path.read_text(encoding="utf-8"))
    found: list[str] = []
    for node in ast.walk(tree):
        if isinstance(node, ast.Call):
            func = node.func
            if isinstance(func, ast.Name) and func.id in {"eval", "exec"}:
                found.append(f"{path.name}:{func.id}")
            if isinstance(func, ast.Attribute) and func.attr in {"system", "popen"}:
                found.append(f"{path.name}:{func.attr}")
        if isinstance(node, ast.Import):
            found.extend(
                f"{path.name}:{alias.name}"
                for alias in node.names
                if alias.name.split(".")[0] == "subprocess"
            )
        if isinstance(node, ast.ImportFrom) and (node.module or "").split(".")[0] == "subprocess":
            found.append(f"{path.name}:{node.module}")
    return found


def test_poolソースはeval_exec_shellを使わない() -> None:
    """pool/pool.py と pool/pending.py は eval/exec/os.system/subprocess を使わない。"""
    sources = [_POOL_SRC / "pool.py", _POOL_SRC / "pending.py"]
    assert all(path.exists() for path in sources)
    violations = [item for path in sources for item in _forbidden_source_calls(path)]
    assert violations == []
