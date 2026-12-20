---
goal: part1-product-build
status: approved
level: L4
max_iterations: 14
no_progress_limit: 3
budget: 未確定（無料枠前提。枠枯渇時は停止して報告）
time_limit: 未確定
completion_signal: LOOP_DONE
checkpoint_policy: none
allow_commit: false
allow_push: false
allow_deploy: false
created: 2026-12-20
handoff_from: 2026-12-20 ユーザー指示「骨格じゃないで本気で製品版レベルでやってください」。サンプルゲームを製品版レベルの体験へ作り込む。
---

# Loop Spec: part1-product-build

> L4（ボード運用、`allow_*` なし）。ボードは `docs/loop/scenario-engine-board.md` を共用。
> 承認: 2026-12-20 のユーザー指示。commit はユーザー許可済みのローカル管理（push なし）。

## ゴール

「マルチエンディングの幅」と「キャラクターが生きていると感じさせる」ことを本気で製品版レベルまで作り込む。
複数サブエージェントの企画・執筆・実装・検証を重ね、多数のエンディング、キャラ別ルート、NPC 同士の裏の物語、
周回、豊富な台詞量、洗練された UI/UX を持つ単一HTMLゲームとして完成させる。
scenario-engine の基盤（`src/scenario_engine/`）は正本として尊重し、ゲーム層とサンプルゲームのデータ・コンテンツを作り込む
（基盤変更が必要になった場合はユーザー承認を求める）。

## 対象

- ゲーム層: `sample_game/part1_japan1/`（エンジン・UI・コンテンツ・データ・テスト・dist）。
- `src/scenario_engine/sample_game_export.py` と export/build スクリプト。
- ゲーム専用の追加コンテンツ・データ（プラットフォームの `data/*.json` は変更しない）。
- spec / design / tasks / README / 用語集 / ループ記録。

## 完了条件

- [x] 企画再設計（複数案の統合）と設計のペルソナ承認
- [x] 実装・執筆・独立テスト
- [x] `powershell -File tools/agent/verify.ps1` 全項目 OK
- [x] `review-architecture.ps1 -FailOn warning` が exit 0
- [x] 実ブラウザで主要導線の確認（全エンディングの個別 UI 確認はテストとギャラリーで補完）
- [x] ペルソナ実装ゲート承認
- [x] Retro・cost JSON・コミット

## 検証方法

`verify.ps1`、`review-architecture.ps1 -FailOn warning`、Python/Node テスト、ブラウザ実操作。

## 停止条件

同一原因の verify 失敗3回連続 / 進捗ゼロ3連続 / 反復上限 / 危険操作の承認待ち / ボード不合意 / 有料 API の実行が必要。
