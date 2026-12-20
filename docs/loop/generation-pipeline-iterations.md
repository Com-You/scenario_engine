# Loop Iterations: generation-pipeline

自律ループの反復ログ（記録面）。制御面のスペックは `docs/loop/generation-pipeline.md`。
ボード: `docs/loop/scenario-engine-board.md`（共用・L4・分離審査可）。spec/design の正本は
`docs/spec/generation-pipeline.md` / `docs/design/generation-pipeline.md`。

## 再開（2026-12-20）

- 再開プロトコル: `docs/loop/*.md` で `status` が `done` 以外は `generation-pipeline.md` のみ
  （`approved`・L4）→ 候補1件のため自動選択して再開。
- spec / design / tasks は承認済みのため再承認せず、未消化の Task 202 から再開。
- 初期検証: `powershell -File tools/agent/verify.ps1` → `inspectionStatus=passed`（563 passed、
  ruff check / ruff format / mypy OK）。`review-architecture.ps1 -FailOn warning` → Tier1 0 / exit 0。
- `allow_*` はすべて false（commit / push / 依存追加は人間ゲート）。

## Iteration 1（2026-12-20）: Task 202 pipeline

- 実装担当サブエージェントに委譲（実装＋Task 202 smoke 5件）。`pipeline.py` 新規、`__init__.py` 更新、
  `tests/test_generation_smoke.py` 追記。
- 検証: `verify.ps1` → `inspectionStatus=passed`（568 passed、ruff/format/mypy OK）。
  `tests/test_generation_smoke.py` 10 passed、`scripts/pool_demo.py` → `DEMO OK: selected=2 pending=1 effects=2`。
- 記録: Task 202 を done に更新。実装判断（normalize_lines の `speaker: text` 表現、意味チェックログ、
  add_pending 失敗の duplicate_id 扱い等）は smoke に反映。

## Iteration 2（2026-12-20）: Task 203 approval / generation_cli

- 実装担当サブエージェントに委譲: `approval.py`（ApprovalStore / load_approved_candidates）、
  `__init__.py` 最終化、`scripts/generation_cli.py`（generate/list/approve/reject/sync、
  `--generator template` 対応）、`tests/test_generation_smoke.py` に smoke 4 件。
- 永続化順序は design に従い「approvals.json を temp→replace → chunk 再生成（1 MiB 分割、旧 chunk 削除）」。
  CLI の `--run` / `--run-id` は `[A-Za-z0-9._-]{1,64}` かつ `..` / `.` 拒否、resolve 後の封じ込め確認。
- 検証: `verify.ps1` → `inspectionStatus=passed`（572 passed、ruff/format/mypy OK）。
  `tests/test_generation_smoke.py` 14 passed、`scripts/pool_demo.py` → `DEMO OK: selected=2 pending=1 effects=2`。
  CLI `generate --generator template` の固定行 `GEN OK: requests=4 accepted=4 rejected=0 pending=4`・exit 0、
  不正 pack で exit 1、`--run ..` 拒否を確認。
- 記録: Task 203 を done に更新。

## Iteration 3（2026-12-20）: Task 204 独立テスト（AC-29〜AC-39）

- 独立テスト担当サブエージェントが `src/scenario_engine/generation/` と smoke テストを読まず、
  spec / design / tasks と公開契約メモだけから `tests/test_generation.py` を作成（258 テスト）。
- 検証: `tests/test_generation.py` 258 passed（ruff check / mypy OK）、`verify.ps1` →
  `inspectionStatus=passed`（830 passed、ruff/format/mypy OK）。`test_generation_smoke.py` 14 passed。
  `scripts/pool_demo.py` / `scripts/story_demo.py` とも DEMO OK。
- 実装に合わせた表明の弱体化なし（契約の曖昧点 5 件はテスト本文ではなく契約メモ側の整理として報告）。
- 記録: Task 204 を done に更新。

## Iteration 4（2026-12-20）: Task 205 層宣言と文書同期

- ドキュメント担当サブエージェントに委譲: `docs/architecture-rules.json` に `generation-isolation`
  契約（generation ↔ world/selection/story の双方向6エッジ）を追加。フォールバック grep の層外テスト
  文字列参照のみ allowed[] に3件追加（理由付き）。
- `docs/spec/generation-pipeline.md`: ログ必須キーに `stage` 追加、Generator Protocol の prompt 引数、
  CLI 実操作（`--generator template` 等・必須引数・封じ込め）、承認永続化順序（design と一致）、
  `ApprovalStore` の pack 引数と item id、`too_long`/schema のリトライ区分等を本文へ同期。
- `README.md`: 現状・generation 行・検証手順（generation テスト/architecture/CLI）・ドキュメントマップ
  （spec/design/tasks/CLI）を更新。`docs/glossary.md`: 5用語追加。
- `docs/loop/generation-pipeline.md`: 本文「対象」に architecture 更新を追記（frontmatter 不変）。
- 検証: `review-architecture.ps1 -FailOn warning` → Tier1 0 / exit 0（contracts=5, allowed=12）。
  `verify.ps1` → `inspectionStatus=passed`（830 passed、ruff/format/mypy OK）。
  `docs/architecture-rules.json` は ConvertFrom-Json 成功・BOM なし・日本語無傷。
- 記録: Task 205 を done に更新。全 201〜205 完了。次は実装ゲートのペルソナレビュー。

## Iteration 5（2026-12-20）: 実装ゲート R1 レビューと [警告] 修正

- 実装ゲート R1 を4ペルソナ（依頼者・アーキテクト・QAリード・セキュリティ）で分離サブエージェント審査。
  全員 [重大] 0 の条件付き承認。[警告] は計 8 件（重複含む）:
  - 意味チェック用プロンプトに 24 KiB 上限・1500 文字切り詰めが未適用（依頼者・アーキテクト）
  - design のモジュール依存図・CLI 節が実装と不一致（アーキテクト）
  - timeout 分類が例外メッセージ文字列依存・実境界テスト無し（QA・アーキテクト）
  - 契約メモ未保存・spec/design 未同期（`a..b`・`run.json` キー等）（QA）
  - `unknown_axis` / `unknown_place` が到達不能でテスト無し（QA）
  - chunk の内容ドリフト未検出（セキュリティ）
  - `CandidateError` 経由の生値エコー（セキュリティ）
- 修正（src 実装担当）:
  - `GeneratorTimeoutError(GeneratorError)` を追加し `run_cli` タイムアウトで送出、pipeline は例外種別で
    `timeout` / `llm_invalid_json` を分類。
  - 意味チェックプロンプトにも CastMember 切り詰めを適用し 24 KiB 超過は `PromptTooLongError`。
    pipeline は `stage="semantic"`・`reject_reason="too_long"` で fail-closed 不採用（CLI 未実行・リトライなし）。
  - approval 境界の `GenerationError` から `CandidateError` 詳細（生値）を除去（固定文言、`from exc` 保持）。
  - `load_approved_candidates` は候補内容 `Candidate.to_dict()` の完全一致と approved item 間の
    `candidate.id` 重複も検証。`GenerationSettings.run_id == "."` も拒否。
- 独立テスト更新（Task 204 担当）: 回帰テスト 11 件追加・既存 fake を `GeneratorTimeoutError` に更新
  （`tests/test_generation.py` 269 件、smoke 14 件）。実 subprocess タイムアウト E2E、意味チェック
  切り詰め・24 KiB 超過 fail-closed、chunk 内容ドリフト両方向、重複 candidate.id、生値 sentinel 非エコー
  （approvals.json / chunk / CLI stderr）、`run_id="."` 拒否、1000 件ちょうど受理等を表明。
- 文書同期（ドキュメント担当）: `docs/spec/generation-pipeline.md` / `docs/design/generation-pipeline.md`
  本文を確定仕様へ更新（モジュール依存図・CLI `--generator`・`run.json` 厳密キー・`a..b` 拒否・
  防御分岐・意味チェック境界・例外分類・chunk 内容一致・生値非エコー）。`docs/notes/2026-12-20_generation-pipeline-gate-learnings.md`
  を追加。`docs/tasks/generation-pipeline/201-models-llmcli.md` の受け入れ基準を `[x]` に更新。
- 再検証: `verify.ps1` → `inspectionStatus=passed`（**841 passed**、ruff/format/mypy OK。
  `test_generation.py` 269 + smoke 14 = 283 passed）。`review-architecture.ps1 -FailOn warning` → Tier1 0 / exit 0。
  `pool_demo.py` / `story_demo.py` → DEMO OK。
- 次: 実装ゲート R2 のペルソナ再確認。

## Iteration 6（2026-12-20）: 実装ゲート R2・レトロ・完了記録

- 実装ゲート R2 を4ペルソナ（依頼者・アーキテクト・QAリード・セキュリティ）で再確認。
  全員 **承認**（[重大]0 / [警告]0、審査方式: 分離:可・サブエージェント審査）。
  - 依頼者: R1 警告（意味チェックプロンプトの 24 KiB 上限・切り詰め）解消を実読・再実測で確認。
  - アーキテクト: R1 警告（意味チェック境界・design 依存図/CLI 節）解消、実 import と一致確認。
  - QAリード: R1 警告3件（timeout 境界結線・契約メモ docs 同期・防御分岐明記）解消、追加11テストの検知力確認。
  - セキュリティ: R1 警告2件（chunk 内容ドリフト・生値エコー）解消、独立プローブで改従・非エコーを再実測。
  - 結果は `docs/loop/scenario-engine-board.md` の判定ログに記録。
- 残余 [提案] の軽微整理: `docs/design/generation-pipeline.md` の旧補足節を本文統合済みのポインタへ圧縮、
  `normalize_lines` の任意引数 `participants` と総呼び出し上限の防御分岐注記を反映。
  `docs/notes/2026-12-20_generation-pipeline-gate-learnings.md` の反映チェックを更新。
  `docs/loop/generation-pipeline.md` の完了条件チェックを `[x]` に更新（frontmatter は `status: approved` のまま）。
- 最終検証: `verify.ps1` → `inspectionStatus=passed`（**841 passed**、ruff check/format/mypy OK）。
  `review-architecture.ps1 -FailOn warning` → Tier1 0 / exit 0。`test_generation.py` 269 + smoke 14 = 283 passed。
  `pool_demo.py` / `story_demo.py` → DEMO OK。`docs/architecture-rules.json` ConvertFrom-Json 成功。
- Retro: `docs/loop/generation-pipeline-retro.md`。cost: `docs/loop/cost/runs/generation-pipeline__20261220-134028.json`。
- 閉loop: 完了条件を満たした。2026-12-20 にユーザーが閉loopを承認（「承認します」）したため、
  `docs/loop/generation-pipeline.md` の frontmatter を `status: approved→done` に更新した（閉loop）。

LOOP_DONE
