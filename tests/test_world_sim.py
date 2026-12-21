"""世界シミュレーションの検証テスト（軸検証・分離・決定性・保存）。"""

import contextlib
import dataclasses
import hashlib
import http.server
import json
import os
import random
import socket
import threading
import time
import warnings
from collections.abc import Callable, Iterator
from pathlib import Path
from typing import Any

import pytest

from scenario_engine.pool import Candidate, CandidatePool, PendingQueue
from scenario_engine.story import BeatPack, StoryRunner
from scenario_engine.world import SettingsError, WorldSimulator, part1_preset
from scenario_engine.world.models import CharacterDef
from scenario_engine.world.sim import WorldSettings


def test_軸が0個は拒否され4個以上は自由に追加できる() -> None:
    """パラメータ軸は1個以上有効。上限は無く自由に追加できる。"""
    settings = part1_preset(seed=1)
    data = settings.to_dict()
    data["axes"] = [{**a, "enabled": False} for a in data["axes"]]
    with pytest.raises(SettingsError):
        WorldSettings.from_dict(data)
    data["axes"] = [
        {"key": f"ax{i}", "label": f"軸{i}", "enabled": True, "initial": 50} for i in range(6)
    ]
    restored = WorldSettings.from_dict(data)
    assert len(restored.axes) == 6


def test_WorldSettingsのrulesとprimary_axisとgateの既定値は現行どおり() -> None:
    """既定の rules・primary_axis・axis gate はパラメータ化前の現行挙動を保つ。"""
    settings = part1_preset(seed=1)
    expected_rules = {
        "encounter_prob": 0.35,
        "max_events_per_character": 1,
        "pool_candidate_limit": 10,
        "template_cooldown": 4,
        "memory_recent_n": None,
    }
    assert settings.rules == expected_rules
    data = settings.to_dict()
    assert data["rules"] == expected_rules
    assert settings.primary_axis is None
    assert data["primary_axis"] is None
    axes_by_key = {axis.key: axis for axis in settings.axes}
    assert axes_by_key["romance"].gate == "mutual_interest"
    assert axes_by_key["affinity"].gate is None
    assert axes_by_key["trust"].gate is None


def test_WorldSettingsのrulesは部分指定を既定で補完し往復と検証を守る() -> None:
    """rules は省略・部分指定で既定補完され、往復し、未知キー・型不正・範囲外を拒否する。"""
    defaults = part1_preset(seed=1).rules
    without_rules = part1_preset(seed=1).to_dict()
    without_rules.pop("rules")
    assert WorldSettings.from_dict(without_rules).rules == defaults

    partial_data = part1_preset(seed=1).to_dict()
    partial_data["rules"] = {"encounter_prob": 0.5}
    partial = WorldSettings.from_dict(partial_data)
    assert partial.rules["encounter_prob"] == 0.5
    assert partial.rules["max_events_per_character"] == defaults["max_events_per_character"]
    assert partial.rules["pool_candidate_limit"] == defaults["pool_candidate_limit"]
    assert partial.rules["template_cooldown"] == defaults["template_cooldown"]
    assert partial.rules["memory_recent_n"] == defaults["memory_recent_n"]

    custom = {
        "encounter_prob": 0.8,
        "max_events_per_character": 3,
        "pool_candidate_limit": 25,
        "template_cooldown": 0,
        "memory_recent_n": 7,
    }
    custom_data = part1_preset(seed=1).to_dict()
    custom_data["rules"] = custom
    restored = WorldSettings.from_dict(custom_data)
    assert restored.rules == custom
    assert restored.to_dict()["rules"] == custom
    assert WorldSettings.from_dict(restored.to_dict()).rules == custom

    invalid_rules: list[dict[str, object]] = [
        {"unknown_rule": 1},
        {"encounter_prob": -0.01},
        {"encounter_prob": 1.01},
        {"encounter_prob": "0.5"},
        {"encounter_prob": True},
        {"max_events_per_character": 0},
        {"max_events_per_character": 101},
        {"max_events_per_character": 1.5},
        {"max_events_per_character": True},
        {"pool_candidate_limit": 0},
        {"pool_candidate_limit": 1001},
        {"pool_candidate_limit": True},
        {"template_cooldown": -1},
        {"template_cooldown": 10001},
        {"template_cooldown": 1.5},
        {"template_cooldown": True},
        {"memory_recent_n": 0},
        {"memory_recent_n": 100001},
        {"memory_recent_n": 1.5},
        {"memory_recent_n": True},
    ]
    for overrides in invalid_rules:
        data = part1_preset(seed=1).to_dict()
        data["rules"].update(overrides)
        with pytest.raises(SettingsError):
            WorldSettings.from_dict(data)


def test_WorldSettingsのprimary_axisとgateは往復し不正を拒否する() -> None:
    """primary_axis は有効軸のみ、gate は None|mutual_interest のみ受理され往復する。"""
    data = part1_preset(seed=1).to_dict()
    data["primary_axis"] = "affinity"
    data["axes"][0]["gate"] = "mutual_interest"
    data["axes"][2]["gate"] = None
    restored = WorldSettings.from_dict(data)
    assert restored.primary_axis == "affinity"
    axes_by_key = {axis.key: axis for axis in restored.axes}
    assert axes_by_key["affinity"].gate == "mutual_interest"
    assert axes_by_key["romance"].gate is None
    round_tripped = WorldSettings.from_dict(restored.to_dict())
    assert round_tripped.primary_axis == "affinity"
    assert {axis.key: axis.gate for axis in round_tripped.axes} == {
        axis.key: axis.gate for axis in restored.axes
    }

    for bad_primary in ["ghost", 1, True]:
        bad = part1_preset(seed=1).to_dict()
        bad["primary_axis"] = bad_primary
        with pytest.raises(SettingsError):
            WorldSettings.from_dict(bad)

    disabled = part1_preset(seed=1).to_dict()
    disabled["axes"].append(
        {"key": "disabled_axis", "label": "無効", "enabled": False, "initial": 50, "gate": None}
    )
    disabled["primary_axis"] = "disabled_axis"
    with pytest.raises(SettingsError):
        WorldSettings.from_dict(disabled)

    for bad_gate in ["other", True, 1]:
        bad = part1_preset(seed=1).to_dict()
        bad["axes"][0]["gate"] = bad_gate
        with pytest.raises(SettingsError):
            WorldSettings.from_dict(bad)


def test_romance軸はgate未指定でも従来互換のmutual_interestゲートを守る() -> None:
    """key が romance の軸は gate=None でも双方向の関心が無いペアの恋愛軸が動かない。"""
    data = part1_preset(seed=3).to_dict()
    data["axes"] = [a for a in data["axes"] if a["key"] in ("affinity", "romance")]
    for axis in data["axes"]:
        if axis["key"] == "romance":
            axis["enabled"] = True
            axis["gate"] = None
    settings = WorldSettings.from_dict(data)
    sim = WorldSimulator(settings)
    before = dict(sim.feelings)
    sim.run(12)
    for (frm, to, axis), value in sim.feelings.items():
        if axis == "romance" and (frm == "minato" or to == "minato"):
            assert value == before[(frm, to, axis)]


def test_tickが進み出来事が記録される() -> None:
    """tickで時間が進み、出来事と台詞が記録される。"""
    sim = WorldSimulator(part1_preset(seed=7))
    events = sim.run(4)
    assert sim.tick_count == 4
    assert events
    assert any(e.dialogue for e in sim.episodes)


def test_同じseedで同じ推移になる() -> None:
    """同seedなら要約列が一致する（再現性）。"""
    a = WorldSimulator(part1_preset(seed=99))
    b = WorldSimulator(part1_preset(seed=99))
    a.run(6)
    b.run(6)
    assert [e.summary for e in a.episodes] == [e.summary for e in b.episodes]
    assert a.feelings == b.feelings


def test_恋愛対象なしは恋愛軸が動かない() -> None:
    """双方向の関心が無いペアでは romance 軸の変化がゲートされる。"""
    settings = part1_preset(seed=3)
    data = settings.to_dict()
    for ax in data["axes"]:
        if ax["key"] == "romance":
            ax["enabled"] = True
    data["axes"] = [a for a in data["axes"] if a["key"] in ("affinity", "romance")]
    # minato は romance_interest=none
    settings2 = WorldSettings.from_dict(data)
    sim = WorldSimulator(settings2)
    before = dict(sim.feelings)
    sim.run(12)
    for (frm, to, axis), value in sim.feelings.items():
        if axis == "romance" and (frm == "minato" or to == "minato"):
            assert value == before[(frm, to, axis)]


def test_記憶分離_不在キャラは出来事を知らない() -> None:
    """その場にいなかったキャラの記憶に出来事が入らない。"""
    sim = WorldSimulator(part1_preset(seed=11))
    sim.run(8)
    for ep in sim.episodes:
        for cid in sim.characters:
            mem = sim.memories[cid]
            if cid in ep.participants:
                assert ep.id in mem.witnessed
            if cid not in ep.witnesses:
                assert ep.id not in mem.witnessed
                assert ep.id not in mem.heard


def test_コンテキストに他人の感情が漏れない() -> None:
    """actor用コンテキストには自分の感情だけが含まれる。"""
    sim = WorldSimulator(part1_preset(seed=5))
    sim.run(2)
    ctx = sim.build_context("player")
    assert set(ctx["feelings_toward"].keys()) == {"minato", "akagi", "sena", "kurogane_jr"}
    assert "feelings_toward" in ctx
    # known_events は本人が目撃・伝聞した分だけ
    known_ids = {k["id"] for k in ctx["known_events"]}
    mem = sim.memories["player"]
    assert known_ids == set(mem.witnessed) | set(mem.heard)


def test_保存でJSONとシナリオMarkdownが出来る() -> None:
    """ラン保存でJSONと読み物Markdownが生成される。"""
    sim = WorldSimulator(part1_preset(seed=21))
    sim.run(4)
    import tempfile
    from pathlib import Path

    with tempfile.TemporaryDirectory() as td:
        json_path, md_path = sim.save_run(Path(td))
        json_path2, _md2 = sim.save_run(Path(td))
        assert json_path != json_path2
        assert json_path.exists() and md_path.exists()
        payload = json.loads(json_path.read_text(encoding="utf-8"))
        assert payload["state"]["episodes"]
        text = md_path.read_text(encoding="utf-8")
        assert "POV:" in text


def test_台詞バリエーションと軸別effectsが効く() -> None:
    """lines_variants からランダムに1つ選ばれ、effects_by_axis が軸に適用される。"""
    settings = part1_preset(seed=8)
    data = settings.to_dict()
    for ax in data["axes"]:
        if ax["key"] == "romance":
            ax["enabled"] = True
    data["axes"] = [a for a in data["axes"] if a["key"] in ("affinity", "romance")]
    settings2 = WorldSettings.from_dict(data)
    templates = [
        {
            "id": "only",
            "label": "テスト",
            "min_primary": 0,
            "max_primary": 100,
            "needs_shared_event": False,
            "lines": [{"speaker": "a", "text": "A案1"}, {"speaker": "b", "text": "B案1"}],
            "lines_variants": [
                [{"speaker": "a", "text": "A案2"}, {"speaker": "b", "text": "B案2"}],
                [{"speaker": "a", "text": "A案3"}],
            ],
            "effects": {"primary": 1, "secondary": 0},
            "effects_by_axis": {"romance": 4},
        }
    ]
    sim = WorldSimulator(settings2, templates=templates)
    seen: set[str] = set()
    before = dict(sim.feelings)
    for _ in range(30):
        ep = sim._interact("player", "sena", False)
        assert ep is not None
        seen.update(d["text"] for d in ep.dialogue)
    assert len(seen) >= 2
    # sena は any / player は any なので romance ゲートを通る
    assert sim.feelings[("player", "sena", "romance")] > before[("player", "sena", "romance")]


def test_プレイヤー役は1人だけ() -> None:
    """プレイヤー役が複数指定された設定は拒否される。"""
    data = part1_preset(seed=6).to_dict()
    for c in data["characters"]:
        c["is_player"] = True
    with pytest.raises(SettingsError):
        WorldSettings.from_dict(data)


def test_キャラ設定の往復変換() -> None:
    """WorldSettings の to_dict/from_dict が往復する。"""
    settings = part1_preset(seed=123)
    restored = WorldSettings.from_dict(settings.to_dict())
    assert [c.name for c in restored.characters] == [c.name for c in settings.characters]
    assert isinstance(restored.characters[0], CharacterDef)


def test_時間帯とシナリオベースを自由に設定できる() -> None:
    """時間帯の名前・個数とベース設定（題名・世界観ルール）が往復し、進行に効く。"""
    data = part1_preset(seed=2).to_dict()
    data["slots"] = ["朝勉", "昼休み", "放課後", "帰り道", "夜更け"]
    data["title"] = "テスト部活編"
    data["theme"] = "学校の演劇部"
    data["world_rules"] = "稽古は体育館。恋愛は両思いのみ。"
    data["victory_condition"] = "文化祭で主役を務めること"
    restored = WorldSettings.from_dict(data)
    assert restored.slots == ["朝勉", "昼休み", "放課後", "帰り道", "夜更け"]
    assert restored.title == "テスト部活編"
    sim = WorldSimulator(restored)
    sim.run(5)
    assert sim.day_label == "2日目"
    assert sim.slot_label == "朝勉"
    data["slots"] = []
    with pytest.raises(SettingsError):
        WorldSettings.from_dict(data)


def test_LLM役にキャラごとのモデルが渡される(monkeypatch: pytest.MonkeyPatch) -> None:
    """キャラの model 設定が CLI の --model 引数になる。抽出も検証する。"""
    import random

    from scenario_engine.world import actors as actors_mod

    captured: dict = {}

    class FakeProc:
        returncode = 0
        pid = 424242
        stdout = (
            '{"type":"text","part":{"text":"{\\"kind\\": \\"rest\\", \\"place\\": \\"部室\\"}"}}\n'
        )

        def communicate(self, timeout=None):  # noqa: ANN001, ANN202
            return self.stdout, ""

    def fake_popen(cmd, **kwargs):  # noqa: ANN001, ANN202
        captured["cmd"] = cmd
        return FakeProc()

    monkeypatch.setattr(actors_mod.subprocess, "Popen", fake_popen)
    actor = actors_mod.OpenCodeCLIActor(actors_mod.TemplateActor(random.Random(1)))
    ctx = {"self": {"model": "prov/model-x"}, "places": ["部室"]}
    result = actor.choose_action(ctx)
    assert result == {"kind": "rest", "place": "部室", "target": None}
    assert "--model" in captured["cmd"] and "prov/model-x" in captured["cmd"]
    assert actor.stats["llm_ok"] == 1


def test_キャラごとに専用エージェントが存在し分離される() -> None:
    """各キャラに別インスタンスのエージェントがあり、他キャラ文脈での呼出は拒否される。"""
    import random

    from scenario_engine.world import WorldOrchestrator
    from scenario_engine.world.actors import CharacterAgent, TemplateActor

    sim = WorldOrchestrator(part1_preset(seed=4))
    assert isinstance(sim, WorldSimulator)
    assert sim.state_dict()["orchestrator"]["sub_agent_ids"] == list(sim.characters.keys())
    assert set(sim.agents.keys()) == set(sim.characters.keys())
    assert len({id(a) for a in sim.agents.values()}) == len(sim.agents)
    assert all(isinstance(a, CharacterAgent) for a in sim.agents.values())
    # 他キャラの文脈で呼ぶと拒否される（漏洩防止）
    agent = sim.agents["player"]
    with pytest.raises(ValueError):
        agent.choose_action(sim.build_context("minato"))
    # 自分の文脈では呼ばれて calls が増える
    before = agent.calls
    result = agent.choose_action(sim.build_context("player"))
    assert result["kind"] in ("move", "practice", "talk", "rest")
    assert agent.calls == before + 1
    # 状態にエージェント一覧が出る
    state_agents = sim.state_dict()["agents"]
    assert {a["character_id"] for a in state_agents} == set(sim.characters.keys())
    _ = TemplateActor(random.Random(0))


def test_不正な型の設定は拒否される() -> None:
    """型・範囲の不正な設定（文字列の数値・文字列places・空白key）は弾かれる。"""
    base = part1_preset(seed=1).to_dict()
    for mutate in (
        lambda d: d["characters"][0].update(sociability="high"),
        lambda d: d.update(places="部室"),
        lambda d: d["axes"][0].update(initial="x"),
        lambda d: d["axes"][0].update(key="affinity "),
        lambda d: d["characters"][0].update(goal=123),
    ):
        import copy

        data = copy.deepcopy(base)
        mutate(data)
        with pytest.raises(SettingsError):
            WorldSettings.from_dict(data)


def test_失敗したtickは状態が巻き戻る() -> None:
    """tick途中で例外が出ても、感情・記憶・tickが進まない（原子性）。"""
    sim = WorldSimulator(part1_preset(seed=3))

    class Boom:
        def choose_action(self, ctx):  # noqa: ANN001, ANN202
            raise RuntimeError("boom")

    from scenario_engine.world.actors import CharacterAgent

    sim.agents["sena"] = CharacterAgent("sena", Boom(), "")  # type: ignore[arg-type]
    before_feelings = dict(sim.feelings)
    with pytest.raises(RuntimeError):
        sim.run(1)
    assert sim.tick_count == 0
    assert sim.episodes == []
    assert sim.feelings == before_feelings
    # 失敗前に呼ばれたエージェントの呼び出しカウンタも巻き戻る
    assert all(agent.calls == 0 for agent in sim.agents.values())


def test_自己宛talkはエージェント検証で拒否される() -> None:
    """自分宛の talk や設定外の場所を返す行動は検証で弾かれる。"""
    from scenario_engine.world.actors import CharacterAgent

    class SelfTalk:
        def choose_action(self, ctx):  # noqa: ANN001, ANN202
            return {"kind": "talk", "place": ctx["place"], "target": ctx["self"]["id"]}

    sim = WorldSimulator(part1_preset(seed=9))
    agent = CharacterAgent("player", SelfTalk(), "")  # type: ignore[arg-type]
    with pytest.raises(ValueError):
        agent.choose_action(sim.build_context("player"))


def test_感情の方向と伝聞台詞の固定() -> None:
    """文脈の感情は自分→相手の向きで完全一致し、伝聞行に台詞は含まれない。"""
    sim = WorldSimulator(part1_preset(seed=13))
    sim.run(6)
    ctx = sim.build_context("player")
    for oid, per_axis in ctx["feelings_toward"].items():
        for axis_key, value in per_axis.items():
            assert value == sim.feeling("player", oid, axis_key)
    pov = sim.pov_dict("player")
    for row in pov["heard"]:
        assert row["dialogue"] == []


def test_決定性_台詞と場所まで一致する() -> None:
    """同じseedでは台詞・場所・effects記録まで一致する。"""
    a = WorldSimulator(part1_preset(seed=77))
    b = WorldSimulator(part1_preset(seed=77))
    a.run(6)
    b.run(6)
    da = [
        (e.summary, e.place, [(d["speaker"], d["text"]) for d in e.dialogue], e.effects)
        for e in a.episodes
    ]
    db = [
        (e.summary, e.place, [(d["speaker"], d["text"]) for d in e.dialogue], e.effects)
        for e in b.episodes
    ]
    assert da == db
    assert a.locations == b.locations


def test_同一テンプレートの連続反復と帯域と口癖と地の文() -> None:
    """クールダウンで別テンプレートになり、帯域は双方向の低い方で決まり、口癖と地の文が入る。"""
    templates = [
        {
            "id": "warm",
            "label": "WARM",
            "min_primary": 80,
            "max_primary": 100,
            "needs_shared_event": False,
            "lines": [{"speaker": "a", "text": "{a_catch}！"}],
            "effects": {"primary": 1, "secondary": 1},
        },
        {
            "id": "cold",
            "label": "COLD",
            "min_primary": 0,
            "max_primary": 19,
            "needs_shared_event": False,
            "lines": [
                {"speaker": "narrator", "text": "（沈黙）"},
                {"speaker": "a", "text": "{a}「じゃあ」"},
            ],
            "effects": {"primary": 0, "secondary": 0},
        },
    ]
    sim = WorldSimulator(part1_preset(seed=15), templates=templates)
    sim.feelings[("player", "sena", "affinity")] = 90
    sim.feelings[("sena", "player", "affinity")] = 10
    ep = sim._interact("player", "sena", False)
    assert ep is not None and "COLD" in ep.summary
    assert any(d["speaker"] == "narrator" for d in ep.dialogue)
    # 両方向とも高い場合は口癖が差し込まれる
    sim.feelings[("sena", "player", "affinity")] = 95
    ep2 = sim._interact("player", "sena", False)
    assert ep2 is not None and "よし、やるぞ" in " ".join(d["text"] for d in ep2.dialogue)


def test_役割条件と伏線フラグと台詞書き換え() -> None:
    """a_role が合わない場面は選ばれず、requires_flag は sets_flag の後に解放される。"""
    templates = [
        {
            "id": "director_tip",
            "label": "監督助言",
            "min_primary": 0,
            "max_primary": 100,
            "needs_shared_event": False,
            "a_role": "監督",
            "sets_flag": "助言済み",
            "lines": [{"speaker": "a", "text": "助言する"}],
            "effects": {"primary": 1, "secondary": 1},
        },
        {
            "id": "payoff",
            "label": "回収",
            "min_primary": 0,
            "max_primary": 100,
            "needs_shared_event": False,
            "requires_flag": "助言済み",
            "lines": [{"speaker": "a", "text": "回収だ"}],
            "effects": {"primary": 1, "secondary": 1},
        },
    ]
    sim = WorldSimulator(part1_preset(seed=31), templates=templates)
    # player(選手) は監督ではないので何も起きない
    assert sim._interact("player", "sena", False) is None
    # minato(監督) から始めると仕掛けが立ち、次から回収も候補になる
    ep = sim._interact("minato", "player", False)
    assert ep is not None and "助言済み" in ep.flags
    assert "助言済み" in sim.flags[("minato", "player")]
    # ペア単位: 別のペアではフラグが効かない
    assert sim._interact("player", "sena", False) is None
    ep2 = sim._interact("player", "minato", False)
    assert ep2 is not None and "回収" in ep2.summary


def test_役割条件はスロット対応で判定される() -> None:
    """a_role は第1引数、b_role は第2引数の役割とだけ照合し、話者もスロットどおりになる。"""
    templates = [
        {
            "id": "manager_report",
            "label": "マネージャー面談",
            "min_primary": 0,
            "max_primary": 100,
            "needs_shared_event": False,
            "a_role": "選手",
            "b_role": "マネージャー",
            "lines": [
                {"speaker": "a", "text": "{a}「調子はどうだ」"},
                {"speaker": "b", "text": "{b}「良好です」"},
            ],
            "effects": {"primary": 1, "secondary": 1},
        }
    ]
    sim = WorldSimulator(part1_preset(seed=51), templates=templates)
    # a=マネージャー(sena), b=選手(player): どちらか一方は一致するがスロットが逆なので発火しない
    assert sim._interact("sena", "player", False) is None
    # a=選手(player), b=マネージャー(sena): スロット一致で発火し、話者は a/b のスロットどおり
    ep = sim._interact("player", "sena", False)
    assert ep is not None
    assert [d["speaker"] for d in ep.dialogue] == ["player", "sena"]


def test_テンプレート検証_型不正と重複IDと帯域外と空textを拒否する() -> None:
    """effects None・bool、未知話者、重複ID、帯域外、空text のテンプレートは読み込み時に落ちる。"""
    ok = {
        "id": "ok",
        "label": "正常",
        "min_primary": 0,
        "max_primary": 100,
        "needs_shared_event": False,
        "lines": [{"speaker": "a", "text": "正常"}],
        "effects": {"primary": 1},
    }
    invalid = [
        {**ok, "id": "none_effect", "effects": {"primary": None}},
        {**ok, "id": "bool_effect", "effects": {"primary": True}},
        {**ok, "id": "unknown_speaker", "lines": [{"speaker": "d", "text": "x"}]},
        {
            **ok,
            "id": "variant_unknown_speaker",
            "lines_variants": [[{"speaker": "player", "text": "x"}]],
        },
        {**ok},  # 重複ID
        {**ok, "id": "negative_min", "min_primary": -1},
        {**ok, "id": "over_max", "max_primary": 101},
        {**ok, "id": "min_over_max", "min_primary": 80, "max_primary": 20},
        {**ok, "id": "empty_text", "lines": [{"speaker": "a", "text": "   "}]},
        {**ok, "id": "c_role_int", "c_role": 1},
    ]
    sim = WorldSimulator(part1_preset(seed=2), templates=[ok, *invalid])
    assert [t["id"] for t in sim.templates] == ["ok"]


def test_場所タグは現在地と一致する場合のみ候補になる() -> None:
    """places を持つ場面は現在地が含まれるときだけ選ばれ、未指定は全場所で選ばれる。"""
    base = {
        "id": "anywhere",
        "label": "どこでも",
        "min_primary": 0,
        "max_primary": 100,
        "needs_shared_event": False,
        "lines": [{"speaker": "a", "text": "どこでも"}],
        "effects": {"primary": 1},
    }
    only_shop = {**base, "id": "only_shop", "places": ["商店街"]}
    sim = WorldSimulator(part1_preset(seed=2), templates=[base, only_shop])
    sim.locations["player"] = "部室"
    sim.locations["sena"] = "部室"
    picks: set[str] = set()
    for _ in range(20):
        picked = sim._pick_template("player", "sena", False)
        assert picked is not None
        picks.add(str(picked[0]["id"]))
    assert picks == {"anywhere"}
    sim.locations["player"] = "商店街"
    sim.locations["sena"] = "商店街"
    picks = set()
    for _ in range(20):
        picked = sim._pick_template("player", "sena", False)
        assert picked is not None
        picks.add(str(picked[0]["id"]))
    assert picks == {"anywhere", "only_shop"}
    only_arena = {**base, "id": "only_arena", "places": ["アリーナ控室"]}
    arena_sim = WorldSimulator(part1_preset(seed=2), templates=[only_arena])
    assert arena_sim._pick_template("player", "sena", False) is None


def test_場所タグの型不正はテンプレートごと落ちる() -> None:
    """places が文字列・空リスト・空白・非文字列を含む場面は読み込み時に落ちる。"""
    ok = {
        "id": "ok",
        "label": "正常",
        "min_primary": 0,
        "max_primary": 100,
        "needs_shared_event": False,
        "lines": [{"speaker": "a", "text": "正常"}],
        "effects": {"primary": 1},
    }
    invalid = [
        {**ok, "id": "places_str", "places": "商店街"},
        {**ok, "id": "places_empty", "places": []},
        {**ok, "id": "places_blank", "places": ["商店街", "  "]},
        {**ok, "id": "places_non_str", "places": [1]},
    ]
    sim = WorldSimulator(part1_preset(seed=2), templates=[ok, *invalid])
    assert [t["id"] for t in sim.templates] == ["ok"]


def test_時間タグは現在の時間帯と一致する場合のみ候補になる() -> None:
    """time を持つ場面は現在の時間帯が含まれるときだけ選ばれ、未指定は全時間帯で選ばれる。"""
    base = {
        "id": "anytime",
        "label": "いつでも",
        "min_primary": 0,
        "max_primary": 100,
        "needs_shared_event": False,
        "lines": [{"speaker": "a", "text": "いつでも"}],
        "effects": {"primary": 1},
    }
    morning_night = {**base, "id": "morning_night", "time": ["午前", "夜"]}
    sim = WorldSimulator(part1_preset(seed=2), templates=[base, morning_night])

    def picks_at(tick: int) -> set[str]:
        sim.tick_count = tick
        found: set[str] = set()
        for _ in range(20):
            picked = sim._pick_template("player", "sena", False)
            assert picked is not None
            found.add(str(picked[0]["id"]))
        return found

    assert picks_at(0) == {"anytime", "morning_night"}
    assert picks_at(1) == {"anytime"}
    assert picks_at(2) == {"anytime"}
    assert picks_at(3) == {"anytime", "morning_night"}
    only_morning = {**base, "id": "only_morning", "time": ["午前"]}
    night_sim = WorldSimulator(part1_preset(seed=2), templates=[only_morning])
    night_sim.tick_count = 3
    assert night_sim._pick_template("player", "sena", False) is None


def test_場所タグと時間タグはANDで絞り込む() -> None:
    """places と time の両方を持つ場面は、両方が一致するときだけ候補になる。"""
    both = {
        "id": "both",
        "label": "両方",
        "min_primary": 0,
        "max_primary": 100,
        "needs_shared_event": False,
        "lines": [{"speaker": "a", "text": "ここで今"}],
        "effects": {"primary": 1},
        "places": ["部室"],
        "time": ["午前"],
    }
    sim = WorldSimulator(part1_preset(seed=2), templates=[both])
    sim.locations["player"] = "部室"
    sim.locations["sena"] = "部室"
    assert sim._pick_template("player", "sena", False) is not None
    sim.tick_count = 1
    assert sim._pick_template("player", "sena", False) is None
    sim.tick_count = 0
    sim.locations["player"] = "屋上"
    sim.locations["sena"] = "屋上"
    assert sim._pick_template("player", "sena", False) is None


def test_時間タグの型不正はテンプレートごと落ちる() -> None:
    """time が文字列・空リスト・空白・非文字列を含む場面は読み込み時に落ちる。"""
    ok = {
        "id": "ok",
        "label": "正常",
        "min_primary": 0,
        "max_primary": 100,
        "needs_shared_event": False,
        "lines": [{"speaker": "a", "text": "正常"}],
        "effects": {"primary": 1},
    }
    invalid = [
        {**ok, "id": "time_str", "time": "午前"},
        {**ok, "id": "time_empty", "time": []},
        {**ok, "id": "time_blank", "time": ["午前", "  "]},
        {**ok, "id": "time_non_str", "time": [1]},
    ]
    sim = WorldSimulator(part1_preset(seed=2), templates=[ok, *invalid])
    assert [t["id"] for t in sim.templates] == ["ok"]


def test_台詞データの帯域は0から100の全値を覆い候補数に上限がある() -> None:
    """part1 の全場面で 0〜100 の各値に候補があり、同時候補は偏りすぎない。"""
    from scenario_engine.world.sim import load_templates

    situations = load_templates()
    assert len(situations) >= 21
    counts = [
        sum(1 for t in situations if t.get("min_primary", 0) <= value <= t.get("max_primary", 100))
        for value in range(101)
    ]
    assert all(count >= 1 for count in counts)
    assert max(counts) <= 15
    assert counts[50] < len(situations)
    assert counts[100] <= 3


def test_台詞データの場所タグは設定済みの場所だけを指す() -> None:
    """places を持つ場面は必ず part1 の場所一覧に含まれる名前だけを参照する。"""
    from scenario_engine.world.sim import load_templates

    known = set(part1_preset().places)
    tagged = [t for t in load_templates() if "places" in t]
    assert tagged
    assert all(set(t["places"]) <= known for t in tagged)


def test_台詞に一人称と呼称が差し込まれる() -> None:
    """{a_first}/{b_first}/{a_honorific}/{b_honorific} が話者スロットの設定で置換される。"""
    templates = [
        {
            "id": "voice",
            "label": "声色",
            "min_primary": 0,
            "max_primary": 100,
            "needs_shared_event": False,
            "lines": [
                {"speaker": "a", "text": "{b}{a_honorific}、{a_first}はここにいるぞ"},
                {"speaker": "b", "text": "{a}{b_honorific}、{b_first}もいるよ"},
            ],
            "effects": {"primary": 1, "secondary": 1},
        }
    ]
    sim = WorldSimulator(part1_preset(seed=17), templates=templates)
    ep = sim._interact("player", "minato", False)
    assert ep is not None
    assert [d["text"] for d in ep.dialogue] == [
        "橘ミナトさん、俺はここにいるぞ",
        "蒼井ハヤト君、私もいるよ",
    ]


def test_台詞の未知プレースホルダはそのまま残る() -> None:
    """既知の差し込みだけを置換し、未知の {…} は文字列として残す。"""
    templates = [
        {
            "id": "unknown_ph",
            "label": "未知",
            "min_primary": 0,
            "max_primary": 100,
            "needs_shared_event": False,
            "lines": [{"speaker": "a", "text": "{a_first}と{unknown_ph}と{a}"}],
            "effects": {"primary": 1, "secondary": 1},
        }
    ]
    sim = WorldSimulator(part1_preset(seed=18), templates=templates)
    ep = sim._interact("player", "sena", False)
    assert ep is not None
    assert ep.dialogue[0]["text"] == "俺と{unknown_ph}と蒼井ハヤト"


def test_話者別の台詞上書きは一致した話者だけに効く() -> None:
    """by_character は話者IDが一致する行だけ差し替え、上書き本文のプレースホルダも展開する。"""
    templates = [
        {
            "id": "voice_override",
            "label": "話者別",
            "min_primary": 0,
            "max_primary": 100,
            "needs_shared_event": False,
            "lines": [
                {
                    "speaker": "a",
                    "text": "基本A",
                    "by_character": {"player": "{a_first}の専用A", "sena": "ユキ専用A"},
                },
                {"speaker": "b", "text": "基本B", "by_character": {"player": "ハヤト専用B"}},
            ],
            "effects": {"primary": 1, "secondary": 1},
        }
    ]
    sim = WorldSimulator(part1_preset(seed=19), templates=templates)
    ep = sim._interact("player", "sena", False)
    assert ep is not None
    assert [d["text"] for d in ep.dialogue] == ["俺の専用A", "基本B"]
    ep = sim._interact("sena", "player", False)
    assert ep is not None
    assert [d["text"] for d in ep.dialogue] == ["ユキ専用A", "ハヤト専用B"]


def test_話者別上書きの不正形はテンプレートごと落ちる() -> None:
    """by_character が辞書でない・空・非文字列・空白・narrator 行は読み込み時に落ちる。"""
    ok = {
        "id": "ok",
        "label": "正常",
        "min_primary": 0,
        "max_primary": 100,
        "needs_shared_event": False,
        "lines": [{"speaker": "a", "text": "正常"}],
        "effects": {"primary": 1},
    }
    invalid = [
        {
            **ok,
            "id": "not_dict",
            "lines": [{"speaker": "a", "text": "x", "by_character": "player"}],
        },
        {**ok, "id": "empty", "lines": [{"speaker": "a", "text": "x", "by_character": {}}]},
        {
            **ok,
            "id": "key_int",
            "lines": [{"speaker": "a", "text": "x", "by_character": {1: "y"}}],
        },
        {
            **ok,
            "id": "val_int",
            "lines": [{"speaker": "a", "text": "x", "by_character": {"player": 1}}],
        },
        {
            **ok,
            "id": "val_blank",
            "lines": [{"speaker": "a", "text": "x", "by_character": {"player": "  "}}],
        },
        {
            **ok,
            "id": "narrator",
            "lines": [{"speaker": "narrator", "text": "x", "by_character": {"player": "y"}}],
        },
    ]
    sim = WorldSimulator(part1_preset(seed=2), templates=[ok, *invalid])
    assert [t["id"] for t in sim.templates] == ["ok"]


def test_話者別上書きは乱数を消費しない() -> None:
    """by_character の有無で RNG 状態とテキスト以外の結果が変わらない。"""
    base = {
        "id": "same",
        "label": "同じ",
        "min_primary": 0,
        "max_primary": 100,
        "needs_shared_event": False,
        "lines": [{"speaker": "a", "text": "基本"}],
        "effects": {"primary": 1, "secondary": 1},
    }
    override = {
        **base,
        "lines": [{"speaker": "a", "text": "基本", "by_character": {"player": "専用"}}],
    }
    plain = WorldSimulator(part1_preset(seed=20), templates=[base])
    overridden = WorldSimulator(part1_preset(seed=20), templates=[override])
    ep_plain = plain._interact("player", "sena", False)
    ep_over = overridden._interact("player", "sena", False)
    assert ep_plain is not None and ep_over is not None
    assert ep_plain.dialogue[0]["text"] == "基本"
    assert ep_over.dialogue[0]["text"] == "専用"
    assert plain.rng.getstate() == overridden.rng.getstate()
    assert ep_plain.effects == ep_over.effects


def test_無効軸への効果は警告を出して無視される() -> None:
    """effects_by_axis の無効軸は明示警告になり、テンプレート自体は残る。"""
    template = {
        "id": "disabled_axis",
        "label": "無効軸",
        "min_primary": 0,
        "max_primary": 100,
        "needs_shared_event": False,
        "lines": [{"speaker": "a", "text": "やあ"}],
        "effects": {"primary": 1},
        "effects_by_axis": {"ghost_axis": 5},
    }
    with pytest.warns(UserWarning, match="無効な軸"):
        sim = WorldSimulator(part1_preset(seed=2), templates=[template])
    assert [t["id"] for t in sim.templates] == ["disabled_axis"]
    ep = sim._interact("player", "sena", False)
    assert ep is not None
    assert all(e["axis"] != "ghost_axis" for e in ep.effects)


def test_有効軸への効果は警告しない() -> None:
    """romance は有効なので構築時に警告が出ない。"""
    template = {
        "id": "enabled_axis",
        "label": "有効軸",
        "min_primary": 0,
        "max_primary": 100,
        "needs_shared_event": False,
        "lines": [{"speaker": "a", "text": "やあ"}],
        "effects": {"primary": 1},
        "effects_by_axis": {"romance": 1},
    }
    with warnings.catch_warnings():
        warnings.simplefilter("error")
        WorldSimulator(part1_preset(seed=2), templates=[template])


def test_自分の文脈にだけ禁止事項が入る() -> None:
    """build_context の self には本人の forbidden が入る。"""
    sim = WorldSimulator(part1_preset(seed=21), templates=[])
    for cid in sim.characters:
        assert sim.build_context(cid)["self"]["forbidden"] == sim.characters[cid].forbidden


def test_c行の話者は3人目に写像されプレースホルダも展開される() -> None:
    """speaker c は同席する3人目になり、{c_first} 等が展開される。"""
    template = {
        "id": "ensemble",
        "label": "群像",
        "min_primary": 0,
        "max_primary": 100,
        "needs_shared_event": False,
        "lines": [
            {"speaker": "a", "text": "A"},
            {"speaker": "b", "text": "B"},
            {"speaker": "c", "text": "{c_first}もいる、{c_honorific}、{c_catch}"},
            {"speaker": "narrator", "text": "3人。"},
        ],
        "effects": {"primary": 1, "secondary": 1},
    }
    sim = WorldSimulator(part1_preset(seed=22), templates=[template])
    for cid in sim.characters:
        sim.locations[cid] = "部室"
    ep = sim._interact("player", "sena", False)
    assert ep is not None
    c_id = "akagi"
    assert ep.participants == ["player", "sena", c_id]
    assert ep.witnesses == ["player", "sena", c_id]
    c = sim.characters[c_id]
    assert [d["speaker"] for d in ep.dialogue] == ["player", "sena", c_id, "narrator"]
    assert ep.dialogue[2]["text"] == (
        f"{c.first_person}もいる、{c.honorific}、{c.catchphrase or c.name}"
    )


def test_c条件は同席者と役割で決定的に選ばれ乱数を消費しない() -> None:
    """c_role 一致者のみを ID 昇順で選び、選択で RNG 状態が変わらない。"""
    template = {
        "id": "ensemble_role",
        "label": "群像役割",
        "min_primary": 0,
        "max_primary": 100,
        "needs_shared_event": False,
        "c_role": "監督",
        "lines": [{"speaker": "a", "text": "A"}, {"speaker": "c", "text": "C"}],
        "effects": {"primary": 1},
    }
    sim = WorldSimulator(part1_preset(seed=23), templates=[template])
    for cid in sim.characters:
        sim.locations[cid] = "部室"
    before = sim.rng.getstate()
    assert sim._select_c("player", "sena", template) == "minato"
    assert sim.rng.getstate() == before


def test_c不在のときcテンプレートは候補外になる() -> None:
    """同席する3人目がいなければ c テンプレートは選ばれず、a/b テンプレートは選ばれる。"""
    base = {
        "label": "場面",
        "min_primary": 0,
        "max_primary": 100,
        "needs_shared_event": False,
        "effects": {"primary": 1},
    }
    c_template = {
        **base,
        "id": "ensemble_only",
        "lines": [{"speaker": "a", "text": "A"}, {"speaker": "c", "text": "C"}],
    }
    ab_template = {
        **base,
        "id": "ab_only",
        "lines": [{"speaker": "a", "text": "A"}, {"speaker": "b", "text": "B"}],
    }
    sim = WorldSimulator(part1_preset(seed=24), templates=[c_template, ab_template])
    for cid in sim.characters:
        sim.locations[cid] = "部室"
    for cid in ("akagi", "kurogane_jr", "minato"):
        sim.locations[cid] = "屋上"
    picks: set[str] = set()
    for _ in range(20):
        picked = sim._pick_template("player", "sena", False)
        assert picked is not None
        picks.add(str(picked[0]["id"]))
    assert picks == {"ab_only"}


def test_c場面の効果は主ペアだけに適用される() -> None:
    """c を含む場面でも feelings が動くのは a/b 間だけ。"""
    template = {
        "id": "ensemble_fx",
        "label": "群像効果",
        "min_primary": 0,
        "max_primary": 100,
        "needs_shared_event": False,
        "lines": [{"speaker": "a", "text": "A"}, {"speaker": "c", "text": "C"}],
        "effects": {"primary": 3, "secondary": 2},
    }
    sim = WorldSimulator(part1_preset(seed=25), templates=[template])
    for cid in sim.characters:
        sim.locations[cid] = "部室"
    before = {key: value for key, value in sim.feelings.items() if "akagi" in key[:2]}
    ep = sim._interact("player", "sena", False)
    assert ep is not None
    after = {key: value for key, value in sim.feelings.items() if "akagi" in key[:2]}
    assert before == after
    assert {e["from"] for e in ep.effects} <= {"player", "sena"}


def test_c参加時も非参加者の記憶は増えない() -> None:
    """3人場面では a/b/c が witnessed、他の同席者は witnessed にも heard にも入らない。"""
    template = {
        "id": "ensemble_mem",
        "label": "群像記憶",
        "min_primary": 0,
        "max_primary": 100,
        "needs_shared_event": False,
        "lines": [{"speaker": "a", "text": "A"}, {"speaker": "c", "text": "C"}],
        "effects": {"primary": 1},
    }
    sim = WorldSimulator(part1_preset(seed=26), templates=[template])
    for cid in sim.characters:
        sim.locations[cid] = "部室"
    ep = sim._interact("player", "sena", False)
    assert ep is not None
    for cid in ("player", "sena", "akagi"):
        assert ep.id in sim.memories[cid].witnessed_set
    for cid in ("minato", "kurogane_jr"):
        assert ep.id not in sim.memories[cid].witnessed_set
        assert ep.id not in sim.memories[cid].heard_set


def test_lines_variantsのnullは正規化されて実行できる() -> None:
    """lines_variants: null はキーごと落とし、選択時にクラッシュしない。"""
    template = {
        "id": "null_variants",
        "label": "null",
        "min_primary": 0,
        "max_primary": 100,
        "needs_shared_event": False,
        "lines": [{"speaker": "a", "text": "やあ"}],
        "lines_variants": None,
        "effects": {"primary": 1},
    }
    sim = WorldSimulator(part1_preset(seed=27), templates=[template])
    assert "lines_variants" not in sim.templates[0]
    ep = sim._interact("player", "sena", False)
    assert ep is not None


def test_cは同一tickで予約済みのキャラを選ばない() -> None:
    """reserved に居る同席者は3人目にならない。"""
    template = {
        "id": "ensemble_reserved",
        "label": "群像予約",
        "min_primary": 0,
        "max_primary": 100,
        "needs_shared_event": False,
        "lines": [{"speaker": "a", "text": "A"}, {"speaker": "c", "text": "C"}],
        "effects": {"primary": 1},
    }
    sim = WorldSimulator(part1_preset(seed=28), templates=[template])
    for cid in sim.characters:
        sim.locations[cid] = "部室"
    assert sim._select_c("player", "sena", template, {"akagi"}) == "kurogane_jr"
    ep = sim._interact("player", "sena", False, reserved={"akagi", "kurogane_jr"})
    assert ep is not None
    assert ep.participants == ["player", "sena", "minato"]


def test_by_characterの上書き本文のcトークンでもcが選ばれる() -> None:
    """上書き本文に {c_first} があれば c を参加させる。"""
    template = {
        "id": "override_c",
        "label": "上書き群像",
        "min_primary": 0,
        "max_primary": 100,
        "needs_shared_event": False,
        "lines": [{"speaker": "a", "text": "基本", "by_character": {"player": "{c_first}も来た"}}],
        "effects": {"primary": 1},
    }
    sim = WorldSimulator(part1_preset(seed=29), templates=[template])
    for cid in sim.characters:
        sim.locations[cid] = "部室"
    ep = sim._interact("player", "sena", False)
    assert ep is not None
    assert ep.participants == ["player", "sena", "akagi"]
    assert ep.dialogue[0]["text"] == f"{sim.characters['akagi'].first_person}も来た"


def test_relationshipsの未知軸は警告される() -> None:
    """存在しない軸への関係条件は構築時に警告になる。"""
    template = {
        "id": "bad_rel",
        "label": "未知軸",
        "min_primary": 0,
        "max_primary": 100,
        "needs_shared_event": False,
        "lines": [{"speaker": "a", "text": "やあ"}],
        "relationships": [{"from": "a", "to": "b", "axis": "ghost_axis", "min": 1}],
        "effects": {"primary": 1},
    }
    with pytest.warns(UserWarning, match="relationships"):
        WorldSimulator(part1_preset(seed=30), templates=[template])


def test_プリセットの一人称と呼称が往復する() -> None:
    """part1_preset の first_person/honorific が to_dict/from_dict で保持される。"""
    expected = {
        "player": ("俺", "さん"),
        "minato": ("私", "君"),
        "akagi": ("俺", "お前"),
        "sena": ("私", "さん"),
        "kurogane_jr": ("俺", "先輩"),
    }
    settings = part1_preset(seed=123)
    assert {c.id: (c.first_person, c.honorific) for c in settings.characters} == expected
    restored = WorldSettings.from_dict(settings.to_dict())
    assert {c.id: (c.first_person, c.honorific) for c in restored.characters} == expected


def test_Markdown書き出しで話者名が二重にならない() -> None:
    """台詞本文が話者名から始まる行は「名前: 」を重ねず、そうでない行は従来どおり付ける。"""
    templates = [
        {
            "id": "named_lines",
            "label": "名乗り",
            "min_primary": 0,
            "max_primary": 100,
            "needs_shared_event": False,
            "lines": [
                {"speaker": "a", "text": "{a}「今日もいくぞ」"},
                {"speaker": "b", "text": "うん、任せて"},
            ],
            "effects": {"primary": 1, "secondary": 1},
        }
    ]
    sim = WorldSimulator(part1_preset(seed=61), templates=templates)
    assert sim._interact("player", "sena", False) is not None
    md = sim.export_markdown()
    name_a = sim.characters["player"].name
    name_b = sim.characters["sena"].name
    line_a = next(line for line in md.splitlines() if "今日もいくぞ" in line)
    assert line_a == f"- {name_a}「今日もいくぞ」"
    assert line_a.count(name_a) == 1
    line_b = next(line for line in md.splitlines() if "うん、任せて" in line)
    assert line_b == f"- {name_b}: うん、任せて"


def test_Markdownの単独行動は既定で集約されinclude_soloで個別表示() -> None:
    """単独行動は本文から隠して tick ごとに集約し、include_solo=True では個別に出す。"""
    sim = WorldSimulator(part1_preset(seed=62), templates=[])
    sim._record("action", ["player"], ["player"], "部室", "ハヤトは部室で休んだ")
    sim._record("action", ["sena"], ["sena"], "屋上", "ユキは屋上で休んだ")
    body = sim.export_markdown().split("## POV:")[0]
    assert "ハヤトは部室で休んだ" not in body
    assert "ユキは屋上で休んだ" not in body
    assert "ほかに2人、各自移動・練習" in body
    body_debug = sim.export_markdown(include_solo=True).split("## POV:")[0]
    assert "ハヤトは部室で休んだ" in body_debug
    assert "ユキは屋上で休んだ" in body_debug


def test_Markdownの単独行動でも意味のある行動は残す() -> None:
    """同場所に他の出来事がある場合・練習・フラグ付きは単独でも個別表示する。"""
    sim = WorldSimulator(part1_preset(seed=63), templates=[])
    sim._record("interaction", ["player", "sena"], ["player", "sena"], "部室", "二人で話した")
    sim._record("action", ["akagi"], ["akagi"], "部室", "赤城は部室に来た")
    sim._record("practice", ["kurogane_jr"], ["kurogane_jr"], "アリーナ", "レンは練習した")
    sim._record(
        "action", ["minato"], ["minato"], "屋上", "ミナトは屋上で考えた", flags=["屋上の約束"]
    )
    body = sim.export_markdown().split("## POV:")[0]
    assert "赤城は部室に来た" in body
    assert "レンは練習した" in body
    assert "ミナトは屋上で考えた" in body


def test_MarkdownのPOVはプレイヤー先頭で伝聞に表現が付く() -> None:
    """POV 節の先頭はプレイヤーで、伝聞は「〜と聞いた」として書かれる。"""
    sim = WorldSimulator(part1_preset(seed=64), templates=[])
    sim._record(
        "interaction",
        ["sena", "akagi"],
        ["sena", "akagi", "player"],
        "部室",
        "ユキと赤城が話した",
    )
    md = sim.export_markdown()
    pov_headers = [line for line in md.splitlines() if line.startswith("## POV:")]
    player_name = sim.characters["player"].name
    assert pov_headers[0] == f"## POV: {player_name} が知っていること"
    assert "- [伝聞]" in md
    assert "と聞いた" in md


def test_Markdown出力は既知のハッシュと一致する() -> None:
    """seed 固定の Markdown 全文を固定する（変更時は差分を確認してハッシュを更新する）。"""
    sim = WorldSimulator(part1_preset(seed=42))
    sim.run(12)
    md = sim.export_markdown()
    assert hashlib.sha256(md.encode("utf-8")).hexdigest() == (
        "4930be0ddd8b4f7a46a945142aa6d2ba0ff466c2e2471df08a5d61798cc225cd"
    )


def test_台詞書き換え役の差し替えとフォールバック() -> None:
    """話者ごとの書き換えが適用され、行数不一致なら原文が残る。"""
    templates = [
        {
            "id": "chat",
            "label": "会話",
            "min_primary": 0,
            "max_primary": 100,
            "needs_shared_event": False,
            "lines": [
                {"speaker": "a", "text": "元のA"},
                {"speaker": "b", "text": "元のB"},
            ],
            "effects": {"primary": 1, "secondary": 1},
        }
    ]

    class GoodWriter:
        stats = {"calls": 0, "ok": 0, "fallback": 0}

        def rewrite(self, char_id, pack, lines):  # noqa: ANN001, ANN202
            assert pack["self"]["id"] == char_id
            return [f"書換-{char_id}"] * len(lines)

    class BadWriter:
        stats = {"calls": 0, "ok": 0, "fallback": 0}

        def rewrite(self, char_id, pack, lines):  # noqa: ANN001, ANN202
            return ["x", "y"]

    sim = WorldSimulator(part1_preset(seed=33), templates=templates)
    sim.line_writer = GoodWriter()
    ep = sim._interact("player", "sena", False)
    assert ep is not None
    assert [d["text"] for d in ep.dialogue] == ["書換-player", "書換-sena"]
    sim.line_writer = BadWriter()
    ep2 = sim._interact("player", "minato", False)
    assert ep2 is not None
    assert [d["text"] for d in ep2.dialogue] == ["元のA", "元のB"]

    class BoomWriter:
        stats = {"calls": 0, "ok": 0, "fallback": 0}

        def rewrite(self, char_id, pack, lines):  # noqa: ANN001, ANN202
            raise RuntimeError("boom")

    sim.line_writer = BoomWriter()
    ep3 = sim._interact("player", "akagi", False)
    assert ep3 is not None
    assert [d["text"] for d in ep3.dialogue] == ["元のA", "元のB"]
    # effects は書き換えの有無で変わらない
    plain = WorldSimulator(part1_preset(seed=33), templates=templates)
    plain_ep = plain._interact("player", "sena", False)
    sim2 = WorldSimulator(part1_preset(seed=33), templates=templates)
    sim2.line_writer = GoodWriter()
    rewritten_ep = sim2._interact("player", "sena", False)
    assert plain_ep is not None and rewritten_ep is not None
    assert plain_ep.effects == rewritten_ep.effects


def test_書き換え上限と地の文不変() -> None:
    """tickあたりの書き換え回数に上限があり、地の文は書き換え対象外である。"""
    from scenario_engine.world.sim import MAX_REWRITES_PER_TICK

    templates = [
        {
            "id": "chat2",
            "label": "会話2",
            "min_primary": 0,
            "max_primary": 100,
            "needs_shared_event": False,
            "lines": [
                {"speaker": "narrator", "text": "（地の文）"},
                {"speaker": "a", "text": "A"},
                {"speaker": "b", "text": "B"},
            ],
            "effects": {"primary": 1, "secondary": 1},
        }
    ]

    class CountingWriter:
        def __init__(self) -> None:
            self.calls = 0
            self.stats = {"calls": 0, "ok": 0, "fallback": 0}

        def rewrite(self, char_id, pack, lines):  # noqa: ANN001, ANN202
            self.calls += 1
            return [f"W-{char_id}"] * len(lines)

    sim = WorldSimulator(part1_preset(seed=41), templates=templates)
    writer = CountingWriter()
    sim.line_writer = writer
    sim._rewrite_calls = MAX_REWRITES_PER_TICK
    ep = sim._interact("player", "sena", False)
    assert ep is not None
    assert writer.calls == 0
    assert [d["text"] for d in ep.dialogue] == ["（地の文）", "A", "B"]
    sim._rewrite_calls = 0
    ep2 = sim._interact("player", "sena", False)
    assert ep2 is not None
    assert ep2.dialogue[0]["text"] == "（地の文）"
    assert writer.calls == 2


def test_軸の上限と未知バックエンド共有の拒否() -> None:
    """軸51個の設定と、複製できないバックエンドの共有は拒否される。"""
    import random

    data = part1_preset(seed=1).to_dict()
    data["axes"] = [
        {"key": f"ax{i}", "label": f"軸{i}", "enabled": True, "initial": 50} for i in range(51)
    ]
    with pytest.raises(SettingsError):
        WorldSettings.from_dict(data)

    class Custom:
        def choose_action(self, ctx):  # noqa: ANN001, ANN202
            return {"kind": "rest", "place": ctx["place"], "target": None}

    _ = random.Random(0)
    with pytest.raises(TypeError):
        WorldSimulator(part1_preset(seed=1), actor=Custom())  # type: ignore[arg-type]


def test_キャラ順序逆転でも同一推移になる() -> None:
    """キャラの並び順を入れ替えても、出来事と感情の推移は一致する。"""
    normal = WorldSimulator(part1_preset(seed=77))
    data = part1_preset(seed=77).to_dict()
    data["characters"] = list(reversed(data["characters"]))
    reversed_sim = WorldSimulator(WorldSettings.from_dict(data))
    normal.run(6)
    reversed_sim.run(6)
    assert [e.summary for e in normal.episodes] == [e.summary for e in reversed_sim.episodes]
    assert normal.feelings == reversed_sim.feelings
    assert normal.locations == reversed_sim.locations


def test_傍観者は会話を知らない() -> None:
    """会話出来事の目撃者は参加者のみで、同室の傍観者に伝聞は入らない。"""
    sim = WorldSimulator(part1_preset(seed=19))
    sim.run(10)
    for ep in sim.episodes:
        if ep.kind in ("interaction", "practice") and len(ep.participants) == 2:
            assert ep.witnesses == ep.participants
            for cid in sim.characters:
                if cid not in ep.participants:
                    assert ep.id not in sim.memories[cid].witnessed
                    assert ep.id not in sim.memories[cid].heard


# --- 候補プール統合の非破壊 golden ---------------------------------------------

_GOLDEN_PATH = Path(__file__).resolve().parent / "fixtures" / "golden_pool_none.json"
_GOLDEN_SEED = 7


def _serialize_run(sim: WorldSimulator) -> dict:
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


def _golden_data() -> dict:
    """統合前コードの 6tick と、RNG検知用に2tick延長した 8tick を取得する。"""
    sim = WorldSimulator(part1_preset(seed=_GOLDEN_SEED))
    sim.run(6)
    tick6 = _serialize_run(sim)
    sim.run(2)
    tick8 = _serialize_run(sim)
    return {"tick6": tick6, "tick8": tick8}


def test_golden_pool無効時は変更前と一致する() -> None:
    """pool 無効（既定）の 6tick と2tick延長が golden と完全一致し、pool/pending は None。"""
    if os.environ.get("SCENARIO_UPDATE_GOLDEN") == "1":
        _GOLDEN_PATH.parent.mkdir(parents=True, exist_ok=True)
        _GOLDEN_PATH.write_text(
            json.dumps(_golden_data(), ensure_ascii=False, indent=2, sort_keys=True) + "\n",
            encoding="utf-8",
        )
        return
    golden = json.loads(_GOLDEN_PATH.read_text(encoding="utf-8"))
    sim = WorldSimulator(part1_preset(seed=_GOLDEN_SEED))
    sim.run(6)
    assert _serialize_run(sim) == golden["tick6"]
    sim.run(2)
    assert _serialize_run(sim) == golden["tick8"]
    state = sim.state_dict()
    assert state["pool"] is None
    assert state["pending"] is None


# --- 候補プール統合 -----------------------------------------------------------


def _tiny_settings(seed: int = 5, character_count: int = 2) -> WorldSettings:
    data = part1_preset(seed=seed).to_dict()
    data["characters"] = data["characters"][:character_count]
    data["places"] = ["部室"]
    return WorldSettings.from_dict(data)


class _FixedPolicy:
    """常に同じ結果を返し、呼び出し回数と文脈を記録するポリシー。"""

    def __init__(self, result: str | None) -> None:
        self.result = result
        self.calls = 0
        self.contexts: list[dict] = []

    def select(self, candidates, context=None):  # noqa: ANN001, ANN202
        self.calls += 1
        self.contexts.append(dict(context or {}))
        return self.result


def _conversation_candidate(
    candidate_id: str, participants: list[str], **overrides: object
) -> Candidate:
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


def test_policyはpoolなしでは無視される() -> None:
    """pool=None のとき policy を渡しても select は呼ばれない（従来挙動）。"""
    counting = _FixedPolicy("never")
    sim = WorldSimulator(part1_preset(seed=_GOLDEN_SEED), policy=counting)
    sim.run(6)
    assert counting.calls == 0


def test_候補発火のhappy_pathとEpisode写像() -> None:
    """候補発火で Episode・effects・フラグ・mark_used が設計どおり写像される。"""
    settings = _tiny_settings()
    a, b = "player", "minato"
    candidate = _conversation_candidate(
        "cand-1",
        [a, b],
        effects={"affinity": 5, "trust": -3},
        effects_reverse={"trust": 2},
        sets_flags=["pair-flag"],
    )
    pool = CandidatePool([candidate])
    policy = _FixedPolicy("cand-1")
    sim = WorldSimulator(settings, pool=pool, policy=policy)
    before_affinity = sim.feeling(a, b, "affinity")
    episode = sim._interact(a, b, False)
    assert episode is not None
    assert policy.calls == 1
    assert episode.kind == "interaction"
    assert episode.participants == [b, a]
    assert episode.witnesses == [b, a]
    assert episode.summary == (
        f"部室で{sim.characters[b].name}と{sim.characters[a].name}が話した（候補 cand-1）"
    )
    assert [d["speaker"] for d in episode.dialogue] == [a, b, "narrator"]
    assert [d["text"] for d in episode.dialogue] == ["Aの台詞", "Bの台詞", "地の文"]
    assert [e["axis"] for e in episode.effects] == ["affinity", "trust", "trust"]
    assert (episode.effects[0]["from"], episode.effects[0]["to"]) == (a, b)
    assert (episode.effects[1]["from"], episode.effects[1]["to"]) == (a, b)
    assert (episode.effects[2]["from"], episode.effects[2]["to"]) == (b, a)
    assert all("gated_romance" in e for e in episode.effects)
    assert episode.flags == ["pair-flag"]
    assert "pair-flag" in sim.flags[(b, a)]
    assert sim.feeling(a, b, "affinity") == min(100, before_affinity + 5)
    assert pool.last_used("cand-1") == 0
    assert sim.pending.items() == []


def test_pendingは重複せず理由と正準ペアで記録される() -> None:
    """同じペア・理由は1件に畳まれ、ペアは正準順で記録される。"""
    settings = _tiny_settings()
    pool = CandidatePool([_conversation_candidate("cand-1", ["player", "minato"])])
    sim = WorldSimulator(settings, pool=pool, policy=_FixedPolicy(None))
    sim._interact("minato", "player", False)
    sim._interact("player", "minato", False)
    pending = sim.pending.items()
    assert len(pending) == 1
    assert pending[0]["reason"] == "policy_none"
    assert pending[0]["context"]["pair"] == ["minato", "player"]
    empty_sim = WorldSimulator(settings, pool=CandidatePool(), policy=_FixedPolicy("x"))
    empty_sim._interact("player", "minato", False)
    assert empty_sim.pending.items()[0]["reason"] == "no_candidates"


def test_Beat発火tickは候補プールを回さない() -> None:
    """Beat が成立した tick は候補選択を呼ばず、pool と選択 RNG の状態も変えない。"""
    settings = _tiny_settings()
    pool = CandidatePool([_conversation_candidate("cand-1", ["player", "minato"])])
    policy = _FixedPolicy("cand-1")
    runner = StoryRunner(BeatPack.from_dict({"beats": [{"id": "beat-1", "kind": "fixed"}]}))
    sim = WorldSimulator(settings, story=runner, pool=pool, policy=policy)
    pool_before = pool.to_state()
    rng_before = sim._pool_rng.getstate()
    episodes = sim.step()
    assert [e.kind for e in episodes] == ["fixed"]
    assert policy.calls == 0
    assert pool.to_state() == pool_before
    assert sim._pool_rng.getstate() == rng_before


def test_例外時はpoolとpendingとRNGとペアフラグが巻き戻る(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """effects 適用後の失敗で feelings/pool/pending/RNG/フラグ/Episode/tick が戻る。"""
    settings = _tiny_settings(seed=11, character_count=4)
    ids = sorted(c.id for c in settings.characters)
    candidates = [
        _conversation_candidate(
            f"cand-{a}-{b}", [a, b], effects={"affinity": 3}, sets_flags=["rollback-flag"]
        )
        for i, a in enumerate(ids)
        for b in ids[i + 1 :]
    ]
    pool = CandidatePool(candidates)
    holder: dict[str, WorldSimulator] = {}

    class _FirstThenNone:
        def __init__(self) -> None:
            self.calls = 0

        def select(self, candidates, context=None):  # noqa: ANN001, ANN202
            self.calls += 1
            holder["sim"]._pool_rng.random()
            return candidates[0].id if self.calls == 1 else None

    policy = _FirstThenNone()
    sim = WorldSimulator(settings, pool=pool, policy=policy)
    holder["sim"] = sim
    monkeypatch.setattr(sim.rng, "random", lambda: 0.0)
    original_record = sim._record
    record_calls = {"count": 0}

    def failing_record(*args, **kwargs):  # noqa: ANN002, ANN003, ANN202
        record_calls["count"] += 1
        if record_calls["count"] >= 2:
            raise RuntimeError("boom")
        return original_record(*args, **kwargs)

    monkeypatch.setattr(sim, "_record", failing_record)
    feelings_before = dict(sim.feelings)
    flags_before = {key: set(value) for key, value in sim.flags.items()}
    pool_before = pool.to_state()
    pending_before = sim.pending.to_state()
    pool_rng_before = sim._pool_rng.getstate()
    sim_rng_before = sim.rng.getstate()
    with pytest.raises(RuntimeError):
        sim.step()
    assert policy.calls >= 2
    assert record_calls["count"] >= 2
    assert sim.tick_count == 0
    assert sim.episodes == []
    assert sim.feelings == feelings_before
    assert sim.flags == flags_before
    assert pool.to_state() == pool_before
    assert sim.pending.to_state() == pending_before
    assert sim._pool_rng.getstate() == pool_rng_before
    assert sim.rng.getstate() == sim_rng_before


def test_状態辞書のpoolとpendingはfrom_stateで往復する(tmp_path: Path) -> None:
    """state_dict / save_run に pool・pending が入り、同じインスタンスへ復元できる。"""
    settings = _tiny_settings()
    pool = CandidatePool([_conversation_candidate("cand-1", ["player", "minato"], cooldown=5)])
    sim = WorldSimulator(settings, pool=pool)
    episode = sim._interact("player", "minato", False)
    assert episode is not None
    assert episode.summary.endswith("（候補 cand-1）")
    sim._enqueue_pending("player", "minato", "no_candidates")
    state = sim.state_dict()
    assert state["pool"] == pool.to_state()
    assert state["pool"]["candidates"]["cand-1"]["used_count"] == 1
    assert state["pending"] == sim.pending.to_state()
    assert state["pending"]["items"]
    restored_pool = CandidatePool(pool.all())
    restored_pool.from_state(state["pool"])
    assert restored_pool.to_state() == pool.to_state()
    restored_pending = PendingQueue(
        max_items=1000, reason_vocabulary={"no_candidates", "policy_none"}
    )
    restored_pending.from_state(state["pending"])
    assert restored_pending.to_state() == sim.pending.to_state()
    json_path, _md_path = sim.save_run(tmp_path)
    payload = json.loads(json_path.read_text(encoding="utf-8"))
    assert payload["state"]["pool"] == state["pool"]
    assert payload["state"]["pending"] == state["pending"]


@contextlib.contextmanager
def _fake_llm_http_server(
    responder: Callable[[dict[str, Any]], tuple[int, bytes]],
) -> Iterator[tuple[str, list[dict[str, Any]]]]:
    requests: list[dict[str, Any]] = []

    class Handler(http.server.BaseHTTPRequestHandler):
        def do_POST(self) -> None:  # noqa: N802
            length = int(self.headers.get("Content-Length", "0"))
            raw = self.rfile.read(length)
            try:
                body: Any = json.loads(raw.decode("utf-8"))
            except (UnicodeDecodeError, json.JSONDecodeError):
                body = raw.decode("utf-8", "replace")
            request: dict[str, Any] = {
                "method": self.command,
                "path": self.path,
                "authorization": self.headers.get("Authorization"),
                "content_type": self.headers.get("Content-Type"),
                "body": body,
            }
            requests.append(request)
            status, payload = responder(request)
            try:
                self.send_response(status)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(payload)))
                self.end_headers()
                self.wfile.write(payload)
            except OSError:
                return

        def log_message(self, format: str, *args: Any) -> None:
            return

    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        port = int(server.server_address[1])
        yield f"http://127.0.0.1:{port}/v1", requests
    finally:
        server.shutdown()
        server.server_close()
        thread.join(timeout=5)
        assert not thread.is_alive()


def _chat_response(content: str) -> tuple[int, bytes]:
    payload = {"choices": [{"message": {"content": content}}]}
    return 200, json.dumps(payload, ensure_ascii=False).encode("utf-8")


def _unused_local_llm_base_url() -> str:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.bind(("127.0.0.1", 0))
        port = int(sock.getsockname()[1])
    return f"http://127.0.0.1:{port}/v1"


def test_OpenAICompatibleActorは正常応答で行動を返しllm_okを増やす() -> None:
    """正常な OpenAI 互換応答の行動を返し、リクエスト形式と認証ヘッダを守る。"""
    from scenario_engine.world import actors as actors_mod

    ctx = WorldSimulator(part1_preset(seed=1)).build_context("player")
    action = {"kind": "rest", "place": ctx["place"], "target": None}
    response: dict[str, Any] = {}

    def responder(request: dict[str, Any]) -> tuple[int, bytes]:
        return int(response["status"]), bytes(response["payload"])

    response["status"] = 200
    response["payload"] = _chat_response(json.dumps(action, ensure_ascii=False))[1]
    with _fake_llm_http_server(responder) as (base_url, requests):
        actor = actors_mod.OpenAICompatibleActor(
            actors_mod.TemplateActor(random.Random(7)),
            base_url,
            "test-model",
            timeout_sec=5,
            api_key="sk-secret-actor",
        )
        result = actor.choose_action(ctx)
        assert result == action
        assert actor.stats["llm_ok"] == 1
        assert actor.stats["fallback"] == 0

        request = requests[-1]
        assert request["method"] == "POST"
        assert request["path"] == "/v1/chat/completions"
        assert request["authorization"] == "Bearer sk-secret-actor"
        assert "application/json" in str(request["content_type"]).lower()
        body = request["body"]
        assert body["model"] == "test-model"
        assert body["temperature"] == 0.7
        assert body["max_tokens"] == 400
        messages = body["messages"]
        assert messages[0]["role"] == "system"
        assert "JSONのみ" in messages[0]["content"]
        assert "説明文は付けないでください" in messages[0]["content"]
        assert messages[1]["role"] == "user"
        assert json.loads(messages[1]["content"]) == ctx

        no_key = actors_mod.OpenAICompatibleActor(
            actors_mod.TemplateActor(random.Random(8)),
            base_url,
            "test-model",
            timeout_sec=5,
        )
        assert no_key.choose_action(ctx) == action
        assert requests[-1]["authorization"] is None


def test_OpenAICompatibleActorは不正応答やHTTPエラーでTemplateActorへフォールバックする() -> None:
    """不正 JSON・不正行動・HTTP500・256KiB 超は fallback を増やしてテンプレートへ戻る。"""
    from scenario_engine.world import actors as actors_mod

    ctx = WorldSimulator(part1_preset(seed=1)).build_context("player")
    expected = actors_mod.TemplateActor(random.Random(7)).choose_action(ctx)
    response: dict[str, Any] = {}

    def responder(request: dict[str, Any]) -> tuple[int, bytes]:
        return int(response["status"]), bytes(response["payload"])

    oversize_payload = b'{"choices":[]}' + b" " * (256 * 1024)
    assert len(oversize_payload) > 256 * 1024
    cases: list[tuple[str, int, bytes]] = [
        ("invalid_json", 200, _chat_response("not-json{")[1]),
        (
            "nonexistent_place",
            200,
            _chat_response(
                json.dumps(
                    {"kind": "talk", "place": "月面", "target": "minato"}, ensure_ascii=False
                )
            )[1],
        ),
        (
            "self_talk",
            200,
            _chat_response(
                json.dumps(
                    {"kind": "talk", "place": ctx["place"], "target": ctx["self"]["id"]},
                    ensure_ascii=False,
                )
            )[1],
        ),
        ("http_500", 500, b'{"error":"boom"}'),
        ("oversize", 200, oversize_payload),
    ]
    with _fake_llm_http_server(responder) as (base_url, requests):
        for label, status, payload in cases:
            response["status"] = status
            response["payload"] = payload
            actor = actors_mod.OpenAICompatibleActor(
                actors_mod.TemplateActor(random.Random(7)),
                base_url,
                "test-model",
                timeout_sec=5,
            )
            result = actor.choose_action(ctx)
            assert result == expected, label
            assert actor.stats["llm_ok"] == 0, label
            assert actor.stats["fallback"] == 1, label
        assert requests

    refused_actor = actors_mod.OpenAICompatibleActor(
        actors_mod.TemplateActor(random.Random(7)),
        _unused_local_llm_base_url(),
        "test-model",
        timeout_sec=1,
    )
    assert refused_actor.choose_action(ctx) == expected
    assert refused_actor.stats["llm_ok"] == 0
    assert refused_actor.stats["fallback"] == 1


def test_OpenAICompatibleActorはタイムアウトでもフォールバックする() -> None:
    """応答遅延はタイムアウトとして扱い fallback を増やす。"""
    from scenario_engine.world import actors as actors_mod

    ctx = WorldSimulator(part1_preset(seed=1)).build_context("player")
    expected = actors_mod.TemplateActor(random.Random(7)).choose_action(ctx)
    action = json.dumps(
        {"kind": "rest", "place": ctx["place"], "target": None},
        ensure_ascii=False,
    )

    def slow_responder(request: dict[str, Any]) -> tuple[int, bytes]:
        time.sleep(1.3)
        return _chat_response(action)

    with _fake_llm_http_server(slow_responder) as (base_url, _requests):
        actor = actors_mod.OpenAICompatibleActor(
            actors_mod.TemplateActor(random.Random(7)),
            base_url,
            "test-model",
            timeout_sec=1,
        )
        result = actor.choose_action(ctx)
        assert result == expected
        assert actor.stats["llm_ok"] == 0
        assert actor.stats["fallback"] == 1


def test_resolve_llm_configは既定と環境変数上書きと不正値フォールバックを守る(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """既定値・環境変数による上書き・不正値の既定フォールバックを検証する。"""
    from scenario_engine.world import actors as actors_mod

    keys = (
        "SCENARIO_LLM_BASE_URL",
        "SCENARIO_LLM_MODEL",
        "SCENARIO_LLM_TIMEOUT",
        "SCENARIO_LLM_API_KEY",
    )
    for key in keys:
        monkeypatch.delenv(key, raising=False)
    assert actors_mod.resolve_llm_config() == {
        "base_url": "http://127.0.0.1:1234/v1",
        "model": "",
        "timeout_sec": 60,
        "api_key": "",
    }

    monkeypatch.setenv("SCENARIO_LLM_BASE_URL", "http://127.0.0.1:4321/v1")
    monkeypatch.setenv("SCENARIO_LLM_MODEL", "local-model")
    monkeypatch.setenv("SCENARIO_LLM_TIMEOUT", "120")
    monkeypatch.setenv("SCENARIO_LLM_API_KEY", "secret-config-key")
    assert actors_mod.resolve_llm_config() == {
        "base_url": "http://127.0.0.1:4321/v1",
        "model": "local-model",
        "timeout_sec": 120,
        "api_key": "secret-config-key",
    }

    for bad_timeout in ("0", "601", "-1", "abc", "1.5", ""):
        monkeypatch.setenv("SCENARIO_LLM_TIMEOUT", bad_timeout)
        assert actors_mod.resolve_llm_config()["timeout_sec"] == 60
    for good_timeout, expected_timeout in (("1", 1), ("600", 600)):
        monkeypatch.setenv("SCENARIO_LLM_TIMEOUT", good_timeout)
        assert actors_mod.resolve_llm_config()["timeout_sec"] == expected_timeout

    monkeypatch.setenv("SCENARIO_LLM_BASE_URL", "not-a-url")
    config = actors_mod.resolve_llm_config()
    assert config["base_url"] == "http://127.0.0.1:1234/v1"
