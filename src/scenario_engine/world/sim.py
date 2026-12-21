"""世界シミュレーション本体。

時間は「1 tick = 1時間帯」。各tickで全キャラが行動し、同場所の組み合わせで
出来事が発生する。記憶はキャラごとに分離され、actor へ渡すコンテキストは
そのキャラ自身が知っている情報だけに限定する（コンテキスト漏洩防止）。
"""

import json
import os
import random
import re
import warnings
from dataclasses import dataclass, field
from datetime import UTC, datetime
from pathlib import Path

from scenario_engine.domain.relationships import clamp_relationship
from scenario_engine.pool.candidate import Candidate, CandidateError
from scenario_engine.pool.conditions import (
    ConditionError,
    evaluate_condition_set,
    validate_condition_set,
)
from scenario_engine.pool.context import ConditionContext
from scenario_engine.pool.pending import PendingQueue
from scenario_engine.pool.pool import CandidatePool
from scenario_engine.selection.policy import SelectionPolicy, WeightedRandomPolicy
from scenario_engine.story import Beat, StoryError, StoryRunner
from scenario_engine.world.actors import (
    CharacterAgent,
    LineWriter,
    OpenCodeCLIActor,
    TemplateActor,
    char_seed,
)
from scenario_engine.world.models import (
    AxisDef,
    CharacterDef,
    CharacterMemory,
    Episode,
    SettingsError,
    romance_allowed,
    validate_axes,
)

SLOTS = ["午前", "午後", "夕方", "夜"]
MAX_REWRITES_PER_TICK = 6
POOL_CANDIDATE_LIMIT = 10
DEFAULT_RULES: dict = {
    "encounter_prob": 0.35,
    "max_events_per_character": 1,
    "pool_candidate_limit": POOL_CANDIDATE_LIMIT,
    "template_cooldown": 4,
    "memory_recent_n": None,
}
POOL_SELECT_SEED_KEY = "__pool_select__"
PENDING_MAX_ITEMS = 1000
PENDING_REASON_NO_CANDIDATES = "no_candidates"
PENDING_REASON_POLICY_NONE = "policy_none"
PENDING_REASON_VOCABULARY = {PENDING_REASON_NO_CANDIDATES, PENDING_REASON_POLICY_NONE}
FALLBACK_TEMPLATES: list[dict] = [
    {
        "id": "greeting_warm",
        "label": "挨拶",
        "min_primary": 0,
        "max_primary": 100,
        "needs_shared_event": False,
        "lines": [
            {"speaker": "a", "text": "{a}「{b}、いたんだな。今日もよろしく」"},
            {"speaker": "b", "text": "{b}「うん、こちらこそ。先に来てたの？」"},
            {"speaker": "a", "text": "{a}「まあ、準備運動も兼ねて。……さ、始めよう」"},
        ],
        "effects": {"primary": 3, "secondary": 2},
    },
    {
        "id": "practice_together",
        "label": "一緒に練習",
        "min_primary": 0,
        "max_primary": 100,
        "needs_shared_event": False,
        "lines": [
            {"speaker": "a", "text": "{a}「今の動き、もう一度だけ合わせてもいいか」"},
            {"speaker": "b", "text": "{b}「いいよ。……はい、来るよ。次どうする？」"},
            {"speaker": "a", "text": "{a}「このまま押し切る。……悪くない連携だな」"},
        ],
        "effects": {"primary": 4, "secondary": 3},
    },
]


def _check_int_range(value: object, lo: int, hi: int, label: str) -> int:
    """整数（bool不可）かつ範囲内であることを検証する。"""
    if isinstance(value, bool) or not isinstance(value, int):
        raise SettingsError(f"{label} は整数で指定してください: {value!r}")
    if not (lo <= value <= hi):
        raise SettingsError(f"{label} は {lo}〜{hi} で指定してください: {value}")
    return value


def _check_str_list(
    value: object, label: str, max_items: int = 50, max_len: int = 100
) -> list[str]:
    """文字列リスト（空でない・重複なし・上限内）を検証する。"""
    if not isinstance(value, list):
        raise SettingsError(f"{label} はリストで指定してください")
    if len(value) > max_items:
        raise SettingsError(f"{label} は最大{max_items}件までにしてください")
    items = [str(v).strip() for v in value]
    if not items or any(not v for v in items):
        raise SettingsError(f"{label} は空でない文字列を1つ以上指定してください")
    if any(len(v) > max_len for v in items):
        raise SettingsError(f"{label} の各項目は{max_len}文字以内にしてください")
    if len(set(items)) != len(items):
        raise SettingsError(f"{label} に重複があります")
    return items


def _check_probability(value: object, label: str) -> int | float:
    """確率（0〜1の数値、bool不可）を検証して返す。"""
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise SettingsError(f"{label} は数値で指定してください: {value!r}")
    if not 0 <= value <= 1:
        raise SettingsError(f"{label} は 0〜1 で指定してください: {value}")
    return value


def _validate_rules(value: object) -> dict:
    """rules のキー・型・範囲を検証し、既定値で補完した辞書を返す。

    Args:
        value: 検証対象（JSON 由来の任意値）。

    Returns:
        既定値に指定値を重ねた辞書。

    Raises:
        SettingsError: 辞書でない・未知キー・型または範囲が不正な場合。
    """
    if not isinstance(value, dict):
        raise SettingsError("rules はオブジェクトで指定してください")
    unknown = [key for key in value if key not in DEFAULT_RULES]
    if unknown:
        raise SettingsError(f"rules に未知のキーがあります: {sorted(map(str, unknown))}")
    rules = dict(DEFAULT_RULES)
    rules.update(value)
    rules["encounter_prob"] = _check_probability(rules["encounter_prob"], "rules.encounter_prob")
    rules["max_events_per_character"] = _check_int_range(
        rules["max_events_per_character"], 1, 100, "rules.max_events_per_character"
    )
    rules["pool_candidate_limit"] = _check_int_range(
        rules["pool_candidate_limit"], 1, 1000, "rules.pool_candidate_limit"
    )
    rules["template_cooldown"] = _check_int_range(
        rules["template_cooldown"], 0, 10000, "rules.template_cooldown"
    )
    recent = rules["memory_recent_n"]
    if recent is not None:
        rules["memory_recent_n"] = _check_int_range(recent, 1, 100000, "rules.memory_recent_n")
    return rules


def _validate_settings_fields(
    *,
    characters: list[CharacterDef],
    axes: list[AxisDef],
    places: object,
    slots: object,
) -> tuple[list[str], list[str]]:
    """設定全体の型・範囲・一意性を検証する（from_dict と __post_init__ で共有）。"""
    for ax in axes:
        if not isinstance(ax, AxisDef):
            raise SettingsError(f"軸の定義が不正です: {ax!r}")
        if ax.key != ax.key.strip():
            raise SettingsError(f"軸の key に前後の空白を含められません: {ax.key!r}")
        _check_int_range(ax.initial, 0, 100, f"軸 {ax.key} の初期値")
        if ax.gate is not None and ax.gate not in ("mutual_interest",):
            raise SettingsError(
                f"軸 {ax.key} の gate は None または 'mutual_interest' にしてください: {ax.gate!r}"
            )
    if len(axes) > 50:
        raise SettingsError("パラメータ軸は最大50個までにしてください")
    validate_axes(axes)
    clean_places = _check_str_list(places, "場所", max_items=50)
    clean_slots = _check_str_list(slots, "時間帯", max_items=24)
    if not (2 <= len(characters) <= 8):
        raise SettingsError("キャラクターは2〜8人にしてください")
    for c in characters:
        if not isinstance(c, CharacterDef):
            raise SettingsError(f"キャラクター定義が不正です: {c!r}")
        _check_int_range(c.sociability, 0, 100, f"{c.name} の社交性")
        _check_int_range(c.romance_tendency, 0, 100, f"{c.name} の恋愛傾向")
        for fname in (
            "name",
            "gender",
            "personality",
            "speech",
            "goal",
            "forbidden",
            "model",
            "catchphrase",
            "role",
            "first_person",
            "honorific",
        ):
            if not isinstance(getattr(c, fname), str):
                raise SettingsError(f"{c.id} の {fname} は文字列で指定してください")
            if len(getattr(c, fname)) > 2000:
                raise SettingsError(f"{c.id} の {fname} が長すぎます（2000文字以内）")
        if not c.name.strip():
            raise SettingsError("キャラクター名は空にできません")
    ids = [c.id for c in characters]
    if len(set(ids)) != len(ids):
        raise SettingsError("キャラクターIDが重複しています")
    if sum(1 for c in characters if c.is_player) > 1:
        raise SettingsError("プレイヤー役は1人だけにしてください")
    return clean_places, clean_slots


@dataclass
class WorldSettings:
    """シミュレーション設定（UIから編集可能）。

    Attributes:
        characters: キャラ設定のリスト。
        axes: パラメータ軸の定義（enabled は1個以上、追加数無制限）。
        places: 場所名のリスト。
        seed: 再現用の乱数シード。
        slots: 1日の時間帯の名前（自由に設定可能。1つ以上）。
        title: シナリオベースの題名。
        theme: テーマ・世界観の要約。
        world_rules: 世界のルール（全キャラ共通の公開設定）。
        victory_condition: シナリオの到達条件・目的。
        rules: シミュレーションの調整値（キーは DEFAULT_RULES を正とする。
            未知キーは拒否し、型・範囲を検証する）。
        primary_axis: 帯域判定に使う主軸の key。None は有効軸の先頭を使う
            （指定時は有効な軸でなければならない）。
    """

    characters: list[CharacterDef]
    axes: list[AxisDef]
    places: list[str]
    seed: int = 42
    slots: list[str] = field(default_factory=lambda: list(SLOTS))
    title: str = "無題のシナリオ"
    theme: str = ""
    world_rules: str = ""
    victory_condition: str = ""
    rules: dict = field(default_factory=lambda: dict(DEFAULT_RULES))
    primary_axis: str | None = None

    def __post_init__(self) -> None:
        """直接構築でも壊れないよう、共通の不変条件を検証する。

        Raises:
            SettingsError: 設定が不正な場合。
        """
        _validate_settings_fields(
            characters=self.characters,
            axes=self.axes,
            places=self.places,
            slots=self.slots,
        )
        self.rules = _validate_rules(self.rules)
        if self.primary_axis is not None:
            if not isinstance(self.primary_axis, str):
                raise SettingsError("primary_axis は文字列または None で指定してください")
            enabled_keys = {a.key for a in self.axes if a.enabled}
            if self.primary_axis not in enabled_keys:
                raise SettingsError(
                    f"primary_axis は有効な軸の key にしてください: {self.primary_axis!r}"
                )

    def to_dict(self) -> dict:
        """JSON化可能な辞書に変換する。"""
        return {
            "characters": [vars(c) for c in self.characters],
            "axes": [vars(a) for a in self.axes],
            "places": list(self.places),
            "seed": self.seed,
            "slots": list(self.slots),
            "title": self.title,
            "theme": self.theme,
            "world_rules": self.world_rules,
            "victory_condition": self.victory_condition,
            "rules": dict(self.rules),
            "primary_axis": self.primary_axis,
        }

    @classmethod
    def from_dict(cls, data: dict) -> "WorldSettings":
        """辞書から設定を復元する（検証込み）。

        Raises:
            SettingsError: 軸・キャラ数の検証に失敗した場合。
        """
        if not isinstance(data, dict):
            raise SettingsError("設定はオブジェクトで指定してください")
        try:
            axes = [AxisDef(**a) for a in data.get("axes", [])]
            characters = [CharacterDef(**c) for c in data.get("characters", [])]
        except (TypeError, ValueError) as exc:
            raise SettingsError(f"設定の形式が不正です: {exc}") from exc
        for fname in ("title", "theme", "world_rules", "victory_condition"):
            if fname in data and not isinstance(data[fname], str):
                raise SettingsError(f"{fname} は文字列で指定してください")
        seed = _check_int_range(data.get("seed", 42), -(10**9), 10**9, "seed")
        places_raw = data.get("places", ["部室"])
        slots_raw = data.get("slots", list(SLOTS))
        clean_places, clean_slots = _validate_settings_fields(
            characters=characters, axes=axes, places=places_raw, slots=slots_raw
        )
        return cls(
            characters=characters,
            axes=axes,
            places=clean_places,
            seed=seed,
            slots=clean_slots,
            title=str(data.get("title") or "無題のシナリオ"),
            theme=str(data.get("theme") or ""),
            world_rules=str(data.get("world_rules") or ""),
            victory_condition=str(data.get("victory_condition") or ""),
            rules=data.get("rules", {}),
            primary_axis=data.get("primary_axis"),
        )


def _is_int(value: object) -> bool:
    """bool を除く整数かどうか。"""
    return isinstance(value, int) and not isinstance(value, bool)


def _lines_ok(lines: object) -> bool:
    """台詞行リストの形が正しいか。

    speaker は ``a`` / ``b`` / ``c`` / ``narrator`` のみ、text は空白のみでない
    非空文字列を要求する。
    任意の by_character は narrator 行では不可で、非空の文字列キー・値の辞書であること。
    """
    if not isinstance(lines, list) or not lines:
        return False
    for x in lines:
        if not isinstance(x, dict):
            return False
        speaker = x.get("speaker")
        if not isinstance(speaker, str) or speaker not in ("a", "b", "c", "narrator"):
            return False
        text = x.get("text")
        if not isinstance(text, str) or not text.strip():
            return False
        by_character = x.get("by_character")
        if by_character is not None:
            if speaker == "narrator":
                return False
            if not isinstance(by_character, dict) or not by_character:
                return False
            for cid, alt in by_character.items():
                if not isinstance(cid, str) or not cid.strip():
                    return False
                if not isinstance(alt, str) or not alt.strip():
                    return False
    return True


REQUIRES_ALL_MAX = 50
FLAG_NAME_MAX = 100


def normalized_requires(template: dict) -> tuple[str, ...]:
    """場面の前提フラグを正規化して返す（requires_all または旧 requires_flag）。

    Args:
        template: 場面テンプレート。

    Returns:
        前提フラグのタプル。前提なしなら空。

    Raises:
        ValueError: requires_flag と requires_all の併記、または requires_all が
            空・重複・非文字列・上限超過の場合。
    """
    legacy = template.get("requires_flag")
    requires_all = template.get("requires_all")
    if legacy is not None and requires_all is not None:
        raise ValueError("requires_flag と requires_all は併記できません")
    if requires_all is None:
        if legacy is None:
            return ()
        if not isinstance(legacy, str) or not legacy.strip():
            raise ValueError("requires_flag: 空でない文字列で指定してください")
        return (legacy.strip(),)
    if not isinstance(requires_all, list) or not requires_all:
        raise ValueError("requires_all: 空でない文字列のリストで指定してください")
    if len(requires_all) > REQUIRES_ALL_MAX:
        raise ValueError(f"requires_all: 最大 {REQUIRES_ALL_MAX} 件です")
    if any(not isinstance(f, str) or not f.strip() for f in requires_all):
        raise ValueError("requires_all: 空でない文字列のみ指定できます")
    flags = [f.strip() for f in requires_all]
    if len(set(flags)) != len(flags):
        raise ValueError("requires_all: 重複したフラグがあります")
    if any(len(f) > FLAG_NAME_MAX for f in flags):
        raise ValueError(f"requires_all: 各フラグは {FLAG_NAME_MAX} 文字以内です")
    return tuple(flags)


def _normalized_flag_list(value: object, label: str) -> tuple[str, ...]:
    """フラグ名リストを検証して正規化する。

    Args:
        value: 検証対象。
        label: エラーメッセージ用の項目名。

    Returns:
        フラグ名のタプル。

    Raises:
        ValueError: 空・非リスト・非文字列・重複・上限超過の場合。
    """
    if not isinstance(value, list) or not value:
        raise ValueError(f"{label}: 空でない文字列のリストで指定してください")
    if len(value) > REQUIRES_ALL_MAX:
        raise ValueError(f"{label}: 最大 {REQUIRES_ALL_MAX} 件です")
    if any(not isinstance(f, str) or not f.strip() for f in value):
        raise ValueError(f"{label}: 空でない文字列のみ指定できます")
    if len(set(value)) != len(value):
        raise ValueError(f"{label}: 重複したフラグがあります")
    if any(len(f) > FLAG_NAME_MAX for f in value):
        raise ValueError(f"{label}: 各フラグは {FLAG_NAME_MAX} 文字以内です")
    return tuple(value)


def normalized_flag_guard(
    template: dict,
) -> tuple[tuple[str, ...], tuple[str, ...], tuple[str, ...]]:
    """場面のフラグ条件を (requires_all, requires_any, forbids) に正規化する。

    Args:
        template: 場面テンプレート。

    Returns:
        3つのフラグ名タプル。空タプルは制約なし。

    Raises:
        ValueError: 各フィールドの型不正、または requires と forbids が
            同じフラグを含み充足不能な場合。
    """
    requires_all = normalized_requires(template)
    any_raw = template.get("requires_any")
    forbids_raw = template.get("forbids")
    requires_any = _normalized_flag_list(any_raw, "requires_any") if any_raw is not None else ()
    forbids = _normalized_flag_list(forbids_raw, "forbids") if forbids_raw is not None else ()
    if set(requires_all) & set(forbids):
        raise ValueError("requires_all と forbids に同じフラグは指定できません")
    if set(requires_any) & set(forbids):
        raise ValueError("requires_any と forbids に同じフラグは指定できません")
    return requires_all, requires_any, forbids


def _valid_templates(raw: object) -> list[dict]:
    """テンプレートを型検証し、正しいものだけを深いコピーで残す。

    id は非空文字列で一意、台詞行は speaker が ``a`` / ``b`` / ``c`` / ``narrator`` の
    いずれかで text が非空、effects / effects_by_axis の値は bool 不可の int
    （None 不可）、帯域 min_primary / max_primary は 0〜100 かつ min<=max で
    あることを検証する。任意の places / time は指定時のみ、空でない文字列の
    リストであることを検証する。requires_flag / requires_all は
    :func:`normalized_requires` で検証する（併記・空・重複・型不正は落とす）。
    不正な項目は落とす（実行時に型不正で
    感情適用が途中失敗することを防ぐ）。

    Args:
        raw: 検証対象（JSON 由来の任意値）。

    Returns:
        検証を通ったテンプレートの深いコピー。重複した id は最初の有効な
        1件だけを残す。
    """
    import copy

    valid: list[dict] = []
    if not isinstance(raw, list):
        return valid
    seen_ids: set[str] = set()
    for item in raw:
        if not isinstance(item, dict):
            continue
        tid = item.get("id")
        if not isinstance(tid, str) or not tid or tid in seen_ids:
            continue
        if not _lines_ok(item.get("lines")):
            continue
        variants = item.get("lines_variants")
        if variants is not None and not (
            isinstance(variants, list) and all(_lines_ok(v) for v in variants)
        ):
            continue
        if variants is None:
            item = {k: v for k, v in item.items() if k != "lines_variants"}
        eff = item.get("effects", {})
        if not isinstance(eff, dict) or any(not _is_int(v) for v in eff.values()):
            continue
        by_axis = item.get("effects_by_axis", {})
        if not isinstance(by_axis, dict) or any(not _is_int(v) for v in by_axis.values()):
            continue
        if any(not isinstance(k, str) or not k.strip() for k in by_axis):
            continue
        lo = item.get("min_primary", 0)
        hi = item.get("max_primary", 100)
        if not (_is_int(lo) and _is_int(hi) and 0 <= lo <= hi <= 100):
            continue
        places = item.get("places")
        if places is not None:
            if not isinstance(places, list) or not places:
                continue
            if any(not isinstance(p, str) or not p.strip() for p in places):
                continue
            item = {**item, "places": [p.strip() for p in places]}
        times = item.get("time")
        if times is not None:
            if not isinstance(times, list) or not times:
                continue
            if any(not isinstance(t, str) or not t.strip() for t in times):
                continue
            item = {**item, "time": [t.strip() for t in times]}
        try:
            normalized_flag_guard(item)
        except ValueError:
            continue
        sets_flag = item.get("sets_flag")
        if sets_flag is not None:
            if not isinstance(sets_flag, str) or not sets_flag.strip():
                continue
            item = {**item, "sets_flag": sets_flag.strip()}
        relationships = item.get("relationships")
        if relationships is not None:
            if not isinstance(relationships, list) or not relationships:
                continue
            try:
                for rel in relationships:
                    validate_condition_set({"relationship": rel}, ["a", "b"])
            except (ConditionError, CandidateError):
                continue
        if any(
            item.get(key) is not None
            and (not isinstance(item.get(key), str) or not str(item.get(key)).strip())
            for key in ("a_role", "b_role", "c_role")
        ):
            continue
        gate = item.get("requires_romance_allowed", False)
        if not isinstance(gate, bool):
            continue
        seen_ids.add(tid)
        valid.append(copy.deepcopy(item))
    return valid


def unknown_axis_effects(templates: list[dict], enabled_keys: set[str]) -> dict[str, list[str]]:
    """無効軸への effects_by_axis を場面IDごとに返す。

    Args:
        templates: 検証済みテンプレート。
        enabled_keys: 有効な軸キー。

    Returns:
        場面ID -> 未知軸キーのソート済みリスト（無ければ空辞書）。
    """
    unknown: dict[str, list[str]] = {}
    for t in templates:
        keys = sorted(k for k in (t.get("effects_by_axis") or {}) if k not in enabled_keys)
        if keys:
            unknown[str(t.get("id"))] = keys
    return unknown


def unknown_relationship_refs(
    templates: list[dict], axis_keys: set[str], character_ids: set[str]
) -> dict[str, list[str]]:
    """relationships の未知軸・未知参照を場面IDごとに返す。

    Args:
        templates: 検証済みテンプレート。
        axis_keys: 有効な軸キー。
        character_ids: 既知のキャラクターID。

    Returns:
        場面ID -> 未知参照のソート済みリスト（無ければ空辞書）。
    """
    unknown: dict[str, list[str]] = {}
    for t in templates:
        refs: list[str] = []
        for rel in t.get("relationships", []) or []:
            if not isinstance(rel, dict):
                continue
            if rel.get("axis") not in axis_keys:
                refs.append(f"axis:{rel.get('axis')}")
            for key in ("from", "to"):
                token = rel.get(key)
                if token not in {"a", "b"} and token not in character_ids:
                    refs.append(f"{key}:{token}")
        if refs:
            unknown[str(t.get("id"))] = sorted(set(refs))
    return unknown


def load_templates_with_info(
    path: str | Path | None = None,
) -> tuple[list[dict], dict]:
    """台詞テンプレート集を読み込み、出所情報（パス・hash・件数）を添える。

    既定探索はパッケージ基準パスを優先し、cwd には依存しない。
    明示パスが指定された場合のみそのパスを最優先する。

    Args:
        path: テンプレートJSONのパス。

    Returns:
        (situations, info)。info は path / sha256 / count を持つ。
    """
    import hashlib

    candidates: list[Path] = []
    if path is not None:
        candidates.append(Path(path))
    candidates.append(Path(__file__).resolve().parents[3] / "data" / "part1_dialogue.json")
    seen: set[Path] = set()
    for c in candidates:
        try:
            resolved = c.resolve()
        except OSError:
            resolved = c
        if resolved in seen:
            continue
        seen.add(resolved)
        if not c.exists():
            continue
        try:
            raw_text = c.read_text(encoding="utf-8")
            data = json.loads(raw_text)
        except (json.JSONDecodeError, OSError):
            continue
        valid = _valid_templates(data.get("situations", []))
        if valid:
            info = {
                "path": str(resolved),
                "sha256": hashlib.sha256(raw_text.encode("utf-8")).hexdigest(),
                "count": len(valid),
            }
            return valid, info
    import copy
    import hashlib

    fallback = copy.deepcopy(FALLBACK_TEMPLATES)
    normalized = json.dumps(fallback, ensure_ascii=False, sort_keys=True)
    info = {
        "path": "fallback:builtin",
        "sha256": hashlib.sha256(normalized.encode("utf-8")).hexdigest(),
        "count": len(fallback),
    }
    return fallback, info


def load_templates(path: str | Path | None = None) -> list[dict]:
    """台詞テンプレート集を読み込む（無ければ内蔵フォールバック）。

    Args:
        path: テンプレートJSONのパス。None の場合は既定位置を探す。

    Returns:
        situations のリスト。
    """
    templates, _info = load_templates_with_info(path)
    return templates


def _clone_backend(
    backend: TemplateActor | OpenCodeCLIActor, seed: int, char_id: str
) -> TemplateActor | OpenCodeCLIActor:
    """共有バックエンドをキャラごとに複製する（同一インスタンスの共有を避ける）。

    Raises:
        TypeError: 複製できない未知のバックエンド型（共有して使わせない）。
    """
    if isinstance(backend, OpenCodeCLIActor):
        return OpenCodeCLIActor(TemplateActor(random.Random(char_seed(seed, char_id))))
    if isinstance(backend, TemplateActor):
        return TemplateActor(random.Random(char_seed(seed, char_id)))
    raise TypeError(
        "未知のバックエンド型はキャラ間で共有できません。"
        "agents= でキャラごとに専用インスタンスを渡してください"
    )


def _validate_agents(agents: dict[str, CharacterAgent], character_ids: set[str]) -> None:
    """エージェント集合のキー・担当ID・バックエンド重複を検証する。

    Raises:
        ValueError: キー集合の不一致・担当ID不一致・バックエンド共有の場合。
    """
    if set(agents.keys()) != character_ids:
        raise ValueError("エージェントのキー集合がキャラクター集合と一致しません")
    seen_backends: set[int] = set()
    for cid, agent in agents.items():
        if agent.character_id != cid:
            raise ValueError(f"エージェント {cid} の担当IDが不一致です: {agent.character_id}")
        if id(agent.backend) in seen_backends:
            raise ValueError("バックエンドがキャラ間で共有されています")
        seen_backends.add(id(agent.backend))


class WorldSimulator:
    """メイン進行役（オーケストレーター）。

    時間進行・場所の更新・遭遇の解決・effects適用・ログ保存を担う。
    キャラの思考は持たず、各キャラのサブエージェント（CharacterAgent）に
    本人の文脈だけを渡して行動を選ばせる。サブエージェント同士は
    直接通信せず、結果はオーケストレーター経由でのみ世界に反映される。
    """

    def __init__(
        self,
        settings: WorldSettings,
        templates: list[dict] | None = None,
        actor: TemplateActor | OpenCodeCLIActor | None = None,
        agents: dict[str, CharacterAgent] | None = None,
        story: StoryRunner | None = None,
        pool: CandidatePool | None = None,
        policy: SelectionPolicy | None = None,
    ) -> None:
        """初期化する。

        Args:
            settings: 世界設定（軸は検証済みであること）。
            templates: 台詞テンプレート集。None の場合は読み込む。
            actor: 共有の行動選択役（互換用）。agents 指定時は無視される。
            agents: キャラごとのエージェント。None の場合はキャラごとに
                テンプレート役のエージェントを生成する。
            story: ストーリービートの実行主体。None の場合は従来の日常のみ。
            pool: 日常会話の候補プール。None は従来のテンプレート挙動。
            policy: 候補の選択ポリシー。pool が None のときは無視され、
                pool 指定で None のときは重み付き乱数の既定ポリシーを使う。
        """
        self.settings = settings
        self.rules = dict(settings.rules)
        self.enabled_axes = validate_axes(settings.axes)
        self._axis_defs = {axis.key: axis for axis in settings.axes}
        self.primary_key = (
            settings.primary_axis if settings.primary_axis is not None else self.enabled_axes[0].key
        )
        self.rng = random.Random(settings.seed)
        if agents is not None:
            _validate_agents(agents, {c.id for c in settings.characters})
            self.agents = agents
        elif actor is not None:
            self.agents = {
                c.id: CharacterAgent(c.id, _clone_backend(actor, settings.seed, c.id), c.model)
                for c in settings.characters
            }
        else:
            self.agents = {
                c.id: CharacterAgent(
                    c.id,
                    TemplateActor(random.Random(char_seed(settings.seed, c.id))),
                    c.model,
                )
                for c in settings.characters
            }
        # 互換プロパティ用に先頭エージェントのバックエンドを保持する
        self.actor = next(iter(self.agents.values())).backend
        if templates is not None:
            import copy
            import hashlib

            valid = _valid_templates(templates)
            self.templates = valid or copy.deepcopy(FALLBACK_TEMPLATES)
            normalized = json.dumps(self.templates, ensure_ascii=False, sort_keys=True)
            self.template_info = {
                "path": "explicit",
                "sha256": hashlib.sha256(normalized.encode("utf-8")).hexdigest(),
                "count": len(self.templates),
            }
        else:
            self.templates, self.template_info = load_templates_with_info()
        unknown_axes = unknown_axis_effects(
            self.templates, {axis.key for axis in self.enabled_axes}
        )
        if unknown_axes:
            warnings.warn(
                f"effects_by_axis に無効な軸があります（無視されます）: {unknown_axes}",
                stacklevel=2,
            )
        unknown_refs = unknown_relationship_refs(
            self.templates,
            {axis.key for axis in self.enabled_axes},
            {c.id for c in settings.characters},
        )
        if unknown_refs:
            warnings.warn(
                f"relationships に未知の軸・参照があります（無視されます）: {unknown_refs}",
                stacklevel=2,
            )
        self.characters = {c.id: c for c in settings.characters}
        self.locations: dict[str, str] = {}
        # 向き付き感情: (from, to, axis) -> 0..100
        self.feelings: dict[tuple[str, str, str], int] = {}
        for c in settings.characters:
            self.locations[c.id] = settings.places[0]
        for a_id in sorted(self.characters):
            for b_id in sorted(self.characters):
                if a_id == b_id:
                    continue
                for axis in self.enabled_axes:
                    init = clamp_relationship(axis.initial + self.rng.randint(-10, 10))
                    self.feelings[(a_id, b_id, axis.key)] = init
        self.memories: dict[str, CharacterMemory] = {
            c.id: CharacterMemory() for c in settings.characters
        }
        self.episodes: list[Episode] = []
        self.tick_count = 0
        # フラグはペア単位（その2人の間で立った伏線はその2人にだけ効く）
        self.flags: dict[tuple[str, str], set[str]] = {}
        self.line_writer: LineWriter | None = None
        self.story = story
        self._rewrite_calls = 0
        self._state_cache: dict | None = None
        self._state_cache_key: tuple[int, int] | None = None
        # ペア×テンプレートの最終使用tick（同一会話の連続反復を抑える）
        self._template_last_used: dict[tuple[str, str, str], int] = {}
        if pool is not None and not isinstance(pool, CandidatePool):
            raise ValueError("pool は CandidatePool または None で指定してください")
        self.pool = pool
        # 選択専用の乱数（本体の rng と分離し、snapshot の対象にする）
        self._pool_rng = random.Random(char_seed(settings.seed, POOL_SELECT_SEED_KEY))
        if pool is None:
            self.policy: SelectionPolicy | None = None
        elif policy is None:
            self.policy = WeightedRandomPolicy(self._pool_rng, null_weight=0.0)
        elif callable(getattr(policy, "select", None)):
            self.policy = policy
        else:
            raise ValueError("policy は select を持つ選択ポリシーで指定してください")
        self.pending = PendingQueue(
            max_items=PENDING_MAX_ITEMS, reason_vocabulary=PENDING_REASON_VOCABULARY
        )

    @property
    def day_label(self) -> str:
        """現在の日表示。"""
        return f"{self.tick_count // len(self.settings.slots) + 1}日目"

    @property
    def slot_label(self) -> str:
        """現在の時間帯表示。"""
        return self.settings.slots[self.tick_count % len(self.settings.slots)]

    def feeling(self, from_id: str, to_id: str, axis_key: str) -> int:
        """向き付き感情の現在値。"""
        return self.feelings.get((from_id, to_id, axis_key), 50)

    def build_context(self, char_id: str) -> dict:
        """そのキャラだけが知る情報でコンテキスト一式を作る（漏洩防止の要）。

        他キャラへの感情は「自分→相手」だけを含み、相手の記憶・相手の感情は含めない。
        """
        me = self.characters[char_id]
        others_here = sorted(
            oid
            for oid, place in self.locations.items()
            if oid != char_id and place == self.locations[char_id]
        )
        known_ids = self.memories[char_id].witnessed + self.memories[char_id].heard
        recent_n = self.rules["memory_recent_n"]
        if recent_n is not None:
            known_ids = sorted(known_ids)[-recent_n:]
        known = []
        for eid in known_ids:
            ep = self._ep_by_id(eid)
            if ep is not None:
                known.append({"id": eid, "summary": ep.summary})
        return {
            "self": {
                "id": me.id,
                "name": me.name,
                "personality": me.personality,
                "speech": me.speech,
                "forbidden": me.forbidden,
                "goal": me.goal,
                "sociability": me.sociability,
                "model": me.model,
            },
            "place": self.locations[char_id],
            "places": list(self.settings.places),
            "others_here": others_here,
            "feelings_toward": {
                oid: {ax.key: self.feeling(char_id, oid, ax.key) for ax in self.enabled_axes}
                for oid in self.characters
                if oid != char_id
            },
            "known_events": known,
            "time_label": f"{self.day_label} {self.slot_label}",
            "world": {
                "title": self.settings.title,
                "theme": self.settings.theme,
                "world_rules": self.settings.world_rules,
                "victory_condition": self.settings.victory_condition,
            },
        }

    @staticmethod
    def _pair_key(a_id: str, b_id: str) -> tuple[str, str]:
        """2人のIDを順序なしのペアキーにする。"""
        return (a_id, b_id) if a_id < b_id else (b_id, a_id)

    def _ep_by_id(self, eid: int) -> Episode | None:
        """IDから出来事を引く（IDは連番のため索引で引ける）。"""
        if 1 <= eid <= len(self.episodes):
            ep = self.episodes[eid - 1]
            if ep.id == eid:
                return ep
        return None

    def _record(
        self,
        kind: str,
        participants: list[str],
        witnesses: list[str],
        place: str,
        summary: str,
        dialogue: list[dict] | None = None,
        effects: list[dict] | None = None,
        flags: list[str] | None = None,
    ) -> Episode:
        """出来事を記録し、参加者は目撃、傍観者は伝聞として各人の記憶に残す。"""
        ep = Episode(
            id=len(self.episodes) + 1,
            tick=self.tick_count,
            day_label=self.day_label,
            slot_label=self.slot_label,
            place=place,
            kind=kind,
            participants=list(participants),
            witnesses=list(witnesses),
            summary=summary,
            dialogue=dialogue or [],
            effects=effects or [],
            flags=list(flags or []),
        )
        self.episodes.append(ep)
        for pid in participants:
            mem = self.memories[pid]
            if ep.id not in mem.witnessed_set:
                mem.witnessed.append(ep.id)
                mem.witnessed_set.add(ep.id)
        for wid in witnesses:
            if wid not in participants and ep.id not in self.memories[wid].heard_set:
                mem = self.memories[wid]
                mem.heard.append(ep.id)
                mem.heard_set.add(ep.id)
        return ep

    def _gates_mutual_interest(self, axis_key: str) -> bool:
        """その軸に恋愛ゲート（相互の関心が必要）が掛かるか。

        gate が明示されていればその値に従い、未指定の romance 軸は
        従来互換のためゲート対象とみなす。

        Args:
            axis_key: 対象の軸 key。

        Returns:
            相互の関心が無いペアでは変化させない場合 True。
        """
        axis = self._axis_defs.get(axis_key)
        if axis is None:
            return axis_key == "romance"
        if axis.gate is not None:
            return axis.gate == "mutual_interest"
        return axis.key == "romance"

    def _apply_effect(
        self, from_id: str, to_id: str, axis_key: str, delta: int, out: list[dict]
    ) -> None:
        """感情の変化量を適用し、記録する（恋愛軸は双方向設定のゲートを通す）。"""
        gated = False
        if self._gates_mutual_interest(axis_key) and delta != 0:
            if not romance_allowed(self.characters[from_id], self.characters[to_id]):
                gated = True
                delta = 0
        key = (from_id, to_id, axis_key)
        before = self.feelings.get(key, 50)
        after = clamp_relationship(before + delta)
        self.feelings[key] = after
        out.append(
            {
                "from": from_id,
                "to": to_id,
                "axis": axis_key,
                "delta": delta,
                "before": before,
                "after": after,
                "gated_romance": gated,
            }
        )

    @staticmethod
    def _c_capable(tpl: dict) -> bool:
        """3人目 c を使うテンプレートか（c 話者・{c...} トークン・c_role のいずれか）。"""
        if tpl.get("c_role"):
            return True
        token = re.compile(r"\{c(?:_first|_honorific|_catch)?\}")
        choices = [tpl.get("lines", []), *tpl.get("lines_variants", [])]
        for choice in choices:
            for line in choice:
                if line.get("speaker") == "c":
                    return True
                texts = [str(line.get("text", ""))]
                override = line.get("by_character")
                if isinstance(override, dict):
                    texts.extend(str(value) for value in override.values())
                if any(token.search(text) for text in texts):
                    return True
        return False

    def _select_c(
        self, a_id: str, b_id: str, tpl: dict, reserved: set[str] | None = None
    ) -> str | None:
        """同席者から3人目を決定的に選ぶ（乱数は使わない）。

        主ペアと同じ場所にいる a/b 以外のキャラを ID 昇順に見て、reserved を除外し、
        c_role が指定されていれば役割一致者に限り、先頭を返す。

        Args:
            a_id: 主ペアの1人目。
            b_id: 主ペアの2人目。
            tpl: 場面テンプレート。
            reserved: 同一 tick で既に行動したキャラ集合。

        Returns:
            3人目のキャラID。条件を満たす同席者が居なければ None。
        """
        place = self.locations[a_id]
        c_role = tpl.get("c_role")
        for cid in sorted(self.characters):
            if cid in (a_id, b_id):
                continue
            if reserved and cid in reserved:
                continue
            if self.locations[cid] != place:
                continue
            if c_role and self.characters[cid].role != c_role:
                continue
            return cid
        return None

    def _pick_template(
        self, a_id: str, b_id: str, prefer_practice: bool, reserved: set[str] | None = None
    ) -> tuple[dict, str] | None:
        """2人の関係値に合うテンプレートを選ぶ。共有目撃出来事だけを参照する。

        帯域判定は双方向の低い方（すれ違い時は冷めた側に合わせる）。
        役割条件はスロット対応で判定する: a_role は a_id（第1引数）の role、
        b_role は b_id の role と照合し、ペアのどちらか一方が持つだけでは
        一致とみなさない。
        places を持つテンプレートは現在地が含まれる場合のみ候補にする（未指定は全場所）。
        同一ペアで直近に使ったテンプレートは避け、候補が尽きた場合のみ再使用する。
        """
        primary_val = min(
            self.feeling(a_id, b_id, self.primary_key),
            self.feeling(b_id, a_id, self.primary_key),
        )
        here = self.locations.get(a_id, "")
        shared = [
            eid for eid in self.memories[a_id].witnessed if eid in self.memories[b_id].witnessed
        ]
        candidates = []
        a_char = self.characters[a_id]
        b_char = self.characters[b_id]
        pair_flags = self._pair_flags(a_id, b_id)
        ctx = self._pair_context(a_id, b_id)
        for t in self.templates:
            if not (t.get("min_primary", 0) <= primary_val <= t.get("max_primary", 100)):
                continue
            places = t.get("places")
            if places is not None and here not in places:
                continue
            times = t.get("time")
            if times is not None and self.slot_label not in times:
                continue
            if t.get("needs_shared_event") and not shared:
                continue
            # 役割条件はスロット対応: a_role は a_id 側、b_role は b_id 側の role と照合する
            a_role = t.get("a_role")
            if a_role and a_char.role != a_role:
                continue
            b_role = t.get("b_role")
            if b_role and b_char.role != b_role:
                continue
            requires_all, requires_any, forbids = normalized_flag_guard(t)
            if not set(requires_all) <= pair_flags:
                continue
            if requires_any and not set(requires_any) & pair_flags:
                continue
            if set(forbids) & pair_flags:
                continue
            relationships = t.get("relationships")
            if relationships and not all(
                evaluate_condition_set({"relationship": rel}, [a_id, b_id], ctx)
                for rel in relationships
            ):
                continue
            if t.get("requires_romance_allowed") and not romance_allowed(a_char, b_char):
                continue
            if self._c_capable(t) and self._select_c(a_id, b_id, t, reserved) is None:
                continue
            candidates.append(t)
        if not candidates:
            return None
        if prefer_practice:
            practice = [t for t in candidates if t.get("id") == "practice_together"]
            if practice:
                candidates = practice
        pair = self._pair_key(a_id, b_id)
        fresh = [
            t
            for t in candidates
            if self.tick_count
            - self._template_last_used.get((pair[0], pair[1], str(t.get("id"))), -999)
            >= self.rules["template_cooldown"]
        ]
        if fresh:
            candidates = fresh
        tpl = self.rng.choice(candidates)
        past = ""
        if tpl.get("needs_shared_event") and shared:
            ep = self._ep_by_id(self.rng.choice(shared))
            if ep is not None:
                past = ep.summary
                if ep.dialogue:
                    past += f"（{ep.dialogue[0].get('text', '')}）"
        return tpl, past

    def _pair_flags(self, a_id: str, b_id: str) -> set[str]:
        """ペアの伏線フラグと story のグローバルフラグを合わせて返す。

        Args:
            a_id: ペアの1人目のキャラID。
            b_id: ペアの2人目のキャラID。

        Returns:
            利用可能なフラグの集合（story 側は読み取り専用で合流させる）。
        """
        flags = set(self.flags.get(self._pair_key(a_id, b_id), set()))
        if self.story is not None:
            flags |= set(self.story.state.flags)
        return flags

    def _pair_context(self, a_id: str, b_id: str) -> ConditionContext:
        """ペア会話用の条件コンテキストを作る（フラグはペア単位のみ）。

        Args:
            a_id: 会話する1人目のキャラID。
            b_id: 会話する2人目のキャラID。

        Returns:
            ペアの居場所・同席者・関係値の写し・時間帯・直近イベント種別を持つ文脈。
        """
        pair = self._pair_key(a_id, b_id)
        place = self.locations[pair[0]]
        return ConditionContext(
            feelings=dict(self.feelings),
            place=place,
            time_label=self.slot_label,
            flags=self._pair_flags(a_id, b_id),
            participants_here={
                cid for cid, location in self.locations.items() if location == place
            },
            last_event_kind=self.episodes[-1].kind if self.episodes else None,
            tick=self.tick_count,
        )

    @staticmethod
    def _selection_context(ctx: ConditionContext) -> dict:
        """選択ポリシーへ渡す plain dict を作る（集合はソート済みリスト）。

        Args:
            ctx: ペア会話の条件コンテキスト。

        Returns:
            place / time_label / tick / participants_here / flags を持つ辞書。
        """
        return {
            "place": ctx.place,
            "time_label": ctx.time_label,
            "tick": ctx.tick,
            "participants_here": sorted(ctx.participants_here),
            "flags": sorted(ctx.flags),
        }

    def _enqueue_pending(self, a_id: str, b_id: str, reason: str) -> None:
        """ペアと理由の組で重複排除して保留キューへ記録する。

        Args:
            a_id: 会話する1人目のキャラID。
            b_id: 会話する2人目のキャラID。
            reason: 保留理由（有限語彙）。
        """
        pair = self._pair_key(a_id, b_id)
        for item in self.pending.items("pending"):
            context = item.get("context")
            if (
                item.get("reason") == reason
                and isinstance(context, dict)
                and context.get("pair") == [pair[0], pair[1]]
            ):
                return
        self.pending.enqueue(
            {"pair": [pair[0], pair[1]], "reason": reason, "tick": self.tick_count}, reason
        )

    def _validate_candidate(self, candidate: Candidate, pair: tuple[str, str]) -> None:
        """発火前の参照整合（participants・ID・軸）を検証する。

        Args:
            candidate: 発火する候補。
            pair: 会話するペア（正準順）。

        Raises:
            CandidateError: ペアと participants が一致しない、キャラ集合外の ID、
                有効軸に無い axis の場合（メッセージはフィールドパスのみ）。
        """
        if set(candidate.participants) != set(pair):
            raise CandidateError("candidate.participants: 会話するペアと一致させてください")
        if not set(candidate.participants) <= set(self.characters):
            raise CandidateError(
                "candidate.participants: キャラクター集合に含まれるIDにしてください"
            )
        axis_keys = {axis.key for axis in self.enabled_axes}
        for label, effects in (
            ("effects", candidate.effects),
            ("effects_reverse", candidate.effects_reverse),
        ):
            if any(axis not in axis_keys for axis in effects):
                raise CandidateError(f"candidate.{label}: axis は有効な軸にしてください")

    def _fire_candidate(self, candidate: Candidate, a_id: str, b_id: str) -> Episode:
        """候補を発火し、ゲート付き effects・ペアフラグ・Episode を記録する。

        effects は participants[0]→[1]、effects_reverse は逆方向へ軸キー昇順で
        適用する。Episode の participants / witnesses はペアの正準順にする。

        Args:
            candidate: 発火する候補。
            a_id: 会話する1人目のキャラID。
            b_id: 会話する2人目のキャラID。

        Returns:
            記録した Episode。

        Raises:
            CandidateError: 発火前検証に違反した場合、またはプールが未設定の場合。
        """
        pool = self.pool
        if pool is None:
            raise CandidateError("pool: 候補プールが設定されていません")
        pair = self._pair_key(a_id, b_id)
        self._validate_candidate(candidate, pair)
        first, second = candidate.participants[0], candidate.participants[1]
        applied: list[dict] = []
        for axis in sorted(candidate.effects):
            self._apply_effect(first, second, axis, candidate.effects[axis], applied)
        for axis in sorted(candidate.effects_reverse):
            self._apply_effect(second, first, axis, candidate.effects_reverse[axis], applied)
        if candidate.sets_flags:
            pair_flags = self.flags.setdefault(pair, set())
            for flag in candidate.sets_flags:
                pair_flags.add(flag)
        dialogue: list[dict] = []
        for line in candidate.lines:
            speaker = str(line.get("speaker", ""))
            if speaker == "a":
                speaker = first
            elif speaker == "b":
                speaker = second
            dialogue.append({"speaker": speaker, "text": str(line.get("text", ""))})
        place = self.locations[pair[0]]
        name_a = self.characters[pair[0]].name
        name_b = self.characters[pair[1]].name
        episode = self._record(
            "interaction",
            [pair[0], pair[1]],
            [pair[0], pair[1]],
            place,
            f"{place}で{name_a}と{name_b}が話した（候補 {candidate.id}）",
            dialogue,
            applied,
            list(candidate.sets_flags),
        )
        pool.mark_used(candidate.id, self.tick_count)
        return episode

    def _try_pool_interaction(self, a_id: str, b_id: str) -> Episode | None:
        """候補プールから最大1件を選んで発火する（不成立時は保留へ記録）。

        Args:
            a_id: 会話する1人目のキャラID。
            b_id: 会話する2人目のキャラID。

        Returns:
            発火した Episode。候補が無い・ポリシーが None の場合は None。

        Raises:
            ValueError: ポリシーが候補外の ID を返した場合。
        """
        pool = self.pool
        if pool is None:
            return None
        ctx = self._pair_context(a_id, b_id)
        filtered = pool.filter_explained(
            ctx, limit=self.rules["pool_candidate_limit"], participants={a_id, b_id}
        )
        if not filtered.selected:
            self._enqueue_pending(a_id, b_id, PENDING_REASON_NO_CANDIDATES)
            return None
        policy = self.policy
        if policy is None:
            raise ValueError("policy: 選択ポリシーが設定されていません")
        chosen = policy.select(filtered.selected, self._selection_context(ctx))
        by_id = {candidate.id: candidate for candidate in filtered.selected}
        if chosen is None:
            self._enqueue_pending(a_id, b_id, PENDING_REASON_POLICY_NONE)
            return None
        if not isinstance(chosen, str) or chosen not in by_id:
            raise ValueError(f"policy: 選択結果は候補の ID にしてください: {chosen!r}")
        return self._fire_candidate(by_id[chosen], a_id, b_id)

    def _interact(
        self, a_id: str, b_id: str, prefer_practice: bool, reserved: set[str] | None = None
    ) -> Episode | None:
        """2人の会話出来事を作る（候補プールがあれば先に選択する）。

        Args:
            a_id: 会話する1人目のキャラID。
            b_id: 会話する2人目のキャラID。
            prefer_practice: 練習由来のペアかどうか（テンプレート選択のヒント）。
            reserved: 同一 tick で既に行動したキャラ集合（3人目の予約に使う）。

        Returns:
            記録した出来事。会話が成立しなければ None。
        """
        if self.pool is not None:
            fired = self._try_pool_interaction(a_id, b_id)
            if fired is not None:
                return fired
        return self._interact_template(a_id, b_id, prefer_practice, reserved)

    def _interact_template(
        self, a_id: str, b_id: str, prefer_practice: bool, reserved: set[str] | None = None
    ) -> Episode | None:
        """テンプレートから2〜3人の会話出来事を作る。台詞は共有記憶の範囲で組み立てる。"""
        picked = self._pick_template(a_id, b_id, prefer_practice, reserved)
        if picked is None:
            return None
        tpl, past = picked
        a = self.characters[a_id]
        b = self.characters[b_id]
        c_capable = self._c_capable(tpl)
        c_id = self._select_c(a_id, b_id, tpl, reserved) if c_capable else None
        if c_capable and c_id is None:
            raise ValueError("3人目 c の条件を満たす同席者がいません")
        c = self.characters[c_id] if c_id is not None else None
        dialogue: list[dict] = []
        variants = [v for v in tpl.get("lines_variants", []) if v]
        base_lines = list(tpl.get("lines", []))
        choices = ([base_lines] if base_lines else []) + variants
        chosen_lines = self.rng.choice(choices) if choices else []
        for line in chosen_lines:
            raw_speaker = line.get("speaker")
            if raw_speaker == "narrator":
                speaker = "narrator"
            elif raw_speaker == "c":
                if c is None:
                    raise ValueError("c 行には同席する3人目が必要です")
                speaker = c.id
            elif raw_speaker == "b":
                speaker = b_id
            else:
                speaker = a_id
            source = line.get("by_character")
            raw_text = str(line.get("text", ""))
            if isinstance(source, dict) and speaker in source:
                raw_text = str(source[speaker])
            text = (
                raw_text.replace("{a_first}", a.first_person)
                .replace("{b_first}", b.first_person)
                .replace("{a_honorific}", a.honorific)
                .replace("{b_honorific}", b.honorific)
                .replace("{a_catch}", a.catchphrase or a.name)
                .replace("{b_catch}", b.catchphrase or b.name)
                .replace("{a}", a.name)
                .replace("{b}", b.name)
                .replace("{place}", self.locations[a_id])
                .replace("{past_event}", past)
            )
            if c is not None:
                text = (
                    text.replace("{c_first}", c.first_person)
                    .replace("{c_honorific}", c.honorific)
                    .replace("{c_catch}", c.catchphrase or c.name)
                    .replace("{c}", c.name)
                )
            dialogue.append({"speaker": speaker, "text": text})
        eff: dict = tpl.get("effects", {})
        applied: list[dict] = []
        self._apply_effect(a_id, b_id, self.primary_key, int(eff.get("primary", 0)), applied)
        self._apply_effect(b_id, a_id, self.primary_key, int(eff.get("secondary", 0)), applied)
        if len(self.enabled_axes) > 1:
            second = self.enabled_axes[1].key
            self._apply_effect(a_id, b_id, second, int(eff.get("secondary", 0)), applied)
            self._apply_effect(b_id, a_id, second, int(eff.get("primary", 0)) // 2, applied)
        # 軸ごとの個別変化（任意）。恋愛軸など3軸目以降はこちらで動かす。
        by_axis: dict = tpl.get("effects_by_axis", {}) or {}
        enabled_keys = {ax.key for ax in self.enabled_axes}
        for axis_key, delta in by_axis.items():
            if axis_key not in enabled_keys:
                continue
            self._apply_effect(a_id, b_id, str(axis_key), int(delta), applied)
            self._apply_effect(b_id, a_id, str(axis_key), int(delta) // 2, applied)
        pair_key = self._pair_key(a_id, b_id)
        self._template_last_used[(pair_key[0], pair_key[1], str(tpl.get("id")))] = self.tick_count
        writer = getattr(self, "line_writer", None)
        if writer is not None:
            dialogue = self._rewrite_dialogue(writer, dialogue)
        new_flags: list[str] = []
        set_flag = tpl.get("sets_flag")
        if set_flag:
            pair_key_f = self._pair_key(a_id, b_id)
            self.flags.setdefault(pair_key_f, set()).add(str(set_flag))
            new_flags = [str(set_flag)]
        place = self.locations[a_id]
        # 会話の伝聞は付けない（参加者だけが知る。同室傍観者への自動伝聞はしない）
        participants = [a_id, b_id] + ([c.id] if c is not None else [])
        witnesses = list(participants)
        names = "と".join(self.characters[pid].name for pid in participants)
        summary = f"{place}で{names}が話した（{tpl.get('label', tpl.get('id', ''))}）"
        return self._record(
            "practice" if prefer_practice else "interaction",
            participants,
            witnesses,
            place,
            summary,
            dialogue,
            applied,
            new_flags,
        )

    def _rewrite_dialogue(self, writer, dialogue: list[dict]) -> list[dict]:
        """LLM台詞書き換えを話者ごとに適用する。失敗・形式不正時は原文のまま。"""
        by_speaker: dict[str, list[int]] = {}
        for idx, line in enumerate(dialogue):
            spk = str(line.get("speaker", ""))
            if spk == "narrator" or spk not in self.characters:
                continue
            by_speaker.setdefault(spk, []).append(idx)
        out = [dict(d) for d in dialogue]
        for spk, indices in by_speaker.items():
            if self._rewrite_calls >= MAX_REWRITES_PER_TICK:
                break
            self._rewrite_calls += 1
            texts = [str(out[i].get("text", "")) for i in indices]
            try:
                rewritten = writer.rewrite(spk, self.build_context(spk), texts)
            except Exception:  # noqa: BLE001 - 書き換え失敗で進行を止めない
                continue
            if (
                isinstance(rewritten, list)
                and len(rewritten) == len(texts)
                and all(isinstance(t, str) and t.strip() for t in rewritten)
            ):
                for i, t in zip(indices, rewritten, strict=True):
                    out[i]["text"] = t
        return out

    def _story_context(self) -> ConditionContext:
        """ストーリー判定用に現在の世界状態を条件コンテキストへ写像する。"""
        player = next((c.id for c in self.settings.characters if c.is_player), None)
        place = self.locations[player] if player is not None else ""
        participants_here = (
            {cid for cid, location in self.locations.items() if location == place}
            if player is not None
            else set()
        )
        return ConditionContext(
            feelings=dict(self.feelings),
            place=place,
            time_label=self.slot_label,
            flags=set(self.story.state.flags) if self.story is not None else set(),
            participants_here=participants_here,
            last_event_kind=self.episodes[-1].kind if self.episodes else None,
            tick=self.tick_count,
        )

    def _story_apply_effect(self, from_id: str, to_id: str, axis: str, delta: int) -> dict:
        """Beat の effect を world のゲート付き適用で反映し、記録を1件返す。"""
        applied: list[dict] = []
        self._apply_effect(from_id, to_id, axis, delta, applied)
        return applied[0]

    def _validate_story_beat(self, beat: Beat) -> None:
        """発火前の参照整合（participants・effects の ID/軸）を検証する。

        Raises:
            StoryError: キャラ集合外の ID、または有効軸に無い axis の場合。
        """
        if not set(beat.participants) <= set(self.characters):
            raise StoryError("participants: キャラクター集合に含まれるIDにしてください")
        axis_keys = {axis.key for axis in self.enabled_axes}
        for effect in beat.effects:
            if effect.from_id not in self.characters or effect.to_id not in self.characters:
                raise StoryError("effects: from/to はキャラクターIDにしてください")
            if effect.axis not in axis_keys:
                raise StoryError("effects: axis は有効な軸にしてください")

    def _fire_story_beat(self, story: StoryRunner, beat: Beat, ctx: ConditionContext) -> Episode:
        """Beat を発火して Episode を1件記録し、tick を1つ進める（日常行動はしない）。"""
        self._validate_story_beat(beat)
        outcome = story.fire(
            beat.id,
            ctx,
            apply_effect=self._story_apply_effect,
            known_speakers=set(self.characters),
        )
        episode = self._record(
            beat.kind,
            list(beat.participants),
            list(beat.participants),
            ctx.place,
            f"{beat.kind}: {beat.id}",
            dialogue=[
                {
                    "speaker": line.speaker,
                    "text": line.text,
                    **({"inner": True} if line.inner else {}),
                }
                for line in beat.lines
            ],
            effects=list(outcome.effects),
            flags=list(outcome.flags_set),
        )
        self.tick_count += 1
        return episode

    def step(self) -> list[Episode]:
        """1時間帯を原子的に進める。失敗時はtick開始時点へ巻き戻す。

        外部のLLM呼び出し自体は取り消せないが、内部状態（感情・記憶・場所・
        乱数・呼び出しカウンタ・統計・story 状態）は巻き戻す。
        story が終了済みなら何もせず空リストを返す。
        """
        if self.story is not None and self.story.state.finished:
            return []
        snap = self._snapshot()
        try:
            return self._step_inner()
        except Exception as exc:
            try:
                self._restore(snap)
            except Exception as restore_exc:
                raise restore_exc from exc
            raise

    def _step_inner(self) -> list[Episode]:
        """1時間帯の本体（全員が行動を選び、同場所の組み合わせで出来事が起きる）。"""
        start = len(self.episodes)
        self._rewrite_calls = 0
        if self.story is not None:
            ctx = self._story_context()
            beat = self.story.next_beat(ctx)
            if beat is not None:
                return [self._fire_story_beat(self.story, beat, ctx)]
        actions: dict[str, dict] = {}
        for cid in sorted(self.characters):
            actions[cid] = self.agents[cid].choose_action(self.build_context(cid))
        for cid, act in actions.items():
            if act.get("kind") == "move" and act.get("place") in self.settings.places:
                self.locations[cid] = str(act["place"])
        # まず会話希望ペア、その後に同場所の練習ペアを処理する
        # （max_events_per_character まで1人複数出来事を許す。既定は1）
        max_events = int(self.rules["max_events_per_character"])
        event_counts: dict[str, int] = {}

        def at_capacity(cid: str) -> bool:
            return event_counts.get(cid, 0) >= max_events

        def reserve(cid: str) -> None:
            event_counts[cid] = event_counts.get(cid, 0) + 1

        pairs: list[tuple[str, str, bool]] = []
        pending_pairs: set[tuple[str, str]] = set()
        for cid in sorted(actions):
            act = actions[cid]
            if act.get("kind") == "talk" and act.get("target") in self.characters:
                tgt = str(act["target"])
                if tgt == cid:
                    continue
                pair_key = self._pair_key(cid, tgt)
                if (
                    self.locations.get(tgt) == self.locations[cid]
                    and not at_capacity(cid)
                    and not at_capacity(tgt)
                    and pair_key not in pending_pairs
                ):
                    pairs.append((cid, tgt, False))
                    pending_pairs.add(pair_key)
                    reserve(cid)
                    reserve(tgt)
        by_place: dict[str, list[str]] = {}
        for cid, place in self.locations.items():
            by_place.setdefault(place, []).append(cid)
        for _place in sorted(by_place):
            members = sorted(by_place[_place])
            for i in range(len(members)):
                for j in range(i + 1, len(members)):
                    a_id, b_id = members[i], members[j]
                    if at_capacity(a_id) or at_capacity(b_id):
                        continue
                    pair_key = self._pair_key(a_id, b_id)
                    if pair_key in pending_pairs:
                        continue
                    both_practice = all(actions[m].get("kind") == "practice" for m in (a_id, b_id))
                    if both_practice or self.rng.random() < self.rules["encounter_prob"]:
                        pairs.append((a_id, b_id, both_practice))
                        pending_pairs.add(pair_key)
                        reserve(a_id)
                        reserve(b_id)
        for a_id, b_id, practice in pairs:
            reserved = {cid for cid in self.characters if at_capacity(cid)}
            episode = self._interact(a_id, b_id, practice, reserved=reserved)
            if episode is not None:
                for pid in episode.participants:
                    if pid not in (a_id, b_id):
                        reserve(pid)
        # 残りの単独行動を記録する
        for cid in sorted(actions):
            act = actions[cid]
            if event_counts.get(cid, 0) > 0:
                continue
            me = self.characters[cid]
            place = self.locations[cid]
            kind = str(act.get("kind", "rest"))
            verb = {
                "move": "移動した",
                "practice": "練習した",
                "rest": "休んだ",
                "talk": "声をかけようとした",
            }.get(kind, "行動した")
            # 単独行動の自動伝聞は付けない（同場所にいただけでは知らないことにする）
            self._record(kind, [cid], [cid], place, f"{me.name}は{place}で{verb}")
        self.tick_count += 1
        return self.episodes[start:]

    def set_agents(self, agents: dict[str, CharacterAgent]) -> None:
        """サブエージェント群を差し替え、互換参照（actor）も同期する。"""
        _validate_agents(agents, set(self.characters.keys()))
        self.agents = agents
        self._state_cache = None
        if agents:
            self.actor = next(iter(agents.values())).backend

    def set_external_flag(self, flag: str) -> None:
        """外部フラグを story に立て、俯瞰状態のキャッシュを無効化する。

        Args:
            flag: 立てるフラグ名（BeatPack の external_flags に宣言済みであること）。

        Raises:
            StoryError: story が未設定、または宣言外のフラグの場合。
        """
        if self.story is None:
            raise StoryError("story: StoryRunner が設定されていません")
        self.story.set_external_flag(flag)
        self._state_cache = None

    def _collect_rngs(self) -> list[random.Random]:
        """状態スナップショット対象の乱数生成器を集める（重複除去）。"""
        rngs: list[random.Random] = [self.rng, self._pool_rng]
        seen = {id(self.rng), id(self._pool_rng)}
        for agent in self.agents.values():
            for cand in (
                getattr(agent.backend, "rng", None),
                getattr(agent.backend, "fallback", None),
            ):
                rng = getattr(cand, "rng", cand) if cand is not None else None
                if isinstance(rng, random.Random) and id(rng) not in seen:
                    seen.add(id(rng))
                    rngs.append(rng)
        return rngs

    def _snapshot(self) -> dict:
        """進行状態の控え（失敗時の巻き戻し用）。"""
        return {
            "feelings": dict(self.feelings),
            "locations": dict(self.locations),
            "memories": {
                k: CharacterMemory(list(v.witnessed), list(v.heard))
                for k, v in self.memories.items()
            },
            "episodes_len": len(self.episodes),
            "tick_count": self.tick_count,
            "last_used": dict(self._template_last_used),
            "flags": {k: set(v) for k, v in self.flags.items()},
            "pool": self.pool.to_state() if self.pool is not None else None,
            "pending": self.pending.to_state() if self.pool is not None else None,
            "story": self.story.state.to_dict() if self.story is not None else None,
            "rewrite_calls": self._rewrite_calls,
            "rng_states": [(r, r.getstate()) for r in self._collect_rngs()],
            "agent_calls": {cid: agent.calls for cid, agent in self.agents.items()},
            "backend_stats": {
                cid: (
                    dict(stats)
                    if isinstance(stats := getattr(agent.backend, "stats", None), dict)
                    else None
                )
                for cid, agent in self.agents.items()
            },
            "writer_stats": (
                dict(wstats)
                if self.line_writer is not None
                and isinstance(wstats := getattr(self.line_writer, "stats", None), dict)
                else None
            ),
        }

    def _restore_pool_state(self, snap: dict) -> None:
        """pool/pending を控えへ戻す（失敗時は現状へロールバックして例外を伝播する）。

        Args:
            snap: `_snapshot` が返した控え。

        Raises:
            ValueError: pending の pair がキャラクター集合に無い場合、または
                状態の復元に失敗した場合。
        """
        pool = self.pool
        if pool is None:
            return
        pool_state = snap.get("pool")
        pending_state = snap.get("pending")
        if pool_state is None or pending_state is None:
            return
        pool_backup = pool.to_state()
        pending_backup = self.pending.to_state()
        try:
            pool.from_state(pool_state)
            self.pending.from_state(pending_state)
            for item in self.pending.items():
                context = item.get("context")
                pair = context.get("pair") if isinstance(context, dict) else None
                if not isinstance(pair, list) or not set(pair) <= set(self.characters):
                    raise ValueError(
                        "pending.context.pair: キャラクター集合に含まれるIDにしてください"
                    )
        except Exception:
            try:
                pool.from_state(pool_backup)
                self.pending.from_state(pending_backup)
            except Exception:  # noqa: BLE001 - 復旧失敗より元の例外を優先する
                pass
            raise

    def _restore(self, snap: dict) -> None:
        """控えから状態を巻き戻す。"""
        self._restore_pool_state(snap)
        self.feelings = snap["feelings"]
        self.locations = snap["locations"]
        self.memories = snap["memories"]
        del self.episodes[snap["episodes_len"] :]
        self.tick_count = snap["tick_count"]
        self._template_last_used = snap["last_used"]
        self.flags = snap["flags"]
        if self.story is not None and snap.get("story") is not None:
            self.story.restore_dict(snap["story"])
        self._rewrite_calls = snap["rewrite_calls"]
        for rng, state in snap["rng_states"]:
            rng.setstate(state)
        for cid, calls in snap.get("agent_calls", {}).items():
            if cid in self.agents:
                self.agents[cid].calls = calls
        for cid, stats in snap.get("backend_stats", {}).items():
            backend = self.agents[cid].backend if cid in self.agents else None
            if backend is not None and stats is not None and hasattr(backend, "stats"):
                backend.stats = stats
        if self.line_writer is not None and snap.get("writer_stats") is not None:
            self.line_writer.stats = snap["writer_stats"]
        self._state_cache = None

    def run(self, ticks: int) -> list[Episode]:
        """指定tick数だけ進める（原子性はtick単位。失敗したtickだけ巻き戻る）。

        story が終了済みなら残り tick を進めず、それまでの Episode を返す。
        """
        out: list[Episode] = []
        for _ in range(ticks):
            if self.story is not None and self.story.state.finished:
                break
            out.extend(self.step())
        return out

    def pov_dict(self, char_id: str) -> dict:
        """そのキャラの視点（知っていることだけ）で状態を返す。"""
        mem = self.memories[char_id]

        def rows(ids: list[int], full: bool) -> list[dict]:
            res = []
            for eid in ids:
                ep = self._ep_by_id(eid)
                if ep is None:
                    continue
                res.append(
                    {
                        "id": ep.id,
                        "label": f"{ep.day_label} {ep.slot_label} @{ep.place}",
                        "summary": ep.summary,
                        "dialogue": ep.dialogue if full else [],
                    }
                )
            return res

        return {
            "character": vars(self.characters[char_id]),
            "feelings_toward": {
                oid: {ax.key: self.feeling(char_id, oid, ax.key) for ax in self.enabled_axes}
                for oid in self.characters
                if oid != char_id
            },
            "witnessed": rows(mem.witnessed, True),
            "heard": rows(mem.heard, False),
        }

    def state_dict(self) -> dict:
        """UI俯瞰用の全体状態（神の視点。POVとは別にUIで明示する）。

        pool/pending は未使用（pool なし）の場合 None になる。
        """
        cache_key = (self.tick_count, len(self.episodes))
        cacheable = self.pool is None
        if cacheable and self._state_cache is not None and self._state_cache_key == cache_key:
            return self._state_cache
        result = {
            "tick": self.tick_count,
            "day_label": self.day_label,
            "slot_label": self.slot_label,
            "axes": [vars(a) for a in self.enabled_axes],
            "characters": [
                {**vars(c), "place": self.locations[c.id]} for c in self.settings.characters
            ],
            "places": list(self.settings.places),
            "templates": dict(self.template_info),
            "flags": [
                {"pair": list(pair), "flag": flag}
                for pair, flag_set in sorted(self.flags.items())
                for flag in sorted(flag_set)
            ],
            "story": self.story.state.to_dict() if self.story is not None else None,
            "pool": self.pool.to_state() if self.pool is not None else None,
            "pending": self.pending.to_state() if self.pool is not None else None,
            "line_writer": getattr(self.line_writer, "stats", None),
            "orchestrator": {
                "role": "main_progression",
                "sub_agent_ids": list(self.agents.keys()),
            },
            "agents": [
                {
                    "character_id": cid,
                    "backend": type(agent.backend).__name__,
                    "model": agent.model,
                    "calls": agent.calls,
                    "stats": getattr(agent.backend, "stats", None),
                }
                for cid, agent in self.agents.items()
            ],
            "feelings": [
                {"from": f, "to": t, "axis": ax, "value": v}
                for (f, t, ax), v in sorted(self.feelings.items())
            ],
            "episodes": [
                {
                    "id": e.id,
                    "tick": e.tick,
                    "label": f"{e.day_label} {e.slot_label}",
                    "place": e.place,
                    "kind": e.kind,
                    "participants": e.participants,
                    "witnesses": e.witnesses,
                    "summary": e.summary,
                    "dialogue": e.dialogue,
                    "effects": e.effects,
                    "flags": e.flags,
                }
                for e in self.episodes
            ],
        }
        if cacheable:
            self._state_cache = result
            self._state_cache_key = cache_key
        return result

    def export_markdown(self, *, include_solo: bool = False) -> str:
        """出来事と台詞を読み物として書き出す（本文は神の視点、POV節はキャラ視点）。

        Args:
            include_solo: True なら単独行動の Episode も個別に表示する。
                既定は False で、単独行動は tick ごとに1行へ集約する。

        Returns:
            Markdown 文字列。
        """
        names = {cid: c.name for cid, c in self.characters.items()}
        lines: list[str] = [
            "# シナリオ書き出し（検証プロトタイプ）",
            "",
            f"- seed: {self.settings.seed}",
            f"- 進行: {self.tick_count} tick",
            "",
            "## 本文（神の視点・デバッグ）",
            "",
        ]
        place_counts: dict[tuple[int, str], int] = {}
        for ep in self.episodes:
            key = (ep.tick, ep.place)
            place_counts[key] = place_counts.get(key, 0) + 1
        hidden_solo = [
            ep
            for ep in self.episodes
            if not include_solo
            and len(ep.participants) == 1
            and not ep.dialogue
            and ep.kind != "practice"
            and not ep.flags
            and place_counts[(ep.tick, ep.place)] == 1
        ]
        hidden_ids = {ep.id for ep in hidden_solo}
        solo_count_by_tick: dict[int, int] = {}
        for ep in hidden_solo:
            solo_count_by_tick[ep.tick] = solo_count_by_tick.get(ep.tick, 0) + 1
        aggregated_ticks: set[int] = set()
        current = ""
        for ep in self.episodes:
            if ep.id in hidden_ids:
                if ep.tick not in aggregated_ticks:
                    lines.append(
                        f"- （{ep.day_label} {ep.slot_label}: "
                        f"ほかに{solo_count_by_tick[ep.tick]}人、各自移動・練習）"
                    )
                    aggregated_ticks.add(ep.tick)
                continue
            head = f"{ep.day_label} {ep.slot_label} @{ep.place}"
            if head != current:
                lines.append(f"## {head}")
                lines.append("")
                current = head
            lines.append(f"### {ep.summary}")
            for d in ep.dialogue:
                spk = str(d.get("speaker", ""))
                text = str(d.get("text", ""))
                if spk == "narrator":
                    lines.append(f"- 地の文: {text}")
                    continue
                spk_name = names.get(spk, "?")
                marker = "（心の声）" if d.get("inner") else ""
                # 台詞本文が話者名から始まる場合は「名前: 名前「…」」の二重表記を避ける
                if text.startswith(spk_name):
                    lines.append(f"- {marker}{text}")
                else:
                    lines.append(f"- {spk_name}{marker}: {text}")
            if ep.effects:
                eff = "; ".join(
                    f"{names.get(str(e.get('from')), '?')}→{names.get(str(e.get('to')), '?')}"
                    f"[{e.get('axis')}] {e.get('before')}->{e.get('after')}"
                    for e in ep.effects
                )
                lines.append(f"- 数値変化: {eff}")
            if ep.flags:
                lines.append(f"- フラグ: {', '.join(ep.flags)}")
            lines.append("")
        # キャラ別POV（知っていることだけ。プレイヤーを先頭にする）
        pov_ids = list(self.characters)
        player_id = next((c.id for c in self.settings.characters if c.is_player), None)
        if player_id in pov_ids:
            pov_ids.remove(player_id)
            pov_ids.insert(0, player_id)
        for cid in pov_ids:
            c = self.characters[cid]
            pov = self.pov_dict(cid)
            lines.append(f"## POV: {c.name} が知っていること")
            lines.append("")
            for row in pov["witnessed"]:
                lines.append(f"- [目撃] {row['label']}: {row['summary']}")
            for row in pov["heard"]:
                lines.append(f"- [伝聞] {row['label']}: {row['summary']} と聞いた")
            lines.append("")
        return "\n".join(lines)

    def save_run(
        self, runs_dir: str | Path = "data/runs", *, include_solo: bool = False
    ) -> tuple[Path, Path]:
        """JSONとMarkdownでランを保存し、パスを返す。

        Args:
            runs_dir: 保存先ディレクトリ。
            include_solo: Markdown に単独行動を個別表示する（デバッグ用）。

        Returns:
            (JSON のパス, Markdown のパス)。
        """
        out_dir = Path(runs_dir)
        out_dir.mkdir(parents=True, exist_ok=True)
        now = datetime.now(UTC)
        stamp = now.strftime("%Y%m%dT%H%M%S") + f"{now.microsecond // 1000:03d}ms"
        base = out_dir / f"run_{stamp}_seed{self.settings.seed}"
        suffix = 2
        while base.with_suffix(".json").exists() or base.with_suffix(".md").exists():
            base = out_dir / f"run_{stamp}_seed{self.settings.seed}_{suffix}"
            suffix += 1
        json_path = base.with_suffix(".json")
        md_path = base.with_suffix(".md")
        payload = {
            "saved_at": stamp,
            "settings": self.settings.to_dict(),
            "state": self.state_dict(),
        }
        # 一時ファイルに書いてから置換する（保存中の半端なファイルを読みに来られないように）
        json_tmp = json_path.with_suffix(".json.tmp")
        md_tmp = md_path.with_suffix(".md.tmp")
        json_tmp.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
        md_tmp.write_text(self.export_markdown(include_solo=include_solo), encoding="utf-8")
        os.replace(json_tmp, json_path)
        os.replace(md_tmp, md_path)
        return json_path, md_path


class WorldOrchestrator(WorldSimulator):
    """オーケストレーター（メイン進行役）の別名クラス。

    実体は WorldSimulator と同じで、役割の明示のために用意する:
    進行を統括し、思考は各キャラのサブエージェントへ分離委譲する。
    """

    pass
