"""ストーリービート定義のデータモデル・検証・読込。

Beat は共通シーン（fixed）・特別シーン（special）・エンディング（ending）を表す。
JSON からの読込では型・上限・相互制約を fail-closed で検証する。
"""

from __future__ import annotations

import copy
import json
from collections.abc import Mapping
from dataclasses import dataclass
from pathlib import Path
from types import MappingProxyType
from typing import TypeGuard

from scenario_engine.pool.candidate import CandidateError
from scenario_engine.pool.conditions import validate_condition_set

ID_MAX_LENGTH = 100
PARTICIPANTS_MAX = 8
LINES_MAX = 50
LINE_TEXT_MAX_LENGTH = 2000
EFFECTS_MAX = 50
EFFECT_DELTA_MAX = 1000
FLAGS_MAX = 50
PACK_FLAGS_MAX = 100
BEATS_MAX = 500
COOLDOWN_MAX = 10000
PRIORITY_MAX = 10000
JSON_SIZE_MAX = 1024 * 1024
BEAT_KINDS = ("fixed", "special", "ending")
BEAT_KEYS = frozenset(
    {
        "id",
        "kind",
        "when",
        "participants",
        "once",
        "cooldown",
        "priority",
        "lines",
        "effects",
        "sets_flags",
        "clears_flags",
    }
)
PACK_KEYS = frozenset({"beats", "initial_flags", "external_flags"})
LINE_KEYS = frozenset({"speaker", "text", "inner"})
EFFECT_KEYS = frozenset({"from", "to", "axis", "delta"})


class StoryError(ValueError):
    """ストーリービート層の読込・検証・状態遷移に失敗した。"""


def _is_int(value: object) -> TypeGuard[int]:
    """bool を除く整数かどうか。"""
    return isinstance(value, int) and not isinstance(value, bool)


def _require_str(value: object, label: str, *, max_length: int | None = None) -> str:
    """非空の文字列であることを検証して返す。"""
    if not isinstance(value, str):
        raise StoryError(f"{label}: 文字列で指定してください")
    if not value.strip():
        raise StoryError(f"{label}: 空にできません")
    if max_length is not None and len(value) > max_length:
        raise StoryError(f"{label}: {max_length}文字以内にしてください")
    return value


def _require_int(value: object, label: str, *, minimum: int, maximum: int) -> int:
    """bool でない整数で、指定範囲内であることを検証して返す。"""
    if not _is_int(value):
        raise StoryError(f"{label}: 整数で指定してください")
    if not minimum <= value <= maximum:
        raise StoryError(f"{label}: {minimum}〜{maximum} の整数で指定してください")
    return value


def _require_str_list(
    value: object,
    label: str,
    *,
    maximum_items: int,
    max_length: int,
) -> tuple[str, ...]:
    """重複なしの文字列リスト（件数・各長）を検証してタプルで返す。"""
    if not isinstance(value, list):
        raise StoryError(f"{label}: リストで指定してください")
    if len(value) > maximum_items:
        raise StoryError(f"{label}: {maximum_items}件以下にしてください")
    items = [_require_str(item, f"{label} の要素", max_length=max_length) for item in value]
    if len(set(items)) != len(items):
        raise StoryError(f"{label}: 重複を含めないでください")
    return tuple(items)


def _require_flag_set(value: object, label: str, *, maximum_items: int) -> frozenset[str]:
    """フラグのリスト（件数上限・非空100文字以内・重複なし）を検証して返す。"""
    items = _require_str_list(
        value,
        label,
        maximum_items=maximum_items,
        max_length=ID_MAX_LENGTH,
    )
    return frozenset(items)


def _parse_lines(value: object, index: int) -> tuple[StoryLine, ...]:
    """lines を検証し、StoryLine のタプルにする。"""
    label = f"beats[{index}].lines"
    if not isinstance(value, list):
        raise StoryError(f"{label}: リストで指定してください")
    if len(value) > LINES_MAX:
        raise StoryError(f"{label}: {LINES_MAX}行以下にしてください")
    lines: list[StoryLine] = []
    for line_index, item in enumerate(value):
        item_label = f"{label}[{line_index}]"
        if not isinstance(item, dict):
            raise StoryError(f"{item_label}: オブジェクトで指定してください")
        if set(item) - LINE_KEYS:
            raise StoryError(f"{item_label}: キーは speaker / text / inner のみにしてください")
        speaker = _require_str(
            item.get("speaker"), f"{item_label}.speaker", max_length=ID_MAX_LENGTH
        )
        text = _require_str(item.get("text"), f"{item_label}.text", max_length=LINE_TEXT_MAX_LENGTH)
        inner = item.get("inner", False)
        if not isinstance(inner, bool):
            raise StoryError(f"{item_label}.inner: 真偽値で指定してください")
        lines.append(StoryLine(speaker=speaker, text=text, inner=inner))
    return tuple(lines)


def _parse_effects(
    value: object, index: int, participants: tuple[str, ...]
) -> tuple[StoryEffect, ...]:
    """effects を検証し、StoryEffect のタプルにする。"""
    label = f"beats[{index}].effects"
    if not isinstance(value, list):
        raise StoryError(f"{label}: リストで指定してください")
    if len(value) > EFFECTS_MAX:
        raise StoryError(f"{label}: {EFFECTS_MAX}件以下にしてください")
    participant_set = set(participants)
    effects: list[StoryEffect] = []
    for effect_index, item in enumerate(value):
        item_label = f"{label}[{effect_index}]"
        if not isinstance(item, dict):
            raise StoryError(f"{item_label}: オブジェクトで指定してください")
        if set(item) - EFFECT_KEYS:
            raise StoryError(f"{item_label}: キーは from/to/axis/delta のみにしてください")
        from_id = _require_str(item.get("from"), f"{item_label}.from", max_length=ID_MAX_LENGTH)
        to_id = _require_str(item.get("to"), f"{item_label}.to", max_length=ID_MAX_LENGTH)
        axis = _require_str(item.get("axis"), f"{item_label}.axis", max_length=ID_MAX_LENGTH)
        delta = _require_int(
            item.get("delta"),
            f"{item_label}.delta",
            minimum=-EFFECT_DELTA_MAX,
            maximum=EFFECT_DELTA_MAX,
        )
        if from_id not in participant_set:
            raise StoryError(f"{item_label}.from: participants に含まれるIDにしてください")
        if to_id not in participant_set:
            raise StoryError(f"{item_label}.to: participants に含まれるIDにしてください")
        effects.append(StoryEffect(from_id=from_id, to_id=to_id, axis=axis, delta=delta))
    return tuple(effects)


def _parse_conditions(
    value: object, index: int, participants: tuple[str, ...]
) -> dict[str, object]:
    """when を条件 DSL として検証し、独立した辞書にして返す。"""
    label = f"beats[{index}].when"
    if not isinstance(value, dict):
        raise StoryError(f"{label}: オブジェクトで指定してください")
    if "all_participants_here" in value and not participants:
        raise StoryError(
            f"{label}: all_participants_here は participants 1人以上で指定してください"
        )
    try:
        validate_condition_set(value, participants)
    except CandidateError as exc:
        raise StoryError(f"{label}: 条件 DSL が不正です（{type(exc).__name__}）") from exc
    return copy.deepcopy(value)


@dataclass(frozen=True)
class StoryLine:
    """Beat の台詞1行。

    Attributes:
        speaker: 話者（``narrator`` またはキャラID）。
        text: 台詞本文（非空・2000文字以内）。
        inner: 内心の独白か（既定 False。演出表示だけに使う）。
    """

    speaker: str
    text: str
    inner: bool = False


@dataclass(frozen=True)
class StoryEffect:
    """Beat 発火時に適用する関係値の変化1件。

    Attributes:
        from_id: 変化の起点キャラID（participants に含まれる）。
        to_id: 変化の終点キャラID（participants に含まれる）。
        axis: 関係値の軸。
        delta: 変化量（-1000〜1000）。
    """

    from_id: str
    to_id: str
    axis: str
    delta: int


@dataclass(frozen=True)
class Beat:
    """ストーリーの1シーン定義。

    Attributes:
        id: Beat ID（非空・100文字以内・pack 全体で一意）。
        kind: ``fixed`` / ``special`` / ``ending``。
        conditions: 条件 DSL（JSON の ``when``）。
        participants: 参加者ID（0〜8件・重複なし）。先頭が ``a``、2人目が ``b``。
        once: 1回だけ発火するか。
        cooldown: ``once=False`` のときの再発火間隔（tick）。
        priority: 同種内の優先度（大きいほど先）。
        lines: 台詞行（0〜50行）。
        effects: 関係値の変化（0〜50件）。
        sets_flags: 発火時に立てるフラグ。
        clears_flags: 発火時に消すフラグ。

    conditions のネスト値は規約上読み取り専用。
    変更は next_beat / to_dict が返すコピーに対してのみ行う。
    """

    id: str
    kind: str
    conditions: Mapping[str, object]
    participants: tuple[str, ...] = ()
    once: bool = True
    cooldown: int = 0
    priority: int = 0
    lines: tuple[StoryLine, ...] = ()
    effects: tuple[StoryEffect, ...] = ()
    sets_flags: frozenset[str] = frozenset()
    clears_flags: frozenset[str] = frozenset()

    def __post_init__(self) -> None:
        """conditions を読み取り専用のビューに包む（frozen を維持したまま）。

        Raises:
            StoryError: conditions がマッピングでない場合。
        """
        if not isinstance(self.conditions, Mapping):
            raise StoryError("conditions: マッピングで指定してください")
        object.__setattr__(self, "conditions", MappingProxyType(dict(self.conditions)))

    @classmethod
    def from_dict(cls, data: object, *, index: int) -> Beat:
        """JSON 由来の辞書から Beat を構築する。

        Args:
            data: Beat を表す辞書。
            index: エラーメッセージに使う ``beats[i]`` の位置。

        Returns:
            検証済みの Beat。

        Raises:
            StoryError: 型・上限・相互制約・条件 DSL のいずれかに違反した場合。
        """
        label = f"beats[{index}]"
        if not isinstance(data, dict):
            raise StoryError(f"{label}: オブジェクトで指定してください")
        if set(data) - BEAT_KEYS:
            raise StoryError(f"{label}: 未知のキーがあります")
        if "id" not in data:
            raise StoryError(f"{label}.id: 必須です")
        if "kind" not in data:
            raise StoryError(f"{label}.kind: 必須です")
        beat_id = _require_str(data["id"], f"{label}.id", max_length=ID_MAX_LENGTH)
        kind = data["kind"]
        if not isinstance(kind, str) or kind not in BEAT_KINDS:
            raise StoryError(f"{label}.kind: {'/'.join(BEAT_KINDS)} のいずれかにしてください")
        participants = _require_str_list(
            data.get("participants", []),
            f"{label}.participants",
            maximum_items=PARTICIPANTS_MAX,
            max_length=ID_MAX_LENGTH,
        )
        conditions = _parse_conditions(data.get("when", {}), index, participants)
        once = data.get("once", True)
        if not isinstance(once, bool):
            raise StoryError(f"{label}.once: 真偽値で指定してください")
        cooldown = _require_int(
            data.get("cooldown", 0), f"{label}.cooldown", minimum=0, maximum=COOLDOWN_MAX
        )
        priority = _require_int(
            data.get("priority", 0),
            f"{label}.priority",
            minimum=-PRIORITY_MAX,
            maximum=PRIORITY_MAX,
        )
        lines = _parse_lines(data.get("lines", []), index)
        effects = _parse_effects(data.get("effects", []), index, participants)
        sets_flags = _require_flag_set(
            data.get("sets_flags", []), f"{label}.sets_flags", maximum_items=FLAGS_MAX
        )
        clears_flags = _require_flag_set(
            data.get("clears_flags", []), f"{label}.clears_flags", maximum_items=FLAGS_MAX
        )
        if sets_flags & clears_flags:
            raise StoryError(f"{label}.clears_flags: sets_flags と同じフラグを含めないでください")
        return cls(
            id=beat_id,
            kind=kind,
            conditions=conditions,
            participants=participants,
            once=once,
            cooldown=cooldown,
            priority=priority,
            lines=lines,
            effects=effects,
            sets_flags=sets_flags,
            clears_flags=clears_flags,
        )

    def to_dict(self) -> dict:
        """JSON 化可能な辞書を返す（``when`` へ戻し、深いコピーを作る）。

        Returns:
            全フィールドを含む辞書。``from_dict`` と往復可能。
        """
        return {
            "id": self.id,
            "kind": self.kind,
            "when": copy.deepcopy(dict(self.conditions)),
            "participants": list(self.participants),
            "once": self.once,
            "cooldown": self.cooldown,
            "priority": self.priority,
            "lines": [
                {
                    "speaker": line.speaker,
                    "text": line.text,
                    **({"inner": True} if line.inner else {}),
                }
                for line in self.lines
            ],
            "effects": [
                {
                    "from": effect.from_id,
                    "to": effect.to_id,
                    "axis": effect.axis,
                    "delta": effect.delta,
                }
                for effect in self.effects
            ],
            "sets_flags": sorted(self.sets_flags),
            "clears_flags": sorted(self.clears_flags),
        }


@dataclass(frozen=True)
class BeatPack:
    """Beat の集合とフラグ宣言。

    Attributes:
        beats: Beat の列（ID は一意）。
        initial_flags: 実行開始時に立っているフラグ。
        external_flags: 外部（ゲーム側等）が立てる予定のフラグ。
    """

    beats: tuple[Beat, ...]
    initial_flags: frozenset[str] = frozenset()
    external_flags: frozenset[str] = frozenset()

    @property
    def beat_ids(self) -> frozenset[str]:
        """含まれる Beat ID の集合。"""
        return frozenset(beat.id for beat in self.beats)

    @classmethod
    def from_dict(cls, data: object) -> BeatPack:
        """JSON 由来の辞書から BeatPack を構築する。

        Args:
            data: ``{"beats": [...], "initial_flags": [...], "external_flags": [...]}``。
                ``beats`` 以外は省略できる。

        Returns:
            検証済みの BeatPack。

        Raises:
            StoryError: 型・上限・重複・未宣言フラグ参照などの違反がある場合。
        """
        if not isinstance(data, dict):
            raise StoryError("pack: オブジェクトで指定してください")
        if set(data) - PACK_KEYS:
            raise StoryError("pack: 未知のキーがあります")
        if "beats" not in data:
            raise StoryError("beats: 必須です")
        raw_beats = data["beats"]
        if not isinstance(raw_beats, list):
            raise StoryError("beats: リストで指定してください")
        if len(raw_beats) > BEATS_MAX:
            raise StoryError(f"beats: {BEATS_MAX}件以下にしてください")
        beats: list[Beat] = []
        seen: set[str] = set()
        for index, item in enumerate(raw_beats):
            beat = Beat.from_dict(item, index=index)
            if beat.id in seen:
                raise StoryError(f"beats[{index}].id: 全体で一意にしてください")
            seen.add(beat.id)
            beats.append(beat)
        initial_flags = _require_flag_set(
            data.get("initial_flags", []), "initial_flags", maximum_items=PACK_FLAGS_MAX
        )
        external_flags = _require_flag_set(
            data.get("external_flags", []), "external_flags", maximum_items=PACK_FLAGS_MAX
        )
        if initial_flags & external_flags:
            raise StoryError("external_flags: initial_flags と重複しないでください")
        declared = initial_flags | external_flags
        for beat in beats:
            declared |= beat.sets_flags
        for index, beat in enumerate(beats):
            for key in ("flags_all", "flags_any"):
                referenced = beat.conditions.get(key)
                if isinstance(referenced, list) and any(
                    flag not in declared for flag in referenced
                ):
                    raise StoryError(
                        f"beats[{index}].when: {key} は宣言済みのフラグのみ参照してください"
                    )
        return cls(
            beats=tuple(beats),
            initial_flags=initial_flags,
            external_flags=external_flags,
        )

    def to_dict(self) -> dict:
        """JSON 化可能な辞書を返す（Beat は ID 順、フラグはソート順）。

        Returns:
            トップレベルの全フィールドを含む新しい辞書。
        """
        return {
            "beats": [beat.to_dict() for beat in sorted(self.beats, key=lambda beat: beat.id)],
            "initial_flags": sorted(self.initial_flags),
            "external_flags": sorted(self.external_flags),
        }


def _reject_json_constant(token: str) -> object:
    """NaN / Infinity を拒否する（``json.loads`` の定数トークン用）。"""
    raise StoryError(f"file: 非有限の数値（{token}）は使用できません")


def load_beat_pack(path: str | Path) -> BeatPack:
    """Beat JSON を読み込み、検証済みの BeatPack を返す。

    存在する通常ファイルのみを読み、サイズ上限は 1 MiB、文字コードは
    UTF-8（BOM なし）とする。パス封じ込めは呼び出し側の責務。

    Args:
        path: Beat JSON のパス。

    Returns:
        検証済みの BeatPack。

    Raises:
        StoryError: パス不正・サイズ超過・エンコーディング不正・JSON 不正・
            深すぎるネスト・NaN/Infinity・BeatPack 検証の失敗。
    """
    try:
        file_path = Path(path)
    except TypeError as exc:
        raise StoryError("file: パスは文字列または Path で指定してください") from exc
    try:
        if not file_path.is_file():
            raise StoryError("file: 存在する通常ファイルを指定してください")
        if file_path.stat().st_size > JSON_SIZE_MAX:
            raise StoryError(f"file: {JSON_SIZE_MAX} バイト以下にしてください")
        raw = file_path.read_bytes()
    except StoryError:
        raise
    except OSError as exc:
        raise StoryError("file: 読み取れませんでした") from exc
    if len(raw) > JSON_SIZE_MAX:
        raise StoryError(f"file: {JSON_SIZE_MAX} バイト以下にしてください")
    if raw.startswith(b"\xef\xbb\xbf"):
        raise StoryError("file: UTF-8（BOM なし）で保存してください")
    try:
        text = raw.decode("utf-8")
    except UnicodeDecodeError as exc:
        raise StoryError("file: UTF-8 で保存してください") from exc
    try:
        data = json.loads(text, parse_constant=_reject_json_constant)
    except StoryError:
        raise
    except RecursionError as exc:
        raise StoryError("file: ネストが深すぎます") from exc
    except ValueError as exc:
        raise StoryError("file: 有効な JSON にしてください") from exc
    return BeatPack.from_dict(data)
