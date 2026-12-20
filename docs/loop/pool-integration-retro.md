# Retro: pool-integration

- 日時: 2026-12-19
- ループ: `docs/loop/pool-integration.md`（L4）
- 結果: 候補プールを WorldSimulator の日常会話へ非破壊で接続。verify 445 passed・architecture Tier1 0・両デモ OK・統合テスト 73 passed。4ペルソナの実装ゲート承認。

## うまくいったこと

- 選定を「提案者2名 → レビュー2名」の分離で行い、両提案者が独立に同じ結論（A案）を出した。
- spec/design/tasks の各ゲートでペルソナ審査を回し、[重大] を統合して潰した（spec は2周、design は2周＋再確認、tasks は条件反映）。
- 実装と独立テストを別ワーカーに分けた。テスト作成者は pool/world の実装を読まず、契約と golden だけから 73 テストを書いた。
- golden を統合前に取得し、pool=None の非破壊を固定値で表明した（定数ミラー回避）。

## 詰まったこと

- 各ゲートの周回が多く、同種の指摘（上限値の不一致、本文と追記の二重管理、`used_count`/`last_used` の iff）が複数回出た。
- architecture の部分一致分類により、層外ファイル（デモ・テスト）が何度も誤検出された（allowed[] が9件に）。
- RED-first の順序は取れなかった（実装が先行した回）。
- `verify.ps1` の format NG が担当外ファイル（design の Markdown コードブロック）で起きた。

## 改善提案（次回）

1. 上限値・型・例外・決定性のチェックリストを spec 起草時に通し、周回を減らす。
2. design/spec は追記節でなく本文を直接更新し、正を一意にする。
3. 層分類の上流改善（tests/scripts を層判定から除外）をハーネスへ還流する。
4. 実装とテストは同一波でなく「契約→テスト（RED）→実装」の順に置く。
5. Markdown 内のコードブロックも `ruff format` の対象になることを作業手順に含める。
