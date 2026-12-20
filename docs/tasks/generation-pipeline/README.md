# Tasks: generation-pipeline

オフライン生成パイプライン。正本は spec と design。

- spec: `docs/spec/generation-pipeline.md`（approved）
- design: `docs/design/generation-pipeline.md`（approved）
- ループ: `docs/loop/generation-pipeline.md`（L4）

| ID | タイトル | 依存 | 状態 |
|---|---|---|---|
| [201](201-models-llmcli.md) | models / llm_cli（型・loader・生成境界） | なし | done |
| [202](202-pipeline.md) | pipeline（列挙・抽出・写像・ログ・本体） | 201 | done |
| [203](203-approval-cli.md) | approval / generation_cli | 202 | done |
| [204](204-tests.md) | 独立テスト（AC-29〜AC-39） | 201, 202, 203 | done |
| [205](205-arch-docs.md) | 層宣言と文書更新 | 203, 204 | done |

- 201〜203 は共有ファイル（`tests/test_generation_smoke.py`）のため直列。204 は 203 の後、205 は 204 の後（テスト成果物を含めて architecture を判定する）。
- タスク状態の更新はメイン進行役が行う。
