---
goal: part1-sample-game-rework
status: approved
level: L4
max_iterations: 12
no_progress_limit: 3
budget: 未確定（無料枠前提。枠枯渇時は停止して報告）
time_limit: 未確定
completion_signal: LOOP_DONE
checkpoint_policy: none
allow_commit: false
allow_push: false
allow_deploy: false
created: 2026-12-20
handoff_from: 2026-12-20 ユーザー指示「複数のサブエージェントから企画段階から詰めなおして今のシナリオ制作基盤はそのままにやり直して私がプレイして満足できるレベルまでブラッシュアップしてください」。sample-game-scenes を統合。
---

# Loop Spec: part1-sample-game-rework

> L4（ボード運用、`allow_*` なし）。ボードは `docs/loop/scenario-engine-board.md` を共用。
> 承認: 2026-12-20 のユーザー指示。commit はユーザー許可済みのローカル管理（push なし）。

## ゴール

**scenario-engine の制作基盤（`src/scenario_engine/` の domain / pool / selection / story / world / generation、
`data/part1_dialogue.json`・`data/part1_story.json`・`part1_preset` の契約）は変更せず**、サンプルゲーム層
（`sample_game/part1_japan1/`、`sample_game_export.py`、export/build スクリプト）を企画段階から再設計し、
ユーザーが実際にプレイして満足できる体験へ作り直す。複数サブエージェントの企画案（ゲームデザイン・
プレイヤー体験・物語/コンテンツ）を統合して設計を確定し、実装・独立テスト・実ブラウザ検証・
ペルソナ実装ゲートを経て完了する。

## 制約（不変）

- `src/scenario_engine/{domain,pool,selection,story,world,generation}/`、`data/part1_dialogue.json`、
  `data/part1_story.json`、`scripts/{demo_run,pool_demo,story_demo,run_ui}.py` は変更しない。
- 単一HTML・実行時 LLM なし・外部アセットなし（CSS / インライン SVG のみ）・オフラインで動く。
- Node 26 / Python 3.13、依存追加なし。決定的なエンジン（乱数は seed 由来のハッシュ）。

## 対象

- `sample_game/part1_japan1/`（`index.html`、`src/{engine.js,main.js,styles.css,game_data.js}`、`dist/`、`README.md`、`tests/`）。
- `src/scenario_engine/sample_game_export.py`、`scripts/export_part1_sample_game.py`、`scripts/build_part1_sample_game.py`（必要なら export 形式を拡張）。
- ゲーム専用コンテンツ（試合実況・ライバル戦・選択肢分岐など）はサンプルゲーム層のファイルに持つ。基盤データは変更しない。
- spec / design / tasks / README / 用語集と独立テスト。

## 完了条件

- [x] 企画案の統合と設計のペルソナ承認
- [x] 実装と独立テスト
- [x] `powershell -File tools/agent/verify.ps1` 全項目 OK
- [x] `review-architecture.ps1 -FailOn warning` が exit 0
- [x] 実ブラウザで主要導線・単一HTMLを実クリック確認
- [x] ペルソナ実装ゲート承認
- [x] Retro・cost JSON・コミット

## 検証方法

`verify.ps1`、`review-architecture.ps1 -FailOn warning`、Python/Node のサンプルゲームテスト、
ローカル HTTP サーバー＋ブラウザ実操作（クリック・キー入力・スクリーンショット、コンソールエラーなし）。

## 停止条件

同一原因の verify 失敗3回連続 / 進捗ゼロ3連続 / 反復上限 / 危険操作の承認待ち / ボード不合意 / 有料 API の実行が必要。
