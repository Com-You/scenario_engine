# Loop Iterations: residual-hardening

自律ループの反復ログ（記録面）。制御面のスペックは `docs/loop/residual-hardening.md`。

## 開始（2026-12-20）

- ユーザー指示「閉じて次の作業へ」を受け、`sample-game-hardening` を閉じた後に開始。
- 出所: `docs/loop/generation-hardening-retro.md` / `docs/loop/sample-game-hardening-retro.md` の残余 [提案]。
  実 opencode CLI の deny 手動確認と Playwright 導入は依存追加・有料 API の人間ゲートのため対象外。
- 開始時検証: `verify.ps1` → `inspectionStatus=passed`（899 passed）。`review-architecture.ps1 -FailOn warning` → Tier1 0 / exit 0。

## Iteration 1（2026-12-20）: src 修正

- 実装担当サブエージェントが `src/scenario_engine/generation/llm_cli.py` と `src/scenario_engine/sample_game_export.py` を修正:
  - `run_cli`: ドレイン join 後に `is_alive()` を判定し、未完了なら `GeneratorError("CLI の出力を読み切れませんでした")`
    （既存の timeout / 出力超過 / UTF-8 不正 / 非0終了を優先）。後始末は現行どおり。明示 `env` は許可リストを
    通さずそのまま渡す契約を docstring で注意喚起。
  - `load_part1_story`: `read_bytes` 前に `stat().st_size` を判定（超過は `ValueError`）。読込時の再確認は維持。
- 進行役が `docs/design/generation-pipeline.md` / `docs/spec/generation-pipeline.md` /
  `docs/design/part1-sample-game.md` を同期。
- 検証（実装担当）: ruff/format/mypy OK、`test_generation.py` + smoke + `test_sample_game_export.py` 339 passed。
  一時プローブで孫プロセスによるパイプ保持→`GeneratorError`、`read_bytes` 禁止下でも 1 MiB+1 が `ValueError` を確認。

## Iteration 2（2026-12-20）: 独立テスト

- 独立テスト担当（実装非参照）が回帰テストを追加:
  - `tests/test_generation.py` 287→289: 実 subprocess で孫プロセスが stdout を 6 秒保持 →
    `run_cli` が `GeneratorError`（`GeneratorTimeoutError` ではない）・sentinel 非含有。明示 env の
    非 allowlist キーがそのまま渡り、既定 env では渡らないことの対表明。
  - `tests/test_sample_game_export.py` 38→40: 既存 `priority` を `NaN` へ置換（parse_constant 経路を単独固定）、
    1 MiB+1 で `read_bytes` を不発化しても `ValueError`（`stat` 先判定の証明）。
  - `dom_wiring.test.cjs` 4→6: `game_data.js` / `styles.css` に `</script>` / `</style` なし、
    allowed[] に `sample_game_export` を指す抑止エントリなし。
- 検証: `verify.ps1` → `inspectionStatus=passed`（**903 passed**、ruff check/format/mypy OK）。
  `review-architecture.ps1 -FailOn warning` → Tier1 0 / exit 0。対象3ファイル 331 passed、dom_wiring 6 pass。

## Iteration 3（2026-12-20）: 実装ゲート・最終記録

- ペルソナ実装ゲート（分離:可・サブエージェント審査）: 依頼者・アーキテクト・QAリード・セキュリティの
  4名全員 **承認**（[重大]/[警告] 0）。QAリードは追加6テストが修正前実装で赤になることを確認し、
  セキュリティは独立プローブで有界待機・env 許可リスト・story 境界を再確認した。
- 残余 [提案]（非ブロッキング）: NaN の単独経路検知、join 回帰の時間余裕、dom_wiring の allowed 部分一致、
  実 opencode CLI の deny 手動確認、Playwright、ディレクトリ symlink 硬化。Retro に記録。
- 最終検証: `verify.ps1` → `inspectionStatus=passed`（**903 passed**、ruff check/format/mypy OK）。
  `review-architecture.ps1 -FailOn warning` → Tier1 0 / exit 0。
- Retro: `docs/loop/residual-hardening-retro.md`。cost: `docs/loop/cost/runs/residual-hardening__20261220-162333.json`。
- 閉loop: 完了条件を満たした。2026-12-20 にユーザーが「閉じる許可も複数のサブエージェントでチェックして問題なければそのまま閉じて」と指示し、
  2名の読み取り専用監査（ループ規約/記録・検証/文書）が「閉loop可（条件付き OK）」と判定。指摘された README のループ列挙と
  resume-prompt の陳腐化を修正したため、`docs/loop/residual-hardening.md` の frontmatter を `status: approved→done` に更新した（閉loop）。

LOOP_DONE
