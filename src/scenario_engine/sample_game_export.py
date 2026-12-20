"""1部 日本一編 サンプルゲーム向けのデータ export と単一HTMLビルド。

Python 側の正本（part1_preset / 台詞テンプレート / BeatPack）を、
実行時 LLM なしで動くブラウザゲーム用の JSON 構造・JS モジュール・
単一 HTML へ変換する。数値・フラグ・条件の意味は変えない。
"""

from __future__ import annotations

import copy
import json
import re
from collections.abc import Iterable, Mapping
from pathlib import Path
from typing import Any, NoReturn

from scenario_engine.story import BeatPack
from scenario_engine.world.models import CharacterDef
from scenario_engine.world.presets import part1_preset
from scenario_engine.world.sim import WorldSettings, load_templates, normalized_flag_guard

SAMPLE_GAME_SCHEMA_VERSION = 1

STORY_JSON_MAX_BYTES = 1024 * 1024

_UTF8_BOM = b"\xef\xbb\xbf"

_IDENTIFIER = re.compile(r"[A-Za-z_$][A-Za-z0-9_$]*")

_DEFAULT_STORY_PATH = Path(__file__).resolve().parents[2] / "data" / "part1_story.json"

_INLINE_TARGETS: tuple[tuple[str, str, str], ...] = (
    ('<link rel="stylesheet" href="src/styles.css">', "style", "src/styles.css"),
    ('<script src="src/game_data.js"></script>', "script", "src/game_data.js"),
    ('<script src="src/game_content.js"></script>', "script", "src/game_content.js"),
    ('<script src="src/game_cast.js"></script>', "script", "src/game_cast.js"),
    ('<script src="src/game_endings.js"></script>', "script", "src/game_endings.js"),
    ('<script src="src/engine.js"></script>', "script", "src/engine.js"),
    ('<script src="src/main.js"></script>', "script", "src/main.js"),
)

_HTML_COMMENT = re.compile(r"<!--.*?-->", re.DOTALL)

_EXTERNAL_REFERENCE_PATTERNS: tuple[tuple[str, re.Pattern[str]], ...] = (
    ("script src", re.compile(r"<script\b[^>]*\bsrc\s*=", re.IGNORECASE)),
    ("link href", re.compile(r"<link\b[^>]*\bhref\s*=", re.IGNORECASE)),
    ("external src", re.compile(r"\bsrc\s*=\s*[\"']?https?:", re.IGNORECASE)),
    ("external href", re.compile(r"\bhref\s*=\s*[\"']?https?:", re.IGNORECASE)),
    ("protocol-relative src", re.compile(r"\bsrc\s*=\s*[\"']?//", re.IGNORECASE)),
    ("protocol-relative href", re.compile(r"\bhref\s*=\s*[\"']?//", re.IGNORECASE)),
    (
        "external form action",
        re.compile(r"<form\b[^>]*\baction\s*=\s*[\"']?https?:", re.IGNORECASE),
    ),
    (
        "protocol-relative form action",
        re.compile(r"<form\b[^>]*\baction\s*=\s*[\"']?//", re.IGNORECASE),
    ),
    (
        "external srcset",
        re.compile(r"\bsrcset\s*=\s*[\"']?(?:[^\"'>]*?[\s,])?https?:", re.IGNORECASE),
    ),
    (
        "protocol-relative srcset",
        re.compile(r"\bsrcset\s*=\s*[\"']?(?:[^\"'>]*?[\s,])?//", re.IGNORECASE),
    ),
    ("@import", re.compile(r"@import\b", re.IGNORECASE)),
    ("external url()", re.compile(r"url\(\s*[\"']?https?:", re.IGNORECASE)),
    ("protocol-relative url()", re.compile(r"url\(\s*[\"']?//", re.IGNORECASE)),
)


def _require_int(value: object, label: str) -> int:
    """bool を除く整数であることを検証して返す。"""
    if isinstance(value, bool) or not isinstance(value, int):
        raise ValueError(f"{label}: 整数（bool 不可）で指定してください: {value!r}")
    return value


def _int_field(tpl: Mapping[str, Any], key: str, default: int, label: str) -> int:
    """任意の整数フィールドを取り出す（未指定・None は既定値）。"""
    value = tpl.get(key)
    if value is None:
        return default
    return _require_int(value, f"{label}.{key}")


def _effect_map(raw: object, label: str) -> dict[str, int]:
    """effects / effects_by_axis を bool 不可の int 辞書へ変換する。"""
    if raw is None:
        return {}
    if not isinstance(raw, Mapping):
        raise ValueError(f"{label}: オブジェクトで指定してください")
    out: dict[str, int] = {}
    for key, value in raw.items():
        if not isinstance(key, str) or not key:
            raise ValueError(f"{label}: キーは空でない文字列で指定してください")
        out[key] = _require_int(value, f"{label}.{key}")
    return out


def _copy_lines(raw: object, label: str) -> list[dict[str, Any]]:
    """台詞行リストを深いコピーで取り出す（inner / by_character を保持）。"""
    if raw is None:
        return []
    if not isinstance(raw, list):
        raise ValueError(f"{label}: 台詞行のリストで指定してください")
    out: list[dict[str, Any]] = []
    for index, line in enumerate(raw):
        if not isinstance(line, dict):
            raise ValueError(f"{label}[{index}]: オブジェクトで指定してください")
        out.append(copy.deepcopy(dict(line)))
    return out


def _copy_variants(raw: object, label: str) -> list[list[dict[str, Any]]]:
    """台詞バリエーション（台詞行リストのリスト）を深いコピーで取り出す。"""
    if raw is None:
        return []
    if not isinstance(raw, list):
        raise ValueError(f"{label}: リストで指定してください")
    return [_copy_lines(choice, f"{label}[{index}]") for index, choice in enumerate(raw)]


def _copy_str_list(raw: object, label: str) -> list[str]:
    """空でない文字列のリストであることを検証してコピーを返す。"""
    if not isinstance(raw, list) or not raw:
        raise ValueError(f"{label}: 空でない文字列のリストで指定してください")
    out: list[str] = []
    for item in raw:
        if not isinstance(item, str) or not item.strip():
            raise ValueError(f"{label}: 空でない文字列のみ指定できます")
        out.append(item.strip())
    return out


def _optional_str(tpl: Mapping[str, Any], key: str, label: str) -> str | None:
    """任意の非空文字列フィールドを取り出す（未指定・None は None）。"""
    value = tpl.get(key)
    if value is None:
        return None
    if not isinstance(value, str) or not value.strip():
        raise ValueError(f"{label}.{key}: 空でない文字列で指定してください")
    return value.strip()


def _optional_bool(tpl: Mapping[str, Any], key: str, label: str) -> bool | None:
    """任意の真偽値フィールドを取り出す（未指定・None は None）。"""
    value = tpl.get(key)
    if value is None:
        return None
    if not isinstance(value, bool):
        raise ValueError(f"{label}.{key}: 真偽値で指定してください")
    return value


def _scene_to_dict(tpl: dict[str, Any]) -> dict[str, Any]:
    """1場面をゲーム向け camelCase 構造へ変換する。

    Args:
        tpl: 検証済みの場面テンプレート。

    Returns:
        id / label / 帯域 / 条件 / 役割 / 台詞 / 効果を持つ辞書。

    Raises:
        ValueError: id 欠落や数値・任意項目の型不正がある場合。
    """
    raw_id = tpl.get("id")
    if not isinstance(raw_id, str) or not raw_id.strip():
        raise ValueError("場面テンプレートに空でない文字列の id が必要です")
    scene_id = raw_id.strip()
    raw_label = tpl.get("label")
    label = str(raw_label) if raw_label is not None else scene_id
    min_primary = _int_field(tpl, "min_primary", 0, scene_id)
    max_primary = _int_field(tpl, "max_primary", 100, scene_id)
    requires_all, requires_any, forbids = normalized_flag_guard(tpl)
    out: dict[str, Any] = {
        "id": scene_id,
        "label": label,
        "minPrimary": min_primary,
        "maxPrimary": max_primary,
    }
    for key in ("places", "time"):
        raw = tpl.get(key)
        if raw is not None:
            out[key] = _copy_str_list(raw, f"{scene_id}.{key}")
    out["requiresAll"] = list(requires_all)
    out["requiresAny"] = list(requires_any)
    out["forbids"] = list(forbids)
    sets_flag = _optional_str(tpl, "sets_flag", scene_id)
    if sets_flag is not None:
        out["setsFlag"] = sets_flag
    needs_shared_event = _optional_bool(tpl, "needs_shared_event", scene_id)
    if needs_shared_event is not None:
        out["needsSharedEvent"] = needs_shared_event
    for src_key, dst_key in (("a_role", "aRole"), ("b_role", "bRole"), ("c_role", "cRole")):
        value = _optional_str(tpl, src_key, scene_id)
        if value is not None:
            out[dst_key] = value
    romance_gate = _optional_bool(tpl, "requires_romance_allowed", scene_id)
    if romance_gate is not None:
        out["requiresRomanceAllowed"] = romance_gate
    relationships = tpl.get("relationships")
    if relationships is not None:
        if not isinstance(relationships, list) or not relationships:
            raise ValueError(f"{scene_id}.relationships: 空でないリストで指定してください")
        out["relationships"] = copy.deepcopy(relationships)
    out["lines"] = _copy_lines(tpl.get("lines"), f"{scene_id}.lines")
    out["linesVariants"] = _copy_variants(tpl.get("lines_variants"), f"{scene_id}.lines_variants")
    out["effects"] = _effect_map(tpl.get("effects"), f"{scene_id}.effects")
    out["effectsByAxis"] = _effect_map(tpl.get("effects_by_axis"), f"{scene_id}.effects_by_axis")
    return out


def _character_to_dict(char: CharacterDef) -> dict[str, Any]:
    """キャラクター定義をゲーム向け camelCase 構造へ変換する。

    Args:
        char: キャラクター定義。

    Returns:
        ゲーム側キャラクター表示・判定に必要な全フィールドの辞書。

    Raises:
        ValueError: 恋愛傾向・社交性が bool または整数でない場合。
    """
    interest = char.romance_interest
    romance_interest: str | list[str] = list(interest) if isinstance(interest, list) else interest
    return {
        "id": char.id,
        "name": char.name,
        "role": char.role,
        "gender": char.gender,
        "personality": char.personality,
        "speech": char.speech,
        "goal": char.goal,
        "forbidden": char.forbidden,
        "catchphrase": char.catchphrase,
        "firstPerson": char.first_person,
        "honorific": char.honorific,
        "isPlayer": bool(char.is_player),
        "romanceInterest": romance_interest,
        "romanceTendency": _require_int(char.romance_tendency, f"{char.id}.romance_tendency"),
        "sociability": _require_int(char.sociability, f"{char.id}.sociability"),
    }


def _reject_json_constant(value: str) -> NoReturn:
    """JSON の非有限定数（NaN / Infinity / -Infinity）を拒否する。"""
    raise ValueError(f"JSON に非有限数は使えません: {value}")


def load_part1_story(path: str | Path | None = None) -> BeatPack:
    """1部のストーリー BeatPack を読み込んで検証する。

    既定パスはリポジトリルートの ``data/part1_story.json`` で、
    実行時のカレントディレクトリに依存せずパッケージ基準で解決する。
    入力は BOM なし UTF-8・最大 ``STORY_JSON_MAX_BYTES`` に限定し、
    1 MiB 超過は読込前に ``stat`` で拒否する（読込時のサイズ再確認も行う）。
    NaN / Infinity や過深なネストも拒否する。

    Args:
        path: Beat JSON のパス。None の場合は既定パスを使う。

    Returns:
        検証済みの BeatPack。

    Raises:
        OSError: ファイルの情報取得・読み込みに失敗した場合。
        ValueError: ファイルサイズが上限を超える場合、BOM 付き UTF-8 の場合、
            JSON として不正な場合（非有限数・過深なネストを含む）、または
            BeatPack の検証に失敗した場合（``json.JSONDecodeError`` /
            ``StoryError`` を含む）。
    """
    target = _DEFAULT_STORY_PATH if path is None else Path(path)
    try:
        size = target.stat().st_size
    except OSError as exc:
        raise OSError(f"読み込めません: {target} ({exc})") from exc
    if size > STORY_JSON_MAX_BYTES:
        raise ValueError(
            f"ストーリーファイルが大きすぎます（上限 {STORY_JSON_MAX_BYTES} bytes）: "
            f"{size} bytes: {target}"
        )
    try:
        raw = target.read_bytes()
    except OSError as exc:
        raise OSError(f"読み込めません: {target} ({exc})") from exc
    if len(raw) > STORY_JSON_MAX_BYTES:
        raise ValueError(
            f"ストーリーファイルが大きすぎます（上限 {STORY_JSON_MAX_BYTES} bytes）: "
            f"{len(raw)} bytes: {target}"
        )
    if raw.startswith(_UTF8_BOM):
        raise ValueError(
            f"BOM 付き UTF-8 は受け付けません（BOM なし UTF-8 で保存してください）: {target}"
        )
    text = raw.decode("utf-8")
    try:
        data = json.loads(text, parse_constant=_reject_json_constant)
        return BeatPack.from_dict(data)
    except RecursionError as exc:
        raise ValueError(f"ストーリー JSON のネストが深すぎます: {target}") from exc


def export_part1_sample_game_data(
    *,
    seed: int = 0,
    settings: WorldSettings | None = None,
    templates: Iterable[dict[str, Any]] | None = None,
    story: BeatPack | None = None,
) -> dict[str, Any]:
    """1部データをサンプルゲーム向けの JSON 構造へ変換する。

    結果は完全に決定的で、時刻・乱数・set の反復順に依存しない。
    JSON へ往復しても同じ内容になる。

    Args:
        seed: ``settings`` 省略時に ``part1_preset(seed=seed)`` へ渡すシード。
        settings: 世界設定。省略時は ``part1_preset(seed=seed)``。
        templates: 場面テンプレート。省略時は ``load_templates()``。
        story: ストーリー BeatPack。省略時は ``load_part1_story()``。

    Returns:
        トップレベルキーが schemaVersion / title / theme / worldRules /
        victoryCondition / slots / places / axes / characters / scenes / story
        の辞書。

    Raises:
        OSError: 既定のストーリーファイルを読み込めない場合。
        ValueError: テンプレート・ストーリー・設定の検証に失敗した場合。
    """
    resolved_settings = settings if settings is not None else part1_preset(seed=seed)
    resolved_templates = load_templates() if templates is None else list(templates)
    resolved_story = load_part1_story() if story is None else story
    axes = [
        {
            "key": axis.key,
            "label": axis.label,
            "initial": _require_int(axis.initial, f"axis.{axis.key}.initial"),
        }
        for axis in resolved_settings.axes
        if axis.enabled
    ]
    return {
        "schemaVersion": SAMPLE_GAME_SCHEMA_VERSION,
        "title": resolved_settings.title,
        "theme": resolved_settings.theme,
        "worldRules": resolved_settings.world_rules,
        "victoryCondition": resolved_settings.victory_condition,
        "slots": list(resolved_settings.slots),
        "places": list(resolved_settings.places),
        "axes": axes,
        "characters": [_character_to_dict(char) for char in resolved_settings.characters],
        "scenes": [_scene_to_dict(tpl) for tpl in resolved_templates],
        "story": resolved_story.to_dict(),
    }


def to_js_module(data: Mapping[str, Any], *, variable: str = "PART1_GAME_DATA") -> str:
    """export 結果をブラウザ・CommonJS 両対応の JS モジュール文字列にする。

    Args:
        data: export した辞書（JSON 化可能であること）。
        variable: グローバルへ代入する変数名（JS の識別子）。

    Returns:
        手編集禁止ヘッダ付きの JS ソース（末尾改行あり）。
    """
    if not _IDENTIFIER.fullmatch(variable):
        raise ValueError(f"variable: JS の識別子にしてください: {variable!r}")
    body = json.dumps(data, ensure_ascii=False, indent=2).replace("</", "<\\/")
    return (
        "// 自動生成: scenario_engine.sample_game_export.to_js_module\n"
        "// 手で編集しない（正本は Python の export とテスト）。\n"
        "(function (root) {\n"
        f"  root.{variable} = {body};\n"
        '  if (typeof module !== "undefined" && module.exports) {\n'
        f"    module.exports = root.{variable};\n"
        "  }\n"
        '})(typeof globalThis !== "undefined" ? globalThis : this);\n'
    )


def _read_utf8(path: Path) -> str:
    """UTF-8 テキストを改行変換なしで読み込む。"""
    try:
        raw = path.read_bytes()
    except OSError as exc:
        raise OSError(f"読み込めません: {path} ({exc})") from exc
    return raw.decode("utf-8")


def _assert_no_external_references(html: str) -> None:
    """最終 HTML に外部参照が残っていないことを検証する（HTML コメントは除外）。

    http(s) 参照に加え、プロトコル相対（``//``）の script src / link href /
    src / href / srcset / form action / CSS ``url()`` も外部参照として検出する。
    CSP meta の内容（``http://`` 等の文字列を含み得る）は参照属性ではないため
    誤検出しない（``src=`` 等の属性や ``url()`` の直後のみを対象にする）。
    """
    visible = _HTML_COMMENT.sub("", html)
    for label, pattern in _EXTERNAL_REFERENCE_PATTERNS:
        match = pattern.search(visible)
        if match is not None:
            excerpt = match.group(0)[:80]
            raise ValueError(f"単一HTMLに外部参照が残っています（{label}）: {excerpt!r}")


def _assert_inline_closing_tag_absent(wrapper: str, rel_path: str, content: str) -> None:
    """インライン化する内容が wrapper の終了タグを含まないことを検証する。"""
    closing = f"</{wrapper}"
    if closing in content.lower():
        raise ValueError(f"インライン化する内容に終了タグ {closing!r} が含まれています: {rel_path}")


def build_single_html(source_dir: str | Path, *, output: str | Path | None = None) -> str:
    """開発用ソース一式を単一HTMLへインライン化する。

    ``source_dir/index.html`` 内の開発用参照タグ（styles.css / game_data.js /
    game_content.js / game_cast.js / game_endings.js / engine.js / main.js）を
    それぞれ ``<style>`` / ``<script>`` へ置換し、外部参照が残っていないことを検証する。
    インライン化する内容が wrapper の終了タグ（script は ``</script``、
    style は ``</style``。大小文字非依存）を含む場合は拒否する。

    Args:
        source_dir: 開発用ソースのディレクトリ（index.html と src/ を含む）。
        output: 書き出し先パス。指定時は親ディレクトリを作成し、UTF-8
            （BOM なし・改行はそのまま）で書き出す。

    Returns:
        インライン化後の HTML 文字列。

    Raises:
        OSError: index.html または src 配下のファイルを読み込めない場合。
        ValueError: 置換対象タグが 1 箇所に存在しない場合、インライン化
            する内容が wrapper の終了タグを含む場合、外部参照
            （http(s)・プロトコル相対 ``//``）が残っている場合、または
            ファイルが UTF-8 として不正な場合。
    """
    root = Path(source_dir)
    html = _read_utf8(root / "index.html")
    for tag, _wrapper, _rel_path in _INLINE_TARGETS:
        count = html.count(tag)
        if count == 0:
            raise ValueError(f"index.html に必要な参照 {tag!r} が見つかりません")
        if count > 1:
            raise ValueError(
                f"index.html に必要な参照 {tag!r} が {count} 箇所あります（1 箇所にしてください）"
            )
    for tag, wrapper, rel_path in _INLINE_TARGETS:
        content = _read_utf8(root / rel_path)
        _assert_inline_closing_tag_absent(wrapper, rel_path, content)
        inline = f"<{wrapper}>\n{content}\n</{wrapper}>"
        # str.replace は置換文字列を解釈しない（$& 等はリテラルのまま入る）。
        html = html.replace(tag, inline, 1)
    _assert_no_external_references(html)
    if output is not None:
        out_path = Path(output)
        out_path.parent.mkdir(parents=True, exist_ok=True)
        out_path.write_bytes(html.encode("utf-8"))
    return html
