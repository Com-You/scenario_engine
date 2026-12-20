---
goal: generation-hardening
status: done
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
handoff_from: 2026-12-20 ユーザー指示「候補をそのまま進めて」により generation-pipeline Retro の残余 [提案] 小改善へ着手。ボードは docs/loop/scenario-engine-board.md を共用。
---

# Loop Spec: generation-hardening

> L4（ボード運用、`allow_*` なし）。ボードは `docs/loop/scenario-engine-board.md` を共用。
> 承認: 2026-12-20 のユーザー指示。

## ゴール

generation-pipeline の実装ゲート／Retro に残った非ブロッキング [提案] のうち、コード・テストで
閉じられる小改善（`run_cli` の既定 env、stdout 上限、一時ファイル・制御設定の symlink 耐性、
境界テストの補強）を実装し、verify 全項目 OK・architecture exit 0・ペルソナ実装ゲート承認・
Retro/cost JSON まで完了する。

## 対象

- `run_cli` の `env=None` 既定を許可リスト（`build_child_env(os.environ)`）へ変更（親環境の全継承をやめる）。
- `run_cli` の stdout を 1 MiB 上限で有界捕捉し、超過時はプロセスを終了して `GeneratorError` を送出する。
- `approval.py` の一時ファイル書込と `llm_cli` / `pipeline` の `work/opencode.json` 書込を
  一意一時ファイル＋`os.replace` に変更し、固定名 `.tmp`・ハードリンク/シンボリックリンク追従の余地を除去する。
- 独立テストの補強（24 KiB ちょうど境界、`add_pending` の `max_items` 拒否、CLI `cli_flags` 内容、
  `CastMember` 空 `forbidden`、`tags` tuple、`OpenCodeCLIGenerator` の timeout 透過、
  `run_cli` の既定 env・stdout 上限・atomic 書込）。
- spec / design の同期、独立テスト更新、ペルソナ実装ゲート。

## 完了条件

- [x] 実装と独立テスト（上記対象）
- [x] `powershell -File tools/agent/verify.ps1` 全項目 OK
- [x] `review-architecture.ps1 -FailOn warning` が exit 0
- [x] ペルソナ実装ゲート承認
- [x] Retro と cost JSON

## 検証方法

`verify.ps1`、`review-architecture.ps1 -FailOn warning`、`tests/test_generation.py` /
`tests/test_generation_smoke.py`、実 subprocess を使う境界テスト。

## 停止条件

同一原因の verify 失敗3回連続 / 進捗ゼロ3連続 / 反復上限 / 危険操作の承認待ち / ボード不合意 /
有料 API の実行が必要（実 opencode CLI での deny 実効性の手動確認は有料 API・外部依存を避けるため
非スコープとし、残余として記録する）。
