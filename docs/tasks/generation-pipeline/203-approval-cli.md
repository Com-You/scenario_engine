---
id: generation-pipeline-203
status: done
priority: high
depends_on: [generation-pipeline-202]
phase: implement
spec: docs/spec/generation-pipeline.md
design: docs/design/generation-pipeline.md
touches: [src/scenario_engine/generation/approval.py, src/scenario_engine/generation/__init__.py, scripts/generation_cli.py, tests/test_generation_smoke.py]
do_not_touch: [src/scenario_engine/world/, tests/test_generation.py]
---

# Task 203: approval / generation_cli

## 目的

承認ストア（正本）と派生 chunk、人の操作 CLI、E2E 出力を実装する。

## 対応 AC

AC-32（保存復元と chunk 整合）、AC-35（fake E2E の固定行と exit code）。

## 対象・変更内容

- `ApprovalStore(run_dir, request_ids, pack, max_items=1000)`: approvals.json を正本。`add_pending`（request_id 一意）、`approve` / `reject`（pending のみ・冪等・逆操作は `GenerationError`）。
  - `from_state`: 未知キー拒否・id 一意・status 3値・reason 語彙・status と reason の整合（pending=空、approved=空、rejected=非空）・request_id 既知かつ一意・candidate は `Candidate.from_dict` と pack に対する participants/軸検証・next_id・≤1000。一括適用。
  - approvals.json は 5 MiB 上限。chunk は 1ファイル ≤1 MiB の連番で再生成。
- `load_approved_candidates(run_dir)`: 連番・欠番・ID 重複・総件数・承認集合との一致を検証し、`load_candidates` で連結。
- `scripts/generation_cli.py`: `generate` / `list` / `approve` / `reject` / `sync`。`--seed` と `--max-requests` は必須。`--run` / `--run-id` は `data/generated` 配下へ解決し `..` を拒否。
- `generate` の最終行は `GEN OK: requests=<n> accepted=<n> rejected=<n> pending=<n>`。不正 pack は exit 1。
- `__init__.py` の公開面を最終化。
- `tests/test_generation_smoke.py`: 承認の冪等・chunk 増加・改竄拒否・固定行の最小4件。

## 受け入れ基準

- [x] `python -m pytest tests/test_generation_smoke.py -q` がパス
- [x] `python scripts/generation_cli.py generate ...` が固定行を出して exit 0、不正 pack で exit 1
- [x] `powershell -File tools/agent/verify.ps1` OK
