---
id: generation-pipeline-202
status: done
priority: high
depends_on: [generation-pipeline-201]
phase: implement
spec: docs/spec/generation-pipeline.md
design: docs/design/generation-pipeline.md
touches: [src/scenario_engine/generation/pipeline.py, src/scenario_engine/generation/__init__.py, tests/test_generation_smoke.py]
do_not_touch: [src/scenario_engine/world/, src/scenario_engine/generation/approval.py]
---

# Task 202: pipeline

## 目的

列挙・プロンプト・生応答抽出・Candidate 写像・正規化・ログ・パイプライン本体を実装する。

## 対応 AC

AC-29、AC-30、AC-31、AC-33、AC-34、AC-38。

## 対象・変更内容

- `enumerate_requests`: 次元順固定の mixed-radix 復号（materialize しない）。`time_label = slot`。
- `build_prompt`: マーカー区切り・当該2人のみ・24 KiB 検査。personality/speech/goal は各1500文字へ切り詰め、`forbidden` は切り詰めない（design 補足）。
- `extract_raw_result`: フェンス JSON → 波括弧候補。既知キーのみ残す。256 KiB 超は拒否。
- `to_candidate`: design の写像（正準順・slot 予約 tags・id 長検証）。
- `normalize_lines`、`SemanticChecker` Protocol、`OpenCodeCLISemanticChecker`。
- `ApprovalSink` Protocol（`add_pending(request_id, candidate) -> None`）を定義し、`GenerationPipeline` はそれを注入で受ける（実体は Task 203 の ApprovalStore）。
- `GenerationPipeline`: リトライ区分・総呼び出し上限（×4）・`requests.json` / `candidates.json` / `run.json` / run_dir の書き出し。
- `TemplateGenerator`、`LogWriter`（redaction＋10 MiB 連番ローテーション）。
- `__init__.py` に本タスクの公開名を追記。
- `tests/test_generation_smoke.py`: 列挙1件、抽出1件、写像1件、redaction 1件、fake generator のリトライ1件。

## 受け入れ基準

- [x] `python -m pytest tests/test_generation_smoke.py -q` がパス
- [x] `python scripts/pool_demo.py` に回帰なし
- [x] `powershell -File tools/agent/verify.ps1` OK
