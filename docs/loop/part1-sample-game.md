---
goal: part1-sample-game
status: approved
level: L4
max_iterations: 10
no_progress_limit: 3
budget: 未確定（無料枠前提。枠枯渇時は停止して報告）
time_limit: 未確定
completion_signal: LOOP_DONE
checkpoint_policy: none
allow_commit: false
allow_push: false
allow_deploy: false
created: 2026-12-20
handoff_from: 2026-12-20 ユーザー指示「実際のサンプルゲームをこのシステムを利用して第一部の日本一編を作成してください。ゲームシステム等のアイディアもドキュメントがあるので確認して進める。commitは許可、ローカル管理で履歴を見れるようにしてよい」。ボードは docs/loop/scenario-engine-board.md を共用（実装ゲートのみ）。
---

# Loop Spec: part1-sample-game

> L4（ボード運用、`allow_*` なし）。ボードは `docs/loop/scenario-engine-board.md` を共用。
> 承認: 2026-12-20 のユーザー指示（ローカル git 管理・コミット許可を含む）。

## ゴール

scenario-engine の1部データ（`part1_dialogue.json` 33場面・`part1_story.json` 16 Beat・`part1_preset`）を export し、
単一HTMLで遊べるサンプルゲーム「鉄屑の戦記 第1部 日本一編」を `sample_game/part1_japan1/` に作成する。
実行時LLMなし・決定的なプログラム更新・ドキュメントのゲームアイデア（日常行動/関係値/フィールド会話/ストーリービート/
単一HTML/UI演出）を反映し、verify 全項目 OK・architecture exit 0・ブラウザ実操作確認・ペルソナ実装ゲート承認まで完了する。

## 対象

- Python export/build モジュール・スクリプト・生成データ（`game_data.js`）とテスト。
- ゲームエンジン（純関数・セーブ/ロード・ストーリー・フィールド会話・決勝戦）と UI（単一HTML・レスポンシブ）。
- 独立テスト（Python・Node）、ブラウザ実操作検証、ドキュメント、ローカル git 履歴。

## 完了条件

- [x] 実装と独立テスト（Python / Node）
- [x] `powershell -File tools/agent/verify.ps1` 全項目 OK
- [x] `review-architecture.ps1 -FailOn warning` が exit 0
- [x] ブラウザ実操作で主要フローと単一HTMLを確認
- [x] ペルソナ実装ゲート承認
- [x] Retro・cost JSON・git 履歴

## 検証方法

`verify.ps1`、`review-architecture.ps1 -FailOn warning`、export/build スクリプト再実行、Node engine tests、ローカルサーバー＋ブラウザ実操作。

## 停止条件

同一原因の verify 失敗3回連続 / 進捗ゼロ3連続 / 反復上限 / 危険操作の承認待ち / ボード不合意 / 有料 API の実行が必要。
