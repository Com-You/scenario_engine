"""選択ポリシーの契約テスト（contract.md §7・§10）。"""

import random
from collections import Counter
from dataclasses import dataclass

import pytest

from scenario_engine.pool.context import ConditionContext
from scenario_engine.pool.pending import PendingQueue
from scenario_engine.pool.pool import CandidatePool
from scenario_engine.selection.policy import SelectionError, WeightedRandomPolicy


@dataclass
class _Item:
    id: str
    weight: int


def _draw_sequence(
    seed: int,
    candidates: list[_Item],
    count: int = 20,
    null_weight: float = 0.0,
) -> list[str | None]:
    policy = WeightedRandomPolicy(random.Random(seed), null_weight=null_weight)
    return [policy.select(candidates) for _ in range(count)]


def test_候補が無いときの接続_空フィルタから保留キューへ() -> None:
    """空プールの filter 結果は selection で None になり、保留キューへ記録できる。"""
    pool = CandidatePool()
    filtered = pool.filter_explained(ConditionContext())
    assert filtered.selected == []
    policy = WeightedRandomPolicy(random.Random(0))
    assert policy.select(filtered.selected) is None
    queue = PendingQueue()
    item = queue.enqueue({"reason": "候補なし"}, "no candidate")
    assert item is not None
    assert item["status"] == "pending"
    assert queue.items()[0]["context"] == {"reason": "候補なし"}
    queue.resolve(item["id"], "approved")
    assert pool.all() == []


def test_空列はNoneでrngを消費しない() -> None:
    """空列は例外にせず None を返し、rng の状態を進めない。"""
    rng = random.Random(123)
    policy = WeightedRandomPolicy(rng, null_weight=5.0)
    before = rng.getstate()
    assert policy.select([]) is None
    assert rng.getstate() == before
    assert policy.select(()) is None
    assert rng.getstate() == before


@pytest.mark.parametrize("seed", [0, 1, 2, 3, 4, 5])
def test_単一候補はそれを返す(seed: int) -> None:
    """候補1件・null_weight 0 なら、どの seed でもその ID を返す。"""
    policy = WeightedRandomPolicy(random.Random(seed))
    assert policy.select([_Item("solo", 1)]) == "solo"


@pytest.mark.parametrize("weight", [0, -1, True, 1001])
def test_不正な重みはSelectionError(weight: int) -> None:
    """weight は bool 不可の int 1〜1000。境界の 1/1000 は受理される。"""
    policy = WeightedRandomPolicy(random.Random(0))
    with pytest.raises(SelectionError):
        policy.select([_Item("a", weight)])
    with pytest.raises(SelectionError):
        policy.select([_Item("ok", 1), _Item("bad", weight)])
    assert policy.select([_Item("a", 1)]) == "a"
    assert policy.select([_Item("b", 1000)]) == "b"


@pytest.mark.parametrize("null_weight", [-1, -0.5, float("nan"), float("inf"), float("-inf"), True])
def test_不正なnull_weightはSelectionError(null_weight: float) -> None:
    """null_weight は bool 不可の非負有限値。0 と正値は受理される。"""
    with pytest.raises(SelectionError):
        WeightedRandomPolicy(random.Random(0), null_weight=null_weight)
    assert WeightedRandomPolicy(random.Random(0), null_weight=0.0).select([_Item("a", 1)]) == "a"
    assert WeightedRandomPolicy(random.Random(0), null_weight=5).select([_Item("a", 1)]) in {
        "a",
        None,
    }


def test_重複IDはSelectionError() -> None:
    """同じ ID が2度現れる入力は SelectionError。一意なら受理される。"""
    policy = WeightedRandomPolicy(random.Random(0))
    with pytest.raises(SelectionError):
        policy.select([_Item("x", 1), _Item("x", 2)])
    with pytest.raises(SelectionError):
        policy.select([_Item("x", 1), _Item("y", 1), _Item("x", 3)])
    assert policy.select([_Item("x", 1), _Item("y", 1)]) in {"x", "y"}


@pytest.mark.parametrize("seed", [0, 1, 2, 3, 4])
def test_戻り値は候補のIDかNone(seed: int) -> None:
    """戻り値は候補に存在する ID か None のみ（null_weight 0 なら None にならない）。"""
    candidates = [_Item("a", 1), _Item("b", 1), _Item("c", 1)]
    with_null = WeightedRandomPolicy(random.Random(seed), null_weight=2)
    assert with_null.select(candidates) in {"a", "b", "c", None}
    without_null = WeightedRandomPolicy(random.Random(seed))
    assert without_null.select(candidates) in {"a", "b", "c"}


def test_同seedは同一列_異seedは異なる列() -> None:
    """同 seed は同一列、複数 seed では列の種類が2つ以上になる。"""
    candidates = [_Item("a", 3), _Item("b", 5), _Item("c", 2)]
    assert _draw_sequence(11, candidates) == _draw_sequence(11, candidates)
    distinct = {
        tuple(_draw_sequence(1, candidates)),
        tuple(_draw_sequence(2, candidates)),
        tuple(_draw_sequence(3, candidates)),
    }
    assert len(distinct) >= 2


def test_rngが消費される() -> None:
    """非空列では候補1件・null_weight 0 でも rng を1回消費する。"""
    rng = random.Random(5)
    policy = WeightedRandomPolicy(rng)
    before = rng.getstate()
    assert policy.select([_Item("a", 1)]) == "a"
    assert rng.getstate() != before
    rng2 = random.Random(5)
    policy2 = WeightedRandomPolicy(rng2, null_weight=100)
    before2 = rng2.getstate()
    assert policy2.select([_Item("a", 1)]) in {"a", None}
    assert rng2.getstate() != before2


def test_入力順に依存せずID昇順で正規化される() -> None:
    """同じ候補集合を逆順に渡しても、同 seed の選択列は一致する。"""
    forward = [_Item("a", 1), _Item("b", 4), _Item("c", 2)]
    backward = list(reversed(forward))
    first = _draw_sequence(21, forward, count=30)
    second = _draw_sequence(21, backward, count=30)
    assert first == second
    assert len(set(first)) >= 2


def test_重みが大きい候補が選ばれやすい() -> None:
    """重み 9:1 の2候補を2000回引くと、重い方が1500回を超える。"""
    counts = Counter(_draw_sequence(3, [_Item("heavy", 9), _Item("light", 1)], count=2000))
    assert counts["heavy"] > 1500
    assert counts["light"] > 0


def test_null_weightでNoneが返り得る() -> None:
    """null_weight を重みと同程度にすると None と候補 ID の両方が返る。"""
    counts = Counter(_draw_sequence(9, [_Item("only", 10)], count=400, null_weight=10.0))
    assert counts[None] > 100
    assert counts["only"] > 100


def _select_with_rng(rng: object) -> str | None:
    policy = WeightedRandomPolicy(rng)  # type: ignore[arg-type]
    return policy.select([_Item("a", 1)])


def test_選択_rngにrandomが無いとSelectionError() -> None:
    """rng は呼び出し可能な random() を持つこと。違反は SelectionError。"""
    with pytest.raises(SelectionError):
        _select_with_rng(object())

    class NonCallableRandom:
        random = 5

    with pytest.raises(SelectionError):
        _select_with_rng(NonCallableRandom())
    assert _select_with_rng(random.Random(0)) == "a"


@pytest.mark.parametrize("bad_id", ["", 5, None])
def test_選択_idが非文字列または空ならSelectionError(bad_id: object) -> None:
    """Selectable.id は非空文字列。違反は SelectionError。"""
    policy = WeightedRandomPolicy(random.Random(0))
    with pytest.raises(SelectionError):
        policy.select([_Item(bad_id, 1)])  # type: ignore[arg-type]
    assert policy.select([_Item("ok", 1)]) == "ok"
