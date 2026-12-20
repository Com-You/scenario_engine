"""1部シナリオデータの整合検査（フラグDAG・ローダ）を固定する。

検査は `_valid_templates` の無言ドロップに依存せず、生 JSON を直接読んで
fail-closed に判定する（H-3 第1段）。
"""

import json
import re
from pathlib import Path

import pytest

from scenario_engine.pool.context import ConditionContext
from scenario_engine.story import BeatPack, StoryRunner
from scenario_engine.world import WorldSimulator, part1_preset
from scenario_engine.world.models import CharacterDef
from scenario_engine.world.sim import (
    load_templates_with_info,
    normalized_flag_guard,
    normalized_requires,
)

_DATA_PATH = Path(__file__).resolve().parents[1] / "data" / "part1_dialogue.json"
_STORY_PATH = Path(__file__).resolve().parents[1] / "data" / "part1_story.json"
_STATE_LIMIT = 4096


def _situations() -> list[dict]:
    return json.loads(_DATA_PATH.read_text(encoding="utf-8"))["situations"]


def _story_declared_flags() -> set[str]:
    data = json.loads(_STORY_PATH.read_text(encoding="utf-8"))
    flags = set(data.get("initial_flags", [])) | set(data.get("external_flags", []))
    for beat in data.get("beats", []):
        flags |= set(beat.get("sets_flags", []))
    return flags


def _validate(
    situations: list[dict],
    characters: list[CharacterDef],
    extra_declared: set[str] | None = None,
) -> set[str]:
    """フラグの宣言・参照・到達性を検査し、参照されない宣言フラグを返す。

    Args:
        situations: 場面テンプレートの生データ。
        characters: 登場キャラクター（役割条件の判定に使う）。
        extra_declared: 実行時に合流する外部フラグ（story の initial/external/sets）。

    Returns:
        参照されていない宣言フラグの集合（dialogue データ由来のみ）。

    Raises:
        ValueError: id 重複、フラグ字段の型不正、未宣言フラグの参照、
            到達不能な場面がある場合、または状態数が上限を超えた場合。
    """
    ids: set[str] = set()
    dialogue_declared: set[str] = set()
    guards: dict[str, tuple[tuple[str, ...], tuple[str, ...], tuple[str, ...]]] = {}
    for situation in situations:
        sid = situation.get("id")
        if not isinstance(sid, str) or not sid:
            raise ValueError("id が不正です")
        if sid in ids:
            raise ValueError(f"id が重複しています: {sid}")
        ids.add(sid)
        sets_flag = situation.get("sets_flag")
        if sets_flag is not None:
            if not isinstance(sets_flag, str) or not sets_flag.strip():
                raise ValueError(f"{sid}: sets_flag が不正です")
            dialogue_declared.add(sets_flag)
        guards[sid] = normalized_flag_guard(situation)
    referenced = {flag for guard in guards.values() for group in guard for flag in group}
    declared = dialogue_declared | (extra_declared or set())
    unknown = referenced - declared
    if unknown:
        raise ValueError(f"未宣言のフラグ参照: {sorted(unknown)}")
    by_id = {s["id"]: s for s in situations}
    reachable: set[str] = set()
    for a in characters:
        for b in characters:
            if a.id == b.id:
                continue
            visited: set[frozenset[str]] = {frozenset()}
            queue: list[frozenset[str]] = [frozenset()]
            while queue:
                state = queue.pop()
                for sid, (requires_all, requires_any, forbids) in guards.items():
                    situation = by_id[sid]
                    a_role = situation.get("a_role")
                    if a_role and a.role != a_role:
                        continue
                    b_role = situation.get("b_role")
                    if b_role and b.role != b_role:
                        continue
                    if not set(requires_all) <= state:
                        continue
                    if requires_any and not set(requires_any) & state:
                        continue
                    if set(forbids) & state:
                        continue
                    reachable.add(sid)
                    sets_flag = situation.get("sets_flag")
                    next_state = state | {sets_flag} if sets_flag else state
                    if next_state not in visited:
                        visited.add(next_state)
                        if len(visited) > _STATE_LIMIT:
                            raise ValueError("到達性検査: 状態数が上限を超え未検証です")
                        queue.append(next_state)
    unreachable = ids - reachable
    if unreachable:
        raise ValueError(f"到達不能な場面: {sorted(unreachable)}")
    return dialogue_declared - referenced


def test_1部データのフラグ宣言と参照が閉じ全場面が到達可能() -> None:
    """生データの33場面が検証を通り、孤児フラグが無い。"""
    situations = _situations()
    orphans = _validate(situations, part1_preset(seed=0).characters, _story_declared_flags())
    assert len(situations) == 33
    assert orphans == set()


def test_ローダが1部データを全件読む() -> None:
    """無言ドロップが無いこと（パスと件数が生データと一致する）。"""
    situations = _situations()
    templates, info = load_templates_with_info(_DATA_PATH)
    assert info["path"] == str(_DATA_PATH.resolve())
    assert info["count"] == len(situations)
    assert len(templates) == len(situations)


def test_未宣言フラグの参照は検証で止まる() -> None:
    """陽性対照: 宣言の無い requires は fail-closed に検出される。"""
    situations = _situations() + [{"id": "broken", "requires_flag": "未宣言フラグ"}]
    with pytest.raises(ValueError, match="未宣言のフラグ参照"):
        _validate(situations, part1_preset(seed=0).characters)


def test_循環して到達不能な場面は検証で止まる() -> None:
    """陽性対照: 互いを前提にするだけで種が無い場面は到達不能として検出される。"""
    situations = _situations() + [
        {"id": "cycle_a", "requires_flag": "cycle_b", "sets_flag": "cycle_a"},
        {"id": "cycle_b", "requires_flag": "cycle_a", "sets_flag": "cycle_b"},
    ]
    with pytest.raises(ValueError, match="到達不能な場面"):
        _validate(situations, part1_preset(seed=0).characters)


@pytest.mark.parametrize(
    ("template", "expected"),
    [
        ({}, ()),
        ({"requires_flag": "A"}, ("A",)),
        ({"requires_all": ["A", "B"]}, ("A", "B")),
    ],
)
def test_requires正規化の決定表(template: dict, expected: tuple[str, ...]) -> None:
    """旧 requires_flag と requires_all は同じタプルへ正規化される。"""
    assert normalized_requires(template) == expected


@pytest.mark.parametrize(
    "template",
    [
        {"requires_flag": "A", "requires_all": ["A"]},
        {"requires_all": []},
        {"requires_all": ["A", "A"]},
        {"requires_all": ["A", 1]},
        {"requires_all": [""]},
        {"requires_all": ["A"] * 51},
        {"requires_all": ["x" * 101]},
        {"requires_flag": ""},
    ],
)
def test_requires正規化の不正入力は拒否(template: dict) -> None:
    """併記・空・重複・非文字列・上限超過は ValueError になる。"""
    with pytest.raises(ValueError):
        normalized_requires(template)


def test_1部データの関係条件は有効軸と既知トークンを参照する() -> None:
    """relationships の axis が有効軸、from/to が a/b または既知キャラIDである。"""
    settings = part1_preset(seed=0)
    axis_keys = {axis.key for axis in settings.axes if axis.enabled}
    char_ids = {c.id for c in settings.characters}
    for situation in _situations():
        for rel in situation.get("relationships", []):
            assert rel["axis"] in axis_keys, (situation["id"], rel)
            for token in (rel["from"], rel["to"]):
                assert token in {"a", "b"} or token in char_ids, (situation["id"], rel)


def test_実データの片思い場面はromanceの向きで排他に選ばれる() -> None:
    """実データの2場面が、向きに応じて片方だけ候補になる。"""
    scenes = [s for s in _situations() if s["id"].startswith("onesided_")]
    sim = WorldSimulator(part1_preset(seed=1), templates=scenes)
    sim.locations["player"] = "部室"
    sim.locations["sena"] = "部室"
    primary = sim.primary_key
    sim.feelings[("player", "sena", primary)] = 75
    sim.feelings[("sena", "player", primary)] = 75
    sim.feelings[("player", "sena", "romance")] = 60
    sim.feelings[("sena", "player", "romance")] = 10
    picked = sim._pick_template("player", "sena", False)
    assert picked is not None and picked[0]["id"] == "onesided_glance"
    picked = sim._pick_template("sena", "player", False)
    assert picked is not None and picked[0]["id"] == "onesided_oblivious"
    sim.feelings[("sena", "player", "romance")] = 60
    assert sim._pick_template("player", "sena", False) is None
    sim.feelings[("player", "sena", "romance")] = 10
    sim.feelings[("sena", "player", "romance")] = 10
    assert sim._pick_template("player", "sena", False) is None


@pytest.mark.parametrize(
    ("scene_id", "c_expected"),
    [("ensemble_debrief", "akagi"), ("ensemble_coach_note", "minato")],
)
def test_実データの群像場面はcが同席するときだけ選ばれる(scene_id: str, c_expected: str) -> None:
    """c が同席し帯域内なら選ばれ、c 不在なら候補外。効果は主ペアのみ。"""
    scene = next(s for s in _situations() if s["id"] == scene_id)
    sim = WorldSimulator(part1_preset(seed=2), templates=[scene])
    for cid in sim.characters:
        sim.locations[cid] = "部室"
    primary = sim.primary_key
    for a_id in sim.characters:
        for b_id in sim.characters:
            if a_id != b_id:
                sim.feelings[(a_id, b_id, primary)] = 78
    picked = sim._pick_template("player", "sena", False)
    assert picked is not None and picked[0]["id"] == scene_id
    outside = {
        key: value
        for key, value in sim.feelings.items()
        if key[0] not in ("player", "sena") or key[1] not in ("player", "sena")
    }
    episode = sim._interact("player", "sena", False)
    assert episode is not None
    assert episode.participants == ["player", "sena", c_expected]
    assert episode.witnesses == ["player", "sena", c_expected]
    assert {
        key: value
        for key, value in sim.feelings.items()
        if key[0] not in ("player", "sena") or key[1] not in ("player", "sena")
    } == outside
    for cid in sim.characters:
        if cid not in ("player", "sena"):
            sim.locations[cid] = "屋上"
    assert sim._pick_template("player", "sena", False) is None


def test_requires_romance_allowedは不許可ペアだけ候補から外す() -> None:
    """マーカー付きは相互許可ペアでだけ候補になり、既定は制約なし。"""
    template = {
        "id": "romance_gate",
        "label": "恋愛ゲート",
        "min_primary": 0,
        "max_primary": 100,
        "lines": [{"speaker": "a", "text": "……"}],
        "requires_romance_allowed": True,
    }
    sim = WorldSimulator(part1_preset(seed=1), templates=[template])
    assert sim._pick_template("player", "minato", False) is None
    assert sim._pick_template("minato", "player", False) is None
    assert sim._pick_template("player", "sena", False) is not None


def test_requires_romance_allowedの既定はfalseで型不正は落とす() -> None:
    """マーカー省略時は従来どおり選ばれ、bool 以外は無効として落ちる。"""
    base = {
        "id": "romance_gate",
        "label": "恋愛ゲート",
        "min_primary": 0,
        "max_primary": 100,
        "lines": [{"speaker": "a", "text": "……"}],
    }
    sim = WorldSimulator(part1_preset(seed=1), templates=[base])
    assert sim._pick_template("player", "minato", False) is not None
    bad = {**base, "requires_romance_allowed": 1}
    sim = WorldSimulator(part1_preset(seed=1), templates=[bad])
    assert all(t["id"] != "romance_gate" for t in sim.templates)


def test_恋愛文脈マーカーは3場面だけに付く() -> None:
    """マーカーは芽生え・誘い・告白に限定し、片思い場面には付けない。"""
    marked = {s["id"] for s in _situations() if s.get("requires_romance_allowed")}
    assert marked == {"romance_awakening", "date_invite", "confession"}


def test_narratorは1つの選択肢に最大1行で単独にならない() -> None:
    """全33場面の base と variants で、narrator は最大1行かつ a/b 行を伴う（L-3）。"""

    def violations(choices: list[list[dict]]) -> list[str]:
        found: list[str] = []
        for choice in choices:
            narrators = [line for line in choice if line.get("speaker") == "narrator"]
            if len(narrators) > 1:
                found.append("narrator が複数")
            if narrators and len(narrators) == len(choice):
                found.append("narrator 単独")
        return found

    situations = _situations()
    for situation in situations:
        choices = [situation["lines"], *situation.get("lines_variants", [])]
        assert violations(choices) == [], situation["id"]
    assert violations(
        [
            [
                {"speaker": "narrator", "text": "x"},
                {"speaker": "narrator", "text": "y"},
                {"speaker": "a", "text": "z"},
            ]
        ]
    ) == ["narrator が複数"]
    assert violations([[{"speaker": "narrator", "text": "x"}]]) == ["narrator 単独"]


def test_時間タグは設定済みの時間帯だけを重複なく指す() -> None:
    """time は slots のラベル集合に含まれ、重複せず、付与は台帳どおり。"""
    slots = set(part1_preset(seed=0).slots)
    tagged: set[str] = set()
    for situation in _situations():
        times = situation.get("time")
        if times is None:
            continue
        tagged.add(situation["id"])
        assert isinstance(times, list) and times, situation["id"]
        assert len(set(times)) == len(times), situation["id"]
        assert set(times) <= slots, situation["id"]
    assert tagged == {"post_match_promise"}


def test_場所タグの意図的な未指定は台帳どおり() -> None:
    """汎用挨拶系の4場面は全場所を意図して無タグにする。"""
    untagged = {s["id"] for s in _situations() if "places" not in s}
    assert untagged == {
        "greeting_first",
        "greeting_mid",
        "greeting_warm",
        "distant_smalltalk",
    }


def _unknown_placeholders(text: str, known: set[str]) -> list[str]:
    return [token for token in re.findall(r"\{([^{}]+)\}", text) if token not in known]


def test_台詞のプレースホルダは既知集合の部分集合() -> None:
    """全台詞の {…} が既知の差し込みトークンだけで、タイポは検出される。"""
    known = {
        "a",
        "b",
        "a_first",
        "b_first",
        "a_honorific",
        "b_honorific",
        "a_catch",
        "b_catch",
        "c",
        "c_first",
        "c_honorific",
        "c_catch",
        "place",
        "past_event",
    }
    for situation in _situations():
        for choice in [situation["lines"], *situation.get("lines_variants", [])]:
            for line in choice:
                assert _unknown_placeholders(line["text"], known) == [], situation["id"]
    assert _unknown_placeholders("{a_speach}", known) == ["a_speach"]


_BANDS = [
    ("疎遠", 0, 19),
    ("顔見知り", 20, 39),
    ("仲間", 40, 59),
    ("信頼", 60, 79),
    ("絆", 80, 100),
]


def _bands_of(low: int, high: int) -> set[str]:
    return {name for name, start, end in _BANDS if low <= end and start <= high}


def test_帯域表は0から100を隙間なく覆う() -> None:
    """帯域の境界が連続し、0 と 100 を含む。"""
    assert _BANDS[0][1] == 0
    assert _BANDS[-1][2] == 100
    for (_, _, end), (_, start, _) in zip(_BANDS, _BANDS[1:], strict=False):
        assert start == end + 1


def test_全場面がいずれかの帯域に属し各帯域に場面がある() -> None:
    """各場面の帯域名が空でなく、5帯域すべてに場面がある。"""
    covered: set[str] = set()
    for situation in _situations():
        low = situation.get("min_primary", 0)
        high = situation.get("max_primary", 100)
        names = _bands_of(low, high)
        assert names, situation["id"]
        covered |= names
    assert covered == {name for name, _, _ in _BANDS}


def test_effects_by_axisは有効軸だけを指す() -> None:
    """無効軸への効果は警告の対象になるため、1部データには置かない。"""
    enabled = {axis.key for axis in part1_preset(seed=0).axes if axis.enabled}
    for situation in _situations():
        assert set(situation.get("effects_by_axis", {})) <= enabled, situation["id"]


def test_requires_allは全フラグが揃ったときだけ候補になる() -> None:
    """A のみでは候補にならず、A と B が揃うと選ばれる。"""
    template = {
        "id": "gated",
        "label": "前提付き",
        "min_primary": 0,
        "max_primary": 100,
        "lines": [{"speaker": "a", "text": "やあ"}],
        "requires_all": ["A", "B"],
    }
    sim = WorldSimulator(part1_preset(seed=1), templates=[template])
    pair = sim._pair_key("player", "sena")
    sim.flags.setdefault(pair, set()).add("A")
    assert sim._pick_template("player", "sena", False) is None
    sim.flags[pair].add("B")
    picked = sim._pick_template("player", "sena", False)
    assert picked is not None
    assert picked[0]["id"] == "gated"


def test_1部ストーリーのbeat_packが読めinner行を2つ持つ() -> None:
    """data/part1_story.json が BeatPack として読め、心の声が2行ある。"""
    data = json.loads(_STORY_PATH.read_text(encoding="utf-8"))
    pack = BeatPack.from_dict(data)
    assert len(pack.beats) == 16
    inner = [line for beat in pack.beats for line in beat.lines if line.inner]
    assert len(inner) == 2


def _drive_story(victory: bool, place: str = "部室", minato_trust: int = 50) -> list[str]:
    """1部ストーリーを tick 順に進め、発火した Beat ID を返す。"""
    pack = BeatPack.from_dict(json.loads(_STORY_PATH.read_text(encoding="utf-8")))
    runner = StoryRunner(pack)
    if victory:
        runner.set_external_flag("決勝勝利")
    fired: list[str] = []

    def apply_effect(from_id: str, to_id: str, axis: str, delta: int) -> dict:
        return {
            "from": from_id,
            "to": to_id,
            "axis": axis,
            "delta": delta,
            "before": 50,
            "after": 50 + delta,
        }

    for tick in range(80):
        ctx = ConditionContext(
            feelings={("player", "minato", "trust"): minato_trust},
            place=place,
            flags=set(runner.state.flags),
            participants_here={"player", "minato", "sena", "akagi", "kurogane_jr"},
            tick=tick,
        )
        beat = runner.next_beat(ctx)
        if beat is None:
            continue
        runner.fire(beat.id, ctx, apply_effect=apply_effect)
        fired.append(beat.id)
        if runner.state.finished:
            break
    return fired


def test_1部ストーリーは勝利と敗北の両エンディングに到達できる() -> None:
    """external の有無で勝利/敗北の ending に分かれ、日常は決勝前に閉じる。"""
    win = _drive_story(victory=True)
    lose = _drive_story(victory=False)
    assert win[-1] == "p1_13_ending_win"
    assert lose[-1] == "p1_14_ending_lose"
    assert "p1_10_victory" in win
    assert "p1_11_defeat" in lose
    assert win.index("p1_15_daily_practice") < win.index("p1_08_final_prep")
    assert lose.index("p1_15_daily_practice") < lose.index("p1_08_final_prep")


def test_1部ストーリーの屋上ボーナスは関係値で決まる() -> None:
    """屋上かつ信頼46以上でだけ屋上ボーナスが発火する。"""
    assert "p1_16_rooftop_bonus" in _drive_story(victory=True, place="屋上", minato_trust=50)
    assert "p1_16_rooftop_bonus" not in _drive_story(victory=True, place="屋上", minato_trust=10)


@pytest.mark.parametrize(
    ("template", "expected"),
    [
        ({}, ((), (), ())),
        ({"requires_flag": "A"}, (("A",), (), ())),
        ({"requires_all": ["A", "B"]}, (("A", "B"), (), ())),
        ({"requires_any": ["C"]}, ((), ("C",), ())),
        ({"forbids": ["D"]}, ((), (), ("D",))),
        ({"requires_flag": "A", "requires_any": ["C"]}, (("A",), ("C",), ())),
        (
            {"requires_all": ["A", "B"], "requires_any": ["C"], "forbids": ["D"]},
            (("A", "B"), ("C",), ("D",)),
        ),
    ],
)
def test_flag_guard正規化の決定表(
    template: dict, expected: tuple[tuple[str, ...], tuple[str, ...], tuple[str, ...]]
) -> None:
    """requires_all / requires_any / forbids が個別に正規化される。"""
    assert normalized_flag_guard(template) == expected


@pytest.mark.parametrize(
    "template",
    [
        {"requires_all": ["A"], "forbids": ["A"]},
        {"requires_any": ["A"], "forbids": ["A"]},
        {"requires_any": []},
        {"forbids": []},
        {"requires_any": ["A", "A"]},
        {"forbids": ["A", 1]},
        {"forbids": "A"},
        {"requires_any": ["A"] * 51},
        {"forbids": ["x" * 101]},
    ],
)
def test_flag_guard正規化の不正入力は拒否(template: dict) -> None:
    """充足不能な重なり・空・重複・非文字列・文字列・上限超過は ValueError。"""
    with pytest.raises(ValueError):
        normalized_flag_guard(template)


@pytest.mark.parametrize(
    ("available", "expected"),
    [
        (set(), False),
        ({"A"}, False),
        ({"A", "B"}, True),
        ({"A", "C"}, True),
        ({"A", "B", "C"}, True),
        ({"A", "D"}, False),
        ({"A", "B", "D"}, False),
        ({"A", "B", "C", "D"}, False),
        ({"B", "C"}, False),
    ],
)
def test_実行時ゲートはallとanyのANDでforbidsを除外する(
    available: set[str], expected: bool
) -> None:
    """requires_all ∧ requires_any ∧ ¬forbids の全列を固定する。"""
    template = {
        "id": "guard",
        "label": "条件付き",
        "min_primary": 0,
        "max_primary": 100,
        "lines": [{"speaker": "a", "text": "やあ"}],
        "requires_all": ["A"],
        "requires_any": ["B", "C"],
        "forbids": ["D"],
    }
    sim = WorldSimulator(part1_preset(seed=1), templates=[template])
    pair = sim._pair_key("player", "sena")
    sim.flags[pair] = set(available)
    picked = sim._pick_template("player", "sena", False)
    assert (picked is not None) is expected


def test_到達性検査はforbidsで唯一の経路が塞がれると赤くなる() -> None:
    """陽性対照: F 経由でしか G を得られないのに T が F を禁止する場合、到達不能。"""
    situations: list[dict] = [
        {"id": "seed_f", "sets_flag": "F"},
        {"id": "make_g", "requires_flag": "F", "sets_flag": "G"},
        {"id": "late", "requires_flag": "G", "forbids": ["F"]},
    ]
    with pytest.raises(ValueError, match="到達不能な場面"):
        _validate(situations, part1_preset(seed=0).characters)


def test_到達性検査は代替経路があれば通す() -> None:
    """陰性対照: G の別経路があれば F を禁止しても到達可能。"""
    situations: list[dict] = [
        {"id": "seed_f", "sets_flag": "F"},
        {"id": "make_g", "requires_flag": "F", "sets_flag": "G"},
        {"id": "seed_g", "sets_flag": "G"},
        {"id": "late", "requires_flag": "G", "forbids": ["F"]},
    ]
    assert _validate(situations, part1_preset(seed=0).characters) == set()


def test_到達性検査は状態数上限を超えると未検証で止まる() -> None:
    """上限で黙って合格せず、未検証として例外にする。"""
    situations = [{"id": f"s{i}", "sets_flag": f"f{i}"} for i in range(13)]
    with pytest.raises(ValueError, match="未検証"):
        _validate(situations, part1_preset(seed=0).characters)


def test_storyのexternalフラグはdialogueの前提として全ペアで使える() -> None:
    """story の external を注入すると dialogue の requires_all が全ペアで解放される。"""
    template = {
        "id": "chapter_gate",
        "label": "章ゲート",
        "min_primary": 0,
        "max_primary": 100,
        "lines": [{"speaker": "a", "text": "やあ"}],
        "requires_all": ["決勝勝利"],
    }
    pack = BeatPack.from_dict(
        {
            "beats": [{"id": "ending", "kind": "ending"}],
            "external_flags": ["決勝勝利"],
        }
    )
    sim = WorldSimulator(part1_preset(seed=1), templates=[template], story=StoryRunner(pack))
    assert sim._pick_template("player", "sena", False) is None
    sim.set_external_flag("決勝勝利")
    assert sim._pick_template("player", "sena", False) is not None
    assert sim._pick_template("sena", "minato", False) is not None
    assert "決勝勝利" in sim._pair_context("player", "sena").flags


def _directional_template() -> dict:
    return {
        "id": "onesided",
        "label": "片思い",
        "min_primary": 0,
        "max_primary": 100,
        "lines": [{"speaker": "a", "text": "……"}],
        "relationships": [{"from": "a", "to": "b", "axis": "affinity", "min": 60}],
    }


def test_relationship条件は向き付きで評価される() -> None:
    """a→b が高いときだけ発火し、b→a が低ければ逆方向では発火しない。"""
    sim = WorldSimulator(part1_preset(seed=1), templates=[_directional_template()])
    sim.feelings[("player", "sena", "affinity")] = 80
    sim.feelings[("sena", "player", "affinity")] = 10
    assert sim._pick_template("player", "sena", False) is not None
    assert sim._pick_template("sena", "player", False) is None


def test_relationship条件は複数件をANDで評価する() -> None:
    """1件でも不成立なら候補にならない。"""
    template = _directional_template()
    template["relationships"] = [
        {"from": "a", "to": "b", "axis": "affinity", "min": 60},
        {"from": "b", "to": "a", "axis": "trust", "max": 40},
    ]
    sim = WorldSimulator(part1_preset(seed=1), templates=[template])
    sim.feelings[("player", "sena", "affinity")] = 80
    sim.feelings[("sena", "player", "trust")] = 30
    assert sim._pick_template("player", "sena", False) is not None
    sim.feelings[("sena", "player", "trust")] = 70
    assert sim._pick_template("player", "sena", False) is None


def test_relationship条件の境界はminとmaxを含む() -> None:
    """min/max ちょうどは成立し、外側は不成立。"""
    template = _directional_template()
    template["relationships"] = [
        {"from": "player", "to": "sena", "axis": "affinity", "min": 40, "max": 60}
    ]
    sim = WorldSimulator(part1_preset(seed=1), templates=[template])
    for value, expected in ((39, False), (40, True), (60, True), (61, False)):
        sim.feelings[("player", "sena", "affinity")] = value
        assert (sim._pick_template("player", "sena", False) is not None) is expected


def test_relationship条件の不正はテンプレートから外される() -> None:
    """空リスト・未知キー・min>max・from欠落は無効として落ちる。"""
    bad_conditions = [
        [],
        [{"from": "a", "to": "b", "axis": "affinity", "bogus": 1}],
        [{"from": "a", "to": "b", "axis": "affinity", "min": 60, "max": 20}],
        [{"to": "b", "axis": "affinity", "min": 1}],
    ]
    for relationships in bad_conditions:
        template = _directional_template()
        template["relationships"] = relationships
        sim = WorldSimulator(part1_preset(seed=1), templates=[template])
        assert all(t["id"] != "onesided" for t in sim.templates)
