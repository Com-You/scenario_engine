---
id: story-layer-002
status: done
priority: high
depends_on: [story-layer-001]
phase: implement
spec: docs/spec/story-layer.md
design: docs/design/story-layer.md
touches: [src/scenario_engine/story/, tests/test_story_smoke.py]
do_not_touch: [tests/test_story.py, docs/, scripts/]
---

# Task 002: story コア（beats / runner）

## 目的

Beat 定義の検証・読み込みと、判定・発火・状態管理を実装する。

## 対象・変更内容

- `story/beats.py`: `StoryError`、`StoryLine`、`StoryEffect`、`Beat`、`BeatPack`、`load_beat_pack`（design の公開型・検証・上限）。
- `story/runner.py`: `StoryState`（不変条件・`to_dict`/`from_dict`/`restore`）、`StoryOutcome`、`EffectApplier`、`clamp_applier`、`StoryRunner`（`next_beat`/`fire`/`set_external_flag`）。
- `story/__init__.py`: 公開名と `__all__`。
- `tests/test_story_smoke.py` に最小表明（正常系の1サイクル、例外1件、決定性1件）。

## 受け入れ基準

- [ ] design の契約（例外・決定性・不変条件・上限・TOCTOU 再検証）を実装
- [ ] `python -m pytest tests/test_story_smoke.py -q` がパス
- [ ] `python scripts/pool_demo.py` に回帰なし
- [ ] `powershell -File tools/agent/verify.ps1` OK

## メモ

`world` / `selection` を import しない。`pool.conditions` は Task 001 の API を使う。AC の総合表明は Task 004。
