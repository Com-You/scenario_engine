---
trigger: model_decision
description: "Python ライブラリの公開 API・doc 生成・semver・CHANGELOG を扱うときに適用。"
---

# ライブラリAPI Python別付録

`library-api-contract.md` の Python 固有部分。配布は `rules-python` に同梱。

## ツールチェーン

| 機能 | 採用ツール | 備考 |
|---|---|---|
| API 抽出・破壊検知 | **griffe>=2**（dev 依存） | `griffe check PKG -a <tag>` がネイティブに破壊検知（`BreakageKind` 列挙）。`find_breaking_changes`＋`load_git` の Python API 併用可。2.x 必須（`load_git` の keyword 呼び出しのため。1.x 検出時は `[SKIP]`）。不在時は `[SKIP]` |
| ドキュメント生成 | **pdoc** (第一選択) / mkdocstrings / sphinx | pdoc は HTML のみ出力（JSON 出力なし）。機械可読 `api.json` は `griffe dump -f` 由来とする。Google スタイル docstring には `pdoc --docformat google` |
| 型チェック連携 | **pyright** / mypy | Strict モード時の型ヒント検知用。どちらかは `python.md` でプロジェクト確定済みのはず |

<!-- spike 検証: 2026-09-16（pdoc 16 / griffe `check`・`dump -f`・`load_git`・`Breakage.as_dict` を公式リファレンスで確認。pin は下記テンプレ参照） -->

### griffe コマンド要点

- `griffe dump PKG -s <src> -o api.json -f` — 公開API表面の JSON 出力（`-f` で full データ）
- `griffe check PKG -a <tag> [-b <ref>]` — 前回タグとの破壊検知（既定で最新タグを正とする）
- ネイティブの `BreakageKind` と本ライブラリの Moderate/Strict 対応:
  - Moderate breaking: `OBJECT_REMOVED` / `PARAMETER_ADDED_REQUIRED` / `PARAMETER_REMOVED` / `CLASS_REMOVED_BASE` / `OBJECT_CHANGED_KIND`
  - Strict に追加: `PARAMETER_MOVED` / `PARAMETER_CHANGED_DEFAULT` / `PARAMETER_CHANGED_KIND` / `PARAMETER_CHANGED_REQUIRED` / `RETURN_CHANGED_TYPE` / `ATTRIBUTE_CHANGED_TYPE` / `ATTRIBUTE_CHANGED_VALUE`
  - `RETURN_CHANGED_TYPE` は絞り込み方向を判定できないため Moderate では除外し Strict 扱いとする（共通ルールの「戻り値型の絞り込み」は `lib_semver_diff.py` の追加判定で補う）

### pdoc コマンド要点

- `pdoc PKG -o docs/api/python` — HTML 生成。`--docformat google` で Google スタイル docstring に対応
- 公開判定は pdoc 既定に従う（`__all__` あればそれのみ、無ければ `_` 非 prefix の自モジュール定義）。`@private` / `@public` アノテーションで個別 override 可
- 注意: pdoc は対象モジュールを import して動的解析するため、副作用のある import は避ける
- 収集範囲: `generate-lib-api-docs.ps1` は `src/`（無ければ `.`）配下を再帰収集（`__init__.py` 保持）。除外は既定（tests/test/docs/tools/scripts＋隠し）に `pyproject.toml [tool.library-api] doc_exclude` の和集合

## `__all__` 運用指針

- 公開パッケージの `__init__.py` には `__all__` を書く（再 export の正本）
- `__all__` 不在のパッケージは `_` 以外 public＋警告扱いとし、`__all__` 化を TODO に残す（共通ルール参照）
- テスト用・内部用の公開名は `_` prefix に寄せるか、別モジュールに隔離する

## 除外ルール実装メモ

- `if TYPE_CHECKING:` ブロック内定義のみ除外。ガード外への再 export（`if TYPE_CHECKING: from x import Y`＋`__all__` 掲載等）は public 維持
- `typing.TYPE_CHECKING` ガード配下の import のみで実体が無い名前は表面に含めない
- 除外パターンは `pyproject.toml [tool.library-api] strict_exclude_patterns` で追加可（既定: `^_`、`.*\.TYPE_CHECKING`）

## 設定スキーマ (`pyproject.toml [tool.library-api]`)

```toml
[tool.library-api]
# ドキュメント生成
doc_tool = "pdoc"          # pdoc | mkdocstrings | sphinx
doc_output = "docs/api/python"
doc_format = ["html", "json"]  # html=pdoc、json=griffe dump 由来

# semver チェック
semver_mode = "moderate"   # moderate | strict
strict_exclude_patterns = ["^_", ".*\\.TYPE_CHECKING"]
semver_ignore_type_hint_only = true  # Moderate 時
public_markers = ["__all__"]
private_prefix = "_"

# CHANGELOG
changelog_style = "keep-a-changelog"
changelog_path = "CHANGELOG.md"
commit_types = ["feat", "fix", "breaking", "docs", "refactor", "perf", "test", "chore"]
```

## 参照

- `library-api-contract.md`: 言語共通原則・判定表
- `python.md` / `python-venv-discipline.md`: docstring・venv 規律（ハーネス実行時は venv 経由。`pip install` は未承認禁止）
- griffe 公式リファレンス（CLI / API checks）・pdoc 公式ドキュメント
