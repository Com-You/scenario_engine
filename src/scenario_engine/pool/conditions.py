"""条件 DSL の検証と評価。

全条件は AND で、``a``〜``d`` は候補の participants の位置（0〜3番目）を指す。
比較はすべて両端を含む。
"""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from typing import TypeGuard

from scenario_engine.pool.candidate import POSITION_TOKENS, Candidate, CandidateError
from scenario_engine.pool.context import ConditionContext

RELATIONSHIP_MIN = 0
RELATIONSHIP_MAX = 100
RELATIONSHIP_KEYS = frozenset({"from", "to", "axis", "min", "max"})
STR_LIST_KEYS = ("place_any_of", "time_any_of", "flags_all", "flags_any")


class ConditionError(CandidateError):
    """条件 DSL のキー・型・値域が不正。"""


def _is_int(value: object) -> TypeGuard[int]:
    """bool を除く整数かどうか。"""
    return isinstance(value, int) and not isinstance(value, bool)


def _validate_non_empty_str(value: object, label: str) -> str:
    """非空の文字列であることを検証して返す。"""
    if not isinstance(value, str) or not value.strip():
        raise ConditionError(f"{label} は非空の文字列で指定してください")
    return value


def _validate_non_negative_int(value: object, label: str) -> int:
    """bool でない 0 以上の整数であることを検証して返す。"""
    if not _is_int(value) or value < 0:
        raise ConditionError(f"{label} は 0 以上の整数で指定してください: {value!r}")
    return value


def _validate_axis_value(value: object, label: str) -> int:
    """関係値の比較値（bool でない 0〜100 の整数）を検証して返す。"""
    if not _is_int(value) or not RELATIONSHIP_MIN <= value <= RELATIONSHIP_MAX:
        raise ConditionError(
            f"{label} は {RELATIONSHIP_MIN}〜{RELATIONSHIP_MAX} の整数で指定してください: {value!r}"
        )
    return value


def _validate_str_list(value: object, label: str) -> list[str]:
    """非空の文字列リストを検証して返す。"""
    if not isinstance(value, list) or not value:
        raise ConditionError(f"{label} は非空のリストで指定してください")
    for item in value:
        if not isinstance(item, str) or not item.strip():
            raise ConditionError(f"{label} の要素は非空の文字列で指定してください")
    return value


def _validate_participant_token(token: object, participants: Sequence[str], label: str) -> str:
    """``a``〜``d`` / キャラID の参照トークンを検証する。

    Raises:
        ConditionError: 文字列でない・空の場合。
        CandidateError: 位置トークンが participants の人数を超える位置を
            参照している場合。
    """
    if not isinstance(token, str) or not token.strip():
        raise ConditionError(f"{label} は非空の文字列で指定してください")
    if token in POSITION_TOKENS:
        position = POSITION_TOKENS.index(token)
        if position >= len(participants):
            if position == 0:
                raise CandidateError(f"{label} が 'a' を参照していますが participants が空です")
            raise CandidateError(
                f"{label} が '{token}' を参照していますが participants は{position + 1}人必要です"
            )
    return token


def _validate_relationship(value: object, participants: Sequence[str]) -> None:
    """relationship 条件（必須キー・値域・min<=max）を検証する。"""
    if not isinstance(value, dict):
        raise ConditionError("relationship はオブジェクトで指定してください")
    unknown = set(value) - RELATIONSHIP_KEYS
    if unknown:
        raise ConditionError(
            f"relationship に未知のキーがあります: {sorted(repr(k) for k in unknown)}"
        )
    for key in ("from", "to", "axis"):
        if key not in value:
            raise ConditionError(f"relationship.{key} は必須です")
    _validate_participant_token(value["from"], participants, "relationship.from")
    _validate_participant_token(value["to"], participants, "relationship.to")
    _validate_non_empty_str(value["axis"], "relationship.axis")
    if "min" not in value and "max" not in value:
        raise ConditionError("relationship は min と max の少なくとも一方が必要です")
    low: int | None = None
    high: int | None = None
    if "min" in value:
        low = _validate_axis_value(value["min"], "relationship.min")
    if "max" in value:
        high = _validate_axis_value(value["max"], "relationship.max")
    if low is not None and high is not None and low > high:
        raise ConditionError("relationship の min は max 以下にしてください")


def validate_condition_set(conditions: Mapping, participants: Sequence[str]) -> None:
    """条件 DSL 全体を participants 文脈で検証する。

    Args:
        conditions: 条件 DSL の辞書。空辞書は常に成立する条件として有効。
        participants: 参照解決に使う参加者ID（先頭から ``a``, ``b``, ``c``, ``d``）。

    Raises:
        ConditionError: 未知キー・値の型不正・空リスト・値域外の場合。
        CandidateError: 位置トークンが participants の人数を超える位置を
            参照している場合。
    """
    if not isinstance(conditions, Mapping):
        raise ConditionError("conditions はオブジェクトで指定してください")
    for key, value in conditions.items():
        if key == "relationship":
            _validate_relationship(value, participants)
        elif key in STR_LIST_KEYS:
            _validate_str_list(value, key)
        elif key == "all_participants_here":
            if not isinstance(value, bool):
                raise ConditionError("all_participants_here は真偽値で指定してください")
        elif key == "last_event_kind":
            _validate_non_empty_str(value, "last_event_kind")
        elif key == "min_tick":
            _validate_non_negative_int(value, "min_tick")
        else:
            raise ConditionError(f"未知の条件キーです: {key!r}")


def validate_conditions(conditions: dict, participants: list[str]) -> None:
    """互換ラッパ。挙動は validate_condition_set と同じ。"""
    validate_condition_set(conditions, participants)


def _resolve(token: str, participants: Sequence[str]) -> str:
    """参照トークンを実キャラIDへ解決する（a〜d は participants の位置）。

    Raises:
        CandidateError: 位置トークンが participants の人数を超える場合。
    """
    if token in POSITION_TOKENS:
        position = POSITION_TOKENS.index(token)
        if position >= len(participants):
            raise CandidateError(f"'{token}' を参照していますが participants が足りません")
        return participants[position]
    return token


def _relationship_matches(value: dict, participants: Sequence[str], ctx: ConditionContext) -> bool:
    """relationship 条件1件を評価する（関係値の欠測は不成立）。"""
    from_id = _resolve(value["from"], participants)
    to_id = _resolve(value["to"], participants)
    key = (from_id, to_id, value["axis"])
    if key not in ctx.feelings:
        return False
    current = ctx.feelings[key]
    if "min" in value and current < value["min"]:
        return False
    if "max" in value and current > value["max"]:
        return False
    return True


def evaluate_condition_set(
    conditions: Mapping, participants: Sequence[str], ctx: ConditionContext
) -> bool:
    """条件 DSL を participants 文脈で AND 評価する。

    Args:
        conditions: 条件 DSL の辞書。
        participants: 参照解決に使う参加者ID（先頭から ``a``, ``b``, ``c``, ``d``）。
        ctx: 現在の状況。

    Returns:
        全条件が成立したら True。関係値が存在しない条件は不成立（False）。
        ``all_participants_here`` は値が true なら全員同席、false なら
        全員同席でないことを要求する。

    Raises:
        ConditionError: DSL が不正な場合。
        CandidateError: 引数の型が不正、または位置トークンが participants の
            人数を超える位置を参照している場合。
    """
    if not isinstance(ctx, ConditionContext):
        raise CandidateError("ctx は ConditionContext で指定してください")
    validate_condition_set(conditions, participants)
    for key, value in conditions.items():
        if key == "relationship":
            if not _relationship_matches(value, participants, ctx):
                return False
        elif key == "place_any_of":
            if ctx.place not in value:
                return False
        elif key == "time_any_of":
            if ctx.time_label not in value:
                return False
        elif key == "flags_all":
            if not set(value) <= ctx.flags:
                return False
        elif key == "flags_any":
            if not set(value) & ctx.flags:
                return False
        elif key == "all_participants_here":
            everyone_here = set(participants) <= ctx.participants_here
            if everyone_here != value:
                return False
        elif key == "last_event_kind":
            if ctx.last_event_kind != value:
                return False
        elif key == "min_tick":
            if ctx.tick < value:
                return False
    return True


def evaluate_conditions(conditions: dict, candidate: Candidate, ctx: ConditionContext) -> bool:
    """互換ラッパ。挙動は evaluate_condition_set と同じ（participants は candidate 由来）。"""
    if not isinstance(candidate, Candidate):
        raise CandidateError("candidate は Candidate で指定してください")
    return evaluate_condition_set(conditions, candidate.participants, ctx)
