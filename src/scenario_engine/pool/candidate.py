"""候補（会話イベント案）のデータモデルと検証。

候補はゲーム非依存の値オブジェクトで、条件 DSL・effects・クールダウン等を
フィールドとして持ち、生成時に型・上限・相互制約を検証する。
"""

from __future__ import annotations

import copy
from dataclasses import dataclass, field, fields
from typing import TypeGuard

ID_MAX_LENGTH = 100
PARTICIPANTS_MAX = 4
POSITION_TOKENS = ("a", "b", "c", "d")
LINES_MIN = 1
LINES_MAX = 50
LINE_TEXT_MAX_LENGTH = 2000
LOCATION_MAX_LENGTH = 200
LABEL_MAX_LENGTH = 100
EFFECTS_MAX = 50
EFFECT_DELTA_MAX = 1000
SETS_FLAGS_MAX = 50
TAGS_MAX = 20
COOLDOWN_MAX = 10000
MAX_USES_MAX = 10000
WEIGHT_MAX = 1000
STATUS_VALUES = ("active", "disabled", "retired")
LINE_KEYS = frozenset({"speaker", "text"})


class CandidateError(ValueError):
    """候補・プール・入力 JSON の検証に失敗した。"""


def _is_int(value: object) -> TypeGuard[int]:
    """bool を除く整数かどうか。"""
    return isinstance(value, int) and not isinstance(value, bool)


def _require_str(value: object, label: str, *, max_length: int | None = None) -> str:
    """非空の文字列であることを検証して返す。"""
    if not isinstance(value, str):
        raise CandidateError(f"{label} は文字列で指定してください: {value!r}")
    if not value.strip():
        raise CandidateError(f"{label} は空にできません")
    if max_length is not None and len(value) > max_length:
        raise CandidateError(f"{label} は{max_length}文字以内にしてください")
    return value


def _require_int(value: object, label: str, *, minimum: int, maximum: int | None = None) -> int:
    """bool でない整数で、指定範囲内であることを検証して返す。"""
    if not _is_int(value):
        raise CandidateError(f"{label} は整数で指定してください: {value!r}")
    if value < minimum or (maximum is not None and value > maximum):
        upper = "上限なし" if maximum is None else f"最大 {maximum}"
        raise CandidateError(f"{label} は {minimum}〜{upper} で指定してください: {value}")
    return value


def _require_str_list(
    value: object,
    label: str,
    *,
    minimum_items: int,
    maximum_items: int | None,
    max_length: int,
) -> list[str]:
    """文字列リスト（件数・各長・重複なし）を検証して新しいリストを返す。"""
    if not isinstance(value, list):
        raise CandidateError(f"{label} はリストで指定してください")
    if len(value) < minimum_items or (maximum_items is not None and len(value) > maximum_items):
        if maximum_items is None:
            expected = f"{minimum_items}件以上"
        else:
            expected = f"{minimum_items}〜{maximum_items}件"
        raise CandidateError(f"{label} は{expected}にしてください")
    items = [_require_str(item, f"{label} の要素", max_length=max_length) for item in value]
    if len(set(items)) != len(items):
        raise CandidateError(f"{label} に重複があります")
    return items


def _require_lines(value: object, participants: list[str]) -> list[dict]:
    """台詞行リストを検証し、正規化した行の新しいリストを返す。"""
    if not isinstance(value, list):
        raise CandidateError("lines はリストで指定してください")
    if not LINES_MIN <= len(value) <= LINES_MAX:
        raise CandidateError(f"lines は{LINES_MIN}〜{LINES_MAX}行にしてください")
    allowed_speakers = {"narrator", *participants}
    allowed_speakers.update(POSITION_TOKENS[: len(participants)])
    lines: list[dict] = []
    for index, line in enumerate(value):
        if not isinstance(line, dict):
            raise CandidateError(f"lines[{index}] はオブジェクトで指定してください")
        unknown = set(line) - LINE_KEYS
        if unknown:
            raise CandidateError(
                f"lines[{index}] に未知のキーがあります: {sorted(repr(k) for k in unknown)}"
            )
        speaker = _require_str(
            line.get("speaker"), f"lines[{index}].speaker", max_length=ID_MAX_LENGTH
        )
        text = _require_str(
            line.get("text"), f"lines[{index}].text", max_length=LINE_TEXT_MAX_LENGTH
        )
        if speaker not in allowed_speakers:
            raise CandidateError(
                f"lines[{index}].speaker は a〜d（participants の人数まで）/narrator"
                f" か participants の ID にしてください: {speaker!r}"
            )
        lines.append({"speaker": speaker, "text": text})
    return lines


def _require_effects(value: object, label: str) -> dict[str, int]:
    """軸キー→変化量の辞書（件数・型・絶対値上限）を検証して返す。"""
    if not isinstance(value, dict):
        raise CandidateError(f"{label} はオブジェクトで指定してください")
    if len(value) > EFFECTS_MAX:
        raise CandidateError(f"{label} は最大{EFFECTS_MAX}件にしてください")
    effects: dict[str, int] = {}
    for axis, delta in value.items():
        key = _require_str(axis, f"{label} の軸キー")
        effects[key] = _require_int(
            delta,
            f"{label}[{key}]",
            minimum=-EFFECT_DELTA_MAX,
            maximum=EFFECT_DELTA_MAX,
        )
    return effects


def _validate_conditions_dsl(conditions: dict, participants: list[str]) -> None:
    """条件 DSL を検証する（循環 import を避けるため呼び出し時に読み込む）。"""
    from scenario_engine.pool.conditions import validate_conditions

    validate_conditions(conditions, participants)


@dataclass
class Candidate:
    """候補1件（1つの会話イベント案）。

    Attributes:
        id: 候補ID（非空・最大100文字）。
        participants: 参加者ID（1〜4件・重複なし）。先頭から順に ``a``, ``b``,
            ``c``, ``d`` に対応する。
        lines: 台詞行（1〜50行）。各行は ``{"speaker": str, "text": str}``。
        location: 発火場所。None は場所を問わない。
        time_window: 発火時間帯の許容リスト。None は時間を問わない。
        conditions: 条件 DSL（`pool/conditions.py`）。
        effects: ``a``→``b`` 方向の関係値変化量（軸キー→delta）。
        effects_reverse: ``b``→``a`` 方向の関係値変化量。
        sets_flags: 発火時に立てるフラグ名。
        cooldown: 再発火までのクールダウン（tick）。
        used_count: 使用回数（プールが更新する）。
        max_uses: 使用上限。None は無制限。
        tags: 分類タグ。
        slot: ゲーム側の発火カテゴリ等のメタデータ（エンジンは解釈しない）。
        status: ``active`` / ``disabled`` / ``retired``。
        weight: 選択時の重み（1〜1000）。
    """

    id: str
    participants: list[str]
    lines: list[dict]
    location: str | None = None
    time_window: list[str] | None = None
    conditions: dict = field(default_factory=dict)
    effects: dict[str, int] = field(default_factory=dict)
    effects_reverse: dict[str, int] = field(default_factory=dict)
    sets_flags: list[str] = field(default_factory=list)
    cooldown: int = 0
    used_count: int = 0
    max_uses: int | None = None
    tags: list[str] = field(default_factory=list)
    slot: str = "field_talk"
    status: str = "active"
    weight: int = 1

    def __post_init__(self) -> None:
        """全フィールドを検証し、可変フィールドを自前のコピーへ置き換える。

        Raises:
            CandidateError: 型・上限・相互制約のいずれかに違反した場合。
            ConditionError: 条件 DSL が不正な場合（CandidateError の派生）。
        """
        self.id = _require_str(self.id, "id", max_length=ID_MAX_LENGTH)
        self.participants = _require_str_list(
            self.participants,
            "participants",
            minimum_items=1,
            maximum_items=PARTICIPANTS_MAX,
            max_length=ID_MAX_LENGTH,
        )
        self.lines = _require_lines(self.lines, self.participants)
        if self.location is not None:
            self.location = _require_str(self.location, "location", max_length=LOCATION_MAX_LENGTH)
        if self.time_window is not None:
            self.time_window = _require_str_list(
                self.time_window,
                "time_window",
                minimum_items=1,
                maximum_items=None,
                max_length=LABEL_MAX_LENGTH,
            )
        if not isinstance(self.conditions, dict):
            raise CandidateError("conditions はオブジェクトで指定してください")
        _validate_conditions_dsl(self.conditions, self.participants)
        self.conditions = copy.deepcopy(self.conditions)
        self.effects = _require_effects(self.effects, "effects")
        self.effects_reverse = _require_effects(self.effects_reverse, "effects_reverse")
        if (self.effects or self.effects_reverse) and len(self.participants) != 2:
            raise CandidateError(
                "effects / effects_reverse を持つ候補は participants がちょうど2人必要です"
            )
        self.sets_flags = _require_str_list(
            self.sets_flags,
            "sets_flags",
            minimum_items=0,
            maximum_items=SETS_FLAGS_MAX,
            max_length=LABEL_MAX_LENGTH,
        )
        self.cooldown = _require_int(self.cooldown, "cooldown", minimum=0, maximum=COOLDOWN_MAX)
        self.used_count = _require_int(self.used_count, "used_count", minimum=0)
        if self.max_uses is not None:
            self.max_uses = _require_int(self.max_uses, "max_uses", minimum=1, maximum=MAX_USES_MAX)
        self.tags = _require_str_list(
            self.tags,
            "tags",
            minimum_items=0,
            maximum_items=TAGS_MAX,
            max_length=LABEL_MAX_LENGTH,
        )
        self.slot = _require_str(self.slot, "slot", max_length=LABEL_MAX_LENGTH)
        if not isinstance(self.status, str) or self.status not in STATUS_VALUES:
            raise CandidateError(
                f"status は {'/'.join(STATUS_VALUES)} のいずれかにしてください: {self.status!r}"
            )
        self.weight = _require_int(self.weight, "weight", minimum=1, maximum=WEIGHT_MAX)

    def to_dict(self) -> dict:
        """全フィールドを JSON 化可能な辞書として返す（深いコピー）。

        Returns:
            全フィールドを含む辞書。``from_dict`` と往復可能。
        """
        return {f.name: copy.deepcopy(getattr(self, f.name)) for f in fields(self)}

    @classmethod
    def from_dict(cls, data: object) -> Candidate:
        """辞書から候補を復元する（未知フィールドは拒否）。

        Args:
            data: 候補を表す辞書。

        Returns:
            検証済みの候補。

        Raises:
            CandidateError: 辞書でない・未知フィールド・必須欠落・検証失敗の場合。
        """
        if not isinstance(data, dict):
            raise CandidateError("候補はオブジェクトで指定してください")
        unknown = set(data) - _FIELD_NAMES
        if unknown:
            raise CandidateError(
                f"候補に未知のフィールドがあります: {sorted(repr(k) for k in unknown)}"
            )
        try:
            return cls(**data)
        except TypeError as exc:
            raise CandidateError(f"候補の形式が不正です: {exc}") from exc


_FIELD_NAMES = frozenset(f.name for f in fields(Candidate))
