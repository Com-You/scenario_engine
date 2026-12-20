---
id: generation-pipeline-204
status: done
priority: high
depends_on: [generation-pipeline-201, generation-pipeline-202, generation-pipeline-203]
phase: implement
spec: docs/spec/generation-pipeline.md
design: docs/design/generation-pipeline.md
touches: [tests/test_generation.py]
do_not_touch: [src/, docs/, scripts/, tests/test_generation_smoke.py]
---

# Task 204: 独立テスト（AC-29〜AC-39）

## 目的

契約と design だけから、生成パイプラインの受け入れ基準を独立に表明する。

## 対象・変更内容

`tests/test_generation.py` に design §テスト方針の全テスト（AC-29〜AC-39）を実装する。

- 境界は上限連動、決定性は同seed一致・異seed差分、否定表明には原因含有入力を与える。
- fake CLI / fake generator を使い、実 LLM を呼ばない。
- `generation` が `world` / `selection` / `story` を import しないことを AST で表明する（AC-39）。
- eval/exec/シェル不使用の AST 表明、sentinel（秘密風文字列・絶対パス）の非漏洩を含める。

## 受け入れ基準

- [x] `python -m pytest tests/test_generation.py -q` がパス
- [x] `python -m mypy tests/test_generation.py` がパス
- [x] 実装に合わせた表明の弱体化をしていない（失敗は報告）

## メモ

実装（`src/scenario_engine/generation/`）を読まずに契約から書く。
