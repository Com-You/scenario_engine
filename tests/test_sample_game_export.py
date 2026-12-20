"""サンプルゲーム export / JS 書き出し / 単一HTMLビルドの契約テスト。"""

import copy
import json
import os
import subprocess
import sys
from dataclasses import replace
from pathlib import Path
from typing import Any

import pytest

from scenario_engine.sample_game_export import (
    SAMPLE_GAME_SCHEMA_VERSION,
    build_single_html,
    export_part1_sample_game_data,
    load_part1_story,
    to_js_module,
)
from scenario_engine.story import BeatPack
from scenario_engine.world import part1_preset
from scenario_engine.world.models import AxisDef
from scenario_engine.world.sim import load_templates

REPO_ROOT = Path(__file__).resolve().parents[1]
SOURCE_DIR = REPO_ROOT / "sample_game" / "part1_japan1"
GAME_DATA_JS = SOURCE_DIR / "src" / "game_data.js"
GAME_CONTENT_JS = SOURCE_DIR / "src" / "game_content.js"
GAME_CAST_JS = SOURCE_DIR / "src" / "game_cast.js"
GAME_ENDINGS_JS = SOURCE_DIR / "src" / "game_endings.js"
DIST_HTML = SOURCE_DIR / "dist" / "part1_japan1.html"
EXPORT_SCRIPT = REPO_ROOT / "scripts" / "export_part1_sample_game.py"
BUILD_SCRIPT = REPO_ROOT / "scripts" / "build_part1_sample_game.py"
RAW_STORY_PATH = REPO_ROOT / "data" / "part1_story.json"

INDEX_TEMPLATE = """<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<title>サンプル</title>
<link rel="stylesheet" href="src/styles.css">
</head>
<body>
<div id="app">日本語表示テスト</div>
<script src="src/game_data.js"></script>
<script src="src/game_content.js"></script>
<script src="src/game_cast.js"></script>
<script src="src/game_endings.js"></script>
<script src="src/engine.js"></script>
<script src="src/main.js"></script>
</body>
</html>
"""

REQUIRED_DEV_TAGS = [
    '<link rel="stylesheet" href="src/styles.css">',
    '<script src="src/game_data.js"></script>',
    '<script src="src/game_content.js"></script>',
    '<script src="src/game_cast.js"></script>',
    '<script src="src/game_endings.js"></script>',
    '<script src="src/engine.js"></script>',
    '<script src="src/main.js"></script>',
]


def _write_source_fixture(
    root: Path,
    *,
    index_html: str = INDEX_TEMPLATE,
    css: str = "body { color: #123456; } /* 日本語コメント */\n",
    game_data: str = "// DATA_MARKER\nvar DATA_MARKER = 1;\n",
    game_content: str = "// CONTENT_MARKER\nvar CONTENT_MARKER = 1;\n",
    game_cast: str = "// CAST_MARKER\nvar CAST_MARKER = 1;\n",
    game_endings: str = "// ENDINGS_MARKER\nvar ENDINGS_MARKER = 1;\n",
    engine: str = "// ENGINE_MARKER\nfunction ENGINE_MARKER() {}\n",
    main: str = "// MAIN_MARKER\nconsole.log('日本語終了');\n",
) -> Path:
    """テスト用の開発ソース一式を root 配下に作成する。"""
    (root / "src").mkdir(parents=True, exist_ok=True)
    (root / "index.html").write_text(index_html, encoding="utf-8")
    (root / "src" / "styles.css").write_text(css, encoding="utf-8")
    (root / "src" / "game_data.js").write_text(game_data, encoding="utf-8")
    (root / "src" / "game_content.js").write_text(game_content, encoding="utf-8")
    (root / "src" / "game_cast.js").write_text(game_cast, encoding="utf-8")
    (root / "src" / "game_endings.js").write_text(game_endings, encoding="utf-8")
    (root / "src" / "engine.js").write_text(engine, encoding="utf-8")
    (root / "src" / "main.js").write_text(main, encoding="utf-8")
    return root


def _extract_embedded_json(js: str, variable: str) -> Any:
    marker = f"root.{variable} = "
    start = js.index(marker) + len(marker)
    end = js.index(";\n  if (typeof module", start)
    return json.loads(js[start:end])


def _run_python_script(script: Path, *args: str) -> subprocess.CompletedProcess[str]:
    env = os.environ.copy()
    env["PYTHONIOENCODING"] = "utf-8"
    env["PYTHONUTF8"] = "1"
    return subprocess.run(
        [sys.executable, str(script), *args],
        cwd=REPO_ROOT,
        capture_output=True,
        text=True,
        encoding="utf-8",
        timeout=120,
        env=env,
        check=False,
    )


def test_schema_versionとトップレベルキーを返す() -> None:
    """export 結果の schemaVersion とトップレベルキーが契約どおり。"""
    data = export_part1_sample_game_data()
    assert SAMPLE_GAME_SCHEMA_VERSION == 1
    assert data["schemaVersion"] == 1
    assert set(data.keys()) == {
        "schemaVersion",
        "title",
        "theme",
        "worldRules",
        "victoryCondition",
        "slots",
        "places",
        "axes",
        "characters",
        "scenes",
        "story",
    }
    preset = part1_preset(seed=0)
    assert data["title"] == preset.title
    assert data["theme"] == preset.theme
    assert data["worldRules"] == preset.world_rules
    assert data["victoryCondition"] == preset.victory_condition
    assert data["slots"] == ["午前", "午後", "夕方", "夜"]
    assert data["places"] == ["部室", "アリーナ控室", "ゲーセン", "屋上", "商店街"]


def test_characters_は5人で主要フィールドを保持する() -> None:
    """characters は5人で、romanceInterest の型も保たれる。"""
    data = export_part1_sample_game_data()
    characters = data["characters"]
    assert len(characters) == 5
    assert [c["id"] for c in characters] == ["player", "minato", "akagi", "sena", "kurogane_jr"]
    required = {
        "id",
        "name",
        "role",
        "gender",
        "personality",
        "speech",
        "goal",
        "forbidden",
        "catchphrase",
        "firstPerson",
        "honorific",
        "isPlayer",
        "romanceInterest",
        "romanceTendency",
        "sociability",
    }
    for character in characters:
        assert required <= set(character.keys())
        assert isinstance(character["name"], str) and character["name"]
        assert isinstance(character["isPlayer"], bool)
        assert type(character["romanceTendency"]) is int
        assert type(character["sociability"]) is int
    by_id = {c["id"]: c for c in characters}
    assert by_id["player"]["name"] == "蒼井ハヤト"
    assert by_id["player"]["isPlayer"] is True
    assert by_id["player"]["romanceInterest"] == "any"
    assert by_id["player"]["catchphrase"] == "よし、やるぞ"
    assert by_id["player"]["firstPerson"] == "俺"
    assert by_id["player"]["honorific"] == "さん"
    assert by_id["minato"]["role"] == "監督"
    assert by_id["minato"]["isPlayer"] is False
    assert by_id["minato"]["romanceInterest"] == "none"
    assert by_id["sena"]["role"] == "マネージャー"
    assert by_id["kurogane_jr"]["romanceInterest"] == ["male", "female"]


def test_axes_places_slots_の値が契約どおり() -> None:
    """enabled 軸のみが label と initial 付きで出力される。"""
    data = export_part1_sample_game_data()
    assert data["axes"] == [
        {"key": "affinity", "label": "好感度", "initial": 50},
        {"key": "trust", "label": "信頼", "initial": 45},
        {"key": "romance", "label": "恋愛好感", "initial": 30},
    ]
    for axis in data["axes"]:
        assert type(axis["initial"]) is int
    preset = part1_preset(seed=0)
    enabled_axes = [axis.key for axis in preset.axes if axis.enabled]
    assert [axis["key"] for axis in data["axes"]] == enabled_axes
    assert data["places"] == ["部室", "アリーナ控室", "ゲーセン", "屋上", "商店街"]
    assert data["slots"] == ["午前", "午後", "夕方", "夜"]


def test_scenes_は33件で必須項目と入力値を保持する() -> None:
    """場面33件の必須キー・代表値・数値型が契約どおり。"""
    data = export_part1_sample_game_data()
    scenes = data["scenes"]
    assert len(scenes) == 33
    raw = json.loads((REPO_ROOT / "data" / "part1_dialogue.json").read_text(encoding="utf-8"))
    raw_ids = [situation["id"] for situation in raw["situations"]]
    assert [scene["id"] for scene in scenes] == raw_ids
    required = {
        "id",
        "label",
        "minPrimary",
        "maxPrimary",
        "requiresAll",
        "requiresAny",
        "forbids",
        "needsSharedEvent",
        "lines",
        "linesVariants",
        "effects",
        "effectsByAxis",
    }
    for scene in scenes:
        assert required <= set(scene.keys())
        assert type(scene["minPrimary"]) is int
        assert type(scene["maxPrimary"]) is int
        assert isinstance(scene["lines"], list)
        assert isinstance(scene["linesVariants"], list)
        assert isinstance(scene["effects"], dict)
        assert type(scene["effects"]["primary"]) is int
        assert type(scene["effects"]["secondary"]) is int
        for value in scene["effectsByAxis"].values():
            assert type(value) is int
        optional_places = scene.get("places")
        assert optional_places is None or isinstance(optional_places, list)

    by_id = {scene["id"]: scene for scene in scenes}
    greeting_warm = by_id["greeting_warm"]
    assert greeting_warm["effects"] == {"primary": 3, "secondary": 3}
    assert greeting_warm["effectsByAxis"] == {"romance": 1}
    assert greeting_warm.get("places") is None
    raw_warm = next(s for s in raw["situations"] if s["id"] == "greeting_warm")
    assert greeting_warm["lines"] == raw_warm["lines"]
    assert greeting_warm["linesVariants"] == raw_warm["lines_variants"]

    pre_match_vow = by_id["pre_match_vow"]
    assert pre_match_vow["places"] == ["アリーナ控室"]
    assert pre_match_vow["requiresAll"] == ["助言済み"]
    assert pre_match_vow["setsFlag"] == "誓い"
    assert pre_match_vow["minPrimary"] == 50
    assert pre_match_vow["maxPrimary"] == 92

    post_match_promise = by_id["post_match_promise"]
    assert post_match_promise["places"] == ["アリーナ控室"]
    assert post_match_promise["time"] == ["夕方"]
    assert post_match_promise["requiresAll"] == ["誓い"]

    assert by_id["ensemble_coach_note"]["cRole"] == "監督"
    assert by_id["serious_talk"]["setsFlag"] == "本音を共有"
    assert by_id["keep_secret"]["requiresAll"] == ["本音を共有"]
    assert by_id["romance_awakening"]["requiresRomanceAllowed"] is True
    assert by_id["onesided_glance"]["relationships"] == [
        {"from": "a", "to": "b", "axis": "romance", "min": 45},
        {"from": "b", "to": "a", "axis": "romance", "max": 40},
    ]


def test_story_は16Beatと初期フラグを契約どおり出力する() -> None:
    """story の Beat 件数・主要値・フラグ・入力値保持を確認する。"""
    data = export_part1_sample_game_data()
    story = data["story"]
    assert set(story.keys()) == {"beats", "initial_flags", "external_flags"}
    assert story["initial_flags"] == ["物語開始"]
    assert story["external_flags"] == ["決勝勝利"]
    beats = story["beats"]
    assert len(beats) == 16
    ids = [beat["id"] for beat in beats]
    assert ids == sorted(ids)
    allowed_keys = {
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
    for beat in beats:
        assert set(beat.keys()) == allowed_keys
        assert type(beat["priority"]) is int
        assert type(beat["cooldown"]) is int
        assert isinstance(beat["once"], bool)
        assert isinstance(beat["participants"], list)
        assert isinstance(beat["lines"], list)

    by_id = {beat["id"]: beat for beat in beats}
    p1_15 = by_id["p1_15_daily_practice"]
    assert p1_15["once"] is False
    assert p1_15["cooldown"] == 7
    assert p1_15["priority"] == -10
    assert p1_15["kind"] == "fixed"
    assert p1_15["when"] == {"flags_all": ["日常期間"]}

    p1_16 = by_id["p1_16_rooftop_bonus"]
    assert p1_16["when"] == {
        "flags_all": ["準決勝突破"],
        "place_any_of": ["屋上"],
        "all_participants_here": True,
        "relationship": {"from": "player", "to": "minato", "axis": "trust", "min": 46},
    }
    raw_story = json.loads(RAW_STORY_PATH.read_text(encoding="utf-8"))
    raw_beat_ids = {beat["id"] for beat in raw_story["beats"]}
    assert set(ids) == raw_beat_ids
    assert len(ids) == len(raw_beat_ids) == 16
    raw_by_id = {beat["id"]: beat for beat in raw_story["beats"]}
    assert p1_16["when"] == raw_by_id["p1_16_rooftop_bonus"]["when"]
    assert by_id["p1_01_opening"]["when"] == {"flags_all": ["物語開始"]}
    assert by_id["p1_01_opening"]["sets_flags"] == ["予選前夜", "日常期間"]
    assert by_id["p1_01_opening"]["kind"] == "fixed"
    assert by_id["p1_13_ending_win"]["kind"] == "ending"
    assert by_id["p1_14_ending_lose"]["kind"] == "ending"
    assert by_id["p1_16_rooftop_bonus"]["kind"] == "special"


def test_export_は決定的で_JSON往復で不変() -> None:
    """同じ入力からは同じ出力になり、JSON 往復でも内容が変わらない。"""
    first = export_part1_sample_game_data()
    second = export_part1_sample_game_data(seed=0)
    assert first == second
    round_tripped = json.loads(json.dumps(first, ensure_ascii=False))
    assert round_tripped == first
    assert to_js_module(round_tripped) == to_js_module(first)


def test_load_part1_story_はBeatPackを返し_path指定も効く(tmp_path: Path) -> None:
    """既定パスと path 指定の両方で BeatPack を読み込める。"""
    pack = load_part1_story()
    assert isinstance(pack, BeatPack)
    assert pack.to_dict() == export_part1_sample_game_data()["story"]
    copied = tmp_path / "story.json"
    copied.write_text(RAW_STORY_PATH.read_text(encoding="utf-8"), encoding="utf-8")
    from_path = load_part1_story(copied)
    assert isinstance(from_path, BeatPack)
    assert from_path.to_dict() == pack.to_dict()
    assert load_part1_story(str(copied)).to_dict() == pack.to_dict()


def test_引数注入_settings_でタイトル場所軸が反映され_enabled軸のみ出力される() -> None:
    """settings を渡すとタイトル・場所・有効軸だけが出力に反映される。"""
    base_axes = list(part1_preset(seed=0).axes)
    axes = [
        *base_axes,
        AxisDef(key="hidden", label="非表示", enabled=False, initial=10),
        AxisDef(key="luck", label="運", enabled=True, initial=20),
    ]
    alt_settings = replace(
        part1_preset(seed=0),
        title="別タイトル",
        theme="別テーマ",
        world_rules="別ルール",
        victory_condition="別勝利条件",
        places=["部室", "屋上"],
        axes=axes,
    )
    data = export_part1_sample_game_data(settings=alt_settings)
    assert data["title"] == "別タイトル"
    assert data["theme"] == "別テーマ"
    assert data["worldRules"] == "別ルール"
    assert data["victoryCondition"] == "別勝利条件"
    assert data["places"] == ["部室", "屋上"]
    assert [axis["key"] for axis in data["axes"]] == ["affinity", "trust", "romance", "luck"]
    assert data["axes"][-1] == {"key": "luck", "label": "運", "initial": 20}
    assert all(axis["key"] != "hidden" for axis in data["axes"])
    assert data["title"] != export_part1_sample_game_data()["title"]


def test_引数注入_templates_で場面が差し替わり深いコピーが保たれる() -> None:
    """templates を渡すとその場面だけが出力され、by_character も深いコピーで保たれる。"""
    templates = load_templates()
    subset = [t for t in templates if t["id"] in ("greeting_warm", "greeting_first")]
    alt = export_part1_sample_game_data(templates=subset)
    assert [scene["id"] for scene in alt["scenes"]] == [t["id"] for t in subset]
    assert len(alt["scenes"]) == 2

    custom = copy.deepcopy(templates[0])
    custom["lines"][0]["by_character"] = {"player": "上書きA"}
    assert custom["lines_variants"], "テンプレートに lines_variants がある"
    custom["lines_variants"][0][0]["by_character"] = {"player": "上書きB"}
    exported = export_part1_sample_game_data(templates=[custom])
    scene = exported["scenes"][0]
    assert scene["lines"][0]["by_character"] == {"player": "上書きA"}
    assert scene["linesVariants"][0][0]["by_character"] == {"player": "上書きB"}
    scene["lines"][0]["by_character"]["player"] = "変更後"
    scene["linesVariants"][0][0]["by_character"]["player"] = "変更後B"
    assert custom["lines"][0]["by_character"] == {"player": "上書きA"}
    assert custom["lines_variants"][0][0]["by_character"] == {"player": "上書きB"}


def test_引数注入_story_でBeatPackの内容に差し替わる() -> None:
    """story を渡すと story がその BeatPack の to_dict 結果になる。"""
    beats = [
        {
            "id": "z_test_beat",
            "kind": "fixed",
            "when": {"flags_all": ["物語開始"]},
            "participants": ["player"],
            "priority": 1,
            "lines": [{"speaker": "narrator", "text": "テストZ"}],
            "effects": [],
            "sets_flags": [],
        },
        {
            "id": "a_test_beat",
            "kind": "fixed",
            "when": {"flags_all": ["物語開始"]},
            "participants": ["player"],
            "priority": 2,
            "lines": [{"speaker": "narrator", "text": "テストA"}],
            "effects": [],
            "sets_flags": [],
        },
    ]
    small_pack = BeatPack.from_dict(
        {
            "beats": beats,
            "initial_flags": ["物語開始"],
            "external_flags": ["決勝勝利"],
        }
    )
    data = export_part1_sample_game_data(story=small_pack)
    assert data["story"] == small_pack.to_dict()
    assert [beat["id"] for beat in data["story"]["beats"]] == ["a_test_beat", "z_test_beat"]
    assert data["story"]["initial_flags"] == ["物語開始"]
    assert data["story"]["external_flags"] == ["決勝勝利"]


def test_to_js_module_はヘッダとUMD形式とJSON内容を出力する() -> None:
    """to_js_module の出力形式・ヘッダ・埋め込み JSON・末尾改行を確認する。"""
    data = export_part1_sample_game_data()
    js = to_js_module(data)
    lines = js.splitlines()
    assert lines[0] == "// 自動生成: scenario_engine.sample_game_export.to_js_module"
    assert lines[1] == "// 手で編集しない（正本は Python の export とテスト）。"
    assert "(function (root) {" in js
    assert "root.PART1_GAME_DATA = " in js
    assert 'if (typeof module !== "undefined" && module.exports) {' in js
    assert "module.exports = root.PART1_GAME_DATA;" in js
    assert '})(typeof globalThis !== "undefined" ? globalThis : this);' in js
    assert js.endswith("\n")
    embedded = _extract_embedded_json(js, "PART1_GAME_DATA")
    assert embedded == json.loads(json.dumps(data, ensure_ascii=False))
    assert "蒼井ハヤト" in js
    assert "\\u" not in js


def test_to_js_module_は変数名を変更できる() -> None:
    """variable 引数で出力するグローバル変数名を変えられる。"""
    data = export_part1_sample_game_data()
    js = to_js_module(data, variable="MY_GAME_DATA")
    assert "root.MY_GAME_DATA = " in js
    assert "module.exports = root.MY_GAME_DATA;" in js
    assert "PART1_GAME_DATA" not in js
    assert _extract_embedded_json(js, "MY_GAME_DATA") == data


@pytest.mark.parametrize("variable", ["1abc", "a-b", "a b", "", "a.b", "a/b", "a?b"])
def test_to_js_module_は不正な変数名でValueErrorを投げる(variable: str) -> None:
    """JS 識別子として不正な variable は ValueError。"""
    with pytest.raises(ValueError):
        to_js_module(export_part1_sample_game_data(), variable=variable)


def test_生成済みgame_data_jsがexport結果と一致する() -> None:
    """リポジトリの game_data.js は export と to_js_module から再現できる。"""
    assert GAME_DATA_JS.exists()
    content = GAME_DATA_JS.read_text(encoding="utf-8")
    expected = to_js_module(export_part1_sample_game_data())
    assert content == expected
    assert content.startswith(
        "// 自動生成: scenario_engine.sample_game_export.to_js_module\n"
        "// 手で編集しない（正本は Python の export とテスト）。\n"
    )


def test_build_single_html_はCSSと各JSをインライン化しoutputをUTF8書き出しする(
    tmp_path: Path,
) -> None:
    """開発用参照をインライン化し、外部参照を残さず output へ UTF-8 で書き出す。"""
    source = _write_source_fixture(tmp_path / "app")
    out_file = tmp_path / "out.html"
    built = build_single_html(source, output=out_file)
    assert isinstance(built, str)
    assert "日本語表示テスト" in built
    assert "<style>" in built and "</style>" in built
    assert "日本語コメント" in built
    for marker in [
        "DATA_MARKER",
        "CONTENT_MARKER",
        "CAST_MARKER",
        "ENDINGS_MARKER",
        "ENGINE_MARKER",
        "MAIN_MARKER",
        "日本語終了",
    ]:
        assert marker in built
    assert '<link rel="stylesheet"' not in built
    assert "<script src=" not in built
    assert 'href="http' not in built
    assert "@import" not in built
    assert "<script>" in built and "</script>" in built

    assert out_file.exists()
    decoded = out_file.read_bytes().decode("utf-8")
    assert "日本語コメント" in decoded
    assert decoded.replace("\r\n", "\n") == built.replace("\r\n", "\n")

    index_after = (source / "index.html").read_text(encoding="utf-8")
    assert REQUIRED_DEV_TAGS[0] in index_after
    assert '<script src="src/main.js"></script>' in index_after
    assert (source / "src" / "styles.css").read_text(encoding="utf-8") == (
        "body { color: #123456; } /* 日本語コメント */\n"
    )


@pytest.mark.parametrize("tag", REQUIRED_DEV_TAGS)
def test_build_single_html_は必須タグ欠落でValueErrorを投げる(tmp_path: Path, tag: str) -> None:
    """index.html に必要な参照タグが無い場合は ValueError。"""
    index_html = INDEX_TEMPLATE.replace(tag + "\n", "", 1)
    assert tag not in index_html
    source = _write_source_fixture(tmp_path / "missing", index_html=index_html)
    with pytest.raises(ValueError):
        build_single_html(source)


@pytest.mark.parametrize("tag", REQUIRED_DEV_TAGS)
def test_build_single_html_は必須タグ重複でValueErrorを投げる(tmp_path: Path, tag: str) -> None:
    """index.html に必要な参照タグが重複している場合は ValueError。"""
    index_html = INDEX_TEMPLATE.replace(tag, tag + "\n" + tag, 1)
    source = _write_source_fixture(tmp_path / "duplicate", index_html=index_html)
    with pytest.raises(ValueError):
        build_single_html(source)


def test_build_single_html_は外部script参照が残るとValueErrorを投げる(tmp_path: Path) -> None:
    """外部 script の src 参照が残る場合は ValueError。"""
    index_html = INDEX_TEMPLATE.replace(
        "</body>",
        '<script src="https://cdn.example.com/x.js"></script>\n</body>',
    )
    source = _write_source_fixture(tmp_path / "external_script", index_html=index_html)
    with pytest.raises(ValueError):
        build_single_html(source)


def test_build_single_html_は外部stylesheet参照が残るとValueErrorを投げる(tmp_path: Path) -> None:
    """外部 stylesheet の href 参照が残る場合は ValueError。"""
    index_html = INDEX_TEMPLATE.replace(
        "</head>",
        '<link rel="stylesheet" href="https://cdn.example.com/x.css">\n</head>',
    )
    source = _write_source_fixture(tmp_path / "external_css", index_html=index_html)
    with pytest.raises(ValueError):
        build_single_html(source)


def test_build_single_html_はCSSのimportが残るとValueErrorを投げる(tmp_path: Path) -> None:
    """CSS に @import が残る場合は ValueError。"""
    source = _write_source_fixture(
        tmp_path / "css_import",
        css="@import url('https://example.com/x.css');\nbody { color: red; }\n",
    )
    with pytest.raises(ValueError):
        build_single_html(source)


@pytest.mark.parametrize(
    "asset",
    [
        "game_data.js",
        "game_content.js",
        "game_cast.js",
        "game_endings.js",
        "engine.js",
        "main.js",
    ],
)
@pytest.mark.parametrize("closing", ["</script>", "</SCRIPT>"])
def test_build_single_html_は全JS資産の終了タグを拒否する(
    tmp_path: Path, asset: str, closing: str
) -> None:
    """7資産のうち全 JS ファイルに終了タグ文字列が含まれる場合は ValueError。"""
    closing_name = "upper" if closing.isupper() else "lower"
    source = _write_source_fixture(tmp_path / f"{asset.replace('.', '_')}_{closing_name}")
    asset_path = source / "src" / asset
    asset_path.write_text(
        asset_path.read_text(encoding="utf-8") + f"\nvar closing = '{closing}';\n",
        encoding="utf-8",
    )
    with pytest.raises(ValueError):
        build_single_html(source)


@pytest.mark.parametrize("closing", ["</style>", "</STYLE>"])
def test_build_single_html_はstyles_cssの終了タグを拒否する(tmp_path: Path, closing: str) -> None:
    """styles.css に終了タグ文字列が含まれる場合は ValueError。"""
    source = _write_source_fixture(
        tmp_path / "style_closing",
        css=f"body {{ color: red; }} /* {closing} */\n",
    )
    with pytest.raises(ValueError):
        build_single_html(source)


def test_ビルド済み単一HTMLが外部参照なしで全内容を含む() -> None:
    """dist の単一HTMLに外部参照が無く、CSS/data/engine/main がインライン化されている。"""
    assert DIST_HTML.exists(), (
        "ビルド済み単一HTMLが見つかりません。"
        "`python scripts/build_part1_sample_game.py` を実行してから再実行してください: "
        f"{DIST_HTML}"
    )
    html = DIST_HTML.read_text(encoding="utf-8")
    assert '<link rel="stylesheet"' not in html
    assert "<script src=" not in html
    assert 'href="http' not in html
    assert "@import" not in html
    assert "<style>" in html
    assert "<script>" in html
    normalized = html.replace("\r\n", "\n")
    for relative in [
        "src/styles.css",
        "src/game_data.js",
        "src/game_content.js",
        "src/game_cast.js",
        "src/game_endings.js",
        "src/engine.js",
        "src/main.js",
    ]:
        source_text = (SOURCE_DIR / relative).read_text(encoding="utf-8").replace("\r\n", "\n")
        assert source_text in normalized, f"{relative} の内容がインライン化されていない"


def test_game_content_cast_endings_jsが存在しdistのビルド内容に含まれる() -> None:
    """content/cast/endings の3資産が存在し、dist の単一HTMLにインライン化されている。"""
    for path, global_name in [
        (GAME_CONTENT_JS, "PART1_GAME_CONTENT"),
        (GAME_CAST_JS, "PART1_GAME_CAST"),
        (GAME_ENDINGS_JS, "PART1_GAME_ENDINGS"),
    ]:
        assert path.exists(), f"{path} が存在する"
        source = path.read_text(encoding="utf-8")
        assert source
        assert global_name in source
    assert DIST_HTML.exists(), (
        "ビルド済み単一HTMLが見つかりません。"
        "`python scripts/build_part1_sample_game.py` を実行してから再実行してください: "
        f"{DIST_HTML}"
    )
    html = DIST_HTML.read_text(encoding="utf-8").replace("\r\n", "\n")
    for path in [GAME_CONTENT_JS, GAME_CAST_JS, GAME_ENDINGS_JS]:
        source = path.read_text(encoding="utf-8").replace("\r\n", "\n")
        assert source in html, f"{path.name} が dist にインライン化されていない"


def test_export_スクリプトは再現可能なgame_data_jsを出力する(tmp_path: Path) -> None:
    """export スクリプトが --out へ再現可能な game_data.js を書き出す。"""
    out_one = tmp_path / "one.js"
    out_two = tmp_path / "two.js"
    first = _run_python_script(EXPORT_SCRIPT, "--out", str(out_one))
    assert first.returncode == 0, f"stdout={first.stdout}\nstderr={first.stderr}"
    assert out_one.exists()
    content = out_one.read_text(encoding="utf-8")
    assert content == to_js_module(export_part1_sample_game_data())
    assert content.startswith("// 自動生成: scenario_engine.sample_game_export.to_js_module\n")
    assert "33" in first.stdout
    assert "16" in first.stdout
    second = _run_python_script(EXPORT_SCRIPT, "--out", str(out_two))
    assert second.returncode == 0, f"stdout={second.stdout}\nstderr={second.stderr}"
    assert out_two.read_bytes() == out_one.read_bytes()


def test_build_スクリプトは再現可能な単一HTMLを出力する(tmp_path: Path) -> None:
    """build スクリプトが --out へ再現可能な単一HTMLを書き出す。"""
    out_one = tmp_path / "one.html"
    out_two = tmp_path / "two.html"
    first = _run_python_script(BUILD_SCRIPT, "--out", str(out_one))
    assert first.returncode == 0, f"stdout={first.stdout}\nstderr={first.stderr}"
    assert out_one.exists()
    content_bytes = out_one.read_bytes()
    second = _run_python_script(BUILD_SCRIPT, "--out", str(out_two))
    assert second.returncode == 0, f"stdout={second.stdout}\nstderr={second.stderr}"
    assert out_two.read_bytes() == content_bytes
    text = content_bytes.decode("utf-8")
    assert '<link rel="stylesheet"' not in text
    assert "<script src=" not in text
    assert 'href="http' not in text
    assert "@import" not in text
    assert "<style>" in text
    expected = build_single_html(SOURCE_DIR)
    assert text.replace("\r\n", "\n") == expected.replace("\r\n", "\n")


def test_build_single_html_はプロトコル相対の外部参照を拒否する(tmp_path: Path) -> None:
    """src="//..." 等のプロトコル相対参照は ValueError で拒否し url(#...) は許可する。"""
    src_relative = _write_source_fixture(
        tmp_path / "src_relative",
        index_html=INDEX_TEMPLATE.replace(
            "</body>", '<script src="//cdn.example/x.js"></script>\n</body>'
        ),
    )
    with pytest.raises(ValueError):
        build_single_html(src_relative)

    href_relative = _write_source_fixture(
        tmp_path / "href_relative",
        index_html=INDEX_TEMPLATE.replace(
            "</head>", '<link rel="stylesheet" href="//cdn.example/x.css">\n</head>'
        ),
    )
    with pytest.raises(ValueError):
        build_single_html(href_relative)

    css_url_relative = _write_source_fixture(
        tmp_path / "css_url_relative",
        css="body { background-image: url(//cdn.example/bg.png); }\n",
    )
    with pytest.raises(ValueError):
        build_single_html(css_url_relative)

    css_import_relative = _write_source_fixture(
        tmp_path / "css_import_relative",
        css="@import url(//cdn.example/a.css);\nbody { color: red; }\n",
    )
    with pytest.raises(ValueError):
        build_single_html(css_import_relative)

    fragment_css = _write_source_fixture(
        tmp_path / "css_fragment",
        css="body { background: url(#gradient); }\n",
    )
    built = build_single_html(fragment_css)
    assert "url(#gradient)" in built


def test_load_part1_story_は入力境界を検証する(tmp_path: Path) -> None:
    """1 MiB・BOM・NaN・過深ネスト・欠落・壊れた JSON の境界を検証する。"""
    raw_bytes = RAW_STORY_PATH.read_bytes()
    max_bytes = 1024 * 1024
    assert len(raw_bytes) < max_bytes

    exact = tmp_path / "exact.json"
    padding = max_bytes - len(raw_bytes)
    exact.write_bytes(raw_bytes + b" " * padding)
    assert exact.stat().st_size == max_bytes
    loaded = load_part1_story(exact)
    assert isinstance(loaded, BeatPack)
    assert loaded.to_dict() == load_part1_story().to_dict()

    too_big = tmp_path / "too_big.json"
    too_big.write_bytes(raw_bytes + b" " * (padding + 1))
    assert too_big.stat().st_size == max_bytes + 1
    with pytest.raises(ValueError):
        load_part1_story(too_big)

    bom = tmp_path / "bom.json"
    bom.write_bytes(b"\xef\xbb\xbf" + raw_bytes)
    with pytest.raises(ValueError):
        load_part1_story(bom)

    nan_object = json.loads(raw_bytes.decode("utf-8"))
    nan_object["unexpected_nan"] = float("nan")
    nan_file = tmp_path / "nan.json"
    nan_file.write_text(
        json.dumps(nan_object, ensure_ascii=False, allow_nan=True), encoding="utf-8"
    )
    with pytest.raises(ValueError):
        load_part1_story(nan_file)

    deep = tmp_path / "deep.json"
    deep.write_text("[" * 50000, encoding="utf-8")
    with pytest.raises(ValueError):
        load_part1_story(deep)

    missing = tmp_path / "missing.json"
    with pytest.raises(OSError):
        load_part1_story(missing)

    broken = tmp_path / "broken.json"
    broken.write_text('{"beats": [', encoding="utf-8")
    with pytest.raises(ValueError):
        load_part1_story(broken)


def test_load_part1_story_は既存数値フィールドのNaNを拒否する(tmp_path: Path) -> None:
    """既存の数値フィールドを NaN に置換した JSON を parse_constant 経路で拒否する。"""
    story_object = json.loads(RAW_STORY_PATH.read_text(encoding="utf-8"))
    first_beat = story_object["beats"][0]
    assert "priority" in first_beat
    first_beat["priority"] = float("nan")
    nan_path = tmp_path / "existing_priority_nan.json"
    nan_text = json.dumps(story_object, ensure_ascii=False, allow_nan=True)
    assert "NaN" in nan_text
    nan_path.write_text(nan_text, encoding="utf-8")
    with pytest.raises(ValueError):
        load_part1_story(nan_path)


def test_load_part1_story_はサイズ超過を読込前に拒否する(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """1 MiB+1 のファイルは read_bytes を呼ばずに stat 判定で ValueError になる。"""
    raw_bytes = RAW_STORY_PATH.read_bytes()
    max_bytes = 1024 * 1024
    too_big = tmp_path / "too_big_before_read.json"
    too_big.write_bytes(raw_bytes + b" " * (max_bytes + 1 - len(raw_bytes)))
    assert too_big.stat().st_size == max_bytes + 1

    def fail_read_bytes(self: Path) -> bytes:
        raise AssertionError("サイズ超過ファイルを読み込んではならない")

    monkeypatch.setattr(Path, "read_bytes", fail_read_bytes)
    with pytest.raises(ValueError):
        load_part1_story(too_big)


def test_architecture_rulesにsample_game_export隔離契約がある() -> None:
    """architecture-rules.json に既存8層→sample_game_export の禁止契約がある。"""
    rules_path = REPO_ROOT / "docs" / "architecture-rules.json"
    rules = json.loads(rules_path.read_text(encoding="utf-8"))
    contracts = rules["import-linter"]["contracts"]
    matching = [
        contract for contract in contracts if contract.get("name") == "sample-game-export-isolation"
    ]
    assert len(matching) == 1
    contract = matching[0]
    assert contract["type"] == "forbidden"
    expected_sources = {
        "domain",
        "pool",
        "selection",
        "generation",
        "infrastructure",
        "cli",
        "world",
        "story",
    }
    forbidden = contract["forbidden"]
    assert len(forbidden) == 8
    assert {(entry["from"], entry["to"]) for entry in forbidden} == {
        (source, "sample_game_export") for source in expected_sources
    }
