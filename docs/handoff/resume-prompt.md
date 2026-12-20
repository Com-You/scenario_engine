# 引き継ぎプロンプト（新セッション用）

新しいセッションに下のブロックをそのまま貼る。状態は 2026-12-20 時点
（generation-pipeline・generation-hardening・part1-sample-game・sample-game-hardening・residual-hardening は閉loop済み、part1-sample-game-rework は閉loop承認待ち）。

```text
AGENTS.md を読み、このプロジェクト（scenario-engine / フォルダ「検証」）の続きを L4 ループで進めてください。

## 現在の状態（2026-12-20 時点）
- 検証: powershell -File tools/agent/verify.ps1 → inspectionStatus=passed（910 passed）。
  review-architecture.ps1 -FailOn warning → Tier1 0 / exit 0。
- 完了済み（docs/loop/ と docs/tasks/ に記録）:
  - M1-core（候補プール・条件評価・選択）: docs/tasks/m1-core/
  - M2 ストーリービート層: docs/spec/story-layer.md, docs/design/story-layer.md, docs/tasks/story-layer/
  - m2-hardening: docs/loop/m2-hardening.md
  - pool-integration（候補プールの WorldSimulator 統合）: docs/loop/pool-integration.md
  - generation-pipeline: Task 201〜205 done、実装ゲート 4ペルソナ承認（R2）、閉loop済み（status: done）。
    Retro: docs/loop/generation-pipeline-retro.md、cost: docs/loop/cost/runs/generation-pipeline__20261220-134028.json。
    iterations: docs/loop/generation-pipeline-iterations.md（末行 LOOP_DONE）。
  - generation-hardening: run_cli 既定 env・stdout 1 MiB 有界捕捉・一意一時ファイル＋os.replace・境界テスト補強。
    4ペルソナ実装ゲート R1 承認（[重大]/[警告]0）、閉loop済み（status: done）。
    Retro: docs/loop/generation-hardening-retro.md、cost: docs/loop/cost/runs/generation-hardening__20261220-140743.json。
    iterations: docs/loop/generation-hardening-iterations.md（末行 LOOP_DONE）。
  - part1-sample-game: scenario-engine の1部データから単一HTMLのサンプルゲーム
    「鉄屑の戦記 第1部 日本一編」を作成（sample_game/part1_japan1/dist/part1_japan1.html）。
    実装ゲート 4ペルソナ承認（R2、[重大]/[警告]0）、Retro/cost 記録済み、閉loop済み（status: done）。
    正本: docs/spec/part1-sample-game.md / docs/design/part1-sample-game.md、遊び方: sample_game/part1_japan1/README.md。
    iterations: docs/loop/part1-sample-game-iterations.md（末行 LOOP_DONE）。
  - sample-game-hardening: RULES の一本化、sample_game_export の層宣言、外部参照検出・story 境界、
    DOM 結線の静的監査。4ペルソナ実装ゲート承認（[重大]/[警告]0）、閉loop済み（status: done）。
    Retro: docs/loop/sample-game-hardening-retro.md、cost: docs/loop/cost/runs/sample-game-hardening__20261220-155709.json。
    iterations: docs/loop/sample-game-hardening-iterations.md（末行 LOOP_DONE）。
  - residual-hardening: run_cli のドレイン join 未完了検出・明示 env 注意喚起・load_part1_story の stat 先判定・
    DOM 監査拡張。4ペルソナ実装ゲート承認（[重大]/[警告]0）、閉loop済み（status: done）。
    Retro: docs/loop/residual-hardening-retro.md、cost: docs/loop/cost/runs/residual-hardening__20261220-162333.json。
    iterations: docs/loop/residual-hardening-iterations.md（末行 LOOP_DONE）。
  - part1-sample-game-rework: サンプルゲームを「5日間の大会キャンプ」へ全面再設計
    （舞台・場面遷移・NPC直接クリック・ミニマップ・タイプライター・効果音・試合3回（作戦/タイミング/
    関係値サポート）・章ディレクター・決断・後日談/称号/コレクション・save/load v2）。基盤と data は不変。
    4ペルソナ実装ゲート承認（[重大]/[警告]0。R1 の指摘は並行セッション分の整理コミットと dom_wiring 拡張で解消）。
    Retro: docs/loop/part1-sample-game-rework-retro.md、cost: docs/loop/cost/runs/part1-sample-game-rework__20261220-185529.json。
    iterations: docs/loop/part1-sample-game-rework-iterations.md（末行 LOOP_DONE）。
    loop-spec は status: approved のまま（**閉loop承認待ち**。人間承認後に status: done へ）。
- 保留:
  - シナリオ仕上げ: M1〜M15 一巡済み（docs/tasks/scenario-polish/iterations.md・roadmap.md）。
    残りは再検討条件付き保留（M11b データ適用、L-1 variant 回避、time タグ拡充、累積レビュー予約項目）。
- 1部 beat pack: data/part1_story.json（16 beats、勝利/敗北エンディング）。
- git: ルートはローカル git 管理（main）。push はしない。

## 進め方（このプロジェクトのルール）
- 承認が必要な箇所は docs/loop/scenario-engine-board.md のペルソナボード
  （依頼者・アーキテクト・QA・セキュリティ）をサブエージェントでレビューさせ、承認を得て進む。
- 作業単位ごとに docs/loop/ のループ記録と docs/tasks/ のチケットを更新する。
- 変更後は必ず verify.ps1 を実行する（Windows + PowerShell 5.1、python は 3.13、.venv は無し）。
- 実装とテストは別サブエージェントに分ける。テストは実装を読まず契約から書く。
- allow_* は全て false（commit / push / 依存追加は人間ゲート。ローカル commit は都度ユーザー許可に従う）。
- 日本語を含む JSON・PS ファイルの編集後は ConvertFrom-Json / 読み戻しで妥当性を確認する。
- 注意: tools/agent/review-architecture.ps1 はローカル修正済み（モジュール探索パスと
  UTF-8 読み込み）。ライブラリ同期で戻る可能性があるため、動かない場合は同じ修正を再適用する。

## 最初にやることの推奨
1. 上記の検証を再実行して現状を確認する。
2. part1-sample-game-rework の閉loop承認を求め、承認後に docs/loop/part1-sample-game-rework.md の
   frontmatter status を approved→done に更新する（「ループ再開」では閉loop待ちに分類される）。
3. 次に進める作業をユーザーに選ばせる（サンプルゲームのさらに先の作り込み、シナリオ仕上げの
   保留項目、generation 残余 [提案] の硬化、別テーマ）。
```
