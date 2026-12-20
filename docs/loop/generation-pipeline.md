---
goal: generation-pipeline
status: done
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
created: 2026-12-19
handoff_from: 2026-12-19 ユーザー承認「それでよいです」により U-001 を既定案で決定し、生成パイプラインへ着手。
---

# Loop Spec: generation-pipeline

> L4（ボード運用、`allow_*` なし）。ボードは `docs/loop/scenario-engine-board.md` を共用。
> 承認: 2026-12-19 のユーザー指示。

## ゴール

LLM（`opencode` CLI 既定モデル）で候補をオフライン生成し、検証・人の選別を経て候補プールへ入庫するパイプラインを実装する。数値は LLM に決めさせず、自動入庫はしない。verify 全項目 OK と文書一致で完了とする。

## 対象

- `generation/`: 列挙・生成（Generator Protocol／CLI アダプタ／テンプレート）・検証・選別・入庫・ログ
- 生成専用のデータ型と JSON 入出力（上限・型検証）
- fake generator によるエンドツーエンドテスト（実 LLM なし）
- spec / design / tasks と README・用語集
- architecture 更新: `docs/architecture-rules.json` の generation-isolation 契約（generation ↔ world/selection/story 禁止）と関連文書同期（2026-12-20 のユーザー指示で承認済み）

## 完了条件

- [x] spec / design / tasks のペルソナ承認
- [x] 実装とテスト（AC-29〜AC-39）
- [x] `powershell -File tools/agent/verify.ps1` 全項目 OK
- [x] `review-architecture.ps1 -FailOn warning` が exit 0
- [x] Retro と cost JSON

## 検証方法

`verify.ps1`、architecture、fake generator のデモ（実 LLM を呼ばない）。

## 停止条件

同一原因の verify 失敗3回連続 / 進捗ゼロ3連続 / 反復上限 / 危険操作の承認待ち / ボード不合意 / 有料 API の実行が必要
