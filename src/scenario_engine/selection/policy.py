"""選択ポリシー（重み付き乱数による候補IDの選択）。

候補プール層には依存せず、``id`` / ``weight`` を持つ ``Selectable`` だけを要求する。
"""

from __future__ import annotations

import math
import random
from collections.abc import Mapping, Sequence
from typing import Protocol, TypeGuard

WEIGHT_MIN = 1
WEIGHT_MAX = 1000


class SelectionError(ValueError):
    """選択ポリシーの引数不正（weight / null_weight / 重複ID）。"""


class Selectable(Protocol):
    """選択対象が満たすべき最小インターフェース。

    Attributes:
        id: 非空の候補ID。
        weight: 選択の重み（1〜1000）。
    """

    id: str
    weight: int


SelectionResult = str | None


class SelectionPolicy(Protocol):
    """選択ポリシーの共通インターフェース。"""

    def select(
        self, candidates: Sequence[Selectable], context: Mapping | None = None
    ) -> SelectionResult:
        """候補列から1件のID（または None）を選ぶ。

        Args:
            candidates: 選択対象。
            context: 追加の文脈（M1 では未使用）。

        Returns:
            選ばれた候補ID、または「どれも合わない」を表す None。
        """
        ...


class _RandomSource(Protocol):
    """乱数源の最小インターフェース（テスト用の差し替えを許す）。"""

    def random(self) -> float:
        """[0.0, 1.0) の一様乱数を返す。"""
        ...


def _is_int(value: object) -> TypeGuard[int]:
    """bool を除く整数かどうか。"""
    return isinstance(value, int) and not isinstance(value, bool)


def _validate_null_weight(value: object) -> float:
    """null_weight（bool不可の int/float・有限・非負）を float にして返す。"""
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise SelectionError(f"null_weight は数値で指定してください: {value!r}")
    weight = float(value)
    if not math.isfinite(weight) or weight < 0:
        raise SelectionError(f"null_weight は有限の 0 以上の値にしてください: {value!r}")
    return weight


class WeightedRandomPolicy:
    """重み付き乱数で候補IDを選ぶ選択ポリシー。

    候補はID昇順に正規化し、``Σweight + null_weight`` の累積で1回だけ乱数を引く。
    空列では乱数を消費せず None を返す。
    """

    def __init__(self, rng: random.Random, null_weight: float = 0.0) -> None:
        """乱数源と「どれも合わない」の重みを受け取る。

        Args:
            rng: 乱数源（注入必須。内部で生成しない）。
            null_weight: None を選ぶ重み。bool不可の int/float で、有限・非負。

        Raises:
            SelectionError: rng が乱数源でない、または null_weight が不正な場合。
        """
        if rng is None or not callable(getattr(rng, "random", None)):
            raise SelectionError("rng は random() を持つ乱数源を注入してください")
        self._rng: _RandomSource = rng
        self._null_weight = _validate_null_weight(null_weight)

    @property
    def null_weight(self) -> float:
        """None を選ぶ重み（float）。"""
        return self._null_weight

    def _normalize(self, candidates: Sequence[Selectable]) -> list[Selectable]:
        """候補の型・重み・ID重複を検証し、ID昇順のリストにする。"""
        try:
            items = list(candidates)
        except TypeError as exc:
            raise SelectionError("candidates は列挙可能な候補列で指定してください") from exc
        seen: set[str] = set()
        for item in items:
            candidate_id = getattr(item, "id", None)
            weight = getattr(item, "weight", None)
            if not isinstance(candidate_id, str) or not candidate_id.strip():
                raise SelectionError(f"候補の id は非空の文字列にしてください: {candidate_id!r}")
            if not _is_int(weight) or not WEIGHT_MIN <= weight <= WEIGHT_MAX:
                raise SelectionError(
                    f"候補 {candidate_id!r} の weight は {WEIGHT_MIN}〜{WEIGHT_MAX} の"
                    f"整数で指定してください: {weight!r}"
                )
            if candidate_id in seen:
                raise SelectionError(f"候補 ID が重複しています: {candidate_id}")
            seen.add(candidate_id)
        return sorted(items, key=lambda item: item.id)

    def select(
        self, candidates: Sequence[Selectable], context: Mapping | None = None
    ) -> SelectionResult:
        """候補列から1件のID（または None）を選ぶ。

        Args:
            candidates: 選択対象。ID昇順に正規化される。
            context: 追加の文脈（M1 では未使用）。

        Returns:
            選ばれた候補ID、または None。空列では乱数を消費せず None。

        Raises:
            SelectionError: 候補の型・weight・ID重複が不正な場合。
        """
        normalized = self._normalize(candidates)
        if not normalized:
            return None
        total = sum(item.weight for item in normalized) + self._null_weight
        draw = self._rng.random() * total
        cumulative = 0.0
        for item in normalized:
            cumulative += item.weight
            if draw < cumulative:
                return item.id
        return None
