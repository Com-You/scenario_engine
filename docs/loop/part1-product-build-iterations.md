# Loop Iterations: part1-product-build

自律ループの反復ログ（記録面）。制御面のスペックは `docs/loop/part1-product-build.md`。

## 開始（2026-12-20）

- ユーザー指示「骨格じゃないで本気で製品版レベルでやってください」を受けて開始。
- 前提: scenario-engine 基盤は正本。ゲーム層とゲーム専用コンテンツを作り込む（基盤データ `data/*.json` は変更しない）。
- 開始時検証: `verify.ps1` → `inspectionStatus=passed`（910 passed）。`review-architecture.ps1 -FailOn warning` → Tier1 0 / exit 0。
- Iteration 1: 製品版レベルの定義と企画を詰めるため、3つの企画サブエージェント（システム/世界の生きた感・物語/コンテンツ量・体験/UI）を並列起動。
  3案を統合して `docs/spec/part1-product.md`（AC-P1〜P11）と `docs/design/part1-product.md` を起草。
- Iteration 2: 設計ゲート（分離:可・サブエージェント審査）を R1〜R4 で実施。依頼者・アーキテクト・QA・セキュリティの
  [重大]/[警告]（アーク人数、エンディング算術、witness/knowMask の分離、同一 tick の冪等、ctx 規約、メタの所在とキー集合、
  到達可能性レシピ、コンテンツ計測、外部入力検証契約、state v3 キー集合 等）を順次修正し、4ペルソナ全員承認。
- Iteration 3: 実装を6担当（エンジン v3 / コア・コンテンツ / キャスト・コンテンツ / エンディング・コンテンツ / UI / Python 7資産化）に
  分離して並列実施。コンテンツは約2.5万字超（cast 8,116字・endings 6,016字・core 追加約5,700字）、エンディング22件、
  後日談カード16件、vignette 8本、追加場面29本（既存33と合わせ62場面）。UI は表情・関係マップ・キャラ詳細・日記/噂・
  ギャラリー・設定・バックログ・段階エンディング・試合演出・複数セーブ・モバイルタブを実装。
- 進行役の結合確認: 単一HTML（7資産・約695 KB）を実ブラウザで操作（タイトル→開始→朝ボード→章カード→16 Beat→
  舞台 NPC 実クリック交流→ギャラリー22枠→設定）し、コンソールエラー0。Node の通しプローブで最終戦（サポート発動）→
  勝利エンディング→後日談カードまで到達。日記/噂にキャラ ID が出る問題を修正（engine/UI 両方）。
- Iteration 4: 独立テストを v3 契約へ全面更新（engine 95・world 3・dom_wiring 15・export 60）。
  テストが検出した契約不一致（ビット順・スロット型・旧 v2 セーブ移行・後日談カード・メタ検証・コンテンツ量・dist 陳腐化・
  到達可能性レシピが公開 API でない・bad 系フラグの生産経路なし）を、エンジン/コンテンツ/UI の修正と design の明確化で解消。
  導出フラグ（燃え尽き・孤立・部の亀裂）を追加し 22 エンディングすべてを公開 API のレシピで到達。
- 実装ゲート R1: セキュリティ=条件付き（保存時 128 KiB 検査）→ UI 修正、依頼者=条件付き（ブラウザ証跡・README）→
  実ブラウザで セーブ→再開・試合・バックログ・ギャラリー・設定・エンディング演出・メタ永続を確認し README/用語集を更新、
  アーキテクト=条件付き（dist 陳腐化・mergeMeta の既知 ID）→ 再ビルド＋`mergeMeta` の `known` フィルタ実装、
  QA=差し戻し（レシピ・bad 系）→ 公開 API レシピ化＋導出フラグで解消。
- 最終検証: `verify.ps1` → `inspectionStatus=passed`（924 passed、ruff/format/mypy OK）。
  `review-architecture.ps1 -FailOn warning` → Tier1 0 / exit 0。Node engine 95 / world 3 / dom_wiring 15、
  Python 63。実ブラウザ確認済み。
