# Loop Iterations: generation-hardening

自律ループの反復ログ（記録面）。制御面のスペックは `docs/loop/generation-hardening.md`。
ボード: `docs/loop/scenario-engine-board.md`（共用・L4・分離審査可）。spec/design の正本は
`docs/spec/generation-pipeline.md` / `docs/design/generation-pipeline.md`。

## 再開・開始（2026-12-20）

- ユーザー指示「候補をそのまま進めて」を受けて、`docs/loop/generation-pipeline-retro.md` の
  残余 [提案] のうちコード・テストで閉じられる小改善を新ループ `generation-hardening` として開始。
- 開始時検証: `powershell -File tools/agent/verify.ps1` → `inspectionStatus=passed`（841 passed）。
  `review-architecture.ps1 -FailOn warning` → Tier1 0 / exit 0。
- `allow_*` はすべて false（commit / push / 依存追加は人間ゲート）。

## Iteration 1（2026-12-20）: src 小改善（run_cli env/stdout・atomic 書込）

- 実装担当サブエージェントに委譲し、`src/scenario_engine/generation/` を修正:
  - `run_cli` は `env=None` のとき `build_child_env(os.environ)` の許可リストのみを子へ渡す
    （親環境の全継承を廃止）。stdout は `STDOUT_BYTES_MAX = 1024 * 1024` バイトで有界捕捉し、
    超過時は子プロセスを終了して `GeneratorError`。`subprocess.Popen`＋stdout/stderr 別スレッドの
    ドレイン、タイムアウトは `GeneratorTimeoutError`、改行正規化維持。
  - `llm_cli.write_work_config(cwd)` を新設し、`mkstemp` の一意一時ファイル→`os.replace` で
    `opencode.json` を書く（生成器・意味チェッカーで共用、既存 symlink/ハードリンクのリンク先を
    書き換えない）。`write_work_config` は `scenario_engine.generation` から公開。
  - `approval.py` の `_atomic_write_bytes` を固定名 `.tmp` から `mkstemp` 一意一時ファイル→
    `os.replace` に変更。
- 進行役が `docs/design/generation-pipeline.md` / `docs/spec/generation-pipeline.md` を上記仕様に同期。
- 検証（実装担当）: `ruff format` / `ruff check` / `mypy` OK、`test_generation_smoke.py` 14 passed、
  `test_generation.py` 269 passed（既存テストの回帰なし）。手動検証で 1 MiB ちょうど/超過・不正 UTF-8・
  タイムアウト・非0終了・ハードリンク先不変・明示 env の透過を確認。
- 次: 独立テスト担当が回帰テストを追加。

## Iteration 2（2026-12-20）: 独立テスト追加と検証

- 独立テスト担当サブエージェント（実装非参照）が `tests/test_generation.py` にテスト14本
  （18ケース）を追加（269→287）。主な表明:
  - `run_cli` の既定 env は許可リストのみ／明示 env はそのまま使われる。
  - stdout 1 MiB ちょうど受理、1 MiB+1 と無限出力で `GeneratorError`（`GeneratorTimeoutError` ではない・
    メッセージに出力内容を含まない・早期終了）。
  - `write_work_config`（生成器・意味チェッカー）と承認保存（`add_pending` / `approve` / `sync`）が
    ハードリンク先を書き換えず、一時ファイル残骸を残さない。
  - `OpenCodeCLIGenerator` が `GeneratorTimeoutError` を伝播し pipeline で `timeout` になる／
    timeout 判定は例外型のみでメッセージ文字列を見ない。
  - `build_prompt`・意味チェックプロンプトの 24 KiB ちょうど受理と +1 拒否、`tags` tuple、
    `add_pending` の `max_items` 直接拒否、CLI `cli_flags` 厳密6キー、`CastMember` 空 `forbidden`・
    空白 `name` 拒否。
- 進行役: `docs/design/generation-pipeline.md` / `docs/spec/generation-pipeline.md` を同期済み。
- 検証: `verify.ps1` → `inspectionStatus=passed`（**859 passed**、ruff check/format/mypy OK）。
  `review-architecture.ps1 -FailOn warning` → Tier1 0 / exit 0。`test_generation.py` 287 +
  `test_generation_smoke.py` 14 = 301 passed。`pool_demo.py` / `story_demo.py` DEMO OK。
  `docs/architecture-rules.json` ConvertFrom-Json 成功。
- 次: 実装ゲート R1 ペルソナレビュー。

## Iteration 3（2026-12-20）: 実装ゲート R1・完了記録

- 実装ゲート R1 を4ペルソナ（依頼者・アーキテクト・QAリード・セキュリティ）で分離サブエージェント審査。
  全員 **承認**（[重大]0 / [警告]0、審査方式: 分離:可・サブエージェント審査）。
  - 依頼者: Retro 残余改善の網羅と当初価値（数値非依存・自動入庫なし・ゲーム非依存・証拠）の非回帰を確認。
  - アーキテクト: 層境界（DAG 不変）、`run_cli` の env/stdout/後始末、一時ファイル安全書込、公開 API 後方互換、spec/design 同期を確認。
  - QAリード: 追加14テスト/18ケースの境界連動・原因含有入力・偽の緑なし、既存表明の維持、301 passed 再実行を確認。
  - セキュリティ: 独立プローブで既定 env 秘密非継承、1 MiB ちょうど/超過・無限出力の早期終了とスレッド残留なし、大 stderr ドレイン、ハードリンク先不変、置換失敗時の残骸なしを再実測。
  - 結果は `docs/loop/scenario-engine-board.md` の判定ログに記録。
- 残余 [提案] の軽微整理: `docs/design/generation-pipeline.md` のモジュール要約に `write_work_config` / `STDOUT_BYTES_MAX` を追記。
- 最終検証: `verify.ps1` → `inspectionStatus=passed`（**859 passed**、ruff check/format/mypy OK）。
  `review-architecture.ps1 -FailOn warning` → Tier1 0 / exit 0。`test_generation.py` 287 + smoke 14 = 301 passed。
  `pool_demo.py` / `story_demo.py` → DEMO OK。`docs/architecture-rules.json` ConvertFrom-Json 成功。
- Retro: `docs/loop/generation-hardening-retro.md`。cost: `docs/loop/cost/runs/generation-hardening__20261220-140743.json`。
- 閉loop: 完了条件を満たした。2026-12-20 にユーザーが閉loopを承認（「承認」）したため、
  `docs/loop/generation-hardening.md` の frontmatter を `status: approved→done` に更新した（閉loop）。

LOOP_DONE
