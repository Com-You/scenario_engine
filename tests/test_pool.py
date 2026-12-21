"""候補プール・条件評価・保留キュー・effects の契約テスト（contract.md §10）。"""

import json
from collections.abc import Callable
from pathlib import Path

import pytest

from scenario_engine.pool.candidate import Candidate, CandidateError
from scenario_engine.pool.conditions import ConditionError
from scenario_engine.pool.context import ConditionContext
from scenario_engine.pool.effects import apply_candidate_effects
from scenario_engine.pool.pending import PendingQueue
from scenario_engine.pool.pool import CandidatePool, load_candidates

_TWENTY_TAGS = [f"t{i}" for i in range(20)]
_TWENTY_ONE_TAGS = [f"t{i}" for i in range(21)]
_FIFTY_FLAGS = [f"f{i}" for i in range(50)]
_FIFTY_ONE_FLAGS = [f"f{i}" for i in range(51)]
_FIFTY_LINES = [{"speaker": "a", "text": "x"}] * 50
_FIFTY_ONE_LINES = [{"speaker": "a", "text": "x"}] * 51
_FIFTY_ONE_EFFECTS = dict.fromkeys([f"ax{i}" for i in range(51)], 1)

_DECISION_CONDITIONS = {
    "place_any_of": ["部室", "屋上"],
    "time_any_of": ["放課後", "昼休み"],
    "flags_all": ["met", "trusted"],
    "flags_any": ["brave", "kind"],
    "last_event_kind": "talk",
}


def _candidate_data(**overrides: object) -> dict[str, object]:
    data: dict[str, object] = {
        "id": "c1",
        "participants": ["alice", "bob"],
        "lines": [{"speaker": "a", "text": "こんにちは"}],
    }
    data.update(overrides)
    return data


def _candidate(**overrides: object) -> Candidate:
    return Candidate.from_dict(_candidate_data(**overrides))


def _pool_with_ids(*ids: str) -> CandidatePool:
    return CandidatePool([_candidate(id=cid) for cid in ids])


def _filter_with_conditions(conditions: dict[str, object]) -> None:
    CandidatePool([_candidate(conditions=conditions)]).filter_explained(ConditionContext())


def _json_file(text: str) -> Callable[[Path], Path]:
    def create(tmp_path: Path) -> Path:
        path = tmp_path / "candidates.json"
        path.write_text(text, encoding="utf-8")
        return path

    return create


def _binary_file(data: bytes) -> Callable[[Path], Path]:
    def create(tmp_path: Path) -> Path:
        path = tmp_path / "candidates.json"
        path.write_bytes(data)
        return path

    return create


_CANDIDATE_JSON = (
    '{"id": "c1", "participants": ["alice"], "lines": [{"speaker": "a", "text": "x"}]}'
)
_LOAD_INVALID_CASES = [
    pytest.param(_json_file('{"candidates": [], "extra": 1}'), id="未知トップレベルキー"),
    pytest.param(_json_file('[{"id": "c1"}]'), id="トップレベルが配列"),
    pytest.param(_json_file('{"items": []}'), id="candidates欠落"),
    pytest.param(_json_file("{not json"), id="壊れたJSON"),
    pytest.param(
        _json_file('{"candidates": [' + _CANDIDATE_JSON + ", " + _CANDIDATE_JSON + "]}"),
        id="重複ID",
    ),
    pytest.param(
        _json_file(
            '{"candidates": [{"id": "c1", "participants": ["alice"], '
            '"lines": [{"speaker": "a", "text": "x"}], "bogus": 1}]}'
        ),
        id="候補の未知フィールド",
    ),
    pytest.param(
        _json_file('{"candidates": [{"id": 5, "participants": ["alice"], "lines": []}]}'),
        id="候補の型不正",
    ),
    pytest.param(_binary_file(b'{"candidates": [{"id": "\xff"}]}'), id="不正UTF8"),
    pytest.param(_json_file('{"candidates": []' + " " * (1024 * 1024 + 1) + "}"), id="サイズ超過"),
]


def test_空プールはフィルタでも空() -> None:
    """空のプールは filter/filter_explained でも空を返し、例外にしない。"""
    pool = CandidatePool()
    result = pool.filter_explained(ConditionContext())
    assert result.selected == []
    assert result.rejected == {}
    assert result.truncated == []
    assert pool.filter(ConditionContext()) == []
    assert pool.all() == []


def test_保留キュー_プールへ自動追加しない() -> None:
    """保留キューを承認してもプールへ自動追加されず、追加は呼び出し側の責務。"""
    queue = PendingQueue()
    pool = CandidatePool()
    item = queue.enqueue({"place": "部室"}, "候補なし")
    assert item is not None
    resolved = queue.resolve(item["id"], "approved")
    assert resolved["status"] == "approved"
    assert pool.all() == []
    pool.add(_candidate(id="manual"))
    assert [c.id for c in pool.all()] == ["manual"]


def test_フィルタ_クールダウン境界_残0は可で残1は不可() -> None:
    """cooldown は残り0で可、残り1で不可。未使用は冷却中でも可。"""
    pool = CandidatePool([_candidate(id="used", cooldown=3), _candidate(id="fresh", cooldown=100)])
    pool.mark_used("used", 10)
    ready = pool.filter_explained(ConditionContext(tick=13))
    assert [c.id for c in ready.selected] == ["fresh", "used"]
    cooling = pool.filter_explained(ConditionContext(tick=12))
    assert [c.id for c in cooling.selected] == ["fresh"]
    assert cooling.rejected == {"used": "cooldown:1"}


def test_フィルタ_混合集合で冷却中だけ除外される() -> None:
    """冷却中・冷却明け・未使用が混在しても、除外されるのは冷却中だけ。"""
    pool = CandidatePool(
        [
            _candidate(id="c1", cooldown=5),
            _candidate(id="c2", cooldown=5),
            _candidate(id="c3", cooldown=0),
        ]
    )
    pool.mark_used("c1", 3)
    pool.mark_used("c2", 0)
    result = pool.filter_explained(ConditionContext(tick=5))
    assert [c.id for c in result.selected] == ["c2", "c3"]
    assert result.rejected == {"c1": "cooldown:3"}


def test_フィルタ_statusと使用回数で除外される() -> None:
    """disabled/retired と max_uses 到達済みは除外され、残り1回は残る。"""
    pool = CandidatePool(
        [
            _candidate(id="active"),
            _candidate(id="disabled", status="disabled"),
            _candidate(id="retired", status="retired"),
            _candidate(id="used", max_uses=2),
            _candidate(id="one_left", max_uses=2),
        ]
    )
    pool.mark_used("used", 0)
    pool.mark_used("used", 1)
    pool.mark_used("one_left", 0)
    result = pool.filter_explained(ConditionContext())
    assert [c.id for c in result.selected] == ["active", "one_left"]
    assert result.rejected == {
        "disabled": "status:disabled",
        "retired": "status:retired",
        "used": "used_up:2/2",
    }


def test_mark_used_使用回数と最終使用tickを更新する() -> None:
    """mark_used は used_count を加算し、最終使用 tick を最新値へ更新してコピーを返す。"""
    pool = CandidatePool([_candidate(id="c1")])
    assert pool.last_used("c1") is None
    first = pool.mark_used("c1", 3)
    assert first.used_count == 1
    assert pool.last_used("c1") == 3
    second = pool.mark_used("c1", 7)
    assert second.used_count == 2
    assert pool.last_used("c1") == 7
    stored = pool.get("c1")
    assert stored is not None
    assert stored.used_count == 2
    second.effects["affinity"] = 99
    stored = pool.get("c1")
    assert stored is not None
    assert stored.effects == {}
    with pytest.raises(CandidateError):
        pool.mark_used("c1", -1)
    with pytest.raises(CandidateError):
        pool.mark_used("c1", True)


@pytest.mark.parametrize(
    ("value", "selected_ids", "rejected"),
    [
        (19, [], {"c1": "conditions"}),
        (20, ["c1"], {}),
        (80, ["c1"], {}),
        (81, [], {"c1": "conditions"}),
    ],
)
def test_条件の関係値範囲_下端と上端は含み外側は外れる(
    value: int, selected_ids: list[str], rejected: dict[str, str]
) -> None:
    """relationship 条件は min/max を両端含みで比較し、外側は不成立。"""
    candidate = _candidate(
        conditions={
            "relationship": {"from": "a", "to": "b", "axis": "affinity", "min": 20, "max": 80}
        }
    )
    pool = CandidatePool([candidate])
    result = pool.filter_explained(ConditionContext(feelings={("alice", "bob", "affinity"): value}))
    assert [c.id for c in result.selected] == selected_ids
    assert result.rejected == rejected


@pytest.mark.parametrize(
    ("place", "time_label", "flags", "last_event_kind", "selected_ids"),
    [
        ("部室", "放課後", {"met", "trusted", "brave"}, "talk", ["c1"]),
        ("屋上", "昼休み", {"met", "trusted", "kind"}, "talk", ["c1"]),
        ("教室", "放課後", {"met", "trusted", "brave"}, "talk", []),
        ("部室", "朝", {"met", "trusted", "brave"}, "talk", []),
        ("部室", "放課後", {"met", "brave"}, "talk", []),
        ("部室", "放課後", {"met", "trusted", "rude"}, "talk", []),
        ("部室", "放課後", {"met", "trusted", "brave"}, "rest", []),
        ("部室", "放課後", {"met", "trusted", "brave"}, None, []),
    ],
)
def test_条件の決定表_場所と時間窓とフラグと直前イベント(
    place: str,
    time_label: str,
    flags: set[str],
    last_event_kind: str | None,
    selected_ids: list[str],
) -> None:
    """place/time/flags_all/flags_any/last_event は AND で全成立時のみ通過する。"""
    pool = CandidatePool([_candidate(conditions=_DECISION_CONDITIONS)])
    ctx = ConditionContext(
        place=place, time_label=time_label, flags=flags, last_event_kind=last_event_kind
    )
    assert [c.id for c in pool.filter_explained(ctx).selected] == selected_ids


@pytest.mark.parametrize(
    ("participants_here", "tick", "selected_ids"),
    [
        ({"alice", "bob"}, 5, ["c1"]),
        ({"alice", "bob", "carol"}, 5, ["c1"]),
        ({"alice"}, 5, []),
        (set(), 5, []),
        ({"alice", "bob"}, 4, []),
        ({"alice", "bob"}, 6, ["c1"]),
    ],
)
def test_条件_全員同席とmin_tickの境界(
    participants_here: set[str], tick: int, selected_ids: list[str]
) -> None:
    """all_participants_here は部分集合判定、min_tick は >= の境界で判定する。"""
    pool = CandidatePool([_candidate(conditions={"all_participants_here": True, "min_tick": 5})])
    ctx = ConditionContext(participants_here=participants_here, tick=tick)
    assert [c.id for c in pool.filter_explained(ctx).selected] == selected_ids


@pytest.mark.parametrize(
    ("participants_here", "selected_ids"),
    [
        ({"alice", "bob"}, []),
        ({"alice", "bob", "carol"}, []),
        ({"alice"}, ["c1"]),
        (set(), ["c1"]),
    ],
)
def test_条件_全員同席の否定_揃っていないときのみ成立(
    participants_here: set[str], selected_ids: list[str]
) -> None:
    """all_participants_here: false は「全員同席していない」の否定条件として判定する。"""
    pool = CandidatePool([_candidate(conditions={"all_participants_here": False})])
    ctx = ConditionContext(participants_here=participants_here)
    assert [c.id for c in pool.filter_explained(ctx).selected] == selected_ids


@pytest.mark.parametrize(
    ("feelings", "selected_ids"),
    [
        ({}, []),
        ({("bob", "alice", "affinity"): 50}, []),
        ({("alice", "bob", "affinity"): 0}, ["c1"]),
        ({("alice", "bob", "affinity"): 50}, ["c1"]),
        ({("alice", "bob", "affinity"): 100}, ["c1"]),
    ],
)
def test_関係値の欠測は条件不成立(
    feelings: dict[tuple[str, str, str], int], selected_ids: list[str]
) -> None:
    """relationship 条件はキー欠測・方向違いでは不成立、範囲内の実値なら成立する。"""
    candidate = _candidate(
        conditions={
            "relationship": {"from": "a", "to": "b", "axis": "affinity", "min": 0, "max": 100}
        }
    )
    pool = CandidatePool([candidate])
    result = pool.filter_explained(ConditionContext(feelings=feelings))
    assert [c.id for c in result.selected] == selected_ids


def test_フィルタ_条件と場所と時間窓で絞り込む() -> None:
    """location/time_window/conditions のいずれかが合わない候補は理由付きで除外される。"""
    pool = CandidatePool(
        [
            _candidate(
                id="a_ok", location="部室", time_window=["放課後"], conditions={"min_tick": 1}
            ),
            _candidate(id="b_place", location="屋上"),
            _candidate(id="c_time", time_window=["朝"]),
            _candidate(id="d_cond", conditions={"min_tick": 99}),
            _candidate(id="e_free"),
        ]
    )
    ctx = ConditionContext(place="部室", time_label="放課後", tick=5)
    result = pool.filter_explained(ctx)
    assert [c.id for c in result.selected] == ["a_ok", "e_free"]
    assert result.rejected == {
        "b_place": "location:部室",
        "c_time": "time_window:放課後",
        "d_cond": "conditions",
    }
    assert [c.id for c in pool.filter(ctx)] == ["a_ok", "e_free"]


def test_フィルタ_上限で切り捨てが記録される() -> None:
    """limit を超えた有効候補は truncated に ID昇順で記録され、selected は先頭優先。"""
    pool = _pool_with_ids("c00", "c01", "c02", "c03", "c04")
    result = pool.filter_explained(ConditionContext(), limit=3)
    assert [c.id for c in result.selected] == ["c00", "c01", "c02"]
    assert result.truncated == ["c03", "c04"]
    assert result.rejected == {}
    assert pool.filter_explained(ConditionContext(), limit=50).truncated == []


def test_フィルタ_除外理由がID昇順で記録される() -> None:
    """挿入順に関係なく rejected は ID昇順で並ぶ。"""
    pool = CandidatePool(
        [
            _candidate(id="z", status="disabled"),
            _candidate(id="a", location="屋上"),
            _candidate(id="m", conditions={"min_tick": 99}),
            _candidate(id="b_ok"),
        ]
    )
    result = pool.filter_explained(ConditionContext(place="部室"))
    assert list(result.rejected) == ["a", "m", "z"]
    assert [c.id for c in result.selected] == ["b_ok"]


@pytest.mark.parametrize("limit", [0, 51])
def test_フィルタ_limitの境界_1と50は可で0と51は拒否(limit: int) -> None:
    """limit は 1〜50。境界の 1/50 は通り、0/51 は CandidateError。"""
    pool = _pool_with_ids("c1")
    ctx = ConditionContext()
    assert len(pool.filter_explained(ctx, limit=1).selected) == 1
    assert len(pool.filter_explained(ctx, limit=50).selected) == 1
    with pytest.raises(CandidateError):
        pool.filter_explained(ctx, limit=limit)


def test_mark_used_未知IDはKeyError() -> None:
    """未知 ID の mark_used は KeyError。get/last_used は None を返す。"""
    pool = _pool_with_ids("c1")
    with pytest.raises(KeyError):
        pool.mark_used("missing", 1)
    assert pool.get("missing") is None
    assert pool.last_used("missing") is None
    stored = pool.get("c1")
    assert stored is not None
    assert stored.used_count == 0


def test_プールのアクセサは内部状態を露出しない() -> None:
    """get/all/mark_used の返り値は深いコピーで、外からの変更が内部に影響しない。"""
    pool = CandidatePool([_candidate(id="c1", effects={"affinity": 5}, tags=["t1"])])
    got = pool.get("c1")
    assert got is not None
    got.effects["affinity"] = 999
    got.tags.append("injected")
    internal = pool.get("c1")
    assert internal is not None
    assert internal.effects == {"affinity": 5}
    assert internal.tags == ["t1"]
    listed = pool.all()
    listed[0].effects["affinity"] = -999
    listed[0].tags.append("via_all")
    internal = pool.get("c1")
    assert internal is not None
    assert internal.effects == {"affinity": 5}
    assert internal.tags == ["t1"]
    used = pool.mark_used("c1", 1)
    used.effects["affinity"] = 42
    used.tags.append("via_mark")
    internal = pool.get("c1")
    assert internal is not None
    assert internal.effects == {"affinity": 5}
    assert internal.tags == ["t1"]


def test_候補のJSON往復と未知キー拒否() -> None:
    """to_dict/from_dict が往復し、未知フィールドと未知条件キーは拒否される。"""
    full: dict[str, object] = {
        "id": "c1",
        "participants": ["alice", "bob"],
        "lines": [{"speaker": "a", "text": "台詞"}, {"speaker": "narrator", "text": "地の文"}],
        "location": "部室",
        "time_window": ["放課後"],
        "conditions": {"min_tick": 1},
        "effects": {"affinity": 5},
        "effects_reverse": {"affinity": -3},
        "sets_flags": ["f1"],
        "cooldown": 2,
        "used_count": 1,
        "max_uses": 5,
        "tags": ["t1"],
        "slot": "evening_talk",
        "status": "active",
        "weight": 3,
    }
    candidate = Candidate.from_dict(full)
    assert candidate.to_dict() == full
    assert Candidate.from_dict(candidate.to_dict()).to_dict() == full
    restored = Candidate.from_dict(_candidate_data()).to_dict()
    assert restored["location"] is None
    assert restored["time_window"] is None
    assert restored["conditions"] == {}
    assert restored["effects"] == {}
    assert restored["effects_reverse"] == {}
    assert restored["sets_flags"] == []
    assert restored["cooldown"] == 0
    assert restored["used_count"] == 0
    assert restored["max_uses"] is None
    assert restored["tags"] == []
    assert restored["slot"] == "field_talk"
    assert restored["status"] == "active"
    assert restored["weight"] == 1
    with pytest.raises(CandidateError):
        Candidate.from_dict({**full, "unknown_field": 1})
    with pytest.raises(ConditionError):
        _filter_with_conditions({"unknown_condition": 1})


_INVALID_OVERRIDES: list[dict[str, object]] = [
    {"id": ""},
    {"id": "   "},
    {"id": "x" * 101},
    {"id": 5},
    {"participants": []},
    {"participants": ["alice", "bob", "carol", "dave", "erin"]},
    {"participants": ["alice", "alice"]},
    {"participants": ["alice", ""]},
    {"participants": "alice"},
    {"lines": []},
    {"lines": [{"speaker": "a", "text": ""}]},
    {"lines": [{"speaker": "a", "text": "x" * 2001}]},
    {"lines": [{"speaker": "carol", "text": "x"}]},
    {"lines": [{"speaker": "a"}]},
    {"lines": _FIFTY_ONE_LINES},
    {"location": ""},
    {"location": "x" * 201},
    {"time_window": []},
    {"time_window": ["a", "a"]},
    {"effects": {"affinity": True}},
    {"effects": {"affinity": 1001}},
    {"effects": {"affinity": -1001}},
    {"effects": {"": 1}},
    {"effects": _FIFTY_ONE_EFFECTS},
    {"effects_reverse": {"affinity": 1001}},
    {"cooldown": -1},
    {"cooldown": 10001},
    {"cooldown": True},
    {"used_count": -1},
    {"used_count": True},
    {"max_uses": 0},
    {"max_uses": 10001},
    {"max_uses": True},
    {"sets_flags": ["a", "a"]},
    {"sets_flags": [""]},
    {"sets_flags": _FIFTY_ONE_FLAGS},
    {"tags": ["a", "a"]},
    {"tags": [""]},
    {"tags": _TWENTY_ONE_TAGS},
    {"slot": ""},
    {"slot": "x" * 101},
    {"status": "unknown"},
    {"weight": 0},
    {"weight": -1},
    {"weight": 1001},
    {"weight": True},
]


@pytest.mark.parametrize("overrides", _INVALID_OVERRIDES)
def test_候補の型検証_境界と不正値(overrides: dict[str, object]) -> None:
    """上限ちょうどは受理され、上限超過・型不正・bool の int 代用は拒否される。"""
    assert _candidate(id="x" * 100).id == "x" * 100
    assert _candidate(effects={"affinity": 1000}).effects == {"affinity": 1000}
    assert _candidate(effects={"affinity": -1000}).effects == {"affinity": -1000}
    assert _candidate(cooldown=0).cooldown == 0
    assert _candidate(cooldown=10000).cooldown == 10000
    assert _candidate(max_uses=1).max_uses == 1
    assert _candidate(max_uses=10000).max_uses == 10000
    assert _candidate(weight=1).weight == 1
    assert _candidate(weight=1000).weight == 1000
    assert _candidate(tags=_TWENTY_TAGS).tags == _TWENTY_TAGS
    assert _candidate(sets_flags=_FIFTY_FLAGS).sets_flags == _FIFTY_FLAGS
    assert len(_candidate(lines=_FIFTY_LINES).lines) == 50
    with pytest.raises(CandidateError):
        _candidate(**overrides)


def test_participantsは3人から4人まで受理し5人は拒否する() -> None:
    """participants の上限は4人。3人・4人は受理され、5人は CandidateError。"""
    assert _candidate(participants=["alice", "bob", "carol"]).participants == [
        "alice",
        "bob",
        "carol",
    ]
    assert _candidate(participants=["alice", "bob", "carol", "dave"]).participants == [
        "alice",
        "bob",
        "carol",
        "dave",
    ]
    with pytest.raises(CandidateError):
        _candidate(participants=["alice", "bob", "carol", "dave", "erin"])


def test_話者トークンはparticipants人数まで有効で範囲外は拒否する() -> None:
    """話者 a..d はそれぞれ1..4人の参加者に対応し、範囲外トークンは CandidateError。"""
    _candidate(participants=["alice"], lines=[{"speaker": "a", "text": "x"}])
    _candidate(
        participants=["alice", "bob"],
        lines=[{"speaker": "b", "text": "x"}],
    )
    _candidate(
        participants=["alice", "bob", "carol"],
        lines=[{"speaker": "c", "text": "x"}],
    )
    four = _candidate(
        participants=["alice", "bob", "carol", "dave"],
        lines=[{"speaker": "d", "text": "x"}],
    )
    assert four.to_dict()["lines"] == [{"speaker": "d", "text": "x"}]

    invalid_lines = [
        (["alice"], "b"),
        (["alice", "bob"], "c"),
        (["alice", "bob", "carol"], "d"),
    ]
    for participants, speaker in invalid_lines:
        with pytest.raises(CandidateError):
            _candidate(participants=participants, lines=[{"speaker": speaker, "text": "x"}])


def test_保留キュー_記録と解決() -> None:
    """enqueue/items/resolve が連番 ID・深いコピー・status 推移を守る。"""
    queue = PendingQueue()
    nested = {"axis": "affinity"}
    context = {"place": "部室", "nested": nested}
    item = queue.enqueue(context, "候補が尽きた")
    assert item is not None
    assert item["id"] == 1
    assert item["status"] == "pending"
    assert item["reason"] == "候補が尽きた"
    assert item["context"] == context
    nested["axis"] = "changed"
    assert queue.items()[0]["context"]["nested"]["axis"] == "affinity"
    snapshot = queue.items()
    snapshot[0]["context"]["place"] = "changed"
    assert queue.items()[0]["context"]["place"] == "部室"
    second = queue.enqueue({"place": "屋上"}, "2件目")
    assert second is not None
    assert second["id"] == 2
    resolved = queue.resolve(1, "approved")
    assert resolved["status"] == "approved"
    statuses = queue.items()
    assert statuses[0]["status"] == "approved"
    assert statuses[1]["status"] == "pending"


def test_保留キュー_不正遷移と未知IDとstatusフィルタ() -> None:
    """pending 以外への遷移・不正 status・未知 ID は拒否され、items は status で絞れる。"""
    queue = PendingQueue()
    queue.enqueue({"tick": 0}, "r1")
    queue.enqueue({"tick": 1}, "r2")
    queue.resolve(1, "approved")
    with pytest.raises(ValueError):
        queue.resolve(2, "pending")
    with pytest.raises(ValueError):
        queue.resolve(2, "unknown")
    with pytest.raises(ValueError):
        queue.resolve(1, "rejected")
    with pytest.raises(KeyError):
        queue.resolve(99, "approved")
    assert [i["id"] for i in queue.items("approved")] == [1]
    assert [i["id"] for i in queue.items("pending")] == [2]
    assert queue.items("rejected") == []
    assert [i["id"] for i in queue.items()] == [1, 2]
    with pytest.raises(ValueError):
        queue.items("unknown")


def test_load_candidates_正常読込(tmp_path: Path) -> None:
    """{"candidates": [...]} を Candidate の列として読み、str パスと空リストも扱う。"""
    payload = {
        "candidates": [
            {"id": "c1", "participants": ["alice"], "lines": [{"speaker": "a", "text": "x"}]},
            {
                "id": "c2",
                "participants": ["bob"],
                "lines": [{"speaker": "a", "text": "y"}],
                "weight": 2,
            },
        ]
    }
    path = tmp_path / "candidates.json"
    path.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
    loaded = load_candidates(path)
    assert [c.id for c in loaded] == ["c1", "c2"]
    assert [c.weight for c in loaded] == [1, 2]
    assert all(isinstance(c, Candidate) for c in loaded)
    assert load_candidates(str(path))[1].id == "c2"
    empty = tmp_path / "empty.json"
    empty.write_text('{"candidates": []}', encoding="utf-8")
    assert load_candidates(empty) == []


@pytest.mark.parametrize("make_path", _LOAD_INVALID_CASES)
def test_load_candidates_外部入力の検証(tmp_path: Path, make_path: Callable[[Path], Path]) -> None:
    """未知キー・重複ID・不正UTF-8・サイズ超過・非ファイルは CandidateError になる。"""
    path = make_path(tmp_path)
    with pytest.raises(CandidateError):
        load_candidates(path)
    with pytest.raises(CandidateError):
        load_candidates(tmp_path / "missing.json")
    with pytest.raises(CandidateError):
        load_candidates(tmp_path)


def test_効果の適用_clampと方向と順序() -> None:
    """effects は a→b、effects_reverse は b→a に適用し、clamp と軸キー昇順を守る。"""
    candidate = _candidate(effects={"trust": 30, "affinity": -10}, effects_reverse={"trust": -5})
    feelings = {
        ("alice", "bob", "trust"): 90,
        ("alice", "bob", "affinity"): 5,
        ("bob", "alice", "trust"): 3,
    }
    records = apply_candidate_effects(candidate, feelings)
    assert len(records) == 3
    assert records[0] == {
        "from": "alice",
        "to": "bob",
        "axis": "affinity",
        "delta": -10,
        "before": 5,
        "after": 0,
    }
    assert records[1] == {
        "from": "alice",
        "to": "bob",
        "axis": "trust",
        "delta": 30,
        "before": 90,
        "after": 100,
    }
    assert records[2] == {
        "from": "bob",
        "to": "alice",
        "axis": "trust",
        "delta": -5,
        "before": 3,
        "after": 0,
    }
    assert feelings[("alice", "bob", "affinity")] == 0
    assert feelings[("alice", "bob", "trust")] == 100
    assert feelings[("bob", "alice", "trust")] == 0
    missing = apply_candidate_effects(_candidate(effects={"mood": 5}), {})
    assert missing == [
        {"from": "alice", "to": "bob", "axis": "mood", "delta": 5, "before": 50, "after": 55}
    ]


def _apply_effects_for_single_participant(**overrides: object) -> list[dict]:
    candidate = _candidate(participants=["alice"], **overrides)
    return apply_candidate_effects(candidate, {})


def test_効果の適用_1人では拒否される() -> None:
    """effects/effects_reverse が非空で participants が1人なら CandidateError。"""
    with pytest.raises(CandidateError):
        _apply_effects_for_single_participant(effects={"affinity": 1})
    with pytest.raises(CandidateError):
        _apply_effects_for_single_participant(effects_reverse={"affinity": 1})
    no_effects = _candidate(participants=["alice"], effects={}, effects_reverse={})
    assert apply_candidate_effects(no_effects, {}) == []


@pytest.mark.parametrize(
    "conditions",
    [
        {"unknown_key": 1},
        {"place_any_of": []},
        {"time_any_of": []},
        {"flags_all": []},
        {"flags_any": []},
        {"flags_all": "met"},
        {"min_tick": "5"},
        {"min_tick": -1},
        {"min_tick": True},
        {"all_participants_here": "yes"},
        {"last_event_kind": ""},
        {"relationship": "not-a-dict"},
    ],
)
def test_条件DSLの不正_未知キーと空リストと型不正(conditions: dict[str, object]) -> None:
    """未知キー・空リスト・型不正の条件 DSL は ConditionError。"""
    with pytest.raises(ConditionError):
        _filter_with_conditions(conditions)
    pool = CandidatePool([_candidate(conditions={"min_tick": 0})])
    assert [c.id for c in pool.filter_explained(ConditionContext()).selected] == ["c1"]


def test_関係値条件の不正_minがmaxより大きいと拒否() -> None:
    """relationship は min<=max。min>max は ConditionError、min==max は境界として成立。"""
    with pytest.raises(ConditionError):
        _filter_with_conditions(
            {"relationship": {"from": "a", "to": "b", "axis": "affinity", "min": 80, "max": 20}}
        )
    pool = CandidatePool(
        [
            _candidate(
                conditions={
                    "relationship": {
                        "from": "a",
                        "to": "b",
                        "axis": "affinity",
                        "min": 50,
                        "max": 50,
                    }
                }
            )
        ]
    )
    result = pool.filter_explained(ConditionContext(feelings={("alice", "bob", "affinity"): 50}))
    assert [c.id for c in result.selected] == ["c1"]


@pytest.mark.parametrize(
    "relationship",
    [
        {"from": "a", "to": "b", "axis": "affinity", "min": True, "max": 100},
        {"from": "a", "to": "b", "axis": "affinity", "min": 0, "max": False},
    ],
)
def test_関係値条件の不正_boolは拒否(relationship: dict[str, object]) -> None:
    """relationship の min/max に bool を渡すと ConditionError。"""
    with pytest.raises(ConditionError):
        _filter_with_conditions({"relationship": relationship})
    pool = CandidatePool(
        [
            _candidate(
                conditions={
                    "relationship": {
                        "from": "a",
                        "to": "b",
                        "axis": "affinity",
                        "min": 0,
                        "max": 100,
                    }
                }
            )
        ]
    )
    result = pool.filter_explained(ConditionContext(feelings={("alice", "bob", "affinity"): 100}))
    assert [c.id for c in result.selected] == ["c1"]


def _filter_single_participant(conditions: dict[str, object]) -> None:
    candidate = _candidate(participants=["alice"], conditions=conditions)
    CandidatePool([candidate]).filter_explained(ConditionContext())


@pytest.mark.parametrize(
    ("from_id", "to_id", "feeling_key"),
    [
        ("a", "b", ("alice", "bob", "affinity")),
        ("b", "a", ("bob", "alice", "affinity")),
    ],
)
def test_b参照は2人未満で拒否(from_id: str, to_id: str, feeling_key: tuple[str, str, str]) -> None:
    """participants が1人のとき b を参照する関係値条件は CandidateError。"""
    conditions: dict[str, object] = {
        "relationship": {
            "from": from_id,
            "to": to_id,
            "axis": "affinity",
            "min": 0,
            "max": 100,
        }
    }
    with pytest.raises(CandidateError):
        _filter_single_participant(conditions)
    pool = CandidatePool([_candidate(conditions=conditions)])
    result = pool.filter_explained(ConditionContext(feelings={feeling_key: 50}))
    assert [c.id for c in result.selected] == ["c1"]


def test_プール_add_重複IDと非Candidateは拒否() -> None:
    """add は重複IDと Candidate 以外を CandidateError で拒否する。"""
    pool = _pool_with_ids("c1")
    with pytest.raises(CandidateError):
        pool.add(_candidate(id="c1"))
    bad_candidate = {"id": "c2", "participants": ["alice"], "lines": []}
    with pytest.raises(CandidateError):
        pool.add(bad_candidate)  # type: ignore[arg-type]
    assert [c.id for c in pool.all()] == ["c1"]
    pool.add(_candidate(id="c2"))
    assert [c.id for c in pool.all()] == ["c1", "c2"]


def test_フィルタ_limitのboolは拒否() -> None:
    """limit は bool 不可。True は CandidateError、1 は境界として通る。"""
    pool = _pool_with_ids("c1")
    with pytest.raises(CandidateError):
        pool.filter_explained(ConditionContext(), limit=True)
    with pytest.raises(CandidateError):
        pool.filter(ConditionContext(), limit=True)
    assert len(pool.filter_explained(ConditionContext(), limit=1).selected) == 1


def test_フィルタ_ctxの型不正は拒否() -> None:
    """ctx が ConditionContext でない場合は CandidateError。"""
    pool = _pool_with_ids("c1")
    with pytest.raises(CandidateError):
        pool.filter_explained({"place": "部室"})  # type: ignore[arg-type]
    with pytest.raises(CandidateError):
        pool.filter({"place": "部室"})  # type: ignore[arg-type]
    assert [c.id for c in pool.filter(ConditionContext())] == ["c1"]


def test_load_candidates_サイズ上限ちょうどは可で超過は拒否(tmp_path: Path) -> None:
    """1 MiB ちょうどは読み込め、1 バイト超過は CandidateError。"""
    base = '{"candidates": []'
    padding = " " * (1024 * 1024 - len(base) - 1)
    exact = tmp_path / "exact.json"
    exact.write_text(base + padding + "}", encoding="utf-8")
    assert exact.stat().st_size == 1024 * 1024
    assert load_candidates(exact) == []
    over = tmp_path / "over.json"
    over.write_text(base + padding + " }", encoding="utf-8")
    assert over.stat().st_size == 1024 * 1024 + 1
    with pytest.raises(CandidateError):
        load_candidates(over)


def _candidates_json(count: int) -> str:
    rows = [
        json.dumps(
            {"id": f"c{i}", "participants": ["alice"], "lines": [{"speaker": "a", "text": "x"}]}
        )
        for i in range(count)
    ]
    return '{"candidates": [' + ", ".join(rows) + "]}"


def test_load_candidates_1000件は可で1001件は拒否(tmp_path: Path) -> None:
    """件数は 0〜1000。1000 件は読み込め、1001 件は CandidateError。"""
    ok = tmp_path / "ok.json"
    ok.write_text(_candidates_json(1000), encoding="utf-8")
    loaded = load_candidates(ok)
    assert len(loaded) == 1000
    assert loaded[-1].id == "c999"
    ng = tmp_path / "ng.json"
    ng.write_text(_candidates_json(1001), encoding="utf-8")
    with pytest.raises(CandidateError):
        load_candidates(ng)


def test_load_candidates_深いネストはCandidateError(tmp_path: Path) -> None:
    """RecursionError になる深いネストは CandidateError に包まれる。"""
    depth = 100_000
    path = tmp_path / "deep.json"
    path.write_text('{"candidates": ' + "[" * depth + "]" * depth + "}", encoding="utf-8")
    with pytest.raises(CandidateError):
        load_candidates(path)


def test_保留キュー_enqueueの型検証() -> None:
    """context 非 dict・reason 非空文字列でない enqueue は ValueError。"""
    queue = PendingQueue()
    with pytest.raises(ValueError):
        queue.enqueue("not-a-dict", "reason")  # type: ignore[arg-type]
    with pytest.raises(ValueError):
        queue.enqueue({"tick": 0}, "")
    with pytest.raises(ValueError):
        queue.enqueue({"tick": 0}, 123)  # type: ignore[arg-type]
    item = queue.enqueue({"tick": 0}, "ok")
    assert item is not None
    assert item["status"] == "pending"
    assert queue.items()[0]["reason"] == "ok"


def test_効果の適用_型不正はCandidateError() -> None:
    """candidate/feelings の型不正は CandidateError。"""
    with pytest.raises(CandidateError):
        apply_candidate_effects({"id": "c1"}, {})  # type: ignore[arg-type]
    with pytest.raises(CandidateError):
        apply_candidate_effects(_candidate(), [])  # type: ignore[arg-type]
    with pytest.raises(CandidateError):
        apply_candidate_effects(_candidate(), {"alice": 1})  # type: ignore
    records = apply_candidate_effects(_candidate(effects={"affinity": 1}), {})
    assert records[0]["after"] == 51


def test_効果の適用_既存値が非intはCandidateError() -> None:
    """feelings の既存値が int でなければ CandidateError。"""
    bad: dict[tuple[str, str, str], object] = {("alice", "bob", "affinity"): "50"}
    with pytest.raises(CandidateError):
        apply_candidate_effects(_candidate(effects={"affinity": 1}), bad)  # type: ignore
    ok: dict[tuple[str, str, str], int] = {("alice", "bob", "affinity"): 99}
    records = apply_candidate_effects(_candidate(effects={"affinity": 1}), ok)
    assert records[0]["before"] == 99
    assert records[0]["after"] == 100


def test_条件セットAPI_aとbの人数境界() -> None:
    """participants 文脈の公開 API は a=1人以上・b=2人以上を要求する。"""
    from scenario_engine.pool.conditions import (
        evaluate_condition_set,
        validate_condition_set,
    )

    rel_ab = {"relationship": {"from": "a", "to": "b", "axis": "affinity", "min": 0}}
    with pytest.raises(CandidateError):
        validate_condition_set(rel_ab, [])
    with pytest.raises(CandidateError):
        validate_condition_set(rel_ab, ["alice"])
    validate_condition_set(rel_ab, ["alice", "bob"])
    ctx = ConditionContext(place="部室")
    with pytest.raises(CandidateError):
        evaluate_condition_set(rel_ab, ["alice"], ctx)
    # 関係値の欠測は不成立
    assert evaluate_condition_set(rel_ab, ["alice", "bob"], ctx) is False


def test_条件セットAPI_cとdの人数境界() -> None:
    """participants 文脈の公開 API は c=3人以上・d=4人以上を要求し、範囲外は CandidateError。"""
    from scenario_engine.pool.conditions import (
        evaluate_condition_set,
        validate_condition_set,
    )

    rel_cd = {"relationship": {"from": "c", "to": "d", "axis": "affinity", "min": 0}}
    for too_few in ([], ["alice"], ["alice", "bob"], ["alice", "bob", "carol"]):
        with pytest.raises(CandidateError):
            validate_condition_set(rel_cd, too_few)
    four = ["alice", "bob", "carol", "dave"]
    validate_condition_set(rel_cd, four)
    ctx = ConditionContext(feelings={("carol", "dave", "affinity"): 50})
    with pytest.raises(CandidateError):
        evaluate_condition_set(rel_cd, ["alice", "bob", "carol"], ctx)
    assert evaluate_condition_set(rel_cd, four, ctx) is True
    assert evaluate_condition_set(rel_cd, four, ConditionContext()) is False

    rel_ac = {"relationship": {"from": "a", "to": "c", "axis": "affinity", "min": 0}}
    with pytest.raises(CandidateError):
        validate_condition_set(rel_ac, ["alice", "bob"])
    validate_condition_set(rel_ac, ["alice", "bob", "carol"])
    assert evaluate_condition_set(rel_ac, ["alice", "bob", "carol"], ctx) is False


def test_条件セットAPI_既存ラッパと同値() -> None:
    """新 API と既存ラッパは同じ入力で同じ結果になる。"""
    from scenario_engine.pool.conditions import (
        evaluate_condition_set,
        evaluate_conditions,
        validate_condition_set,
        validate_conditions,
    )

    cond = {"place_any_of": ["部室"], "min_tick": 2}
    ctx = ConditionContext(place="部室", tick=2)
    cand = _candidate(participants=["alice", "bob"])
    expected = evaluate_conditions(cond, cand, ctx)
    assert expected is True
    assert evaluate_condition_set(cond, cand.participants, ctx) == expected
    validate_condition_set(cond, cand.participants)
    validate_conditions(cond, cand.participants)


# --- participants 絞り込みと実行状態 -----------------------------------------


def test_フィルタ_participantsが一致する候補だけ評価する() -> None:
    """participants 指定時は集合が等しい候補だけが対象になり、対象外は rejected に入らない。"""
    pool = CandidatePool(
        [
            _candidate(id="ab", participants=["alice", "bob"]),
            _candidate(id="ba", participants=["bob", "alice"]),
            _candidate(id="ac", participants=["alice", "carol"]),
            _candidate(id="solo", participants=["alice"]),
        ]
    )
    result = pool.filter_explained(ConditionContext(), participants={"alice", "bob"})
    assert [c.id for c in result.selected] == ["ab", "ba"]
    assert result.rejected == {}
    assert result.truncated == []
    same_as_frozen = pool.filter_explained(
        ConditionContext(), participants=frozenset({"bob", "alice"})
    )
    assert [c.id for c in same_as_frozen.selected] == ["ab", "ba"]
    mismatch = pool.filter_explained(ConditionContext(), participants={"alice", "dave"})
    assert mismatch.selected == []
    assert mismatch.rejected == {}
    assert [c.id for c in pool.filter_explained(ConditionContext()).selected] == [
        "ab",
        "ac",
        "ba",
        "solo",
    ]


def test_フィルタ_participants_mode_exact_subset_supersetと不正値() -> None:
    """participants_mode は exact（既定）・subset・superset を切り替え、不正値は CandidateError。"""
    pool = CandidatePool(
        [
            _candidate(id="solo", participants=["alice"]),
            _candidate(id="ab", participants=["alice", "bob"]),
            _candidate(id="ba", participants=["bob", "alice"]),
            _candidate(id="ac", participants=["alice", "carol"]),
            _candidate(id="abc", participants=["alice", "bob", "carol"]),
            _candidate(id="abcd", participants=["alice", "bob", "carol", "dave"]),
        ]
    )
    query = {"alice", "bob"}
    exact = pool.filter_explained(ConditionContext(), participants=query)
    assert [c.id for c in exact.selected] == ["ab", "ba"]
    exact_explicit = pool.filter_explained(
        ConditionContext(), participants=query, participants_mode="exact"
    )
    assert [c.id for c in exact_explicit.selected] == ["ab", "ba"]

    subset = pool.filter_explained(
        ConditionContext(), participants=query, participants_mode="subset"
    )
    assert [c.id for c in subset.selected] == ["ab", "ba", "solo"]

    superset = pool.filter_explained(
        ConditionContext(), participants=query, participants_mode="superset"
    )
    assert [c.id for c in superset.selected] == ["ab", "abc", "abcd", "ba"]

    for mode in ["intersect", "Subset", "", 1]:
        with pytest.raises(CandidateError):
            pool.filter_explained(
                ConditionContext(),
                participants=query,
                participants_mode=mode,  # type: ignore[arg-type]
            )


@pytest.mark.parametrize("participants", ["alice", ["alice"], {}, set(), frozenset(), {"alice", 1}])
def test_フィルタ_participantsの型不正は拒否(participants: object) -> None:
    """participants は非空の文字列集合のみ。非集合・空集合・非文字列要素は CandidateError。"""
    with pytest.raises(CandidateError):
        _pool_with_ids("c1").filter_explained(
            ConditionContext(),
            participants=participants,  # type: ignore[arg-type]
        )
    mismatch = _pool_with_ids("c1").filter_explained(ConditionContext(), participants={"alice"})
    assert mismatch.selected == []
    assert mismatch.rejected == {}


def _pool_c1_c2() -> CandidatePool:
    return CandidatePool([_candidate(id="c1"), _candidate(id="c2", cooldown=3)])


def test_プール状態の往復と復元() -> None:
    """to_state は ID昇順で、from_state は往復し、last_used なしの used_count も復元できる。"""
    pool = _pool_c1_c2()
    assert pool.to_state() == {
        "candidates": {
            "c1": {"used_count": 0, "last_used": None},
            "c2": {"used_count": 0, "last_used": None},
        }
    }
    pool.mark_used("c2", 7)
    pool.mark_used("c1", 5)
    state = pool.to_state()
    assert list(state["candidates"]) == ["c1", "c2"]
    assert state["candidates"]["c1"] == {"used_count": 1, "last_used": 5}
    assert state["candidates"]["c2"] == {"used_count": 1, "last_used": 7}
    restored = _pool_c1_c2()
    restored.from_state(state)
    assert restored.to_state() == state
    assert restored.last_used("c2") == 7
    restored.from_state(
        {
            "candidates": {
                "c1": {"used_count": 2, "last_used": None},
                "c2": {"used_count": 0, "last_used": None},
            }
        }
    )
    assert restored.last_used("c1") is None
    stored = restored.get("c1")
    assert stored is not None
    assert stored.used_count == 2


@pytest.mark.parametrize(
    "state",
    [
        pytest.param([], id="辞書でない"),
        pytest.param({"candidates": {}, "extra": 1}, id="未知のトップキー"),
        pytest.param({}, id="candidates欠落"),
        pytest.param({"candidates": []}, id="candidatesが辞書でない"),
        pytest.param({"candidates": {"c1": {"used_count": 0, "last_used": None}}}, id="ID不足"),
        pytest.param(
            {
                "candidates": {
                    "c1": {"used_count": 0, "last_used": None},
                    "c2": {"used_count": 0, "last_used": None},
                    "c3": {"used_count": 0, "last_used": None},
                }
            },
            id="未知ID",
        ),
        pytest.param(
            {"candidates": {"c1": 1, "c2": {"used_count": 0, "last_used": None}}},
            id="項目が辞書でない",
        ),
        pytest.param(
            {
                "candidates": {
                    "c1": {"used_count": 0, "last_used": None, "extra": 1},
                    "c2": {"used_count": 0, "last_used": None},
                }
            },
            id="項目の未知キー",
        ),
        pytest.param(
            {
                "candidates": {
                    "c1": {"used_count": 0},
                    "c2": {"used_count": 0, "last_used": None},
                }
            },
            id="項目のキー不足",
        ),
        pytest.param(
            {
                "candidates": {
                    "c1": {"used_count": -1, "last_used": None},
                    "c2": {"used_count": 0, "last_used": None},
                }
            },
            id="used_countが負",
        ),
        pytest.param(
            {
                "candidates": {
                    "c1": {"used_count": True, "last_used": None},
                    "c2": {"used_count": 0, "last_used": None},
                }
            },
            id="used_countがbool",
        ),
        pytest.param(
            {
                "candidates": {
                    "c1": {"used_count": 0, "last_used": -1},
                    "c2": {"used_count": 0, "last_used": None},
                }
            },
            id="last_usedが負",
        ),
        pytest.param(
            {
                "candidates": {
                    "c1": {"used_count": 1, "last_used": True},
                    "c2": {"used_count": 0, "last_used": None},
                }
            },
            id="last_usedがbool",
        ),
        pytest.param(
            {
                "candidates": {
                    "c1": {"used_count": 0, "last_used": 3},
                    "c2": {"used_count": 0, "last_used": None},
                }
            },
            id="used_count0でlast_usedあり",
        ),
        pytest.param(
            {
                "candidates": {
                    "c1": {"used_count": 1, "last_used": "3"},
                    "c2": {"used_count": 0, "last_used": None},
                }
            },
            id="last_usedが文字列",
        ),
    ],
)
def test_プール状態の改竄は拒否される(state: object) -> None:
    """ID集合・キー・型・値域・整合性の違反は CandidateError になる。"""
    with pytest.raises(CandidateError):
        _pool_c1_c2().from_state(state)


def test_プール状態の復元失敗は現状を変えない() -> None:
    """from_state は全検証後に適用するため、途中の違反でも既存状態が残る。"""
    pool = _pool_c1_c2()
    pool.mark_used("c1", 4)
    before = pool.to_state()
    broken = {
        "candidates": {
            "c1": {"used_count": 0, "last_used": None},
            "c2": {"used_count": -1, "last_used": None},
        }
    }
    with pytest.raises(CandidateError):
        pool.from_state(broken)
    assert pool.to_state() == before
    assert pool.last_used("c1") == 4


# --- PendingQueue の上限・dropped・状態 --------------------------------------

_VOCAB = {"no_candidates", "policy_none"}


def _queue_context(
    pair: tuple[str, str] = ("a1", "b1"), reason: str = "no_candidates", tick: int = 0
) -> dict:
    return {"pair": list(pair), "reason": reason, "tick": tick}


def test_保留キュー_上限ちょうどまでは受け付け超過は捨てる() -> None:
    """max_items=1000 では 999/1000 件目は入り、1001 件目は None で dropped が増える。"""
    queue = PendingQueue(max_items=1000)
    for i in range(999):
        assert queue.enqueue({"i": i}, "r") is not None
    assert len(queue.items()) == 999
    assert queue.dropped == 0
    assert queue.enqueue({"i": 999}, "r") is not None
    assert len(queue.items()) == 1000
    assert queue.dropped == 0
    assert queue.enqueue({"i": 1000}, "r") is None
    assert len(queue.items()) == 1000
    assert queue.dropped == 1


def test_保留キュー_満杯時は最古の解決済みを退避する() -> None:
    """満杯でも解決済みがあれば退避して受け入れ、無ければ捨てて dropped を加算する。"""
    queue = PendingQueue(max_items=2)
    first = queue.enqueue({"i": 0}, "r")
    second = queue.enqueue({"i": 1}, "r")
    assert first is not None and second is not None
    queue.resolve(first["id"], "approved")
    third = queue.enqueue({"i": 2}, "r")
    assert third is not None
    assert [item["id"] for item in queue.items()] == [2, 3]
    assert queue.dropped == 0
    assert queue.enqueue({"i": 3}, "r") is None
    assert queue.dropped == 1
    queue.resolve(second["id"], "rejected")
    assert queue.enqueue({"i": 4}, "r") is not None
    assert [item["id"] for item in queue.items()] == [3, 4]


def test_保留キュー_上限なしは常に受け付ける() -> None:
    """max_items=None（M1 互換）は件数に関係なく項目を返し、dropped は 0 のまま。"""
    queue = PendingQueue()
    results = [queue.enqueue({"i": i}, "r") for i in range(1200)]
    assert all(item is not None for item in results)
    assert len(queue.items()) == 1200
    assert queue.dropped == 0


@pytest.mark.parametrize("max_items", [0, -1, 10001, True, 1.5, "10"])
def test_保留キュー_不正なmax_itemsは拒否(max_items: object) -> None:
    """max_items は 1〜10000 の整数（bool不可）または None。境界は受理される。"""
    with pytest.raises(ValueError):
        PendingQueue(max_items=max_items)  # type: ignore[arg-type]
    assert PendingQueue(max_items=1).dropped == 0
    assert PendingQueue(max_items=10000).dropped == 0
    assert PendingQueue(max_items=None).dropped == 0


def test_保留キュー_理由の語彙を検証する() -> None:
    """語彙指定時は enqueue と from_state の両方で reason の所属を検証する。"""
    queue = PendingQueue(reason_vocabulary=_VOCAB)
    assert queue.enqueue({"tick": 0}, "no_candidates") is not None
    with pytest.raises(ValueError):
        queue.enqueue({"tick": 0}, "other")
    with pytest.raises(ValueError):
        PendingQueue(reason_vocabulary=[""])
    with pytest.raises(ValueError):
        PendingQueue(reason_vocabulary=[1])  # type: ignore[list-item]


def _queue_state() -> dict:
    queue = PendingQueue(max_items=5, reason_vocabulary=_VOCAB)
    first = queue.enqueue(_queue_context(), "no_candidates")
    assert first is not None
    queue.resolve(first["id"], "approved")
    assert queue.enqueue(_queue_context(reason="policy_none", tick=1), "policy_none") is not None
    return queue.to_state()


def test_保留キュー状態の往復() -> None:
    """to_state は next_id/items/dropped を返し、from_state で同一状態へ復元できる。"""
    state = _queue_state()
    assert state["next_id"] == 3
    assert state["dropped"] == 0
    assert [item["id"] for item in state["items"]] == [1, 2]
    state["items"][0]["status"] = "rejected"
    restored = PendingQueue(max_items=5, reason_vocabulary=_VOCAB)
    restored.from_state(_queue_state())
    assert restored.to_state() == _queue_state()
    assert restored.items()[0]["status"] == "approved"


def _valid_queue_state() -> dict:
    return {
        "next_id": 3,
        "items": [
            {
                "id": 1,
                "context": {"pair": ["a1", "b1"], "reason": "no_candidates", "tick": 0},
                "reason": "no_candidates",
                "status": "pending",
            },
            {
                "id": 2,
                "context": {"pair": ["a1", "b1"], "reason": "policy_none", "tick": 1},
                "reason": "policy_none",
                "status": "approved",
            },
        ],
        "dropped": 0,
    }


def _item_with(**overrides: object) -> dict:
    item = _valid_queue_state()["items"][1]
    item = {key: value for key, value in item.items()}
    item.update(overrides)
    return item


@pytest.mark.parametrize(
    "state",
    [
        pytest.param([], id="辞書でない"),
        pytest.param({**_valid_queue_state(), "extra": 1}, id="未知のトップキー"),
        pytest.param({"next_id": 3, "items": []}, id="キー不足"),
        pytest.param({**_valid_queue_state(), "items": {}}, id="itemsがリストでない"),
        pytest.param(
            {
                **_valid_queue_state(),
                "items": [_item_with(id=i) for i in range(1, 7)],
            },
            id="items上限超過",
        ),
        pytest.param({**_valid_queue_state(), "items": [1, 2]}, id="itemが辞書でない"),
        pytest.param({**_valid_queue_state(), "items": [_item_with(extra=1)]}, id="itemの未知キー"),
        pytest.param(
            {**_valid_queue_state(), "items": [{"id": 1, "reason": "r", "status": "pending"}]},
            id="itemのキー不足",
        ),
        pytest.param({**_valid_queue_state(), "items": [_item_with(id=0)]}, id="idが0"),
        pytest.param({**_valid_queue_state(), "items": [_item_with(id=True)]}, id="idがbool"),
        pytest.param(
            {
                **_valid_queue_state(),
                "items": [_item_with(id=1), _item_with(id=1)],
            },
            id="id重複",
        ),
        pytest.param(
            {**_valid_queue_state(), "items": [_item_with(status="unknown")]},
            id="statusが不正",
        ),
        pytest.param(
            {**_valid_queue_state(), "items": [_item_with(reason="other")]},
            id="語彙外のreason",
        ),
        pytest.param(
            {**_valid_queue_state(), "items": [_item_with(context="x")]},
            id="contextが辞書でない",
        ),
        pytest.param(
            {
                **_valid_queue_state(),
                "items": [_item_with(context={"pair": ["a1", "b1"], "reason": "policy_none"})],
            },
            id="contextのキー不足",
        ),
        pytest.param(
            {
                **_valid_queue_state(),
                "items": [
                    _item_with(
                        context={
                            "pair": ["a1", "b1"],
                            "reason": "policy_none",
                            "tick": 0,
                            "extra": 1,
                        }
                    )
                ],
            },
            id="contextの未知キー",
        ),
        pytest.param(
            {
                **_valid_queue_state(),
                "items": [
                    _item_with(context={"pair": ["b1", "a1"], "reason": "policy_none", "tick": 0})
                ],
            },
            id="pairが逆順",
        ),
        pytest.param(
            {
                **_valid_queue_state(),
                "items": [
                    _item_with(context={"pair": ["a1", "a1"], "reason": "policy_none", "tick": 0})
                ],
            },
            id="pairが同一ID",
        ),
        pytest.param(
            {
                **_valid_queue_state(),
                "items": [
                    _item_with(
                        context={"pair": ["a" * 201, "b1"], "reason": "policy_none", "tick": 0}
                    )
                ],
            },
            id="pairが201文字",
        ),
        pytest.param(
            {
                **_valid_queue_state(),
                "items": [
                    _item_with(
                        context={"pair": ["a1", "b1", "c1"], "reason": "policy_none", "tick": 0}
                    )
                ],
            },
            id="pairが3件",
        ),
        pytest.param(
            {
                **_valid_queue_state(),
                "items": [
                    _item_with(context={"pair": ["a1", "b1"], "reason": "policy_none", "tick": -1})
                ],
            },
            id="tickが負",
        ),
        pytest.param(
            {
                **_valid_queue_state(),
                "items": [
                    _item_with(
                        context={"pair": ["a1", "b1"], "reason": "policy_none", "tick": 10**9 + 1}
                    )
                ],
            },
            id="tickが上限超過",
        ),
        pytest.param(
            {
                **_valid_queue_state(),
                "items": [
                    _item_with(context={"pair": ["a1", "b1"], "reason": "no_candidates", "tick": 0})
                ],
            },
            id="context.reasonとitem.reasonの不一致",
        ),
        pytest.param(
            {
                **_valid_queue_state(),
                "items": [
                    _item_with(id=1, status="pending"),
                    _item_with(id=2, status="pending"),
                ],
            },
            id="pendingのpairとreasonが重複",
        ),
        pytest.param({**_valid_queue_state(), "next_id": 0}, id="next_idが0"),
        pytest.param({**_valid_queue_state(), "next_id": True}, id="next_idがbool"),
        pytest.param({**_valid_queue_state(), "next_id": 2}, id="next_idが最大id+1未満"),
        pytest.param({**_valid_queue_state(), "dropped": -1}, id="droppedが負"),
        pytest.param({**_valid_queue_state(), "dropped": True}, id="droppedがbool"),
    ],
)
def test_保留キュー状態の改竄は拒否される(state: object) -> None:
    """型・キー・件数・ID・status・語彙・context・重複・next_id/dropped の違反は ValueError。"""
    queue = PendingQueue(max_items=5, reason_vocabulary=_VOCAB)
    with pytest.raises(ValueError):
        queue.from_state(state)
    assert queue.to_state() == {"next_id": 1, "items": [], "dropped": 0}


def test_保留キュー_状態の既定上限は10000件() -> None:
    """max_items=None でも from_state は 10000 件までで、10001 件は拒否する。"""
    rows = [
        {
            "id": i,
            "context": {"pair": ["a1", "b1"], "reason": "r", "tick": 0},
            "reason": "r",
            "status": "approved",
        }
        for i in range(1, 10002)
    ]
    queue = PendingQueue()
    queue.from_state({"next_id": 10002, "items": rows[:10000], "dropped": 0})
    assert len(queue.items()) == 10000
    with pytest.raises(ValueError):
        queue.from_state({"next_id": 10002, "items": rows, "dropped": 0})
    assert len(queue.items()) == 10000
