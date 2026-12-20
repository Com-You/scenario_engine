---
goal: ending-composition
status: approved
level: L4
max_iterations: 6
no_progress_limit: 3
budget: 未確定（無料枠前提。枠枯渇時は停止して報告）
time_limit: 未確定
completion_signal: LOOP_DONE
checkpoint_policy: none
allow_commit: false
allow_push: false
allow_deploy: false
created: 2026-12-21
handoff_from: 2026-12-21 ユーザー指示「エンディングも生成されるようにして」。固定カードの選択だけでなく、積み重なった状態から後日談を決定的に合成する。
---

# Loop Spec: ending-composition

> L4（ボード運用、`allow_*` なし）。ボードは `docs/loop/scenario-engine-board.md` を共用。
> 承認: 2026-12-21 のユーザー指示。

## ゴール

エンディングの本文を固定カードから選ぶだけではなく、**積み重なった状態（勝敗・関係・恋愛・決断・アーク・目撃した世界の出来事・回収状況）から決定的に合成**する。実行時 LLM は使わない（単一HTML制約）。合成結果は再現可能で、同じ状態なら同じ文章になる。UI は既存の `epilogueFor` 表示経路を使うため変更しない。

## 対象

- `sample_game/part1_japan1/src/engine.js`: `epilogueFor` の合成ロジック。
- `sample_game/part1_japan1/src/game_content.js`: `endingParts`（パート別の文面バリアント）。
- `sample_game/part1_japan1/tests/engine.test.cjs`: 合成の表明（独立テスト担当）。
- spec / design / ループ記録。

## 完了条件

- [x] 実装と独立テスト
- [x] `powershell -File tools/agent/verify.ps1` 全項目 OK
- [x] `review-architecture.ps1 -FailOn warning` が exit 0
- [x] 実ブラウザで合成エンディングを確認（エンディング画面の実表示は前回確認済みの導線を使用）
- [x] ペルソナ実装ゲート承認
- [x] Retro・cost JSON・コミット

## 検証方法

`verify.ps1`、`review-architecture.ps1 -FailOn warning`、`node --test sample_game/part1_japan1/tests/*.test.cjs`、実ブラウザ。

## 停止条件

同一原因の verify 失敗3回連続 / 進捗ゼロ3連続 / 反復上限 / 危険操作の承認待ち / ボード不合意。
