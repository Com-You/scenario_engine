"""候補の effects を関係値へ適用する。

数値の更新はプログラムが行い、clamp は ``domain.relationships`` に委譲する。
"""

from __future__ import annotations

from typing import TypeGuard

from scenario_engine.domain.relationships import apply_effects
from scenario_engine.pool.candidate import Candidate, CandidateError

DEFAULT_RELATIONSHIP = 50


def _is_int(value: object) -> TypeGuard[int]:
    """bool を除く整数かどうか。"""
    return isinstance(value, int) and not isinstance(value, bool)


def _validate_feelings(feelings: dict) -> None:
    """feelings の全キー（3要素タプル・非空str）と値（bool不可のint）を検証する。"""
    for key, value in feelings.items():
        if (
            not isinstance(key, tuple)
            or len(key) != 3
            or any(not isinstance(part, str) or not part.strip() for part in key)
        ):
            raise CandidateError(
                f"feelings のキーは (from, to, axis) の非空文字列タプルにしてください: {key!r}"
            )
        if not _is_int(value):
            raise CandidateError(f"関係値は整数で保持してください: {key!r} = {value!r}")


def _apply_one(
    feelings: dict[tuple[str, str, str], int],
    from_id: str,
    to_id: str,
    axis: str,
    delta: int,
) -> dict:
    """1軸分の変化を適用して記録を返す（clamp は domain に委譲）。"""
    key = (from_id, to_id, axis)
    before = feelings.get(key, DEFAULT_RELATIONSHIP)
    if not _is_int(before):
        raise CandidateError(f"関係値は整数で保持してください: {key!r} = {before!r}")
    after = apply_effects(before, delta)
    feelings[key] = after
    return {
        "from": from_id,
        "to": to_id,
        "axis": axis,
        "delta": delta,
        "before": before,
        "after": after,
    }


def apply_candidate_effects(
    candidate: Candidate, feelings: dict[tuple[str, str, str], int]
) -> list[dict]:
    """候補の effects を feelings にその場で適用し、適用記録を返す。

    ``effects`` は ``(a, b, axis)``、``effects_reverse`` は ``(b, a, axis)`` に
    適用する。記録の順序は effects の軸キー昇順 → effects_reverse の軸キー昇順。
    ``sets_flags`` はここでは適用しない（呼び出し側がフラグを更新する）。

    Args:
        candidate: 適用対象の候補。
        feelings: 向き付き関係値の辞書。この関数が破壊的に更新する。

    Returns:
        ``{"from", "to", "axis", "delta", "before", "after"}`` のリスト。
        before / after は記録用で、after は 0〜100 に clamp 済み。

    Raises:
        CandidateError: 引数の型が不正、feelings のキーが3要素タプルでない・
            値が整数でない、effects を持つのに participants がちょうど2人でない場合。
    """
    if not isinstance(candidate, Candidate):
        raise CandidateError("candidate は Candidate で指定してください")
    if not isinstance(feelings, dict):
        raise CandidateError("feelings は辞書で指定してください")
    _validate_feelings(feelings)
    has_effects = bool(candidate.effects or candidate.effects_reverse)
    if has_effects and len(candidate.participants) != 2:
        raise CandidateError(
            "effects / effects_reverse を持つ候補は participants がちょうど2人必要です"
        )
    applied: list[dict] = []
    if not has_effects:
        return applied
    a_id, b_id = candidate.participants
    for axis in sorted(candidate.effects):
        applied.append(_apply_one(feelings, a_id, b_id, axis, candidate.effects[axis]))
    for axis in sorted(candidate.effects_reverse):
        applied.append(_apply_one(feelings, b_id, a_id, axis, candidate.effects_reverse[axis]))
    return applied
