---
id: story-layer-004
status: done
priority: high
depends_on: [story-layer-001, story-layer-002, story-layer-003, story-layer-005]
phase: implement
spec: docs/spec/story-layer.md
design: docs/design/story-layer.md
touches: [tests/test_story.py]
do_not_touch: [src/, docs/, scripts/, tests/test_story_smoke.py]
---

# Task 004: 独立テスト（AC-06〜AC-18）

## 目的

契約と design だけから、ストーリービート層の受け入れ基準を独立に表明する。

## 対象・変更内容

- `tests/test_story.py` に design §テスト方針の対応表どおりのテストを実装。
- 境界は上限連動（1 MiB ちょうど/＋1、500/501件、各フィールド上限/＋1）。
- 決定性は独立ランナー2回＋入力順逆転。
- world 統合は `WorldSimulator(story=...)` を構築して表明。

追加で必ず表明する:
- StoryState 復元の異常系: 宣言外 flags / `used ≠ last_fired` / 未知 Beat / tick 上限超過 / `finished=True` で ending 未発火 / ending 発火済みで `finished=False`。
- world 統合: participants 外・未知キャラ・無効軸は `StoryError`。宣言外 external flag は `StoryError`。`set_external_flag` 後に `state_dict` が反映される（キャッシュ無効化）。
- standalone `fire`: `apply_effect` が例外を投げたら StoryState 不変・例外伝播。
- eval/exec/シェルの不使用（`story` モジュールが `subprocess` 等を import しない）と、エラーメッセージに入力値・絶対パスを含まないこと。
- AC-11 は BOM・深ネスト・NaN/Infinity・未知キー・重複ID・participants 外 from・未宣言フラグを個別に列挙。
- AC-13: `scripts/story_demo.py` の `returncode == 0` と最終行一致、および壊れた pack を `--pack` で渡した際の `returncode == 1`、正常な外部 pack の成功経路。
- `fire` の `ctx.tick` が負または 10^9 超なら `StoryError`。`set_external_flag` の非文字列は `StoryError`。手組み `StoryState` を `restore` した後に外部から `last_fired` を変えても内部へ波及しない。
- story ソースに `eval(` / `exec(` / `os.system` が無い（AST/grep、対象は `src/scenario_engine/story`）。sentinel（秘密風文字列・絶対パス）がエラーメッセージに出ない。

## 受け入れ基準

- [ ] AC-06〜AC-18 と「不変性」「フラグ」の全テスト名を実装
- [ ] `python -m pytest tests/test_story.py -q` がパス
- [ ] `python -m mypy tests/test_story.py` がパス

## メモ

実装を読まず契約から書く（独立検証）。テストを緑にするための実装側への改変はしない。最終確認は `tools/agent/verify.ps1`。
