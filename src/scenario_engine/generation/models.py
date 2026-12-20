"""生成パイプラインのデータ型と外部入力の読込。

pack / request / result / effect table は JSON から復元する境界で
型・上限・未知キーを検証する。bool は int として扱わない。
"""

from __future__ import annotations

import codecs
import json
from collections.abc import Collection, Mapping
from dataclasses import dataclass
from pathlib import Path
from typing import TypeGuard

JSON_SIZE_MAX = 1024 * 1024
ID_MAX_LENGTH = 100
TEXT_MAX_LENGTH = 2000
MEMBER_TEXT_MAX_LENGTH = 2000
SCENE_HINT_MAX_LENGTH = 500
SCENE_HINTS_MAX = 50
CAST_MAX = 50
AXES_MAX = 50
PLACES_MAX = 50
SLOTS_MAX = 24
BANDS_MAX = 50
RELATIONSHIP_MIN = 0
RELATIONSHIP_MAX = 100
COOLDOWN_MIN = 0
COOLDOWN_MAX = 10000
DEFAULT_COOLDOWN = 4
LINES_MIN = 1
LINES_MAX = 50
TAGS_MAX = 20
EFFECT_DELTA_MAX = 1000
EFFECT_AXES_MAX = 50
EFFECT_CATEGORIES = ("positive", "neutral", "tense")
OUTCOME_VALUES = EFFECT_CATEGORIES

_CAST_KEYS = ("id", "name", "personality", "speech", "goal", "forbidden", "role")
_AXIS_KEYS = ("key", "label", "bands")
_PACK_KEYS = ("cast", "axes", "places", "slots")
_PACK_OPTIONAL_KEYS = ("default_cooldown", "scene_hints")
_REQUEST_KEYS = ("id", "participants", "place", "time_label", "slot", "band", "scene_hint")
_RESULT_KEYS = ("lines", "outcome", "tags")


class GenerationError(ValueError):
    """生成パイプラインの入力・設定・操作の検証に失敗した。"""


def _is_int(value: object) -> TypeGuard[int]:
    """bool を除く整数かどうか。"""
    return isinstance(value, int) and not isinstance(value, bool)


def _require_mapping(value: object, label: str) -> Mapping[str, object]:
    """文字列キーのマッピングであることを検証して返す。"""
    if not isinstance(value, Mapping):
        raise GenerationError(f"{label} はオブジェクトで指定してください")
    for key in value:
        if not isinstance(key, str):
            raise GenerationError(f"{label} のキーは文字列で指定してください")
    return value


def _require_exact_keys(
    data: Mapping[str, object],
    label: str,
    required: Collection[str],
    *,
    optional: Collection[str] = (),
) -> None:
    """必須キーの存在と未知キーの不在を検証する。"""
    allowed = set(required) | set(optional)
    unknown = set(data) - allowed
    if unknown:
        raise GenerationError(f"{label} に未知のキーがあります: {sorted(unknown)}")
    missing = set(required) - set(data)
    if missing:
        raise GenerationError(f"{label} に必須キーがありません: {sorted(missing)}")


def _require_str(
    value: object,
    label: str,
    *,
    max_length: int,
    allow_empty: bool = False,
) -> str:
    """文字列（長さ上限・空可否）を検証して返す。"""
    if not isinstance(value, str):
        raise GenerationError(f"{label} は文字列で指定してください")
    if not allow_empty and not value.strip():
        raise GenerationError(f"{label} は空にできません")
    if len(value) > max_length:
        raise GenerationError(f"{label} は{max_length}文字以内にしてください")
    return value


def _require_int(value: object, label: str, *, minimum: int, maximum: int) -> int:
    """bool でない整数（範囲内）を検証して返す。"""
    if not _is_int(value):
        raise GenerationError(f"{label} は bool ではない整数で指定してください")
    if value < minimum or value > maximum:
        raise GenerationError(f"{label} は {minimum}〜{maximum} で指定してください")
    return value


def _require_sequence(
    value: object, label: str, *, maximum: int
) -> list[object] | tuple[object, ...]:
    """リストまたはタプル（件数上限）を検証して返す。"""
    if not isinstance(value, (list, tuple)):
        raise GenerationError(f"{label} はリストで指定してください")
    if len(value) > maximum:
        raise GenerationError(f"{label} は最大{maximum}件にしてください")
    return value


@dataclass(frozen=True)
class GenLine:
    """台詞1行。

    Attributes:
        speaker: 話者（participants の ID か narrator）。
        text: 台詞本文（最大2000文字）。
    """

    speaker: str
    text: str

    def __post_init__(self) -> None:
        """話者と本文を検証する。

        Raises:
            GenerationError: 空・型不正・長さ超過の場合。
        """
        object.__setattr__(
            self, "speaker", _require_str(self.speaker, "line.speaker", max_length=ID_MAX_LENGTH)
        )
        object.__setattr__(
            self, "text", _require_str(self.text, "line.text", max_length=TEXT_MAX_LENGTH)
        )

    def to_dict(self) -> dict:
        """JSON 化可能な辞書を返す。"""
        return {"speaker": self.speaker, "text": self.text}

    @classmethod
    def from_dict(cls, data: object) -> GenLine:
        """辞書から復元する（未知キーは拒否）。

        Args:
            data: ``{"speaker", "text"}`` の辞書。

        Returns:
            検証済みの台詞行。

        Raises:
            GenerationError: 辞書でない・キー不正・検証失敗の場合。
        """
        mapping = _require_mapping(data, "line")
        _require_exact_keys(mapping, "line", ("speaker", "text"))
        speaker = _require_str(mapping["speaker"], "line.speaker", max_length=ID_MAX_LENGTH)
        text = _require_str(mapping["text"], "line.text", max_length=TEXT_MAX_LENGTH)
        return cls(speaker=speaker, text=text)


@dataclass(frozen=True)
class CastMember:
    """生成に使うキャラクター設定（ゲーム側の型に依存しない plain DTO）。

    Attributes:
        id: キャラID（最大100文字・pack 内で一意）。
        name: 表示名（最大100文字）。
        personality: 性格（最大2000文字）。
        speech: 口調（最大2000文字）。
        goal: 目標（最大2000文字）。
        forbidden: 禁止事項（最大2000文字）。
        role: 役割（最大2000文字）。
    """

    id: str
    name: str
    personality: str
    speech: str
    goal: str
    forbidden: str
    role: str

    def __post_init__(self) -> None:
        """全フィールドの型と長さを検証する。

        Raises:
            GenerationError: 空・型不正・長さ超過の場合。
        """
        object.__setattr__(self, "id", _require_str(self.id, "cast.id", max_length=ID_MAX_LENGTH))
        object.__setattr__(
            self, "name", _require_str(self.name, "cast.name", max_length=ID_MAX_LENGTH)
        )
        for field_name in ("personality", "speech", "goal", "forbidden", "role"):
            object.__setattr__(
                self,
                field_name,
                _require_str(
                    getattr(self, field_name),
                    f"cast.{field_name}",
                    max_length=MEMBER_TEXT_MAX_LENGTH,
                ),
            )

    def to_dict(self) -> dict:
        """JSON 化可能な辞書を返す。"""
        return {
            "id": self.id,
            "name": self.name,
            "personality": self.personality,
            "speech": self.speech,
            "goal": self.goal,
            "forbidden": self.forbidden,
            "role": self.role,
        }

    @classmethod
    def from_dict(cls, data: object) -> CastMember:
        """辞書から復元する（未知キーは拒否）。

        Args:
            data: 7フィールドを持つ辞書。

        Returns:
            検証済みのキャラ設定。

        Raises:
            GenerationError: 辞書でない・キー不正・検証失敗の場合。
        """
        mapping = _require_mapping(data, "cast member")
        _require_exact_keys(mapping, "cast member", _CAST_KEYS)
        return cls(
            id=_require_str(mapping["id"], "cast.id", max_length=ID_MAX_LENGTH),
            name=_require_str(mapping["name"], "cast.name", max_length=ID_MAX_LENGTH),
            personality=_require_str(
                mapping["personality"], "cast.personality", max_length=MEMBER_TEXT_MAX_LENGTH
            ),
            speech=_require_str(
                mapping["speech"], "cast.speech", max_length=MEMBER_TEXT_MAX_LENGTH
            ),
            goal=_require_str(mapping["goal"], "cast.goal", max_length=MEMBER_TEXT_MAX_LENGTH),
            forbidden=_require_str(
                mapping["forbidden"], "cast.forbidden", max_length=MEMBER_TEXT_MAX_LENGTH
            ),
            role=_require_str(mapping["role"], "cast.role", max_length=MEMBER_TEXT_MAX_LENGTH),
        )


def _normalize_bands(value: object) -> tuple[tuple[int, int], ...]:
    """関係値の帯域列（0〜100・昇順・非重複）を検証して正規化する。"""
    items = _require_sequence(value, "axis.bands", maximum=BANDS_MAX)
    bands: list[tuple[int, int]] = []
    previous_max = -1
    for index, item in enumerate(items):
        if not isinstance(item, (list, tuple)) or len(item) != 2:
            raise GenerationError(f"axis.bands[{index}] は [min, max] の2要素で指定してください")
        low = _require_int(
            item[0], f"axis.bands[{index}].min", minimum=RELATIONSHIP_MIN, maximum=RELATIONSHIP_MAX
        )
        high = _require_int(
            item[1], f"axis.bands[{index}].max", minimum=low, maximum=RELATIONSHIP_MAX
        )
        if low <= previous_max:
            raise GenerationError("axis.bands は昇順かつ重複しない範囲にしてください")
        bands.append((low, high))
        previous_max = high
    return tuple(bands)


@dataclass(frozen=True)
class AxisInfo:
    """関係値軸の定義。

    Attributes:
        key: 軸キー（最大100文字・pack 内で一意）。
        label: 表示名（最大100文字）。
        bands: 0〜100の昇順・非重複の範囲タプル（最大50件）。
    """

    key: str
    label: str
    bands: tuple[tuple[int, int], ...]

    def __post_init__(self) -> None:
        """キー・ラベル・帯域を検証する。

        Raises:
            GenerationError: 空・型不正・帯域の順序や重複が不正な場合。
        """
        object.__setattr__(
            self, "key", _require_str(self.key, "axis.key", max_length=ID_MAX_LENGTH)
        )
        object.__setattr__(
            self, "label", _require_str(self.label, "axis.label", max_length=ID_MAX_LENGTH)
        )
        object.__setattr__(self, "bands", _normalize_bands(self.bands))

    def to_dict(self) -> dict:
        """JSON 化可能な辞書を返す。"""
        return {
            "key": self.key,
            "label": self.label,
            "bands": [[low, high] for low, high in self.bands],
        }

    @classmethod
    def from_dict(cls, data: object) -> AxisInfo:
        """辞書から復元する（未知キーは拒否）。

        Args:
            data: ``{"key", "label", "bands"}`` の辞書。

        Returns:
            検証済みの軸定義。

        Raises:
            GenerationError: 辞書でない・キー不正・検証失敗の場合。
        """
        mapping = _require_mapping(data, "axis")
        _require_exact_keys(mapping, "axis", _AXIS_KEYS)
        return cls(
            key=_require_str(mapping["key"], "axis.key", max_length=ID_MAX_LENGTH),
            label=_require_str(mapping["label"], "axis.label", max_length=ID_MAX_LENGTH),
            bands=_normalize_bands(mapping["bands"]),
        )


def _normalize_cast(value: object) -> tuple[CastMember, ...]:
    """cast（CastMember の列）を検証し、タプルへ正規化する。"""
    items = _require_sequence(value, "pack.cast", maximum=CAST_MAX)
    members: list[CastMember] = []
    seen: set[str] = set()
    for index, item in enumerate(items):
        if not isinstance(item, CastMember):
            raise GenerationError(f"pack.cast[{index}] は CastMember で指定してください")
        if item.id in seen:
            raise GenerationError(f"pack.cast[{index}].id が重複しています")
        seen.add(item.id)
        members.append(item)
    return tuple(members)


def _cast_from_raw(value: object) -> tuple[CastMember, ...]:
    """JSON の cast を CastMember へ変換する。"""
    if not isinstance(value, list):
        raise GenerationError("pack.cast はリストで指定してください")
    if len(value) > CAST_MAX:
        raise GenerationError(f"pack.cast は最大{CAST_MAX}人にしてください")
    members: list[CastMember] = []
    for index, item in enumerate(value):
        try:
            members.append(CastMember.from_dict(item))
        except GenerationError as exc:
            raise GenerationError(f"pack.cast[{index}]: {exc}") from exc
    return tuple(members)


def _normalize_axis_infos(value: object) -> tuple[AxisInfo, ...]:
    """axes（AxisInfo の列）を検証し、タプルへ正規化する。"""
    items = _require_sequence(value, "pack.axes", maximum=AXES_MAX)
    axes: list[AxisInfo] = []
    seen: set[str] = set()
    for index, item in enumerate(items):
        if not isinstance(item, AxisInfo):
            raise GenerationError(f"pack.axes[{index}] は AxisInfo で指定してください")
        if item.key in seen:
            raise GenerationError(f"pack.axes[{index}].key が重複しています")
        seen.add(item.key)
        axes.append(item)
    return tuple(axes)


def _axes_from_raw(value: object) -> tuple[AxisInfo, ...]:
    """JSON の axes を AxisInfo へ変換する。"""
    if not isinstance(value, list):
        raise GenerationError("pack.axes はリストで指定してください")
    if len(value) > AXES_MAX:
        raise GenerationError(f"pack.axes は最大{AXES_MAX}軸にしてください")
    axes: list[AxisInfo] = []
    for index, item in enumerate(value):
        try:
            axes.append(AxisInfo.from_dict(item))
        except GenerationError as exc:
            raise GenerationError(f"pack.axes[{index}]: {exc}") from exc
    return tuple(axes)


def _normalize_labels(value: object, label: str, maximum: int) -> tuple[str, ...]:
    """場所・時間帯等のラベル列（非空・上限・重複なし）を正規化する。"""
    items = _require_sequence(value, label, maximum=maximum)
    labels: list[str] = []
    seen: set[str] = set()
    for index, item in enumerate(items):
        text = _require_str(item, f"{label}[{index}]", max_length=ID_MAX_LENGTH)
        if text in seen:
            raise GenerationError(f"{label}[{index}] が重複しています")
        seen.add(text)
        labels.append(text)
    return tuple(labels)


def _normalize_hints(value: object) -> tuple[str, ...]:
    """場面ヒント列（上限・各長）を正規化する。"""
    items = _require_sequence(value, "pack.scene_hints", maximum=SCENE_HINTS_MAX)
    return tuple(
        _require_str(item, f"pack.scene_hints[{index}]", max_length=SCENE_HINT_MAX_LENGTH)
        for index, item in enumerate(items)
    )


@dataclass(frozen=True)
class GenerationPack:
    """生成に必要な世界設定の一式。

    Attributes:
        cast: キャラクター設定（最大50人・ID 一意）。
        axes: 関係値軸の定義（最大50軸・キー一意）。
        places: 場所名（最大50件・一意）。
        slots: 時間帯名（最大24件・一意）。
        default_cooldown: 候補の既定クールダウン（0〜10000。既定4）。
        scene_hints: 場面ヒント（最大50件×500文字）。
    """

    cast: tuple[CastMember, ...]
    axes: tuple[AxisInfo, ...]
    places: tuple[str, ...]
    slots: tuple[str, ...]
    default_cooldown: int = DEFAULT_COOLDOWN
    scene_hints: tuple[str, ...] = ()

    def __post_init__(self) -> None:
        """全フィールドを検証し、可変入力をタプルへ正規化する。

        Raises:
            GenerationError: 件数・型・重複・範囲のいずれかに違反した場合。
        """
        object.__setattr__(self, "cast", _normalize_cast(self.cast))
        object.__setattr__(self, "axes", _normalize_axis_infos(self.axes))
        object.__setattr__(
            self, "places", _normalize_labels(self.places, "pack.places", PLACES_MAX)
        )
        object.__setattr__(self, "slots", _normalize_labels(self.slots, "pack.slots", SLOTS_MAX))
        object.__setattr__(
            self,
            "default_cooldown",
            _require_int(
                self.default_cooldown,
                "pack.default_cooldown",
                minimum=COOLDOWN_MIN,
                maximum=COOLDOWN_MAX,
            ),
        )
        object.__setattr__(self, "scene_hints", _normalize_hints(self.scene_hints))

    def scene_hint_for(self, index: int) -> str:
        """組み合わせ index に対応する場面ヒントを返す（無ければ空文字）。

        Args:
            index: 列挙の組み合わせ index（0以上）。

        Returns:
            場面ヒント。``scene_hints`` が空なら空文字。

        Raises:
            GenerationError: index が0以上の整数でない場合。
        """
        if not _is_int(index) or index < 0:
            raise GenerationError("index は0以上の整数で指定してください")
        if not self.scene_hints:
            return ""
        return self.scene_hints[index % len(self.scene_hints)]

    def to_dict(self) -> dict:
        """JSON 化可能な辞書を返す。"""
        return {
            "cast": [member.to_dict() for member in self.cast],
            "axes": [axis.to_dict() for axis in self.axes],
            "places": list(self.places),
            "slots": list(self.slots),
            "default_cooldown": self.default_cooldown,
            "scene_hints": list(self.scene_hints),
        }

    @classmethod
    def from_dict(cls, data: object) -> GenerationPack:
        """辞書から復元する（未知キーは拒否）。

        Args:
            data: pack を表す辞書。

        Returns:
            検証済みの pack。

        Raises:
            GenerationError: 辞書でない・キー不正・検証失敗の場合。
        """
        mapping = _require_mapping(data, "pack")
        _require_exact_keys(mapping, "pack", _PACK_KEYS, optional=_PACK_OPTIONAL_KEYS)
        return cls(
            cast=_cast_from_raw(mapping["cast"]),
            axes=_axes_from_raw(mapping["axes"]),
            places=_normalize_labels(mapping["places"], "pack.places", PLACES_MAX),
            slots=_normalize_labels(mapping["slots"], "pack.slots", SLOTS_MAX),
            default_cooldown=_require_int(
                mapping.get("default_cooldown", DEFAULT_COOLDOWN),
                "pack.default_cooldown",
                minimum=COOLDOWN_MIN,
                maximum=COOLDOWN_MAX,
            ),
            scene_hints=_normalize_hints(mapping.get("scene_hints", [])),
        )


def _normalize_participants(value: object) -> tuple[str, str]:
    """参加者2人（非空文字列・異なる・正準順＝ID昇順）を検証して返す。"""
    if not isinstance(value, (list, tuple)) or len(value) != 2:
        raise GenerationError("participants は2件のリストで指定してください")
    first = _require_str(value[0], "participants[0]", max_length=ID_MAX_LENGTH)
    second = _require_str(value[1], "participants[1]", max_length=ID_MAX_LENGTH)
    if first == second:
        raise GenerationError("participants は異なる2人にしてください")
    return (first, second) if first < second else (second, first)


def _normalize_band(value: object) -> dict[str, tuple[int, int]]:
    """関係値帯域（1軸のみ・0〜100・min<=max）を検証して返す。"""
    mapping = _require_mapping(value, "request.band")
    if len(mapping) != 1:
        raise GenerationError("request.band は1軸だけ指定してください")
    axis, raw_range = next(iter(mapping.items()))
    key = _require_str(axis, "request.band の軸", max_length=ID_MAX_LENGTH)
    if not isinstance(raw_range, (list, tuple)) or len(raw_range) != 2:
        raise GenerationError("request.band の値は [min, max] の2要素で指定してください")
    low = _require_int(
        raw_range[0], "request.band.min", minimum=RELATIONSHIP_MIN, maximum=RELATIONSHIP_MAX
    )
    high = _require_int(raw_range[1], "request.band.max", minimum=low, maximum=RELATIONSHIP_MAX)
    return {key: (low, high)}


@dataclass(frozen=True)
class GenerationRequest:
    """生成1回分の依頼。

    Attributes:
        id: リクエストID（最大100文字）。
        participants: 参加者2人（正準順＝ID昇順）。
        place: 場所（pack 内）。
        time_label: 時間帯（pack 内）。
        slot: 時間帯スロット（pack 内）。
        band: 関係値軸1つと範囲 ``{axis: (min, max)}``。
        scene_hint: 場面ヒント（最大500文字・空可）。
    """

    id: str
    participants: tuple[str, str]
    place: str
    time_label: str
    slot: str
    band: dict[str, tuple[int, int]]
    scene_hint: str = ""

    def __post_init__(self) -> None:
        """単体で検証できる項目（型・長さ・帯域）を検証する。

        Raises:
            GenerationError: 型・長さ・帯域のいずれかに違反した場合。
        """
        object.__setattr__(
            self, "id", _require_str(self.id, "request.id", max_length=ID_MAX_LENGTH)
        )
        object.__setattr__(self, "participants", _normalize_participants(self.participants))
        object.__setattr__(
            self, "place", _require_str(self.place, "request.place", max_length=ID_MAX_LENGTH)
        )
        object.__setattr__(
            self,
            "time_label",
            _require_str(self.time_label, "request.time_label", max_length=ID_MAX_LENGTH),
        )
        object.__setattr__(
            self, "slot", _require_str(self.slot, "request.slot", max_length=ID_MAX_LENGTH)
        )
        object.__setattr__(self, "band", _normalize_band(self.band))
        object.__setattr__(
            self,
            "scene_hint",
            _require_str(
                self.scene_hint,
                "request.scene_hint",
                max_length=SCENE_HINT_MAX_LENGTH,
                allow_empty=True,
            ),
        )

    def to_dict(self) -> dict:
        """JSON 化可能な辞書を返す。"""
        axis, (low, high) = next(iter(self.band.items()))
        return {
            "id": self.id,
            "participants": list(self.participants),
            "place": self.place,
            "time_label": self.time_label,
            "slot": self.slot,
            "band": {axis: [low, high]},
            "scene_hint": self.scene_hint,
        }

    @classmethod
    def from_dict(cls, data: object, *, pack: GenerationPack) -> GenerationRequest:
        """pack と突き合わせて辞書から復元する。

        Args:
            data: request を表す辞書。
            pack: 検証に使う pack。

        Returns:
            検証済みのリクエスト（participants は正準順）。

        Raises:
            GenerationError: 辞書でない・キー不正・pack に無い値・検証失敗の場合。
        """
        if not isinstance(pack, GenerationPack):
            raise GenerationError("pack は GenerationPack で指定してください")
        mapping = _require_mapping(data, "request")
        _require_exact_keys(mapping, "request", _REQUEST_KEYS)
        cast_ids = {member.id for member in pack.cast}
        participants = _normalize_participants(mapping["participants"])
        for participant in participants:
            if participant not in cast_ids:
                raise GenerationError("request.participants に pack.cast にない ID があります")
        place = _require_str(mapping["place"], "request.place", max_length=ID_MAX_LENGTH)
        if place not in pack.places:
            raise GenerationError("request.place が pack.places にありません")
        time_label = _require_str(
            mapping["time_label"], "request.time_label", max_length=ID_MAX_LENGTH
        )
        if time_label not in pack.slots:
            raise GenerationError("request.time_label が pack.slots にありません")
        slot = _require_str(mapping["slot"], "request.slot", max_length=ID_MAX_LENGTH)
        if slot not in pack.slots:
            raise GenerationError("request.slot が pack.slots にありません")
        band = _normalize_band(mapping["band"])
        axis = next(iter(band))
        if axis not in {axis_info.key for axis_info in pack.axes}:
            raise GenerationError("request.band の軸が pack.axes にありません")
        scene_hint = _require_str(
            mapping["scene_hint"],
            "request.scene_hint",
            max_length=SCENE_HINT_MAX_LENGTH,
            allow_empty=True,
        )
        return cls(
            id=_require_str(mapping["id"], "request.id", max_length=ID_MAX_LENGTH),
            participants=participants,
            place=place,
            time_label=time_label,
            slot=slot,
            band=band,
            scene_hint=scene_hint,
        )


def _normalize_lines(value: object) -> tuple[GenLine, ...]:
    """台詞行の列（1〜50行・各 GenLine）を検証して正規化する。"""
    items = _require_sequence(value, "lines", maximum=LINES_MAX)
    if len(items) < LINES_MIN:
        raise GenerationError(f"lines は{LINES_MIN}行以上にしてください")
    lines: list[GenLine] = []
    for index, item in enumerate(items):
        if not isinstance(item, GenLine):
            raise GenerationError(f"lines[{index}] は GenLine で指定してください")
        lines.append(item)
    return tuple(lines)


def _require_outcome(value: object) -> str:
    """outcome の3値を検証して返す。"""
    if not isinstance(value, str) or value not in OUTCOME_VALUES:
        raise GenerationError("outcome は positive / neutral / tense のいずれかにしてください")
    return value


def _normalize_tags(value: object) -> tuple[str, ...]:
    """タグ列（非空・一意・最大20件×100文字）を検証して正規化する。"""
    items = _require_sequence(value, "tags", maximum=TAGS_MAX)
    if not items:
        raise GenerationError("tags は1件以上にしてください")
    tags: list[str] = []
    seen: set[str] = set()
    for index, item in enumerate(items):
        tag = _require_str(item, f"tags[{index}]", max_length=ID_MAX_LENGTH)
        if tag in seen:
            raise GenerationError(f"tags[{index}] が重複しています")
        seen.add(tag)
        tags.append(tag)
    return tuple(tags)


@dataclass(frozen=True)
class GenerationResult:
    """LLM 応答から抽出した生成結果（既知フィールドのみ）。

    Attributes:
        lines: 台詞行（1〜50行）。
        outcome: 結果の3値（positive / neutral / tense）。
        tags: 非空一意のタグ（最大20件×100文字）。
    """

    lines: tuple[GenLine, ...]
    outcome: str
    tags: tuple[str, ...]

    def __post_init__(self) -> None:
        """行数・outcome・tags を検証する。

        Raises:
            GenerationError: 型・件数・値域のいずれかに違反した場合。
        """
        object.__setattr__(self, "lines", _normalize_lines(self.lines))
        object.__setattr__(self, "outcome", _require_outcome(self.outcome))
        object.__setattr__(self, "tags", _normalize_tags(self.tags))

    def to_dict(self) -> dict:
        """JSON 化可能な辞書を返す。"""
        return {
            "lines": [line.to_dict() for line in self.lines],
            "outcome": self.outcome,
            "tags": list(self.tags),
        }

    @classmethod
    def from_dict(cls, data: object) -> GenerationResult:
        """辞書から厳格に復元する（未知キーは拒否）。

        Args:
            data: ``{"lines", "outcome", "tags"}`` の辞書。

        Returns:
            検証済みの生成結果。

        Raises:
            GenerationError: 辞書でない・キー不正・検証失敗の場合。
        """
        mapping = _require_mapping(data, "result")
        _require_exact_keys(mapping, "result", _RESULT_KEYS)
        raw_lines = mapping["lines"]
        if not isinstance(raw_lines, list):
            raise GenerationError("result.lines はリストで指定してください")
        lines: list[GenLine] = []
        for index, item in enumerate(raw_lines):
            try:
                lines.append(GenLine.from_dict(item))
            except GenerationError as exc:
                raise GenerationError(f"result.lines[{index}]: {exc}") from exc
        return cls(
            lines=tuple(lines),
            outcome=_require_outcome(mapping["outcome"]),
            tags=_normalize_tags(mapping["tags"]),
        )


def _normalize_axis_names(value: object) -> frozenset[str]:
    """軸キー集合（文字列のコレクション。空集合も可）を検証して返す。"""
    if isinstance(value, str) or not isinstance(value, Collection):
        raise GenerationError("axes は文字列の集合で指定してください")
    names: set[str] = set()
    for item in value:
        names.add(_require_str(item, "axes の要素", max_length=ID_MAX_LENGTH))
    return frozenset(names)


def _normalize_effect_table(value: object) -> dict[str, dict[str, int]]:
    """outcome 別の関係値変化表（3カテゴリ必須）を検証して正規化する。"""
    mapping = _require_mapping(value, "effects")
    _require_exact_keys(mapping, "effects", EFFECT_CATEGORIES)
    table: dict[str, dict[str, int]] = {}
    for category in EFFECT_CATEGORIES:
        raw = _require_mapping(mapping[category], f"effects.{category}")
        if len(raw) > EFFECT_AXES_MAX:
            raise GenerationError(f"effects.{category} は最大{EFFECT_AXES_MAX}軸にしてください")
        entries: dict[str, int] = {}
        for axis, delta in raw.items():
            key = _require_str(axis, f"effects.{category} の軸", max_length=ID_MAX_LENGTH)
            entries[key] = _require_int(
                delta,
                f"effects.{category}[{key}]",
                minimum=-EFFECT_DELTA_MAX,
                maximum=EFFECT_DELTA_MAX,
            )
        table[category] = entries
    return table


@dataclass(frozen=True)
class PackEffectTable:
    """outcome ごとの関係値変化表（数値の正本はプログラム側）。

    Attributes:
        effects: ``{category: {axis: delta}}``。3カテゴリ必須。
    """

    effects: dict[str, dict[str, int]]

    def __post_init__(self) -> None:
        """カテゴリ・軸・変化量を検証する。

        Raises:
            GenerationError: カテゴリ欠測・未知カテゴリ・型不正・上限超過の場合。
        """
        object.__setattr__(self, "effects", _normalize_effect_table(self.effects))

    def effects_for(self, outcome: str, axes: Collection[str] | None = None) -> dict[str, int]:
        """outcome に対応する変化量を返す。

        Args:
            outcome: positive / neutral / tense。
            axes: 指定時は軸集合との整合も検証する（不正な軸は拒否）。

        Returns:
            軸キー→変化量のコピー。

        Raises:
            GenerationError: outcome が3値でない・軸集合外の軸がある場合。
        """
        category = _require_outcome(outcome)
        if axes is not None:
            axis_set = _normalize_axis_names(axes)
            for axis in self.effects[category]:
                if axis not in axis_set:
                    raise GenerationError(f"effects.{category} の軸が軸集合にありません: {axis}")
        return dict(self.effects[category])

    def to_dict(self) -> dict:
        """JSON 化可能な辞書を返す。"""
        return {category: dict(self.effects[category]) for category in EFFECT_CATEGORIES}

    @classmethod
    def from_dict(cls, data: object, *, axes: Collection[str]) -> PackEffectTable:
        """軸集合と突き合わせて辞書から復元する。

        Args:
            data: ``{category: {axis: delta}}`` の辞書。
            axes: pack の軸キー集合（空集合も可）。

        Returns:
            検証済みの変化表。

        Raises:
            GenerationError: カテゴリ不正・型不正・軸集合外の軸がある場合。
        """
        axis_set = _normalize_axis_names(axes)
        table = cls(_normalize_effect_table(data))
        for category in EFFECT_CATEGORIES:
            for axis in table.effects[category]:
                if axis not in axis_set:
                    raise GenerationError(
                        f"effects.{category} の軸が pack の軸集合にありません: {axis}"
                    )
        return table


def _reject_json_constant(value: str) -> object:
    """NaN / Infinity を拒否する（json.loads の parse_constant）。"""
    raise GenerationError(f"NaN / Infinity は使用できません: {value}")


def _load_json_file(path: str | Path, label: str) -> object:
    """JSON ファイルを安全に読み込む（サイズ・BOM・NaN を拒否）。

    Args:
        path: 読み込むパス。
        label: エラーメッセージ用の名前。

    Returns:
        パース済みの JSON 値。

    Raises:
        GenerationError: パス不正・通常ファイルでない・サイズ超過・BOM 付き・
            文字コード不正・JSON不正・ネスト過深の場合。
    """
    try:
        file_path = Path(path)
    except TypeError as exc:
        raise GenerationError(f"{label} のパスが不正です") from exc
    try:
        if not file_path.is_file():
            raise GenerationError(f"{label} がファイルとして存在しません: {file_path}")
        if file_path.stat().st_size > JSON_SIZE_MAX:
            raise GenerationError(f"{label} は {JSON_SIZE_MAX} バイト以下にしてください")
        raw = file_path.read_bytes()
    except GenerationError:
        raise
    except OSError as exc:
        raise GenerationError(f"{label} を読み込めません: {exc}") from exc
    if raw.startswith(codecs.BOM_UTF8):
        raise GenerationError(f"{label} は BOM なし UTF-8 にしてください")
    try:
        text = raw.decode("utf-8")
    except UnicodeDecodeError as exc:
        raise GenerationError(f"{label} は UTF-8 で読み込める形式にしてください: {exc}") from exc
    try:
        return json.loads(text, parse_constant=_reject_json_constant)
    except json.JSONDecodeError as exc:
        raise GenerationError(f"{label} の JSON が不正です: {exc}") from exc
    except RecursionError as exc:
        raise GenerationError(f"{label} のネストが深すぎます") from exc


def load_pack(path: str | Path) -> GenerationPack:
    """pack JSON を読み込み、検証済みの pack を返す。

    通常ファイルのみ・1 MiB 以下・UTF-8（BOM なし）を要求し、
    NaN / Infinity は拒否する。パス封じ込めは呼び出し側の責務。

    Args:
        path: pack JSON のパス。

    Returns:
        検証済みの pack。

    Raises:
        GenerationError: パス不正・サイズ超過・文字コード不正・JSON不正・検証失敗の場合。
    """
    data = _load_json_file(path, "pack")
    try:
        return GenerationPack.from_dict(data)
    except RecursionError as exc:
        raise GenerationError("pack のネストが深すぎます") from exc


def load_effect_table(path: str | Path, *, axes: Collection[str]) -> PackEffectTable:
    """effect table JSON を読み込み、軸集合と突き合わせて返す。

    Args:
        path: effect table JSON のパス。
        axes: pack の軸キー集合。

    Returns:
        検証済みの変化表。

    Raises:
        GenerationError: 読込失敗・JSON不正・カテゴリ不正・軸集合外の軸がある場合。
    """
    axis_set = _normalize_axis_names(axes)
    data = _load_json_file(path, "effect table")
    try:
        return PackEffectTable.from_dict(data, axes=axis_set)
    except RecursionError as exc:
        raise GenerationError("effect table のネストが深すぎます") from exc
