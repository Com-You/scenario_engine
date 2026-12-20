---
goal: pool-integration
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
handoff_from: 2026-12-19 ユーザー指示「複数のサブエージェントで検討して別のサブエージェントたちでレビューしてもらって承認をもらい進めてください」。提案2名+レビュー2名（依頼者・アーキテクト）の承認でA案を採用。
---

# Loop Spec: pool-integration

> L4（ボード運用、`allow_*` なし）。ボードは `docs/loop/scenario-engine-board.md` を共用。
> 承認: 2026-12-19 のユーザー指示。

## ゴール

`WorldSimulator` の日常会話を M1-core の候補プール・条件評価・選択ポリシーへ非破壊で接続し、story 層と共存させる。LLM は使わない。

## 対象

- `pool` の実行状態 API（`to_state` / `from_state`）と `PendingQueue` の状態 API を M1-core 契約に追加。
- `WorldSimulator` へ `pool` / `policy` を注入（None は従来挙動）。ペア文脈の `ConditionContext`、選択、effects（world のゲート付き適用）、mark_used、pending、Episode 記録。
- Beat 判定を先、発火 tick は pool を回さない順序の固定。
- snapshot / restore / state_dict に pool・pending・選択 RNG を追加。
- 層宣言（world→pool/selection の利用、pool/selection→world の禁止）と allowed[]。

## 完了条件

- [ ] spec / design / tasks のペルソナ承認
- [ ] 実装とテスト（AC-19〜AC-28）
- [ ] `powershell -File tools/agent/verify.ps1` 全項目 OK
- [ ] `review-architecture.ps1 -FailOn warning` が exit 0
- [ ] Retro と cost JSON

## 検証方法

`verify.ps1`、`review-architecture.ps1 -FailOn warning`、`python scripts/demo_run.py` と `python scripts/story_demo.py` の回帰、統合デモ。

## 停止条件

同一原因の verify 失敗3回連続 / 進捗ゼロ3連続 / 反復上限 / 危険操作の承認待ち / ボード不合意
