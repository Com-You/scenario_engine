---
name: implementation-format-check
description: Audits code and task changes against project coding standards (typing, exceptions, API contracts, tests). Use when the user asks for format review, standards check, or after completing a backend task. Skip checklist rows that do not apply to the project's architecture.
metadata:
  triggers:
    - 実装フォーマット
    - 規約チェック
    - 規約準拠
    - ルール準拠か
    - フォーマット監査
---

<!-- 出典: マルチテナント SaaS 還流 (2026-09-07)。2026-09-08 該当時スキップ明示 -->
# 実装フォーマットチェック

プロジェクト規約に対する監査。正本は `.agents/rules/` と coding standards docs。  
**ユーザーが修正を依頼するまでコードは変えない**（このスキル単体の既定）。

## When

- 「規約チェック」「実装フォーマット」「ルール準拠か」と依頼されたとき
- バックエンドタスク完了直後の確認（ユーザーが求めたとき）

## How

1. 対象 diff / 新規ファイルを特定する
2. 下記チェックリストを **OK / 部分 / NG / N/A** で判定する
3. **プロジェクトに無い層・慣習は N/A**（Gateway/Repository が無いのに NG にしない）
4. NG は **パス + 根拠ルール + 修正方針** を書く
5. 総合判定を1段落で出す

## Checklist（項目は該当時のみ）

### 1. 配置・レイヤー（レイヤード構成のとき）

- ビジネスロジックはコア／ドメイン層。デプロイ用コピーや生成物を手編集していない
- HTTP 等のエントリは薄い（パース + 安全実行）。DB・詳細ログを置いていない
- ユースケースは外側依存を注入。プロジェクトの DI 慣習に従う

### 2. 言語形式（プロジェクトの言語 rule に従う。以下は Python 例）

- 型ヒントあり。古い書き方を避け、現行の表記に合わせる
- `Any` / `any` は原則禁止（使うなら理由）
- 外部入出力はスキーマ（Pydantic / Zod 等、プロジェクト標準）
- Docstring / JSDoc はプロジェクト rule に従う
- 裸の広例外握りつぶし・デバッグ print 禁止

### 3. API / コントラクト（API があるとき）

- 設計書（OpenAPI 等）が正本。実装後に定義を合わせない
- フロント都合でバックエンド仕様を変えていない
- レスポンス形はプロジェクトの DTO／ラップ方針に従う
- ゲートウェイ付き構成なら、構成時 TIPS（notes）を参照。固定パスを前提にしない

### 4. マルチテナント（該当時）

- 参照クエリにテナント条件がある（書き込み自動注入があっても読み取りは明示）
- 検索インデックス等への書き込みにテナント境界がある

### 5. テスト・タスク完了

- プロジェクト指定の実行環境でテスト（例: venv / 指定ランナー）
- 前回結果と比較して FAILED/ERROR 増加なし（件数固定合格は使わない）
- 新例外ならプロジェクトの例外カタログ方針に従う（無ければ N/A）
- タスク: 完了チェック、サマリー、docs 更新要否

### 6. テストコード

- 境界・例外・組み合わせ（2条件以上は決定表）
- システム境界の外側だけモック
- 検知力自己確認（`.agents/rules/testing-detection-power.md`）

## Report template

```markdown
## 総合
（1段落）

## 明細
| 項目 | 判定 | 根拠 |
|------|------|------|
| ... | OK/部分/NG/N/A | ... |

## 修正方針（NG のみ）
- path — 何をどう直すか
```
