"""ストーリービート層の契約テスト（AC-06〜AC-18 / 不変性）。

実装を読まず spec / design / task の契約だけから書く独立検証。
"""

import ast
import copy
import dataclasses
import json
import subprocess
import sys
from collections.abc import Callable
from pathlib import Path
from typing import Any

import pytest

from scenario_engine.pool.context import ConditionContext
from scenario_engine.story.beats import (
    Beat,
    BeatPack,
    StoryEffect,
    StoryError,
    load_beat_pack,
)
from scenario_engine.story.runner import StoryOutcome, StoryRunner, StoryState, clamp_applier
from scenario_engine.world import WorldSimulator, part1_preset

_MIB = 1024 * 1024
_Loader = Callable[[Path], None]


def _beat_data(**overrides: object) -> dict[str, object]:
    data: dict[str, object] = {"id": "b1", "kind": "fixed"}
    data.update(overrides)
    return data


def _effect(
    *,
    from_id: str = "alice",
    to_id: str = "bob",
    axis: str = "affinity",
    delta: int = 1,
) -> dict[str, object]:
    return {"from": from_id, "to": to_id, "axis": axis, "delta": delta}


def _pack_data(*beats: dict[str, object], **overrides: object) -> dict[str, object]:
    data: dict[str, object] = {"beats": list(beats)}
    data.update(overrides)
    return data


def _pack(*beats: dict[str, object], **overrides: object) -> BeatPack:
    return BeatPack.from_dict(_pack_data(*beats, **overrides))


def _runner(*beats: dict[str, object], **overrides: object) -> StoryRunner:
    return StoryRunner(_pack(*beats, **overrides))


def _take(runner: StoryRunner, ctx: ConditionContext) -> str:
    before = runner.state.to_dict()
    beat = runner.next_beat(ctx)
    assert runner.state.to_dict() == before
    assert beat is not None
    runner.fire(beat.id, ctx)
    return beat.id


def _failing_applier(from_id: str, to_id: str, axis: str, delta: int) -> dict:
    raise RuntimeError(f"{from_id}->{to_id}:{axis}{delta}")


def _fire_next(runner: StoryRunner, ctx: ConditionContext, expected_id: str) -> StoryOutcome:
    beat = runner.next_beat(ctx)
    assert beat is not None
    assert beat.id == expected_id
    return runner.fire(expected_id, ctx)


_ENDING_CASES = [
    pytest.param(
        [
            _beat_data(id="z", kind="ending", priority=0),
            _beat_data(id="a", kind="fixed", priority=999),
        ],
        "z",
        id="ending_vs_fixed",
    ),
    pytest.param(
        [
            _beat_data(id="b", kind="ending", priority=5),
            _beat_data(id="s", kind="special", priority=999),
        ],
        "b",
        id="ending_vs_special",
    ),
    pytest.param(
        [
            _beat_data(id="b", kind="ending", priority=5),
            _beat_data(id="a", kind="ending", priority=5),
        ],
        "a",
        id="multiple_ending_same_priority_id_asc",
    ),
]


@pytest.mark.parametrize(("beats", "expected_id"), _ENDING_CASES)
def test_エンディング優先_多重endingはid昇順(
    beats: list[dict[str, object]], expected_id: str
) -> None:
    """ending は fixed/special より優先し、同 priority の ending は id 昇順で1件だけ発火する。"""
    runner = StoryRunner(BeatPack.from_dict(_pack_data(*beats)))
    ctx = ConditionContext()
    beat = runner.next_beat(ctx)
    assert beat is not None
    assert beat.id == expected_id
    outcome = runner.fire(beat.id, ctx)
    assert outcome.beat_id == expected_id
    assert outcome.kind == "ending"
    assert outcome.finished is True
    assert runner.state.finished is True
    assert runner.state.used == frozenset({expected_id})
    assert runner.next_beat(ctx) is None


def test_specialはfixedより優先_同種はpriority降順id昇順() -> None:
    """special は fixed より優先し、同種は priority 降順→id 昇順で発火する。"""
    priority_runner = _runner(
        _beat_data(id="f", kind="fixed", priority=999),
        _beat_data(id="s", kind="special", priority=0),
    )
    ctx = ConditionContext()
    priority_beat = priority_runner.next_beat(ctx)
    assert priority_beat is not None
    assert priority_beat.id == "s"
    same_kind = _runner(
        _beat_data(id="c", kind="special", priority=5),
        _beat_data(id="z", kind="special", priority=10),
        _beat_data(id="b", kind="special", priority=5),
    )
    first = _take(same_kind, ctx)
    second = _take(same_kind, ctx)
    third = _take(same_kind, ctx)
    assert [first, second, third] == ["z", "b", "c"]
    assert same_kind.next_beat(ctx) is None


_UNSATISFIED_CASES = [
    pytest.param(
        {
            "id": "relationship_missing",
            "kind": "fixed",
            "participants": ["alice", "bob"],
            "when": {"relationship": {"from": "a", "to": "b", "axis": "affinity", "min": 0}},
        },
        ConditionContext(),
        id="relationshipキー欠測",
    ),
    pytest.param(
        {"id": "min_tick_short", "kind": "fixed", "when": {"min_tick": 100}},
        ConditionContext(tick=99),
        id="min_tick未達",
    ),
    pytest.param(
        {"id": "place_mismatch", "kind": "fixed", "when": {"place_any_of": ["部室"]}},
        ConditionContext(place="屋上"),
        id="場所不一致",
    ),
]


@pytest.mark.parametrize(("beat", "ctx"), _UNSATISFIED_CASES)
def test_条件不成立は無変化(beat: dict[str, object], ctx: ConditionContext) -> None:
    """条件不成立の next_beat は None を返し、状態も ctx も変更せず例外を出さない。"""
    runner = _runner(beat)
    state_before = runner.state.to_dict()
    ctx_before = copy.deepcopy(ctx)
    assert runner.next_beat(ctx) is None
    assert runner.state.to_dict() == state_before
    assert ctx == ctx_before


def test_効果はclampされLLM層をimportしない() -> None:
    """effects はプログラムが 0〜100 に clamp し、bool delta は読込拒否。"""
    key = ("alice", "bob", "affinity")
    upper: dict[tuple[str, str, str], int] = {key: 90}
    upper_outcome = _runner(
        _beat_data(participants=["alice", "bob"], effects=[_effect(delta=20)])
    ).fire("b1", ConditionContext(), apply_effect=clamp_applier(upper))
    assert upper_outcome.effects[0]["before"] == 90
    assert upper_outcome.effects[0]["after"] == 100
    assert upper[key] == 100
    lower: dict[tuple[str, str, str], int] = {key: 10}
    lower_outcome = _runner(
        _beat_data(participants=["alice", "bob"], effects=[_effect(delta=-20)])
    ).fire("b1", ConditionContext(), apply_effect=clamp_applier(lower))
    assert lower_outcome.effects[0]["before"] == 10
    assert lower_outcome.effects[0]["after"] == 0
    assert lower[key] == 0
    with pytest.raises(StoryError):
        _pack(_beat_data(participants=["alice", "bob"], effects=[_effect(delta=True)]))
    failing_runner = _runner(_beat_data(participants=["alice", "bob"], effects=[_effect()]))
    state_before = failing_runner.state.to_dict()
    with pytest.raises(RuntimeError):
        failing_runner.fire("b1", ConditionContext(), apply_effect=_failing_applier)
    assert failing_runner.state.to_dict() == state_before


def test_決定性_独立ランナーと入力順逆転() -> None:
    """入力順が逆でも独立ランナーの発火列は完全一致し、priority 同値は id 昇順。"""
    beats = [
        _beat_data(id="c", kind="special", priority=5),
        _beat_data(id="z", kind="special", priority=10),
        _beat_data(id="b", kind="special", priority=5),
    ]
    forward_runner = StoryRunner(BeatPack.from_dict(_pack_data(*beats)))
    reverse_runner = StoryRunner(BeatPack.from_dict(_pack_data(*reversed(beats))))
    forward_ctx = ConditionContext()
    reverse_ctx = ConditionContext()
    forward_sequence: list[str] = []
    reverse_sequence: list[str] = []
    forward_sequence.append(_take(forward_runner, forward_ctx))
    reverse_sequence.append(_take(reverse_runner, reverse_ctx))
    forward_sequence.append(_take(forward_runner, forward_ctx))
    reverse_sequence.append(_take(reverse_runner, reverse_ctx))
    forward_sequence.append(_take(forward_runner, forward_ctx))
    reverse_sequence.append(_take(reverse_runner, reverse_ctx))
    assert forward_sequence == ["z", "b", "c"]
    assert reverse_sequence == forward_sequence
    assert forward_runner.state.to_dict() == reverse_runner.state.to_dict()
    assert forward_runner.next_beat(forward_ctx) is None
    assert reverse_runner.next_beat(reverse_ctx) is None


def _load_data(data: dict[str, object]) -> _Loader:
    def load(_: Path) -> None:
        BeatPack.from_dict(data)

    return load


def _load_text(text: str) -> _Loader:
    def load(tmp_path: Path) -> None:
        path = tmp_path / "beats.json"
        path.write_text(text, encoding="utf-8")
        load_beat_pack(path)

    return load


def _load_bytes(data: bytes) -> _Loader:
    def load(tmp_path: Path) -> None:
        path = tmp_path / "beats.json"
        path.write_bytes(data)
        load_beat_pack(path)

    return load


def _minimal_beats(count: int) -> list[dict[str, object]]:
    return [{"id": f"b{i}", "kind": "fixed"} for i in range(count)]


def _flag_names(count: int) -> list[str]:
    return [f"f{i}" for i in range(count)]


def _padded_pack(extra: int) -> str:
    target = _MIB + extra
    base = '{"beats": []'
    text = base + " " * (target - len(base) - 1) + "}"
    assert len(text) == target
    return text


_BOUNDARY_CASES = [
    pytest.param(
        _load_data(_pack_data(*_minimal_beats(500))),
        _load_data(_pack_data(*_minimal_beats(501))),
        id="beat件数_上限500は可_501は拒否",
    ),
    pytest.param(
        _load_text(_padded_pack(0)),
        _load_text(_padded_pack(1)),
        id="ファイルサイズ_1MiBは可_超過は拒否",
    ),
    pytest.param(
        _load_bytes(b'{"beats": []}'),
        _load_bytes(b"\xef\xbb\xbf" + b'{"beats": []}'),
        id="BOM_なしは可_BOM付きは拒否",
    ),
    pytest.param(
        _load_text('{"beats": []}'),
        _load_text('{"beats": ' + "[" * 100_000 + "]" * 100_000 + "}"),
        id="深いネストは拒否",
    ),
    pytest.param(
        _load_data(_pack_data()),
        _load_data({**_pack_data(), "extra": 1}),
        id="未知トップレベルキー",
    ),
    pytest.param(
        _load_data(_pack_data(_beat_data())),
        _load_data(_pack_data(_beat_data(bogus=1))),
        id="beatの未知キー",
    ),
    pytest.param(
        _load_data(_pack_data(_beat_data(id="a"), _beat_data(id="b"))),
        _load_data(_pack_data(_beat_data(id="dup"), _beat_data(id="dup"))),
        id="重複ID",
    ),
    pytest.param(
        _load_data(_pack_data(_beat_data(kind="special"))),
        _load_data(_pack_data(_beat_data(kind="boss"))),
        id="kind不正",
    ),
    pytest.param(
        _load_data(_pack_data(_beat_data(id="x" * 100))),
        _load_data(_pack_data(_beat_data(id="x" * 101))),
        id="id_100文字は可_101文字は拒否",
    ),
    pytest.param(
        _load_data(_pack_data(_beat_data(id="b1"))),
        _load_data(_pack_data(_beat_data(id=""))),
        id="id_空は拒否",
    ),
    pytest.param(
        _load_data(_pack_data(_beat_data(participants=[f"p{i}" for i in range(8)]))),
        _load_data(_pack_data(_beat_data(participants=[f"p{i}" for i in range(9)]))),
        id="participants_8は可_9は拒否",
    ),
    pytest.param(
        _load_data(_pack_data(_beat_data(lines=[{"speaker": "narrator", "text": "x"}] * 50))),
        _load_data(_pack_data(_beat_data(lines=[{"speaker": "narrator", "text": "x"}] * 51))),
        id="lines_50は可_51は拒否",
    ),
    pytest.param(
        _load_data(_pack_data(_beat_data(lines=[{"speaker": "narrator", "text": "x" * 2000}]))),
        _load_data(_pack_data(_beat_data(lines=[{"speaker": "narrator", "text": "x" * 2001}]))),
        id="lineのtext_2000は可_2001は拒否",
    ),
    pytest.param(
        _load_data(
            _pack_data(_beat_data(lines=[{"speaker": "narrator", "text": "x", "inner": True}]))
        ),
        _load_data(
            _pack_data(_beat_data(lines=[{"speaker": "narrator", "text": "x", "inner": 1}]))
        ),
        id="lineのinner_trueは可_1は拒否",
    ),
    pytest.param(
        _load_data(_pack_data(_beat_data(participants=["alice", "bob"], effects=[_effect()] * 50))),
        _load_data(_pack_data(_beat_data(participants=["alice", "bob"], effects=[_effect()] * 51))),
        id="effects_50は可_51は拒否",
    ),
    pytest.param(
        _load_data(_pack_data(_beat_data(sets_flags=[f"f{i}" for i in range(50)]))),
        _load_data(_pack_data(_beat_data(sets_flags=[f"f{i}" for i in range(51)]))),
        id="sets_flags_50は可_51は拒否",
    ),
    pytest.param(
        _load_data(_pack_data(_beat_data(priority=10000))),
        _load_data(_pack_data(_beat_data(priority=10001))),
        id="priority_10000は可_10001は拒否",
    ),
    pytest.param(
        _load_data(_pack_data(_beat_data(priority=-10000))),
        _load_data(_pack_data(_beat_data(priority=-10001))),
        id="priority_-10000は可_-10001は拒否",
    ),
    pytest.param(
        _load_data(_pack_data(_beat_data(cooldown=0))),
        _load_data(_pack_data(_beat_data(cooldown=10001))),
        id="cooldown_0は可_10001は拒否",
    ),
    pytest.param(
        _load_data(_pack_data(_beat_data(cooldown=10000))),
        _load_data(_pack_data(_beat_data(cooldown=10001))),
        id="cooldown_10000は可_10001は拒否",
    ),
    pytest.param(
        _load_data(_pack_data(_beat_data(once=True))),
        _load_data(_pack_data(_beat_data(once=0))),
        id="once_0は拒否",
    ),
    pytest.param(
        _load_data(_pack_data(_beat_data(once=False))),
        _load_data(_pack_data(_beat_data(once=1))),
        id="once_1は拒否",
    ),
    pytest.param(
        _load_data(
            _pack_data(_beat_data(participants=["alice", "bob"], effects=[_effect(delta=1000)]))
        ),
        _load_data(
            _pack_data(_beat_data(participants=["alice", "bob"], effects=[_effect(delta=1001)]))
        ),
        id="delta_1000は可_1001は拒否",
    ),
    pytest.param(
        _load_data(
            _pack_data(_beat_data(participants=["alice", "bob"], effects=[_effect(delta=-1000)]))
        ),
        _load_data(
            _pack_data(_beat_data(participants=["alice", "bob"], effects=[_effect(delta=-1001)]))
        ),
        id="delta_-1000は可_-1001は拒否",
    ),
    pytest.param(
        _load_data(_pack_data(_beat_data(priority=1))),
        _load_text('{"beats": [{"id": "b1", "kind": "fixed", "priority": NaN}]}'),
        id="NaNは拒否",
    ),
    pytest.param(
        _load_data(_pack_data(_beat_data(priority=1))),
        _load_text('{"beats": [{"id": "b1", "kind": "fixed", "priority": Infinity}]}'),
        id="Infinityは拒否",
    ),
    pytest.param(
        _load_data(
            _pack_data(
                _beat_data(participants=["alice", "bob"], effects=[_effect(from_id="alice")])
            )
        ),
        _load_data(
            _pack_data(
                _beat_data(participants=["alice", "bob"], effects=[_effect(from_id="carol")])
            )
        ),
        id="participants外のfromは拒否",
    ),
    pytest.param(
        _load_data(
            _pack_data(
                _beat_data(
                    participants=["alice", "bob"],
                    when={"relationship": {"from": "a", "to": "b", "axis": "affinity", "min": 0}},
                )
            )
        ),
        _load_data(
            _pack_data(
                _beat_data(
                    participants=["alice"],
                    when={"relationship": {"from": "a", "to": "b", "axis": "affinity", "min": 0}},
                )
            )
        ),
        id="b参照は2人未満で拒否",
    ),
    pytest.param(
        _load_data(
            _pack_data(
                _beat_data(
                    participants=["alice"],
                    when={"relationship": {"from": "a", "to": "a", "axis": "affinity", "min": 0}},
                )
            )
        ),
        _load_data(
            _pack_data(
                _beat_data(
                    participants=[],
                    when={"relationship": {"from": "a", "to": "a", "axis": "affinity", "min": 0}},
                )
            )
        ),
        id="a参照は0人で拒否",
    ),
    pytest.param(
        _load_data(_pack_data(_beat_data(when={"flags_all": ["met"]}), initial_flags=["met"])),
        _load_data(_pack_data(_beat_data(when={"flags_all": ["ghost"]}))),
        id="未宣言フラグ参照は拒否",
    ),
    pytest.param(
        _load_data(_pack_data(_beat_data(when={"min_tick": 1}))),
        _load_data(_pack_data(_beat_data(when={"unknown_condition": 1}))),
        id="whenの未知キー",
    ),
    pytest.param(
        _load_data(_pack_data(initial_flags=_flag_names(100))),
        _load_data(_pack_data(initial_flags=_flag_names(101))),
        id="initial_flags_100件は可_101件は拒否",
    ),
    pytest.param(
        _load_data(_pack_data(external_flags=_flag_names(100))),
        _load_data(_pack_data(external_flags=_flag_names(101))),
        id="external_flags_100件は可_101件は拒否",
    ),
]


@pytest.mark.parametrize(("valid", "invalid"), _BOUNDARY_CASES)
def test_外部入力の境界と異常(tmp_path: Path, valid: _Loader, invalid: _Loader) -> None:
    """上限ちょうど・正しい入力は読み込め、超過・型不正・参照不整合は StoryError。"""
    valid(tmp_path)
    with pytest.raises(StoryError):
        invalid(tmp_path)


def test_oncefalseのcooldown() -> None:
    """once=false は cooldown 経過後のみ再発火し、last_fired が記録され、ending は1回で終わる。"""
    runner = _runner(_beat_data(id="loop", once=False, cooldown=2))
    ctx = ConditionContext()
    _fire_next(runner, ctx, "loop")
    ctx.tick = 1
    assert runner.next_beat(ctx) is None
    ctx.tick = 2
    _fire_next(runner, ctx, "loop")
    ctx.tick = 3
    assert runner.next_beat(ctx) is None
    ctx.tick = 4
    _fire_next(runner, ctx, "loop")
    assert dict(runner.state.last_fired) == {"loop": 4}
    fast = _runner(_beat_data(id="fast", once=False, cooldown=1))
    fast_ctx = ConditionContext()
    _fire_next(fast, fast_ctx, "fast")
    fast_ctx.tick = 1
    _fire_next(fast, fast_ctx, "fast")
    ending = _runner(_beat_data(id="end", kind="ending", once=False, cooldown=0))
    ending_ctx = ConditionContext()
    ending_outcome = _fire_next(ending, ending_ctx, "end")
    assert ending_outcome.finished is True
    assert ending.state.finished is True
    ending_ctx.tick = 100
    assert ending.next_beat(ending_ctx) is None
    with pytest.raises(StoryError):
        ending.fire("end", ending_ctx)


def test_fire契約() -> None:
    """fire は未知IDを KeyError、終了後・once済み・cooldown・条件不成立を StoryError にする。"""
    runner = _runner(
        _beat_data(id="b1"),
        _beat_data(id="cool", once=False, cooldown=10),
        _beat_data(id="gated", when={"min_tick": 100}),
        _beat_data(id="end", kind="ending"),
        _beat_data(id="late"),
    )
    ctx = ConditionContext()
    with pytest.raises(KeyError):
        runner.fire("missing", ctx)
    outcome = runner.fire("b1", ctx)
    assert isinstance(outcome, StoryOutcome)
    assert outcome.beat_id == "b1"
    assert outcome.kind == "fixed"
    assert outcome.finished is False
    with pytest.raises(StoryError):
        runner.fire("b1", ctx)
    runner.fire("cool", ctx)
    ctx.tick = 5
    with pytest.raises(StoryError):
        runner.fire("cool", ctx)
    with pytest.raises(StoryError):
        runner.fire("gated", ConditionContext())
    runner.fire("end", ctx)
    assert runner.state.finished is True
    with pytest.raises(StoryError):
        runner.fire("late", ctx)


def test_fireのtickは負と上限超を拒否する() -> None:
    """fire の ctx.tick は 0 以上 10^9 以下に限られ、範囲外は状態を変えず StoryError。"""
    runner = _runner(_beat_data(id="t"))
    with pytest.raises(StoryError):
        runner.fire("t", ConditionContext(tick=-1))
    with pytest.raises(StoryError):
        runner.fire("t", ConditionContext(tick=10**9 + 1))
    assert runner.state.used == frozenset()
    assert dict(runner.state.last_fired) == {}


def test_fireのtick上限ちょうどは可() -> None:
    """上限 10^9 は受理され last_fired に記録される（境界連動）。"""
    runner = _runner(_beat_data(id="t"))
    runner.fire("t", ConditionContext(tick=10**9))
    assert dict(runner.state.last_fired) == {"t": 10**9}


def test_状態とBeatは外部から不変() -> None:
    """Beat は frozen で、to_dict は深いコピーを返し、state の last_fired は内部と共有されない。"""
    pack = _pack(
        _beat_data(lines=[{"speaker": "narrator", "text": "元の文面"}], when={"min_tick": 3})
    )
    beat = pack.beats[0]
    with pytest.raises(dataclasses.FrozenInstanceError):
        beat.id = "changed"  # type: ignore[misc]
    dumped: Any = pack.to_dict()
    dumped["beats"][0]["lines"][0]["text"] = "書き換え"
    dumped["beats"][0]["when"]["min_tick"] = 99
    redumped: Any = pack.to_dict()
    assert redumped["beats"][0]["lines"][0]["text"] == "元の文面"
    assert redumped["beats"][0]["when"] == {"min_tick": 3}
    assert beat.lines[0].text == "元の文面"
    runner = _runner(_beat_data(id="b1"))
    runner.fire("b1", ConditionContext())
    view = runner.state
    assert dict(view.last_fired) == {"b1": 0}
    assert view.last_fired is not runner.state.last_fired
    external = {"b1": 0}
    handmade = StoryState(
        flags=frozenset(), used=frozenset({"b1"}), last_fired=external, finished=False
    )
    runner.restore(handmade)
    external["b1"] = 999
    assert runner.state.last_fired["b1"] == 0


def test_innerは省略時に後方互換でtrueのみ保持される() -> None:
    """inner 省略時は to_dict のキーが増えず、true のときだけ保持される。"""
    plain: Any = _pack(_beat_data(lines=[{"speaker": "narrator", "text": "x"}])).to_dict()
    assert plain["beats"][0]["lines"] == [{"speaker": "narrator", "text": "x"}]
    marked = _pack(_beat_data(lines=[{"speaker": "player", "text": "（……」", "inner": True}]))
    assert marked.beats[0].lines[0].inner is True
    assert marked.to_dict()["beats"][0]["lines"] == [
        {"speaker": "player", "text": "（……」", "inner": True}
    ]


# --- world 統合 -------------------------------------------------------------

_STORY_SRC = Path(__file__).resolve().parents[1] / "src" / "scenario_engine" / "story"


def _manual_runner(beat: Beat) -> StoryRunner:
    return StoryRunner(
        BeatPack(beats=(beat,), initial_flags=frozenset(), external_flags=frozenset())
    )


def _unknown_effect_runner() -> StoryRunner:
    return _manual_runner(
        Beat(
            id="b1",
            kind="fixed",
            conditions={},
            participants=("player",),
            once=True,
            cooldown=0,
            priority=0,
            lines=(),
            effects=(StoryEffect(from_id="ghost", to_id="player", axis="affinity", delta=1),),
            sets_flags=frozenset(),
            clears_flags=frozenset(),
        )
    )


def test_world統合_中断とEpisode() -> None:
    """Beat 発火 tick は日常行動を中断し、Episode 1件・tick +1・エージェント呼出なし。"""
    runner = _runner(
        _beat_data(
            id="b1",
            kind="special",
            participants=["player", "sena"],
            lines=[
                {"speaker": "narrator", "text": "部室の空気が静まる。"},
                {"speaker": "player", "text": "決めた。"},
                {"speaker": "sena", "text": "うん、見てる。"},
            ],
            effects=[_effect(from_id="player", to_id="sena", axis="affinity", delta=5)],
            sets_flags=["met"],
        )
    )
    sim = WorldSimulator(part1_preset(seed=5), story=runner)
    calls_before = {cid: agent.calls for cid, agent in sim.agents.items()}
    feeling_before = sim.feeling("player", "sena", "affinity")
    events = sim.step()
    assert len(events) == 1
    assert sim.episodes == events
    episode = events[0]
    assert episode.kind == "special"
    assert episode.participants == ["player", "sena"]
    assert episode.witnesses == ["player", "sena"]
    assert episode.place == "部室"
    assert episode.summary == "special: b1"
    assert episode.dialogue == [
        {"speaker": "narrator", "text": "部室の空気が静まる。"},
        {"speaker": "player", "text": "決めた。"},
        {"speaker": "sena", "text": "うん、見てる。"},
    ]
    record = episode.effects[0]
    assert {key: record[key] for key in ("from", "to", "axis", "delta", "before", "after")} == {
        "from": "player",
        "to": "sena",
        "axis": "affinity",
        "delta": 5,
        "before": feeling_before,
        "after": feeling_before + 5,
    }
    assert episode.flags == ["met"]
    assert sim.feeling("player", "sena", "affinity") == feeling_before + 5
    assert sim.tick_count == 1
    assert {cid: agent.calls for cid, agent in sim.agents.items()} == calls_before
    assert runner.state.flags == frozenset({"met"})


def test_participants空のBeatは誰の記憶にも入らない() -> None:
    """空 participants の Beat は全員の記憶に入らず、本文・state_dict には残る（U-018=A）。"""
    runner = _runner(
        _beat_data(
            id="ambient",
            participants=[],
            lines=[{"speaker": "narrator", "text": "街の喧騒が遠くなる。"}],
        ),
        _beat_data(
            id="normal",
            participants=["player", "sena"],
            when={"min_tick": 1},
            lines=[{"speaker": "player", "text": "行こう。"}],
        ),
    )
    sim = WorldSimulator(part1_preset(seed=5), story=runner)
    events = sim.run(2)
    ambient, normal = events
    assert ambient.participants == []
    assert ambient.witnesses == []
    assert normal.participants == ["player", "sena"]
    for cid in sim.characters:
        memory = sim.memories[cid]
        assert ambient.id not in memory.witnessed_set
        assert ambient.id not in memory.heard_set
    assert normal.id in sim.memories["player"].witnessed_set
    assert normal.id in sim.memories["sena"].witnessed_set
    pov = sim.pov_dict("player")
    assert all(row["id"] != ambient.id for row in pov["witnessed"] + pov["heard"])
    assert any(ep["id"] == ambient.id for ep in sim.state_dict()["episodes"])
    assert "fixed: ambient" in sim.export_markdown()


def test_inner行はEpisodeとMarkdownへ心の声として伝わる() -> None:
    """inner 行は Episode.dialogue にだけ inner キーを足し、Markdown で（心の声）表記になる。"""
    runner = _runner(
        _beat_data(
            id="monologue",
            participants=["player"],
            lines=[{"speaker": "player", "text": "（次は勝つ。）", "inner": True}],
        )
    )
    sim = WorldSimulator(part1_preset(seed=6), story=runner)
    episode = sim.step()[0]
    assert episode.dialogue == [{"speaker": "player", "text": "（次は勝つ。）", "inner": True}]
    assert "（心の声）" in sim.export_markdown()


def test_終端後はno_opとrun早期終了() -> None:
    """ending 発火後の step は空で tick 不変、run は残り tick を進めずに終わる。"""
    runner = _runner(_beat_data(id="end", kind="ending"))
    sim = WorldSimulator(part1_preset(seed=2), story=runner)
    first = sim.step()
    assert [e.kind for e in first] == ["ending"]
    assert sim.tick_count == 1
    assert sim.step() == []
    assert sim.tick_count == 1
    assert sim.run(5) == []
    assert sim.tick_count == 1
    late = _runner(_beat_data(id="late_end", kind="ending", when={"min_tick": 2}))
    delayed = WorldSimulator(part1_preset(seed=2), story=late)
    events = delayed.run(10)
    assert delayed.tick_count == 3
    assert [e.kind for e in events].count("ending") == 1
    assert events[-1].kind == "ending"


def test_snapshotはStoryStateも巻き戻す() -> None:
    """Beat 発火 tick の適用関数が例外を投げると、StoryState も発火前に戻り例外が伝播する。"""
    runner = _runner(
        _beat_data(id="a_first", sets_flags=["first"]),
        _beat_data(
            id="b_boom",
            participants=["player", "sena"],
            effects=[_effect(from_id="player", to_id="sena")],
        ),
    )
    sim = WorldSimulator(part1_preset(seed=7), story=runner)
    assert len(sim.step()) == 1
    state_before = runner.state.to_dict()
    tick_before = sim.tick_count
    episodes_before = len(sim.episodes)
    feelings_before = dict(sim.feelings)

    def explode(from_id: str, to_id: str, axis: str, delta: int) -> dict:
        raise RuntimeError(f"{from_id}->{to_id}:{axis}:{delta}")

    sim._story_apply_effect = explode  # type: ignore[method-assign]
    with pytest.raises(RuntimeError):
        sim.step()
    assert runner.state.to_dict() == state_before
    assert sim.tick_count == tick_before
    assert len(sim.episodes) == episodes_before
    assert sim.feelings == feelings_before


def test_保存復元とフラグ競合() -> None:
    """同一フラグの set/clear は読込拒否。保存→復元後も cooldown が維持される。"""
    with pytest.raises(StoryError):
        _pack(_beat_data(id="conflict", sets_flags=["x"], clears_flags=["x"]))
    pack = _pack(
        _beat_data(
            id="loop",
            once=False,
            cooldown=2,
            sets_flags=["loop_on"],
            clears_flags=["seed"],
        ),
        initial_flags=["seed"],
    )
    runner = StoryRunner(pack)
    outcome = runner.fire("loop", ConditionContext(tick=5))
    assert outcome.flags_set == ("loop_on",)
    assert outcome.flags_cleared == ("seed",)
    assert runner.state.flags == frozenset({"loop_on"})
    saved = runner.state.to_dict()
    assert saved == {
        "flags": ["loop_on"],
        "used": ["loop"],
        "last_fired": {"loop": 5},
        "finished": False,
    }
    restored = StoryRunner(pack)
    restored.restore(StoryState.from_dict(saved, pack=pack))
    assert restored.next_beat(ConditionContext(tick=6)) is None
    assert restored.next_beat(ConditionContext(tick=7)) is not None
    assert restored.state.last_fired["loop"] == 5


def test_save_runのJSONにstory状態が含まれる(tmp_path: Path) -> None:
    """save_run の JSON は state.story に flags/used/last_fired/finished を含む。"""
    runner = StoryRunner(_pack(_beat_data(id="b1", sets_flags=["met"])))
    sim = WorldSimulator(part1_preset(seed=3), story=runner)
    sim.step()
    json_path, _markdown_path = sim.save_run(tmp_path)
    payload = json.loads(json_path.read_text(encoding="utf-8"))
    story = payload["state"]["story"]
    assert story == {
        "flags": ["met"],
        "used": ["b1"],
        "last_fired": {"b1": 0},
        "finished": False,
    }
    assert set(story) == {"flags", "used", "last_fired", "finished"}


def test_external_flagとキャッシュ無効化() -> None:
    """set_external_flag は state_dict に反映され（キャッシュ無効化）、宣言外・非文字列は拒否。"""
    runner = _runner(
        _beat_data(id="gated", when={"flags_all": ["met"]}),
        external_flags=["met"],
    )
    sim = WorldSimulator(part1_preset(seed=4), story=runner)
    assert sim.state_dict()["story"]["flags"] == []
    sim.set_external_flag("met")
    assert sim.state_dict()["story"]["flags"] == ["met"]
    with pytest.raises(StoryError):
        sim.set_external_flag("ghost")
    with pytest.raises(StoryError):
        runner.set_external_flag(123)  # type: ignore[arg-type]


_WORLD_REFERENCE_CASES = [
    pytest.param(_runner(_beat_data(id="b1", participants=["ghost"])), id="participants外"),
    pytest.param(_unknown_effect_runner(), id="effectsの未知キャラ"),
    pytest.param(
        _runner(
            _beat_data(
                id="b1",
                participants=["player", "sena"],
                effects=[_effect(from_id="player", to_id="sena", axis="luck")],
            )
        ),
        id="無効軸",
    ),
]


@pytest.mark.parametrize("runner", _WORLD_REFERENCE_CASES)
def test_world統合の参照整合違反はStoryError(runner: StoryRunner) -> None:
    """participants 外・effects の未知キャラ・無効軸は発火前に StoryError となり状態も進まない。"""
    sim = WorldSimulator(part1_preset(seed=1), story=runner)
    with pytest.raises(StoryError):
        sim.step()
    assert sim.tick_count == 0
    assert sim.episodes == []
    assert runner.state.used == frozenset()


# --- StoryState 復元の異常系 -------------------------------------------------

_RESTORE_PACK = _pack(
    _beat_data(id="b1"),
    _beat_data(id="end1", kind="ending"),
)


@dataclasses.dataclass(frozen=True)
class _StateCase:
    flags: tuple[str, ...] = ()
    used: tuple[str, ...] = ()
    last_fired: dict[str, int] = dataclasses.field(default_factory=dict)
    finished: bool = False

    def to_data(self) -> dict[str, object]:
        return {
            "flags": list(self.flags),
            "used": list(self.used),
            "last_fired": dict(self.last_fired),
            "finished": self.finished,
        }

    def to_state(self) -> StoryState:
        return StoryState(
            flags=frozenset(self.flags),
            used=frozenset(self.used),
            last_fired=dict(self.last_fired),
            finished=self.finished,
        )


_RESTORE_INVALID_CASES = [
    pytest.param(_StateCase(flags=("ghost",)), id="宣言外flags"),
    pytest.param(_StateCase(used=("b1",)), id="usedとlast_fired不一致"),
    pytest.param(_StateCase(used=("ghost",), last_fired={"ghost": 0}), id="未知Beat"),
    pytest.param(_StateCase(used=("b1",), last_fired={"b1": 10**9 + 1}), id="tick上限超過"),
    pytest.param(
        _StateCase(used=("b1",), last_fired={"b1": 0}, finished=True),
        id="finishedでending未発火",
    ),
    pytest.param(
        _StateCase(used=("end1",), last_fired={"end1": 0}), id="ending発火済みでfinished偽"
    ),
    pytest.param(_StateCase(used=("b1",), last_fired={"b1": True}), id="tickがbool"),
]


@pytest.mark.parametrize("case", _RESTORE_INVALID_CASES)
def test_StoryState_from_dictは不変条件違反を拒否する(case: _StateCase) -> None:
    """宣言外 flags・used≠last_fired・未知 Beat・tick 上限超・finished と ending の不一致は拒否。"""
    with pytest.raises(StoryError):
        StoryState.from_dict(case.to_data(), pack=_RESTORE_PACK)


@pytest.mark.parametrize("case", _RESTORE_INVALID_CASES)
def test_restoreは手組みStoryStateの不変条件違反を拒否する(case: _StateCase) -> None:
    """restore は from_dict を通らない手組み StoryState も再検証し、失敗時は状態を変えない。"""
    runner = StoryRunner(_RESTORE_PACK)
    before = runner.state.to_dict()
    with pytest.raises(StoryError):
        runner.restore(case.to_state())
    assert runner.state.to_dict() == before


def test_StoryStateのtick上限ちょうどは可() -> None:
    """last_fired の tick 10^9 は保存形式として受理され、restore でも維持される。"""
    data = _StateCase(used=("b1",), last_fired={"b1": 10**9}).to_data()
    state = StoryState.from_dict(data, pack=_RESTORE_PACK)
    runner = StoryRunner(_RESTORE_PACK)
    runner.restore(state)
    assert runner.state.last_fired["b1"] == 10**9


# --- ソース検査・エラーメッセージ ---------------------------------------------


_CONDITIONS_SRC = (
    Path(__file__).resolve().parents[1] / "src" / "scenario_engine" / "pool" / "conditions.py"
)


def _forbidden_source_calls(path: Path) -> list[str]:
    tree = ast.parse(path.read_text(encoding="utf-8"))
    found: list[str] = []
    for node in ast.walk(tree):
        if isinstance(node, ast.Call):
            func = node.func
            if isinstance(func, ast.Name) and func.id in {"eval", "exec"}:
                found.append(f"{path.name}:{func.id}")
            if isinstance(func, ast.Attribute) and func.attr == "system":
                found.append(f"{path.name}:system")
        if isinstance(node, ast.Import):
            found.extend(
                f"{path.name}:{alias.name}"
                for alias in node.names
                if alias.name.split(".")[0] == "subprocess"
            )
        if isinstance(node, ast.ImportFrom) and (node.module or "").split(".")[0] == "subprocess":
            found.append(f"{path.name}:{node.module}")
    return found


def _generation_imports(path: Path) -> list[str]:
    tree = ast.parse(path.read_text(encoding="utf-8"))
    modules = [
        alias.name
        for node in ast.walk(tree)
        if isinstance(node, ast.Import)
        for alias in node.names
    ] + [
        f"{node.module}.{alias.name}" if node.module else alias.name
        for node in ast.walk(tree)
        if isinstance(node, ast.ImportFrom)
        for alias in node.names
    ]
    prefix = "scenario_engine.generation"
    return [
        f"{path.name}:{module}"
        for module in modules
        if module == prefix or module.startswith(f"{prefix}.")
    ]


def test_storyとconditionsソースはeval_exec_shellを使わない() -> None:
    """story と pool.conditions は eval/exec/os.system を呼ばず subprocess も import しない。"""
    sources = sorted(_STORY_SRC.glob("*.py")) + [_CONDITIONS_SRC]
    assert sources
    assert _CONDITIONS_SRC.exists()
    violations = [item for path in sources for item in _forbidden_source_calls(path)]
    assert violations == []


def test_storyソースはgenerationをimportしない() -> None:
    """story の AST import 文に scenario_engine.generation が現れない（実行順に依存しない）。"""
    sources = sorted(_STORY_SRC.glob("*.py"))
    assert sources
    violations = [item for path in sources for item in _generation_imports(path)]
    assert violations == []


def test_エラーメッセージに入力値と絶対パスを出さない(tmp_path: Path) -> None:
    """sentinel 文字列や絶対パスを含む入力でも、StoryError のメッセージには漏らさない。"""
    sentinel = "SENTINEL_SECRET_9f3a"
    runner = _runner(_beat_data(id="b1"), external_flags=["declared"])
    with pytest.raises(StoryError) as flag_info:
        runner.set_external_flag(sentinel)
    assert sentinel not in str(flag_info.value)
    with pytest.raises(StoryError) as condition_info:
        _pack(_beat_data(id="b1", when={"flags_all": [sentinel]}))
    assert sentinel not in str(condition_info.value)
    pack_path = tmp_path / "sentinel.json"
    pack_path.write_text(
        json.dumps({"beats": [{"id": sentinel * 6, "kind": "fixed"}]}), encoding="utf-8"
    )
    with pytest.raises(StoryError) as beat_info:
        load_beat_pack(pack_path)
    assert sentinel not in str(beat_info.value)
    assert str(tmp_path) not in str(beat_info.value)
    broken = tmp_path / "broken.json"
    broken.write_text("{not json", encoding="utf-8")
    with pytest.raises(StoryError) as path_info:
        load_beat_pack(broken)
    assert str(broken) not in str(path_info.value)
    assert str(tmp_path) not in str(path_info.value)


# --- デモ（AC-13） -----------------------------------------------------------

_DEMO_SCRIPT = Path(__file__).resolve().parents[1] / "scripts" / "story_demo.py"


def _run_demo(*args: str) -> subprocess.CompletedProcess[str]:
    return subprocess.run(
        [sys.executable, str(_DEMO_SCRIPT), *args],
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        check=False,
    )


def test_demoは固定出力() -> None:
    """デモは成功し、最終行が design で固定した DEMO OK 行に完全一致する。"""
    result = _run_demo()
    assert result.returncode == 0, result.stderr
    assert result.stdout.splitlines()[-1] == "DEMO OK: fixed=2 special=1 ending=1 ticks=8"


def test_demoは壊れたpackで失敗する(tmp_path: Path) -> None:
    """壊れた pack（不正 JSON）を --pack で渡すと終了コード 1 になる。"""
    broken = tmp_path / "broken.json"
    broken.write_text("{not json", encoding="utf-8")
    result = _run_demo("--pack", str(broken))
    assert result.returncode == 1


def test_demoは外部packを受け付ける(tmp_path: Path) -> None:
    """--dump-pack の内蔵 pack を --pack で渡す成功経路が同じ固定出力になる。"""
    dumped = tmp_path / "pack.json"
    dump_result = _run_demo("--dump-pack", str(dumped))
    assert dump_result.returncode == 0
    assert dumped.exists()
    result = _run_demo("--pack", str(dumped))
    assert result.returncode == 0, result.stderr
    assert result.stdout.splitlines()[-1] == "DEMO OK: fixed=2 special=1 ending=1 ticks=8"


# --- 追加の契約表明 ----------------------------------------------------------


def test_effectsがありapply_effect欠落ならStoryError() -> None:
    """effects を持つ Beat を apply_effect なしで fire すると StoryError で状態不変。"""
    runner = _runner(_beat_data(participants=["alice", "bob"], effects=[_effect()]))
    before = runner.state.to_dict()
    with pytest.raises(StoryError):
        runner.fire("b1", ConditionContext())
    assert runner.state.to_dict() == before


def test_BeatPackはto_dictから往復できる() -> None:
    """to_dict は when へ戻し、from_dict(to_dict()) は元の pack と等価になる。"""
    pack = _pack(
        _beat_data(id="a0", kind="ending"),
        _beat_data(
            id="b1",
            kind="special",
            when={"flags_all": ["met"], "min_tick": 2},
            participants=["alice", "bob"],
            once=False,
            cooldown=3,
            priority=5,
            lines=[{"speaker": "narrator", "text": "台詞"}],
            effects=[_effect()],
            sets_flags=["met"],
            clears_flags=["old"],
        ),
        initial_flags=["old"],
        external_flags=["ext"],
    )
    dumped: Any = pack.to_dict()
    assert "when" in dumped["beats"][1]
    assert "conditions" not in dumped["beats"][1]
    assert BeatPack.from_dict(pack.to_dict()) == pack


# --- ゲートレビュー条件 -------------------------------------------------------


def test_Beatのconditionsはトップレベル代入を拒否する() -> None:
    """Beat.conditions は MappingProxyType で、トップレベルの項目代入は TypeError。"""
    beat = _pack(_beat_data(when={"min_tick": 1})).beats[0]
    with pytest.raises(TypeError):
        beat.conditions["min_tick"] = 2  # type: ignore[index]


def test_next_beatのBeatはネスト条件もコピー隔離する() -> None:
    """返却 Beat のネスト条件を書き換えても、次の判定結果と pack は変わらない。"""
    original: dict[str, object] = {
        "flags_all": ["met"],
        "relationship": {"from": "a", "to": "b", "axis": "affinity", "min": 1},
    }
    pack = _pack(
        _beat_data(id="b1", participants=["alice", "bob"], when=copy.deepcopy(original)),
        initial_flags=["met"],
    )
    runner = StoryRunner(pack)
    ctx = ConditionContext(
        feelings={("alice", "bob", "affinity"): 50},
        flags={"met"},
    )
    beat = runner.next_beat(ctx)
    assert beat is not None
    conditions: Any = beat.conditions
    conditions["flags_all"].append("mutated")
    conditions["relationship"]["min"] = 99
    again = runner.next_beat(ctx)
    assert again is not None
    assert again.id == "b1"
    assert again.conditions == original
    assert pack.beats[0].conditions == original
