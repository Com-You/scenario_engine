---
name: design
description: approved な spec を受け取り、技術設計書(方式・API・DB)を作成する。実装前の設計フェーズで使う。Use after a spec is approved to create the technical design document.
triggers:
  - spec 承認後
  - designして
---

# 02-design: 設計

## 目的
spec を実現する技術的なやり方を決め、レビュー可能な設計書にする。コードはまだ書かない。

## 入力
- `docs/spec/<機能名>.md`(ステータス: **approved** のみ)
- 既存コード(影響範囲の調査用)
- atdd経由の場合は受け入れ例・受け入れテスト（atdd SKILLの産物）

## 手順
1. 既存コードを調査し、変更・追加が必要なモジュールを特定する。
2. `doc-templates/design-template.md` をコピーして `docs/design/<機能名>.md` を作成する。`## 受け入れテスト設計` 節にE2E範囲・実行コマンド・非対象の理由を記入すること。
3. 記入する:
   - 方式決定(選択肢比較が要るものは `doc-templates/adr-template.md` で ADR も記録)
   - API 一覧(メソッド / パス / リクエスト / レスポンス / 認証要否)
   - DB スキーマ変更(テーブル / カラム / インデックス)
   - 影響範囲とリスク
4. 業務ロジックに複雑な分岐・組み合わせがある場合は `skills/cause-effect-graph` を適用し、原因結果グラフと決定表(`doc-templates/cause-effect-graph-template.md` / `doc-templates/decision-table-template.md`)を作成して design に添付する。spec 段階で作成済みなら設計の観点で精緻化する。
4b. 設計対象に状態・遷移・不変条件（状態機械）が含まれる場合は、`alloy` スキルでモデル検査を行う（任意）。
    - 前提確認: `harness-alloy`＋`docker-harness` が未導入なら先に導入する（未導入時の実行は exit 3 で導線が出る）。
    - モデル作成: design と同階層に `docs/design/<機能名>.als` を作る（複数ある場合は用途名接尾辞）。定型は `alloy スキルの scripts/state-machine.als.tmpl`、追記実例は `alloy スキルの references/cycle-usage.md`。
    - 実行: `powershell -File tools/agent/alloy/run-alloy.ps1 <モデル>.als`（コマンドごとに `-Command` 指定）。全run SAT／全check UNSAT を目指す。
    - 記録: design 文書に「モデル検査」節を作り、モデルパス・実行結果・実行日を残す。
    - 未接続・反例が出たら: まずモデルを疑い、モデルが正しければ設計を見直す。詳細手順は `alloy スキルの SKILL.md`。
5. 重要な判断(フレームワーク機能の採用、データモデル、外部依存)は必ず ADR として残す。
6. ステータス `draft` でユーザーへ提示する。

## 成果物
- `docs/design/<機能名>.md`(ステータス: draft)
- 必要に応じて `docs/adr/ADR-xxxx.md`
- 状態機械ありの場合: `docs/design/<機能名>.als`＋design 文書内の「モデル検査」節

## ゲート
- ユーザー承認で `approved`。**approved 前にタスク分解へ進まない**

## 次のアクション（次の一言）
設計が完了しました。承認いただける場合は「**tasksして**」とお伝えください。tasks直前atddに該当する場合は「**atddして**」を経由します。
