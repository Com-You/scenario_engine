---
name: specify
description: 新機能・新システムの要件をヒアリングし、仕様書(spec)を作成する。実装前の要件整理時に使う。Use when gathering requirements or writing a specification before design and implementation.
triggers:
  - 新機能・新システムの開始時
  - specifyして
---

# 01-specify: 要件定義

## 目的
やること・やらないことを明確にし、レビュー可能な仕様書を作る。コードはまだ書かない。

## 入力
- ユーザーからの要望(口頭でも可)
- 既存の spec / docs(あれば)
- 発動条件の判定材料（旅程数・E2E要否・監査要否・分岐の複雑さ。該当時はatdd経由）

## 手順
1. **ヒアリング質問リスト**(未確認の項目だけ質問する):
   - この機能で達成したいことは何か?(目的・背景)
   - 利用者は誰か? 操作の流れは?
   - 明示的なスコープ外(今回はやらないこと)は?
   - 技術的制約(既存スタック、期限、外部連携)は?
   - 完了とみなせる状態は?(受け入れ基準)
   - **分岐・組み合わせが多い場合**: 入力条件(原因)と出力(結果)の組み合わせ、条件間の制約(排他・必須・排他結果)は何か?
2. `doc-templates/spec-template.md` をコピーして `docs/spec/<機能名>.md` を作成する。受け入れ基準は `acceptance-criteria-template.md` の表形式で書き、IDは `AC-01` からの連番とすること（自由記述のみの基準は残さない）。
3. 回答を埋め込む。**推測で書いた箇所には「(仮)」を付け、質問事項として末尾に列挙する。**
4. 分岐が3条件以上または制約が絡む場合は `skills/cause-effect-graph` を適用し、`doc-templates/cause-effect-graph-template.md` / `doc-templates/decision-table-template.md` でグラフと決定表を作成して spec に添付する。仕様不備が見つかれば spec へフィードバックする。
5. ステータスを `draft` にしてユーザーへ提示する。

## 成果物
- `docs/spec/<機能名>.md`(ステータス: draft)

## ゲート
- ユーザーがレビュー → 指摘 → 修正を繰り返す
- ユーザーが承認したらステータスを `approved` に更新。**approved 前に次フェーズ(design)へ進まない**

## 次のアクション（次の一言）
要件定義が完了しました。承認いただける場合は「**designして**」とお伝えください。発動条件（atdd SKILLの判定表）に該当する場合は「**atddして**」を経由します（非該当はBトラック直行）。
