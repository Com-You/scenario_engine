---
goal: scenario-engine
status: done
level: L4
max_iterations: 20
no_progress_limit: 3
budget: 未確定（無料枠前提。枠枯渇時は停止して報告）
time_limit: 未確定（人の承認時に設定）
completion_signal: LOOP_DONE
checkpoint_policy: none
allow_commit: false
allow_push: false
allow_deploy: false
created: 2026-12-15
handoff_from: 2026-12-19 ユーザー指示「L4ループで各工程でペルソナレビューの追加をもって自律開発」により L4 運用へ（allow_* は全 false）。
---

# Loop Spec: scenario-engine

> **レベル**: L4（= L3 相当のボード運用＋`allow_*` なし）。ボード: `docs/loop/scenario-engine-board.md`。
> **承認記録**: 2026-12-19 のユーザー指示を loop-spec 承認・レベル変更・ボード凍結の根拠とする。`allow_*` はすべて false で、commit/push/デプロイ/依存追加は引き続き人間ゲート。
> 反復ログは `docs/loop/scenario-engine-iterations.md` へ追記する。

## ゴール

外部で執筆した大筋シナリオ（共通シーン）とシミュレーションによる日常（動的会話）を交互に進行させ、条件で特別シーン・エンディングへ分岐するストーリービート層を、M1-core の条件 DSL・候補プール・選択ポリシーに接続して実装する。verify 全項目 OK と spec/design/tasks の実装一致で完了とする。

## デプロイ対象

- 種別: CLI配布（ローカル検証用）
- 宛先・URL: なし
- デプロイ手順書: 対象外。必要時生成。

## マイルストーン

- M0: 達成済み（ハーネス＋最小パッケージ）
- M1: 達成済み（LLMなしシミュレータ＋世界系検証UI）
- M1-core: 達成済み（候補プール・条件評価・選択ポリシー。`docs/tasks/m1-core`）
- **M2: ストーリービート層（本ループの対象）** … 共通シーン割り込み・特別シーン・エンディング判定・条件DSL接続・シミュレータ統合
- M3以降: ゲーム基盤 export・フィールド会話（U-005〜U-009 の確定が条件）

## 完了条件

- [ ] `docs/tasks/story-layer/` の全タスクが done
- [ ] `powershell -File tools/agent/verify.ps1` 全項目 OK
- [ ] `review-architecture.ps1 -FailOn warning` が exit 0
- [ ] README / spec / design / tasks と実装の一致確認
- [ ] 用語集・notes への新規知見反映
- [ ] Retro 完了（`docs/loop/scenario-engine-retro.md`）

## 検証方法

- 基本: `tools/agent/verify.ps1`
- 追加: CLI デモを実際に走らせ、共通シーン→日常→特別シーン→エンディングのサイクルを確認
- cost JSON: 停止・完了時に1本だけ `docs/loop/cost/runs/` へ記録（実測のみ。推測禁止）

## 停止条件

- 同一原因の verify 失敗が3回連続
- 進捗ゼロ反復が3連続
- loop-spec frontmatter の走行中改変検知
- spec/design への差し戻しが必要な判断（曖昧性）
- 反復上限到達
- 危険操作の承認が必要（`allow_*` はすべて false）
- ボードが合意できない（同一 [重大] が3周）

## ハンドオフメモ

- 2026-12-15: セットアップ時に起草（L2 draft）。
- 2026-12-19: ユーザー指示により L4 運用へ更新。M1-core 完了後、M2（ストーリービート層）を開始。
- 2026-12-19: M2 完了。実装ゲートは4ペルソナ全員承認。閉loopの `status: done` 更新は、ユーザー指示（承認を監督ペルソナに委任）に基づく。Retro: `docs/loop/scenario-engine-retro.md`、コスト: `docs/loop/cost/runs/scenario-engine__20261219-174604.json`。
