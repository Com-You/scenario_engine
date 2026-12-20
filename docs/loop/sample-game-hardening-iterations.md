# Loop Iterations: sample-game-hardening

自律ループの反復ログ（記録面）。制御面のスペックは `docs/loop/sample-game-hardening.md`。
正本: `docs/spec/part1-sample-game.md` / `docs/design/part1-sample-game.md`。
Retro の出所: `docs/loop/part1-sample-game-retro.md`。

## 開始（2026-12-20）

- ユーザー指示「サンプルゲームの残余はやってください」を受けて開始。
- 前ループ `part1-sample-game` はユーザー承認（「完了でよいです」）で閉loop済み。
- 開始時検証: `verify.ps1` → `inspectionStatus=passed`（895 passed）。`review-architecture.ps1 -FailOn warning` → Tier1 0 / exit 0。
- 対象は Retro の残余 [提案]: (1) UI のルール定数共有、(2) `sample_game_export` の層宣言、
  (3) 外部参照検出の強化・`load_part1_story` の境界検証・DOM 結線の静的監査テスト。
  ブラウザ実操作の verify 自動化は playwright 等の依存追加が必要なため人間ゲートとし、静的監査＋手動/エージェント検証で代替する（理由を記録）。

## Iteration 1（2026-12-20）: 実装（定数共有・境界・層宣言）

- 実装担当サブエージェント2名を並列実行（テスト・docs は別担当）:
  - エンジン/UI: `engine.js` に `RULES`（15キー・frozen）を公開し内部参照化。`main.js` の複製定数
    （`WORK_BASE_PAY` / `WORK_PAY_PER_PRECISION` / `GEAR_COST` / `GEAR_MAX_LEVEL`）を削除し
    `engine.RULES` 参照へ（練習・休む・整備・バイト・ステータス表示・disabled 判定の数値リテラルを除去）。
  - Python/層宣言: `_EXTERNAL_REFERENCE_PATTERNS` にプロトコル相対（src/href/url()）を追加。
    `load_part1_story` に 1 MiB 上限・BOM 拒否・NaN/Infinity 拒否・過深ネスト拒否（例外種別は既存契約を維持）。
    `docs/architecture-rules.json` に `sample-game-export-isolation`（8エッジ）を追加し architecture exit 0 を確認。
    `game_data.js` の再 export は SHA-256 同一（差分なし）。
- 進行役: `dist/part1_japan1.html` を再ビルド（237,266 バイト）。実ブラウザで実クリック確認
  （練習→実力 20→29・体力 80→68、コンソールエラー0）。

## Iteration 2（2026-12-20）: 独立テスト

- 独立テスト担当（実装非参照）が回帰テストを追加:
  - `engine.test.cjs` 54→57: `RULES` の契約（frozen・15キー・値）、`RULES` から期待値を計算した
    練習/休む/整備/バイトの挙動一致、`main.js` にルール数値リテラルが無いこと。
  - `dom_wiring.test.cjs`（新規4）: `main.js` の `#id` 参照がすべて `index.html` に存在（動的 ID は
    根拠コメント付きで明示除外）、ビルド用 exact タグ4つ、`</script>`/`</style` 文字列なし、外部 URL なし。
  - `test_sample_game_export.py` 35→38: プロトコル相対 src/href/url()/@import の拒否と `url(#gradient)` の許可、
    `load_part1_story` の 1 MiB ちょうど/+1・BOM・NaN・過深・不存在（OSError）・壊れた JSON、
    `sample-game-export-isolation` の8エッジ。
  - `test_part1_sample_game_engine.py` は両 Node テストを parametrize で実行（失敗を握り潰さない）。
- 検証: `verify.ps1` → `inspectionStatus=passed`（**899 passed**、ruff check/format/mypy OK）。
  `review-architecture.ps1 -FailOn warning` → Tier1 0 / exit 0。`node --test` engine 57 / dom_wiring 4 pass。

## Iteration 3（2026-12-20）: 実装ゲート・最終記録

- ペルソナ実装ゲート（分離:可・サブエージェント審査）: 依頼者・アーキテクト・QAリード・セキュリティの
  4名全員 **承認**（[重大]/[警告] 0）。セキュリティは独立プローブで dist の外部参照/eval 系ゼロと
  境界検証を再確認し、QAリードは Node 61 pass・Python 40 passed を再実行した。
- 残余 [提案]（非ブロッキング）: NaN 拒否テストの分離性、`load_part1_story` の `stat` 先判定、
  HTML エンティティ表記の外部参照、dom_wiring の検査範囲、実 opencode CLI の deny 手動確認、
  playwright 等のブラウザ自動化は依存追加の人間ゲート待ち。Retro に記録。
- 最終検証: `verify.ps1` → `inspectionStatus=passed`（**899 passed**、ruff check/format/mypy OK）。
  `review-architecture.ps1 -FailOn warning` → Tier1 0 / exit 0（contracts=6, allowed=12）。
  `node --test` engine 57 / dom_wiring 4 pass。実ブラウザ再確認済み。
- Retro: `docs/loop/sample-game-hardening-retro.md`。cost: `docs/loop/cost/runs/sample-game-hardening__20261220-155709.json`。
- 閉loop: 完了条件を満たした。2026-12-20 にユーザーが「閉じる許可も複数のサブエージェントでチェックして問題なければそのまま閉じて」と指示し、
  3名の読み取り専用監査（ループ規約・検証/文書・成果物品質）を実施。指摘された文書陳腐化（README のループ列挙・spec の検証数値と
  dom_wiring コマンド・design のテスト方針/層宣言・resume-prompt・cost の件数表記）を修正し、問題なしと判断したため
  `docs/loop/sample-game-hardening.md` の frontmatter を `status: approved→done` に更新した（閉loop）。

LOOP_DONE
