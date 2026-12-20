"""ゲーム向け export の構造を固定する。"""

import json

import pytest

from scenario_engine.game_export import (
    PART1_PORTRAIT_MAP,
    export_part1_game_data,
    to_ts_module,
)
from scenario_engine.story import BeatPack
from scenario_engine.world import part1_preset
from scenario_engine.world.sim import load_templates


def _export(
    *,
    portrait_map: dict[str, str] | None = None,
    beat_pack: BeatPack | None = None,
) -> dict:
    return export_part1_game_data(
        part1_preset(seed=0),
        load_templates(),
        portrait_map=portrait_map,
        beat_pack=beat_pack,
    )


def test_キャラはportraitを持つ3人だけ出力される() -> None:
    """portrait 未定義のキャラは除外され、IDはゲーム側の値になる。"""
    data = _export()
    assert set(data["characters"]) == set(PART1_PORTRAIT_MAP)
    assert data["characters"]["player"]["portraitId"] == "esports_hayato"


def test_場面は全件がcamelCase構造で出力される() -> None:
    """33場面が出力され、フラグ条件と帯域が保たれる。"""
    data = _export()
    scenes = data["fieldTalk"]["scenes"]
    assert len(scenes) == 33
    scene = next(s for s in scenes if s["id"] == "pre_match_vow")
    assert scene["requiresAll"] == ["助言済み"]
    assert scene["maxPrimary"] == 92
    assert {"minPrimary", "maxPrimary", "linesVariants", "effectsByAxis"} <= set(scene)
    assert data["axes"][0]["key"] == "affinity"


def test_同じ入力からは同じ出力になる() -> None:
    """出力は決定的（順序・内容が一致する）。"""
    assert _export() == _export()


def test_JSON往復で内容が保たれる() -> None:
    """TS へ渡す前に JSON へ直列化しても内容が変わらない。"""
    data = _export()
    assert json.loads(json.dumps(data, ensure_ascii=False)) == data


def test_beat_packは指定時だけ含まれる() -> None:
    """beat_pack を渡したときだけ story 節に入る。"""
    data = _export()
    assert data["story"] is None
    pack = BeatPack.from_dict(
        {
            "beats": [{"id": "ending", "kind": "ending"}],
            "initial_flags": ["開始"],
        }
    )
    data = _export(beat_pack=pack)
    assert data["story"]["beats"][0]["id"] == "ending"
    assert data["story"]["initial_flags"] == ["開始"]


def test_TSモジュールは定数として出力される() -> None:
    """定数名・as const・データ本体が TS ソースに含まれる。"""
    source = to_ts_module(_export(), name="PART1_TALK")
    assert source.startswith("// 自動生成")
    assert "export const PART1_TALK = {" in source
    assert source.rstrip().endswith("} as const;")
    assert "esports_hayato" in source


@pytest.mark.parametrize("name", ["", "1BAD", "with space", "ハヤト"])
def test_TSの識別子でない名前は拒否される(name: str) -> None:
    """TS の識別子でない定数名は ValueError。"""
    with pytest.raises(ValueError):
        to_ts_module({}, name=name)
