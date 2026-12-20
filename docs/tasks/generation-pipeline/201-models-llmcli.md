---
id: generation-pipeline-201
status: done
priority: high
depends_on: []
phase: implement
spec: docs/spec/generation-pipeline.md
design: docs/design/generation-pipeline.md
touches: [src/scenario_engine/generation/models.py, src/scenario_engine/generation/llm_cli.py, src/scenario_engine/generation/__init__.py, tests/test_generation_smoke.py]
do_not_touch: [src/scenario_engine/world/, src/scenario_engine/generation/pipeline.py]
---

# Task 201: models / llm_cli

## 目的

生成パイプラインの型・外部入力 loader・生成境界（CLI 実行）を実装する。

## 対応 AC

AC-36（入力境界）、AC-37（生成境界）、AC-38（型の土台）。

## 対象・変更内容

- `models.py`: `GenerationError`、`GenLine`、`CastMember`、`AxisInfo`、`GenerationPack`、`GenerationRequest`、`GenerationResult`、`PackEffectTable`。
  - 各型に `from_dict` / `to_dict`（往復）。未知キー拒否・bool/int 区別・上限。
  - `PackEffectTable.from_dict(data, *, axes)` と `load_effect_table(path, *, axes)`。
  - `load_pack(path)`: 通常ファイル・1 MiB・UTF-8（BOM拒否）・parse_constant で NaN/Infinity 拒否・`OSError`/`UnicodeDecodeError`/`RecursionError`/`JSONDecodeError` を `GenerationError` に包む。
- `llm_cli.py`: `GeneratorError`、`Generator` Protocol（`generate(request, prompt, *, attempt) -> str`）、`run_cli`、`build_child_env`、`OpenCodeCLIGenerator`。
  - `llm_cli → models` を許可（design の補足どおり）。`run_cli` は `UnicodeDecodeError` も `GeneratorError` に包む。
  - `build_child_env` は環境変数名を大小文字非依存で判定する。
  - `OpenCodeCLIGenerator` は cwd=`run_dir/work` で `opencode.json`（既定 deny＋既知ツール deny）を書き、引数配列で CLI を起動する。
- `__init__.py`: 本タスクの公開名を追記。
- `tests/test_generation_smoke.py`: loader の正常系・境界1件、`run_cli` の fake、env 許可リスト、`opencode.json` の deny 表明。

## 受け入れ基準

- [x] `python -m pytest tests/test_generation_smoke.py -q` がパス
- [x] `python -m ruff check` / `mypy` が対象ファイルでパス
- [x] `powershell -File tools/agent/verify.ps1` OK
