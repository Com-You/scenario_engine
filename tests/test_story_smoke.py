"""story コア（beats / runner）と world 統合の最小スモークテスト。"""

from __future__ import annotations

import json
import tempfile
from pathlib import Path

import pytest

from scenario_engine.pool.context import ConditionContext
from scenario_engine.story import Beat, BeatPack, StoryError, StoryRunner
from scenario_engine.world import WorldSimulator, part1_preset


def _pack(*beats: dict) -> BeatPack:
    """Beat 辞書列から BeatPack を作る。"""
    return BeatPack.from_dict({"beats": list(beats)})


def test_正常系_1サイクル() -> None:
    """fixed → ending の1サイクルが発火し終了する。"""
    runner = StoryRunner(
        _pack(
            {
                "id": "intro",
                "kind": "fixed",
                "lines": [{"speaker": "narrator", "text": "始まり"}],
            },
            {"id": "finale", "kind": "ending", "when": {"min_tick": 1}},
        )
    )
    ctx = ConditionContext(tick=0)
    beat = runner.next_beat(ctx)
    assert beat is not None and beat.id == "intro"
    outcome = runner.fire("intro", ctx)
    assert outcome.beat_id == "intro" and outcome.finished is False
    ctx.tick = 1
    beat = runner.next_beat(ctx)
    assert beat is not None and beat.id == "finale"
    outcome = runner.fire("finale", ctx)
    assert outcome.finished is True
    assert runner.next_beat(ctx) is None


def test_不正なBeatはStoryErrorで未知IDはKeyError() -> None:
    """kind 不正は位置付き StoryError になり、未知IDの fire は KeyError。"""
    with pytest.raises(StoryError, match=r"beats\[0\]\.kind"):
        Beat.from_dict({"id": "x", "kind": "unknown"}, index=0)
    runner = StoryRunner(_pack({"id": "only", "kind": "fixed"}))
    with pytest.raises(KeyError):
        runner.fire("missing", ConditionContext())


def test_決定性_入力順を逆にしても同じ() -> None:
    """同じ Beat 集合なら入力順に関係なく同じ順で選ばれる。"""
    first = {"id": "a", "kind": "special", "priority": 5}
    second = {"id": "b", "kind": "special", "priority": 5}
    results: list[list[str]] = []
    for beats in ([first, second], [second, first]):
        runner = StoryRunner(_pack(*beats))
        ctx = ConditionContext()
        chosen: list[str] = []
        for _ in range(2):
            beat = runner.next_beat(ctx)
            assert beat is not None
            chosen.append(beat.id)
            runner.fire(beat.id, ctx)
            ctx.tick += 1
        results.append(chosen)
    assert results[0] == results[1] == ["a", "b"]


def _runner(*beats: dict) -> StoryRunner:
    """Beat 辞書列から StoryRunner を作る。"""
    return StoryRunner(_pack(*beats))


def test_world統合_割り込みはEpisode1件でtickが1進みエージェントを呼ばない() -> None:
    """Beat 発火 tick は日常行動を中断し、Episode 1件だけを記録する（AC-12）。"""
    runner = _runner(
        {
            "id": "opening",
            "kind": "fixed",
            "participants": ["player", "sena"],
            "lines": [{"speaker": "narrator", "text": "幕が上がる"}],
            "effects": [{"from": "player", "to": "sena", "axis": "affinity", "delta": 5}],
            "sets_flags": ["opened"],
        }
    )
    sim = WorldSimulator(part1_preset(seed=5), story=runner)
    calls = {cid: agent.calls for cid, agent in sim.agents.items()}
    before = sim.feeling("player", "sena", "affinity")
    episodes = sim.step()
    assert len(episodes) == 1
    ep = episodes[0]
    assert sim.tick_count == 1
    assert ep.tick == 0
    assert {cid: agent.calls for cid, agent in sim.agents.items()} == calls
    assert ep.kind == "fixed"
    assert ep.summary == "fixed: opening"
    assert ep.participants == ["player", "sena"]
    assert ep.witnesses == ["player", "sena"]
    assert ep.dialogue == [{"speaker": "narrator", "text": "幕が上がる"}]
    assert [e["axis"] for e in ep.effects] == ["affinity"]
    assert ep.flags == ["opened"]
    assert sim.feeling("player", "sena", "affinity") == before + 5
    assert runner.state.used == frozenset({"opening"})
    assert runner.state.flags == frozenset({"opened"})


def test_world統合_発火中の例外はStoryStateも巻き戻す(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """適用関数が例外を出した tick は story 状態・感情・tick・Episode が発火前に戻る（AC-16）。"""
    runner = _runner(
        {
            "id": "boom",
            "kind": "special",
            "participants": ["player", "sena"],
            "effects": [{"from": "player", "to": "sena", "axis": "affinity", "delta": 5}],
            "sets_flags": ["after"],
        }
    )
    sim = WorldSimulator(part1_preset(seed=5), story=runner)
    before_state = runner.state.to_dict()
    before_feelings = dict(sim.feelings)

    def boom(from_id: str, to_id: str, axis: str, delta: int) -> dict:
        applied: list[dict] = []
        sim._apply_effect(from_id, to_id, axis, delta, applied)
        raise RuntimeError("boom")

    monkeypatch.setattr(sim, "_story_apply_effect", boom)
    with pytest.raises(RuntimeError):
        sim.step()
    assert runner.state.to_dict() == before_state
    assert sim.feelings == before_feelings
    assert sim.tick_count == 0
    assert sim.episodes == []


def test_world統合_エンディング後はstepもrunも進まない() -> None:
    """ending 発火後は step が [] を返し、run は早期終了する（AC-14）。"""
    sim = WorldSimulator(part1_preset(seed=5), story=_runner({"id": "finale", "kind": "ending"}))
    episodes = sim.run(3)
    assert [e.summary for e in episodes] == ["ending: finale"]
    assert sim.tick_count == 1
    assert sim.step() == []
    assert sim.run(2) == []
    assert sim.tick_count == 1


def test_world統合_state_dictと保存にstoryが含まれる() -> None:
    """state_dict と save_run の JSON に story 状態が入り、story 無しでは None になる（AC-17）。"""
    runner = _runner({"id": "opening", "kind": "fixed", "sets_flags": ["opened"]})
    sim = WorldSimulator(part1_preset(seed=5), story=runner)
    assert sim.state_dict()["story"] == runner.state.to_dict()
    sim.step()
    expected = runner.state.to_dict()
    assert set(expected) == {"flags", "used", "last_fired", "finished"}
    assert expected["flags"] == ["opened"]
    assert expected["used"] == ["opening"]
    assert sim.state_dict()["story"] == expected
    with tempfile.TemporaryDirectory() as td:
        json_path, _md = sim.save_run(Path(td))
        payload = json.loads(json_path.read_text(encoding="utf-8"))
    assert payload["state"]["story"] == expected
    assert WorldSimulator(part1_preset(seed=5)).state_dict()["story"] is None
