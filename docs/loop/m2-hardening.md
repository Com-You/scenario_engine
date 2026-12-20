---
goal: m2-hardening
status: done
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
created: 2026-12-19
handoff_from: 2026-12-19 ユーザー指示「L4ループで開発。承認はサブエージェントレビューで」により開始。M2 の最終レビュー残 [提案] とフレーク修正。
---

# Loop Spec: m2-hardening

> L4（ボード運用、`allow_*` なし）。ボードは `docs/loop/scenario-engine-board.md` を共用。
> 承認: 2026-12-19 のユーザー指示。`allow_*` はすべて false で、commit/push/依存追加は引き続き人間ゲート。

## ゴール

M2（ストーリービート層）の最終レビューで残った [提案] と、`test_server_guards` の稀なフレークを消化し、verify 全項目 OK と architecture exit 0 を維持する。

## 対象

1. `tests/test_story.py` 冒頭 docstring の現状化（AC-13 実装済み）。
2. `Beat.conditions` の深い不変化（`MappingProxyType`）＋ `next_beat` のコピー返却。
3. デモの発火観測を `used` 差分から `last_fired` 差分へ（once=false 対応）。
4. `--dump-pack` の argparse help と README 記載。
5. `server.py`: 403/415 応答前に要求ボディを読み切る（WinError 10053 フレーク対策）。
6. AST 検査の対象拡張（`pool.conditions`）と generation 非依存チェックの AST 化。
7. `test_demoは外部packを受け付ける` に最終行一致を追加。

## 完了条件

- [ ] 上記 1〜7 の実装とテスト
- [ ] `powershell -File tools/agent/verify.ps1` 全項目 OK
- [ ] `review-architecture.ps1 -FailOn warning` が exit 0
- [ ] 実装ゲートのペルソナレビュー承認
- [ ] Retro と cost JSON の記録

## 検証方法

- 基本: `tools/agent/verify.ps1`
- 追加: `review-architecture.ps1 -FailOn warning`、`python scripts/story_demo.py`

## 停止条件

- 同一原因の verify 失敗が3回連続 / 進捗ゼロが3連続 / 反復上限 / 危険操作の承認待ち / ボード不合意
