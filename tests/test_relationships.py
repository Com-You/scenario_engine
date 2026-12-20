"""関係値 clamp と effects 適用の境界テスト。"""

import pytest

from scenario_engine.domain.relationships import apply_effects, clamp_relationship


@pytest.mark.parametrize(
    ("value", "expected"),
    [(-1, 0), (0, 0), (50, 50), (100, 100), (101, 100)],
)
def test_clamp_relationship_境界値で範囲内に収める(value: int, expected: int) -> None:
    """境界値 -1/0/100/101 で clamp が範囲内に収める。"""
    assert clamp_relationship(value) == expected


@pytest.mark.parametrize(
    ("current", "delta", "expected"),
    [(90, 20, 100), (10, -20, 0), (50, 5, 55), (50, -5, 45), (50, 0, 50)],
)
def test_apply_effects_変化量を加えてclampする(current: int, delta: int, expected: int) -> None:
    """effects の変化量を加算し、上限・下限で止まる。"""
    assert apply_effects(current, delta) == expected
