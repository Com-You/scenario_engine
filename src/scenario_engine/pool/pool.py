"""候補プール（保存・絞り込み・使用記録・外部入力の読込）。

絞り込みは決定論的に行い、条件・クールダウン・使用済みで候補を減らす。
"""

from __future__ import annotations

import copy
import json
from collections.abc import Iterable, Set
from dataclasses import dataclass
from pathlib import Path
from typing import TypeGuard

from scenario_engine.pool.candidate import Candidate, CandidateError
from scenario_engine.pool.conditions import evaluate_conditions, validate_conditions
from scenario_engine.pool.context import ConditionContext

LIMIT_MIN = 1
LIMIT_MAX = 50
POOL_MAX = 1000
JSON_SIZE_MAX = 1024 * 1024
STATUS_ACTIVE = "active"
PARTICIPANTS_MODES = ("exact", "subset", "superset")
POOL_STATE_KEYS = frozenset({"candidates"})
POOL_ENTRY_STATE_KEYS = frozenset({"used_count", "last_used"})


@dataclass(frozen=True)
class FilterResult:
    """絞り込みの結果。

    Attributes:
        selected: 採用候補（ID昇順・最大 limit 件・深いコピー）。
        rejected: 除外された候補ID→除外理由（ID昇順）。
        truncated: 採用可能だが limit に収まらず切り捨てた候補ID（ID昇順）。
    """

    selected: list[Candidate]
    rejected: dict[str, str]
    truncated: list[str]


def _is_int(value: object) -> TypeGuard[int]:
    """bool を除く整数かどうか。"""
    return isinstance(value, int) and not isinstance(value, bool)


def _normalize_participants(participants: object) -> frozenset[str] | None:
    """participants 絞り込み（None または非空の文字列集合）を正規化する。

    Raises:
        CandidateError: 集合でない・空集合・文字列以外の要素を含む場合。
    """
    if participants is None:
        return None
    if not isinstance(participants, Set):
        raise CandidateError("participants は文字列の集合で指定してください")
    if not participants:
        raise CandidateError("participants は空にできません")
    if any(not isinstance(item, str) for item in participants):
        raise CandidateError("participants の要素は文字列で指定してください")
    return frozenset(participants)


def _participants_match(
    candidate_participants: set[str], target: frozenset[str], mode: str
) -> bool:
    """候補の participants 集合を指定モードで target と比較する。"""
    if mode == "exact":
        return candidate_participants == target
    if mode == "subset":
        return candidate_participants <= target
    return candidate_participants >= target


class CandidatePool:
    """候補の集合と使用状態（メモリのみ・永続化は非スコープ）。

    内部状態は外部へ露出しない。アクセサはすべて深いコピーを返す。
    """

    def __init__(self, candidates: Iterable[Candidate] = ()) -> None:
        """初期候補を検証して登録する。

        Args:
            candidates: 初期候補の列。

        Raises:
            CandidateError: 候補でない要素、またはIDが重複している場合。
        """
        self._candidates: dict[str, Candidate] = {}
        self._last_used: dict[str, int] = {}
        for candidate in candidates:
            self.add(candidate)

    def add(self, candidate: Candidate) -> None:
        """候補を1件登録する。

        Args:
            candidate: 登録する候補。

        Raises:
            CandidateError: 候補でない、IDが重複、または条件 DSL が不正な場合。
        """
        if not isinstance(candidate, Candidate):
            raise CandidateError("candidate は Candidate で指定してください")
        if candidate.id in self._candidates:
            raise CandidateError(f"候補 ID が重複しています: {candidate.id}")
        validate_conditions(candidate.conditions, candidate.participants)
        self._candidates[candidate.id] = copy.deepcopy(candidate)

    def get(self, id: str) -> Candidate | None:
        """IDで候補を取得する（深いコピー）。

        Args:
            id: 候補ID。

        Returns:
            見つかれば候補のコピー、無ければ None。
        """
        if not isinstance(id, str):
            return None
        candidate = self._candidates.get(id)
        return copy.deepcopy(candidate) if candidate is not None else None

    def all(self) -> list[Candidate]:
        """全候補をID昇順の深いコピーで返す。

        Returns:
            候補のコピーリスト。
        """
        return [copy.deepcopy(self._candidates[key]) for key in sorted(self._candidates)]

    def filter(self, ctx: ConditionContext, *, limit: int = 10) -> list[Candidate]:
        """条件・場所・時間窓・使用済み・クールダウンで絞り込む。

        Args:
            ctx: 現在の状況。
            limit: 採用件数の上限（1〜50）。

        Returns:
            採用候補（ID昇順・最大 limit 件・深いコピー）。

        Raises:
            CandidateError: ctx / limit の型・範囲が不正な場合。
        """
        return self.filter_explained(ctx, limit=limit).selected

    def filter_explained(
        self,
        ctx: ConditionContext,
        *,
        limit: int = 10,
        participants: Set[str] | None = None,
        participants_mode: str = "exact",
    ) -> FilterResult:
        """絞り込み結果を除外理由・切り捨てID付きで返す。

        1候補の評価順は status → location → time_window → conditions →
        used_up → cooldown。対象はID昇順に評価する。

        Args:
            ctx: 現在の状況。
            limit: 採用件数の上限（1〜50）。
            participants: 指定時は候補の participants 集合をこれと比較して
                評価対象を絞る（None は全候補）。対象外は評価前に除外し、
                除外理由には含めない。
            participants_mode: ``participants`` との比較方法。``exact`` は
                集合一致（既定・従来挙動）、``subset`` は候補が指定集合の
                部分集合、``superset`` は候補が指定集合を含む。

        Returns:
            採用候補・除外理由・切り捨てIDを持つ結果。

        Raises:
            CandidateError: ctx / limit / participants / participants_mode の
                型・範囲が不正な場合。
            ConditionError: 候補の条件 DSL が不正な場合。
        """
        if not isinstance(ctx, ConditionContext):
            raise CandidateError("ctx は ConditionContext で指定してください")
        if not _is_int(limit) or not LIMIT_MIN <= limit <= LIMIT_MAX:
            raise CandidateError(
                f"limit は {LIMIT_MIN}〜{LIMIT_MAX} の整数で指定してください: {limit!r}"
            )
        if participants_mode not in PARTICIPANTS_MODES:
            raise CandidateError(
                "participants_mode は "
                f"{'/'.join(PARTICIPANTS_MODES)} のいずれかにしてください: "
                f"{participants_mode!r}"
            )
        target = _normalize_participants(participants)
        rejected: dict[str, str] = {}
        eligible: list[str] = []
        for candidate_id in sorted(self._candidates):
            candidate = self._candidates[candidate_id]
            if target is not None and not _participants_match(
                set(candidate.participants), target, participants_mode
            ):
                continue
            reason = self._exclude_reason(candidate, ctx)
            if reason is None:
                eligible.append(candidate_id)
            else:
                rejected[candidate_id] = reason
        selected_ids = eligible[:limit]
        truncated = eligible[limit:]
        selected = [copy.deepcopy(self._candidates[key]) for key in selected_ids]
        return FilterResult(selected=selected, rejected=rejected, truncated=truncated)

    def _exclude_reason(self, candidate: Candidate, ctx: ConditionContext) -> str | None:
        """1候補を評価し、除外理由（採用なら None）を返す。"""
        if candidate.status != STATUS_ACTIVE:
            return f"status:{candidate.status}"
        if candidate.location is not None and candidate.location != ctx.place:
            return f"location:{ctx.place}"
        if candidate.time_window is not None and ctx.time_label not in candidate.time_window:
            return f"time_window:{ctx.time_label}"
        if not evaluate_conditions(candidate.conditions, candidate, ctx):
            return "conditions"
        if candidate.max_uses is not None and candidate.used_count >= candidate.max_uses:
            return f"used_up:{candidate.used_count}/{candidate.max_uses}"
        last_used = self._last_used.get(candidate.id)
        if last_used is not None:
            remaining = candidate.cooldown - (ctx.tick - last_used)
            if remaining > 0:
                return f"cooldown:{remaining}"
        return None

    def mark_used(self, id: str, tick: int) -> Candidate:
        """候補の使用回数を1増やし、最終使用tickを記録する。

        Args:
            id: 候補ID。
            tick: 使用したtick（0以上の整数）。

        Returns:
            更新後の候補の深いコピー。

        Raises:
            KeyError: 未知の候補ID。
            CandidateError: tick が 0 以上の整数（bool不可）でない場合。
        """
        if not isinstance(id, str) or id not in self._candidates:
            raise KeyError(id)
        if not _is_int(tick) or tick < 0:
            raise CandidateError(f"tick は 0 以上の整数で指定してください: {tick!r}")
        candidate = self._candidates[id]
        candidate.used_count += 1
        self._last_used[id] = tick
        return copy.deepcopy(candidate)

    def last_used(self, id: str) -> int | None:
        """候補の最終使用tickを返す（未使用・未知IDは None）。

        Args:
            id: 候補ID。

        Returns:
            最終使用tick、または None。
        """
        if not isinstance(id, str):
            return None
        return self._last_used.get(id)

    def to_state(self) -> dict:
        """実行状態（使用回数・最終使用tick）をID昇順の辞書で返す。

        Returns:
            ``{"candidates": {id: {"used_count": int, "last_used": int | None}}}``。
        """
        return {
            "candidates": {
                candidate_id: {
                    "used_count": self._candidates[candidate_id].used_count,
                    "last_used": self._last_used.get(candidate_id),
                }
                for candidate_id in sorted(self._candidates)
            }
        }

    def from_state(self, data: object) -> None:
        """実行状態を外部入力として検証し、一括で適用する。

        検証: 辞書・未知キー拒否・ID集合の完全一致・``used_count`` は0以上の
        整数（bool不可）・``last_used`` は None または0以上の整数（bool不可）・
        ``last_used`` がある場合は ``used_count > 0``（逆は許容）。
        全検証後に適用するため、失敗時は現在の状態を変えない。

        Args:
            data: ``to_state`` が返す形式の辞書。

        Raises:
            CandidateError: 型・キー・ID集合・値域のいずれかに違反した場合。
                メッセージはフィールドパスと制約のみを含む。
        """
        if not isinstance(data, dict):
            raise CandidateError("state: オブジェクトで指定してください")
        if set(data) != POOL_STATE_KEYS:
            raise CandidateError("state: キーは candidates のみにしてください")
        raw = data["candidates"]
        if not isinstance(raw, dict):
            raise CandidateError("state.candidates: オブジェクトで指定してください")
        if set(raw) != set(self._candidates):
            raise CandidateError("state.candidates: 候補IDの集合がプールと一致しません")
        validated: dict[str, tuple[int, int | None]] = {}
        for candidate_id in sorted(self._candidates):
            entry = raw[candidate_id]
            label = f"state.candidates[{candidate_id}]"
            if not isinstance(entry, dict):
                raise CandidateError(f"{label}: オブジェクトで指定してください")
            if set(entry) != POOL_ENTRY_STATE_KEYS:
                raise CandidateError(f"{label}: キーは used_count と last_used のみにしてください")
            used_count = entry["used_count"]
            if not _is_int(used_count) or used_count < 0:
                raise CandidateError(f"{label}.used_count: 0以上の整数で指定してください")
            last_used = entry["last_used"]
            if last_used is not None and (not _is_int(last_used) or last_used < 0):
                raise CandidateError(f"{label}.last_used: null または0以上の整数で指定してください")
            if last_used is not None and used_count == 0:
                raise CandidateError(
                    f"{label}: last_used は used_count が1以上のときのみ指定できます"
                )
            validated[candidate_id] = (used_count, last_used)
        for candidate_id, (used_count, last_used) in validated.items():
            self._candidates[candidate_id].used_count = used_count
            if last_used is None:
                self._last_used.pop(candidate_id, None)
            else:
                self._last_used[candidate_id] = last_used


def load_candidates(path: str | Path) -> list[Candidate]:
    """候補 JSON を読み込み、検証済みの候補リストを返す。

    形式は ``{"candidates": [...]}`` のオブジェクトのみ。サイズ上限は 1 MiB、
    件数上限は 1000 件で、ID重複は拒否する。パス封じ込めは呼び出し側の責務。

    Args:
        path: 候補 JSON のパス。

    Returns:
        検証済みの候補リスト（JSON の並び順）。

    Raises:
        CandidateError: パス不正・サイズ超過・JSON不正・候補検証の失敗。
    """
    try:
        file_path = Path(path)
        if not file_path.is_file():
            raise CandidateError(f"候補 JSON がファイルとして存在しません: {file_path}")
        if file_path.stat().st_size > JSON_SIZE_MAX:
            raise CandidateError(
                f"候補 JSON は {JSON_SIZE_MAX} バイト以下にしてください: {file_path}"
            )
        text = file_path.read_text(encoding="utf-8")
    except CandidateError:
        raise
    except (OSError, UnicodeDecodeError, TypeError, ValueError) as exc:
        raise CandidateError(f"候補 JSON を読み込めません: {exc}") from exc
    try:
        data = json.loads(text)
    except json.JSONDecodeError as exc:
        raise CandidateError(f"候補 JSON の形式が不正です: {exc}") from exc
    except RecursionError as exc:
        raise CandidateError("候補 JSON のネストが深すぎます") from exc
    if not isinstance(data, dict):
        raise CandidateError("候補 JSON のトップレベルはオブジェクトにしてください")
    if set(data) != {"candidates"}:
        raise CandidateError("候補 JSON のトップレベルキーは candidates のみにしてください")
    raw = data["candidates"]
    if not isinstance(raw, list):
        raise CandidateError("candidates はリストで指定してください")
    if len(raw) > POOL_MAX:
        raise CandidateError(f"候補は最大{POOL_MAX}件にしてください")
    loaded: list[Candidate] = []
    seen: set[str] = set()
    for index, item in enumerate(raw):
        try:
            candidate = Candidate.from_dict(item)
        except CandidateError as exc:
            raise CandidateError(f"candidates[{index}]: {exc}") from exc
        except RecursionError as exc:
            raise CandidateError(f"candidates[{index}]: ネストが深すぎます") from exc
        if candidate.id in seen:
            raise CandidateError(f"候補 ID が重複しています: {candidate.id}")
        seen.add(candidate.id)
        loaded.append(candidate)
    return loaded
