"""保留キュー（新規生成候補を人が確認するまで保持する）。

プールへの自動追加はしない。承認後に呼び出し側がプールへ登録する。
実行時の上限（max_items）と退避・ドロップ計数を持ち、状態を辞書で保存・復元できる。
"""

from __future__ import annotations

import copy
from collections.abc import Collection
from typing import TypeGuard

STATUS_PENDING = "pending"
STATUS_APPROVED = "approved"
STATUS_REJECTED = "rejected"
STATUS_VALUES = (STATUS_PENDING, STATUS_APPROVED, STATUS_REJECTED)
RESOLVE_VALUES = (STATUS_APPROVED, STATUS_REJECTED)

MAX_ITEMS_MIN = 1
MAX_ITEMS_MAX = 10000
STATE_ITEMS_DEFAULT_MAX = 10000
ID_MAX = 10**9
TICK_MAX = 10**9
CONTEXT_STRING_MAX = 200
PAIR_SIZE = 2
STATE_KEYS = frozenset({"next_id", "items", "dropped"})
ITEM_KEYS = frozenset({"id", "context", "reason", "status"})
CONTEXT_KEYS = frozenset({"pair", "reason", "tick"})


def _is_int(value: object) -> TypeGuard[int]:
    """bool を除く整数かどうか。"""
    return isinstance(value, int) and not isinstance(value, bool)


def _validate_max_items(value: object) -> int | None:
    """max_items（None または 1〜10000 の整数・bool不可）を検証して返す。

    Raises:
        ValueError: 型・範囲が不正な場合。
    """
    if value is None:
        return None
    if not _is_int(value) or not MAX_ITEMS_MIN <= value <= MAX_ITEMS_MAX:
        raise ValueError(
            f"max_items は {MAX_ITEMS_MIN}〜{MAX_ITEMS_MAX} の整数または None で指定してください"
        )
    return value


def _validate_vocabulary(value: object) -> frozenset[str] | None:
    """reason_vocabulary（None または非空文字列の集合）を検証して返す。

    Raises:
        ValueError: 文字列そのもの・列挙できない値・非文字列・空文字列を含む場合。
    """
    if value is None:
        return None
    if isinstance(value, str) or not isinstance(value, Collection):
        raise ValueError("reason_vocabulary は文字列の集合やリストで指定してください")
    items = list(value)
    if not items:
        raise ValueError("reason_vocabulary は空にできません")
    for item in items:
        if not isinstance(item, str) or not item.strip():
            raise ValueError("reason_vocabulary の要素は非空の文字列にしてください")
    return frozenset(items)


def _require_str(value: object, label: str, *, max_length: int | None = None) -> str:
    """非空の文字列であることを検証して返す。"""
    if not isinstance(value, str) or not value.strip():
        raise ValueError(f"{label}: 非空の文字列で指定してください")
    if max_length is not None and len(value) > max_length:
        raise ValueError(f"{label}: {max_length}文字以内にしてください")
    return value


class PendingQueue:
    """保留項目のメモリ内キュー（永続化は非スコープ）。

    項目は ``{"id", "context", "reason", "status"}`` の辞書で、IDは1始まりの連番。
    ``max_items`` を指定すると、満杯時は最古の解決済みを退避し、それでも満杯なら
    新規項目を捨てて ``dropped`` を加算する。
    """

    def __init__(
        self,
        max_items: int | None = None,
        *,
        reason_vocabulary: Collection[str] | None = None,
    ) -> None:
        """空のキューを作る。

        Args:
            max_items: 保持する項目数の上限（1〜10000）。None は上限なし（M1 互換）。
            reason_vocabulary: 受け付ける理由の語彙。指定時は enqueue と
                from_state の両方で所属を検証する。

        Raises:
            ValueError: max_items / reason_vocabulary が不正な場合。
        """
        self._max_items = _validate_max_items(max_items)
        self._reason_vocabulary = _validate_vocabulary(reason_vocabulary)
        self._items: dict[int, dict] = {}
        self._next_id = 1
        self._dropped = 0

    @property
    def dropped(self) -> int:
        """上限超過で捨てた項目数。"""
        return self._dropped

    def _evict_oldest_resolved(self) -> bool:
        """最も古い解決済み項目を1件消す。消せたら True。"""
        for item_id in sorted(self._items):
            if self._items[item_id]["status"] in RESOLVE_VALUES:
                del self._items[item_id]
                return True
        return False

    def enqueue(self, context: dict, reason: str) -> dict | None:
        """保留項目を1件追加する。

        満杯時は最古の解決済みを退避し、それでも満杯なら捨てて ``dropped`` を
        加算する。

        Args:
            context: 記録する文脈（深いコピーで保持する）。
            reason: 保留にした理由（語彙が指定されていれば所属するもの）。

        Returns:
            追加した項目の深いコピー。上限超過で捨てた場合は None。

        Raises:
            ValueError: context が辞書でない、reason が非空文字列でない、
                または reason が語彙に含まれない場合。
        """
        if not isinstance(context, dict):
            raise ValueError("context は辞書で指定してください")
        if not isinstance(reason, str) or not reason.strip():
            raise ValueError("reason は非空の文字列で指定してください")
        if self._reason_vocabulary is not None and reason not in self._reason_vocabulary:
            raise ValueError(f"reason が語彙に含まれていません: {reason!r}")
        if self._max_items is not None and len(self._items) >= self._max_items:
            self._evict_oldest_resolved()
            if len(self._items) >= self._max_items:
                self._dropped += 1
                return None
        item = {
            "id": self._next_id,
            "context": copy.deepcopy(context),
            "reason": reason,
            "status": STATUS_PENDING,
        }
        self._items[self._next_id] = item
        self._next_id += 1
        return copy.deepcopy(item)

    def items(self, status: str | None = None) -> list[dict]:
        """項目をID順の深いコピーで返す。

        Args:
            status: 絞り込む status。None は全件。

        Returns:
            項目のコピーリスト（ID昇順）。

        Raises:
            ValueError: status が None / pending / approved / rejected 以外の場合。
        """
        if status is not None and status not in STATUS_VALUES:
            raise ValueError(f"status が不正です: {status!r}")
        return [
            copy.deepcopy(self._items[item_id])
            for item_id in sorted(self._items)
            if status is None or self._items[item_id]["status"] == status
        ]

    def resolve(self, item_id: int, status: str) -> dict:
        """pending の項目を approved / rejected へ遷移させる。

        Args:
            item_id: 対象のID。
            status: 遷移先（approved / rejected）。

        Returns:
            更新後の項目の深いコピー。

        Raises:
            ValueError: status が不正、または pending 以外からの遷移の場合。
            KeyError: 未知のIDの場合。
        """
        if status not in RESOLVE_VALUES:
            raise ValueError(f"status が不正です: {status!r}")
        if not isinstance(item_id, int) or isinstance(item_id, bool) or item_id not in self._items:
            raise KeyError(item_id)
        item = self._items[item_id]
        if item["status"] != STATUS_PENDING:
            raise ValueError(
                f"pending からのみ遷移できます: id={item_id} status={item['status']!r}"
            )
        item["status"] = status
        return copy.deepcopy(item)

    def to_state(self) -> dict:
        """実行状態を辞書で返す（items はID昇順の深いコピー）。

        Returns:
            ``{"next_id": int, "items": [entry...], "dropped": int}``。
        """
        return {"next_id": self._next_id, "items": self.items(), "dropped": self._dropped}

    def _state_items_limit(self) -> int:
        """from_state で受け付ける items 件数の上限。"""
        if self._max_items is None:
            return STATE_ITEMS_DEFAULT_MAX
        return min(self._max_items, STATE_ITEMS_DEFAULT_MAX)

    def _validate_state_item(
        self, raw: object, index: int
    ) -> tuple[dict, tuple[str, str, str] | None]:
        """from_state の item 1件を検証し、正規化した項目と pending キーを返す。"""
        label = f"items[{index}]"
        if not isinstance(raw, dict):
            raise ValueError(f"{label}: オブジェクトで指定してください")
        if set(raw) != ITEM_KEYS:
            raise ValueError(f"{label}: キーは id/context/reason/status のみにしてください")
        item_id = raw["id"]
        if not _is_int(item_id) or not 1 <= item_id <= ID_MAX:
            raise ValueError(f"{label}.id: 1以上の整数で指定してください")
        status = raw["status"]
        if status not in STATUS_VALUES:
            raise ValueError(f"{label}.status: pending/approved/rejected のいずれかにしてください")
        reason = _require_str(raw["reason"], f"{label}.reason")
        if self._reason_vocabulary is not None and reason not in self._reason_vocabulary:
            raise ValueError(f"{label}.reason: 語彙に含まれる理由にしてください")
        context = raw["context"]
        if not isinstance(context, dict):
            raise ValueError(f"{label}.context: オブジェクトで指定してください")
        if set(context) != CONTEXT_KEYS:
            raise ValueError(f"{label}.context: キーは pair/reason/tick のみにしてください")
        raw_pair = context["pair"]
        if not isinstance(raw_pair, list) or len(raw_pair) != PAIR_SIZE:
            raise ValueError(f"{label}.context.pair: 文字列2件のリストで指定してください")
        pair = [
            _require_str(token, f"{label}.context.pair", max_length=CONTEXT_STRING_MAX)
            for token in raw_pair
        ]
        if pair[0] >= pair[1]:
            raise ValueError(f"{label}.context.pair: 昇順の異なる2つの ID にしてください")
        context_reason = _require_str(
            context["reason"], f"{label}.context.reason", max_length=CONTEXT_STRING_MAX
        )
        if context_reason != reason:
            raise ValueError(f"{label}.context.reason: reason と一致させてください")
        tick = context["tick"]
        if not _is_int(tick) or not 0 <= tick <= TICK_MAX:
            raise ValueError(f"{label}.context.tick: 0〜{TICK_MAX} の整数で指定してください")
        normalized = {
            "id": item_id,
            "context": {"pair": list(pair), "reason": context_reason, "tick": tick},
            "reason": reason,
            "status": status,
        }
        pending_key = (pair[0], pair[1], reason) if status == STATUS_PENDING else None
        return normalized, pending_key

    def from_state(self, data: object) -> None:
        """実行状態を外部入力として検証し、一括で適用する。

        検証: 辞書・未知キー拒否・items の件数上限・IDの一意性と範囲・
        status 3値・理由の語彙・context の厳密スキーマ・pending 内の
        ``(pair, reason)`` 一意・next_id / dropped の範囲と整合。
        全検証後に適用するため、失敗時は現在の状態を変えない。

        Args:
            data: ``to_state`` が返す形式の辞書。

        Raises:
            ValueError: 型・キー・件数・値域・整合性のいずれかに違反した場合。
                メッセージはフィールドパスと制約のみを含む。
        """
        if not isinstance(data, dict):
            raise ValueError("state: オブジェクトで指定してください")
        if set(data) != STATE_KEYS:
            raise ValueError("state: キーは next_id/items/dropped のみにしてください")
        raw_items = data["items"]
        if not isinstance(raw_items, list):
            raise ValueError("items: リストで指定してください")
        if len(raw_items) > self._state_items_limit():
            raise ValueError(f"items: {self._state_items_limit()}件以下にしてください")
        normalized: dict[int, dict] = {}
        pending_keys: set[tuple[str, str, str]] = set()
        for index, raw in enumerate(raw_items):
            item, pending_key = self._validate_state_item(raw, index)
            if item["id"] in normalized:
                raise ValueError(f"items[{index}].id: 重複しています")
            if pending_key is not None:
                if pending_key in pending_keys:
                    raise ValueError(f"items[{index}]: pending の (pair, reason) が重複しています")
                pending_keys.add(pending_key)
            normalized[item["id"]] = item
        max_id = max(normalized) if normalized else 0
        next_id = data["next_id"]
        if not _is_int(next_id) or not 1 <= next_id <= ID_MAX:
            raise ValueError(f"next_id: 1〜{ID_MAX} の整数で指定してください")
        if next_id < max_id + 1:
            raise ValueError("next_id: 最大の id + 1 以上にしてください")
        dropped = data["dropped"]
        if not _is_int(dropped) or not 0 <= dropped <= ID_MAX:
            raise ValueError(f"dropped: 0〜{ID_MAX} の整数で指定してください")
        self._items = normalized
        self._next_id = next_id
        self._dropped = dropped
