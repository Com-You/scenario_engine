---
id: story-layer-003
status: done
priority: high
depends_on: [story-layer-002]
phase: implement
spec: docs/spec/story-layer.md
design: docs/design/story-layer.md
touches: [src/scenario_engine/world/sim.py, docs/architecture-rules.json, tests/test_story_smoke.py]
do_not_touch: [tests/test_story.py, scripts/]
---

# Task 003: world 統合と層宣言

## 目的

`StoryRunner` を `WorldSimulator` に統合し、割り込み・Episode 記録・原子性・保存を成立させる。層境界を architecture-rules に宣言する。

## 対象・変更内容

- `WorldSimulator(..., story=None)`、`_story_context`、`_story_apply_effect`、`set_external_flag`、`step` / `_step_inner` / `run` の変更。
- `_snapshot` / `_restore` / `state_dict` に story 状態を含める。
- 発火前の ID・軸検証、Episode への `list(...)` 変換、Beat の lines を `line_writer` に通さない、effects 記録は必須6キー＋world 固有の `gated_romance` を許容。
- `docs/architecture-rules.json`: story/world の層追加と `allowed[]`（`scripts/story_demo.py`、`tests/test_story.py`、`tests/test_story_smoke.py` は from/to/file/reason を明示）。
- `tests/test_story_smoke.py` に統合の最小表明（割り込み、rollback、保存）。

## 受け入れ基準

- [ ] AC-12 / AC-14 / AC-16 / AC-17 の最小表明がパス
- [ ] `powershell -File tools/agent/review-architecture.ps1 -FailOn warning` が exit 0
- [ ] `powershell -File tools/agent/verify.ps1` OK

## メモ

既存の日常シミュレーションの挙動を変えない（story=None で従来どおり）。総合表明は Task 004。
