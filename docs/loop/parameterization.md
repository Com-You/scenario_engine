---
goal: parameterization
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
created: 2026-12-21
handoff_from: 2026-12-21 ユーザー指示「複数の箇所もパラメータ的に変動して物語によって変更できるようにしてほしい。その他もパラメータにして汎用的にできる箇所がないか複数のサブエージェントでレビューして」。
---

# Loop Spec: parameterization

> L4（ボード運用、`allow_*` なし）。ボードは `docs/loop/scenario-engine-board.md` を共用。
> 承認: 2026-12-21 のユーザー指示。commit はユーザー許可済みのローカル管理（push なし）。

## ゴール

複数の箇所（特に複数キャラの場）をパラメータ的に変動させ物語によって変更できるようにし、4視点レビュー（pool/story・world・generation・game/export）で見つかった汎用化候補を段階的に実装する。既定値は現行挙動と同一に保ち、既存データ・セーブ・テストの意味を壊さない。Wave 1（PA1〜PA5）を完了し、verify 全項目 OK・architecture exit 0・ペルソナ実装ゲート承認まで完了する。

## 対象

- `src/scenario_engine/pool/`: participants 上限 4・位置トークン a..d・話者トークン・`participants_mode`。
- `src/scenario_engine/world/`: `WorldSettings.rules`・`primary_axis`・`AxisDef.gate`。
- `sample_game/part1_japan1/`: NPC 自律行動（別ループ `npc-autonomy` と連携）。
- 文書: `docs/tasks/parameterization/README.md`（統合レビューと Wave 計画）、`docs/tasks/m1-core/contract.md` 等。

## 完了条件

- [x] Wave 1 の実装（PA1〜PA5）
- [x] `powershell -File tools/agent/verify.ps1` 全項目 OK
- [x] `review-architecture.ps1 -FailOn warning` が exit 0
- [x] ペルソナ実装ゲート承認
- [x] Retro・cost JSON・コミット

## 検証方法

`verify.ps1`、`review-architecture.ps1 -FailOn warning`、`pytest`、`node --test`、実ブラウザ（ゲーム層）。

## 停止条件

同一原因の verify 失敗3回連続 / 進捗ゼロ3連続 / 反復上限 / 危険操作の承認待ち / ボード不合意。
