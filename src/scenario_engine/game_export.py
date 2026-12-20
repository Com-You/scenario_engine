"""ゲーム基盤向けの会話データ export（TS が読める形へ変換する）。

Python 側の検証済みデータを、ゲームの TypeScript がそのまま定数として
読める JSON 構造（と TS モジュール文字列）に変換する。数値・関係値・
フラグの意味は変えない（選択と表示はゲーム側の責務）。
"""

import json
import re
from collections.abc import Iterable, Mapping
from itertools import combinations
from typing import Any

from scenario_engine.story import BeatPack
from scenario_engine.world.models import CharacterDef
from scenario_engine.world.sim import WorldSettings, normalized_flag_guard

SCHEMA_VERSION = 1

BANDS: tuple[tuple[str, int, int], ...] = (
    ("疎遠", 0, 19),
    ("顔見知り", 20, 39),
    ("仲間", 40, 59),
    ("信頼", 60, 79),
    ("絆", 80, 100),
)

PART1_PORTRAIT_MAP: dict[str, str] = {
    "player": "esports_hayato",
    "minato": "esports_minato",
    "akagi": "esports_akagi",
}

_TS_IDENTIFIER = re.compile(r"^[A-Za-z_$][A-Za-z0-9_$]*$")


def _lines_to_dict(lines: object) -> list[dict]:
    if not isinstance(lines, list):
        return []
    return [dict(line) for line in lines if isinstance(line, dict)]


def _scene_to_dict(tpl: dict) -> dict[str, Any]:
    """1場面をゲーム向け camelCase 構造へ変換する。

    Args:
        tpl: 検証済みの場面テンプレート。

    Returns:
        id / label / 帯域 / タグ / フラグ条件 / 台詞 / 効果を持つ辞書。
    """
    requires_all, requires_any, forbids = normalized_flag_guard(tpl)
    variants = tpl.get("lines_variants") or []
    out: dict[str, Any] = {
        "id": str(tpl["id"]),
        "label": str(tpl.get("label", tpl["id"])),
        "minPrimary": int(tpl.get("min_primary", 0)),
        "maxPrimary": int(tpl.get("max_primary", 100)),
        "places": list(tpl.get("places", [])),
        "time": list(tpl.get("time", [])),
        "requiresAll": list(requires_all),
        "requiresAny": list(requires_any),
        "forbids": list(forbids),
        "lines": _lines_to_dict(tpl.get("lines")),
        "linesVariants": [_lines_to_dict(choice) for choice in variants],
        "effects": dict(tpl.get("effects", {})),
        "effectsByAxis": dict(tpl.get("effects_by_axis", {})),
    }
    optional = {
        "a_role": "aRole",
        "b_role": "bRole",
        "c_role": "cRole",
        "requires_romance_allowed": "requiresRomanceAllowed",
        "relationships": "relationships",
    }
    for key, renamed in optional.items():
        if key in tpl:
            out[renamed] = tpl[key]
    return out


def _character_to_dict(char: CharacterDef, portrait_id: str) -> dict[str, str]:
    return {
        "name": char.name,
        "portraitId": portrait_id,
        "firstPerson": char.first_person,
        "honorific": char.honorific,
        "catchphrase": char.catchphrase,
        "speech": char.speech,
        "forbidden": char.forbidden,
    }


def export_part1_game_data(
    settings: WorldSettings,
    templates: Iterable[dict],
    *,
    portrait_map: Mapping[str, str] | None = None,
    beat_pack: BeatPack | None = None,
) -> dict[str, Any]:
    """1部の会話・キャラ情報をゲーム基盤向けの JSON 構造へ変換する。

    Args:
        settings: 世界設定（キャラクター・軸・場所・時間帯）。
        templates: 検証済みの場面テンプレート。
        portrait_map: キャラID→ゲーム側 PortraitId。省略時は PART1_PORTRAIT_MAP。
            portrait を持たないキャラクターは出力から除外する。
        beat_pack: 指定時は story 節に BeatPack をそのまま含める。

    Returns:
        schemaVersion / axes / characters / fieldTalk / story を持つ辞書。
    """
    portraits = dict(PART1_PORTRAIT_MAP if portrait_map is None else portrait_map)
    character_data: dict[str, dict[str, str]] = {}
    for char in settings.characters:
        portrait_id = portraits.get(char.id)
        if portrait_id is None:
            continue
        character_data[char.id] = _character_to_dict(char, portrait_id)
    pairs = [list(pair) for pair in combinations(sorted(character_data), 2)]
    return {
        "schemaVersion": SCHEMA_VERSION,
        "axes": [{"key": axis.key, "label": axis.label} for axis in settings.axes if axis.enabled],
        "characters": character_data,
        "fieldTalk": {
            "pairs": pairs,
            "bands": [{"name": name, "min": low, "max": high} for name, low, high in BANDS],
            "places": list(settings.places),
            "slots": list(settings.slots),
            "scenes": [_scene_to_dict(tpl) for tpl in templates],
        },
        "story": beat_pack.to_dict() if beat_pack is not None else None,
    }


def to_ts_module(data: Mapping[str, Any], *, name: str = "FIELD_TALK_DATA") -> str:
    """JSON 構造を TS 定数モジュールの文字列にする。

    Args:
        data: export した辞書。
        name: 生成する定数名（TS の識別子）。

    Returns:
        `export const <name> = {...} as const;` の TS ソース。

    Raises:
        ValueError: name が TS の識別子として不正な場合。
    """
    if not _TS_IDENTIFIER.match(name):
        raise ValueError(f"name: TS の識別子にしてください: {name!r}")
    body = json.dumps(data, ensure_ascii=False, indent=2)
    return (
        "// 自動生成: scenario_engine.game_export.to_ts_module\n"
        "// 手で編集しない（生成元のデータと Python 側テストが正本）。\n"
        f"export const {name} = {body} as const;\n"
    )
