---
goal: sample-game-watch-mode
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
handoff_from: 2026-12-21 ユーザー指示「眺めるだけでストーリーが展開されていくもので今回のサンプルゲームのシナリオを作り直して。実際のその画面もだして録画しながら進めることはできますか？」。自動再生（ウォッチ）モードを追加する。
---

# Loop Spec: sample-game-watch-mode

> L4（ボード運用、`allow_*` なし）。ボードは `docs/loop/scenario-engine-board.md` を共用。
> 承認: 2026-12-21 のユーザー指示。

## ゴール

サンプルゲームに「眺めるだけ」の自動再生モードを追加する。タイトルから開始すると、物語・会話・試合・決断が自動で進み、プレイヤーは操作せずにエンディングまで（またはループで次の周へ）見続けられる。既存の手動プレイは不変。実ブラウザで動作を確認し、スクリーンショットで進行を記録する（動画録画はこの環境では不可のため、静止画とトレースで代替する）。

## 対象

- `sample_game/part1_japan1/index.html` / `src/main.js` / `src/styles.css`（ウォッチモードの自動進行・速度・一時停止・終了時ループ）。
- `sample_game/part1_japan1/tests/dom_wiring.test.cjs`（新規 ID の静的監査）。
- spec / design / README の同期、ループ記録、Retro、cost。

## 完了条件

- [x] 実装と独立テスト
- [x] `powershell -File tools/agent/verify.ps1` 全項目 OK
- [x] `review-architecture.ps1 -FailOn warning` が exit 0
- [x] 実ブラウザでウォッチモードを起動し、スクリーンショットで進行を確認
- [x] ペルソナ実装ゲート承認
- [x] Retro・cost JSON・コミット

## 検証方法

`verify.ps1`、`review-architecture.ps1 -FailOn warning`、`node --test sample_game/part1_japan1/tests/*.test.cjs`、実ブラウザでの自動進行確認とスクリーンショット。

## 停止条件

同一原因の verify 失敗3回連続 / 進捗ゼロ3連続 / 反復上限 / 危険操作の承認待ち / ボード不合意。
