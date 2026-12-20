---
goal: sample-game-review-fixes
status: approved
level: L4
max_iterations: 8
no_progress_limit: 3
budget: 未確定（無料枠前提。枠枯渇時は停止して報告）
time_limit: 未確定
completion_signal: LOOP_DONE
checkpoint_policy: none
allow_commit: false
allow_push: false
allow_deploy: false
created: 2026-12-20
handoff_from: 2026-12-20 ユーザー指示「サブエージェントで複数の視点からレビューを受けてください」。6視点レビューの [重大]/[警告] を修正する。
---

# Loop Spec: sample-game-review-fixes

> L4（ボード運用、`allow_*` なし）。ボードは `docs/loop/scenario-engine-board.md` を共用。
> 承認: 2026-12-20 のユーザー指示。commit はユーザー許可済みのローカル管理で行う（push なし）。

## ゴール

サンプルゲーム再設計に対する6視点レビュー（プレイヤー体験・物語・エンジニアリング・QA・UX/アクセシビリティ・セキュリティ）の
[重大] と [警告]、および安全に閉じられる [提案] を修正し、verify 全項目 OK・architecture exit 0・実ブラウザ確認・
ペルソナ実装ゲート承認まで完了する。修正内容の正本は `docs/tasks/sample-game-review-fixes/README.md`。

## 対象

- `sample_game/part1_japan1/src/{engine.js,main.js,styles.css,game_content.js}`、`index.html`、`dist/`
- `sample_game/part1_japan1/tests/*.test.cjs`、`tests/test_sample_game_export.py`
- `src/scenario_engine/sample_game_export.py`
- spec / design の同期、ループ記録、Retro、cost JSON

## 完了条件

- [x] 実装と独立テスト
- [x] `powershell -File tools/agent/verify.ps1` 全項目 OK
- [x] `review-architecture.ps1 -FailOn warning` が exit 0
- [x] 実ブラウザで主要導線を再確認
- [x] ペルソナ実装ゲート承認
- [x] Retro・cost JSON・コミット

## 検証方法

`verify.ps1`、`review-architecture.ps1 -FailOn warning`、Node/Python テスト、実ブラウザ実操作。

## 停止条件

同一原因の verify 失敗3回連続 / 進捗ゼロ3連続 / 反復上限 / 危険操作の承認待ち / ボード不合意。
