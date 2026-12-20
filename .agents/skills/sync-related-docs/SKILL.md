---
name: sync-related-docs
description: Finds and updates related documentation after code, infra, or script changes (paths, secrets, checklists, SSOT references). Use when the user asks to update related docs, sync documentation after a change, or when docs may be stale after a move.
metadata:
  triggers:
    - 関連ドキュメントを同期
    - 関連 docs を更新
    - 内容が古い docs
    - 変更後のドキュメント同期
---

<!-- 出典: マルチテナント SaaS 還流 (2026-09-07) -->
# 関連ドキュメントの同期（コード変更後）

リンク切れ修正（パス解決）とは別。**パスは正しいが内容が古い**ドキュメントの洗い出しと更新。

**境界**: 鮮度の機械検査・「陳腐化してない?」「実装とずれ」は `skills/agent-usage`（→ freshness / 意味点検）。本スキルは**特定のコード／インフラ変更のあと**、影響 docs を種別マトリクスで直す作業。

## When

- インフラ / スクリプト / 設定の正本が移った
- パス再編・パッケージ化・シークレット外部化の実装完了直後
- ユーザーが関連ドキュメント更新を依頼したとき
- タスク完了チェックに「docs 更新」があるとき

## 必須ワークフロー

```
1. 変更の種類を分類（下表）
2. 影響ドキュメントを列挙（grep + 索引）
3. 内容を更新（完了済み履歴チケットは原則触らない）
4. 新規正本・example・README を整合
5. リンク検証（freshness で検出 → 採用時は fix-markdown-links で決定論修正。MANUAL は残す）
6. 完了報告
```

対象は主に `.md` / rules / スキル文書。コード未変更ならテスト再実行は不要。

## Step 1: 変更種別

| 種別 | 典型トリガ | 優先して見る docs |
|------|-----------|-------------------|
| D1 シークレット・認証 | パスワード外部化、KV キー名変更 | 環境構築、runbook、セキュリティ、スクリプト README |
| D2 スクリプトパス | `scripts/` 再編 | デプロイ手順、scripts README、関連タスク |
| D3 インフラ | IaC param 化、モジュール追加 | リソース構築、インフラ README、運用設計 |
| D4 API / 振る舞い | ハンドラ・Service 変更 | 仕様、API 設計 |
| D5 フロント手順 | env・認証・ホスティング | frontend docs、ローカル開発 |
| D6 エージェント規則 | ワークフロー変更 | rules、skills、agent docs |

複数に該当する場合はすべての行を対象にする。

<!-- 出典: 文書・エージェント運用還流 (2026-11-03) -->

## Step 2.5: 本文パターンによる陳腐化検出（freshness との役割分担）

パスが正しくても本文が古い（旧サービス名・obsolete ホスト名・移行完了後の TODO 等）はリンク検査では見つからない。役割分担:

- **freshness（`check-doc-freshness.ps1`）**: リンク切れ・日付・鮮度の機械検査
- **stale scan（本ステップ・本文パターン）**: 「この表現が出たら古い」パターンの本文走査

やり方: パターンを設定 JSON に列挙（`regex`＋severity: warn/error。秘密リテラルをパターンに書かない。プレースホルダのみ）し、grep でヒット確認する。ヒット時は分類してから直す（自動修正は決定論的リライトのみ。存在しない遷移先は MANUAL のまま残す）。自動化は harness への採用時まで手動 grep 運用。

## Step 2: スキャン

- 旧正本表現・旧パス・固有の移行前キーワードを grep
- 完了済みタスク・調査 archive は**履歴** — 原則更新しない（意図的残存は報告のみ）
- pending タスクは新正本に合わせて更新してよい

## Step 3: 更新ルール

1. **正本は1つ** — 新しい場所を明示し、旧「ここが正本」記述を消す
2. **秘密値を docs に書かない** — ファイル名とキー名だけ
3. **チェックリスト・連鎖手順**を新正本に合わせる
4. **索引 README** を必ず更新する
5. **example / gitignore** — 実値は ignore、テンプレにキー説明
6. **skills / rules** — 手順が変わったら追随
7. タスクの完了チェックに触った docs 一覧を残す

## 完了報告

更新したファイル一覧、触らなかった履歴パス、残る古い記述（許容理由）を短く報告する。
