---
name: agent-ops-index
description: Routes agents to the correct docs, rules, and skills by task type. Use when the user is unsure which doc to read, asks for the canonical source by work type, or needs a follow-up docs pointer after a code change. Do not use merely because a session started. Core skill — always distributed.
metadata:
  triggers:
    - どの docs を読めば
    - 作業種別の正本
    - どこを読むか
    - 何を読むべき
---

<!-- 出典: マルチテナント SaaS 還流 (2026-09-07)。2026-09-08 optional 化・表緩和 -->
# Agent Operations Index（作業ルーティング）

**重複防止**: 手順の全文は各正本にのみ書く。本スキルは「どこを読むか」の索引。  
**発火ポリシー（統一）**: 本スキルは自動発火しない（セッション開始・通常作業では起動しない。迷ったとき・明示依頼のときだけ）。スキル全体の発火型は次の3型に統一する。

| 型 | 発火条件 | 例 |
|----|----------|----|
| 明示のみ | 明示依頼・キーワード指定時のみ | 本スキル、`loop`（「ループ開始／再開」） |
| 条件自動 | 明示条件を満たすときだけ自動発火。それ以外は通常手順 | `swarm`（複数領域並列の規模条件を満たすときのみ。単一ファイルの小修正では発火しない） |
| 対象複合 | 対象＋目的の複合条件を満たすときのみ | `metacognitive-revision`（単独の「検証して」「レビューを反映して」では発火しない） |

発火判定の正本は各スキルの `description`。frontmatter の `triggers:` は目安メモでランタイムは解釈しない（`swarm` 参照）。

プロジェクト開始時に下表の**該当行だけ**パスを AGENTS.md / 実フォルダに合わせて埋める。未採用の行は削除するか「N/A」。未記入は「プロジェクトで未確定」と案内し、推測で埋めない。

## 使い方（迷ったとき）

1. プロジェクト概要・用語の正本を1つ開く（分かっている場合はスキップ）
2. 下表で作業種別の正本を開く（無い行はスキップ）

## 作業種別 → 正本（雛形・必要な行だけ使う）

| 作業 | 正本の置き場（プロジェクトで確定） |
|------|-------------------------------------|
| 言語規約 | `.agents/rules/` + coding standards docs |
| アーキテクチャ境界 | architecture rules / architecture docs（採用時） |
| API | API 設計（OpenAPI 等）。ゲートウェイ TIPS は構成時のみ・案件 notes |
| フロント API 呼び出し | フロントの API クライアント規約（あれば） |
| フロント UI（二重送信等） | UI パターン docs / `frontend-submit-guard`（採用時） |
| テスト設計（組み合わせ） | `skills/cause-effect-graph` + 決定表テンプレ（採用時） |
| 状態機械・不変条件の形式検証 | `skills/alloy`（採用時・`harness-alloy` 必須） |
| テスト実行 | testing workflow / AGENTS の検証コマンド |
| デプロイ | deploy docs |
| タスク | task workflow / `docs/tasks` 等 |
| docs 作成・配置 | docs SSOT 原則（正本1つ・同変更） |
| 構文検索・影響範囲（呼び出し網羅） | `skills/ast-grep` + `skills/scip-code-intelligence` |
| リンク切れ | doc freshness harness（検出）→ 採用時は fix-markdown-links（決定論修正） |
| 実装後の関連 docs 内容 | `skills/sync-related-docs` → リンク検証 |
| docs のみ変更 | 対象 SSOT → 相対リンク・パス検索（全文スキャン） |
| 本人との認識合わせ（図解・ホワイトボード） | `skills/alignment-whiteboard` |
| 調査（何を読むべきか未確定） | 調査メモ＋未決事項の台帳化（`decision-records` 未決台帳・採用時） |
| リリース | release 手順 / `phases/release` |
| 指摘の取り込み（仕様書・設計書・コード・文書） | `skills/metacognitive-revision`（採用時。対象複合条件のみ。単独「検証して」は対象なしでは発火しない） |
| 指摘メモ（RV）の反映（シナリオ本文・台帳） | `skills/review-integrator`（採用時。`docs/reviews/items/` の RV 指摘があるときのみ） |
| セキュリティ監査（OWASP・認証／認可／外部入力） | `skills/security-review`（採用時） |
| Kilo へのサンドボックス委譲 | `skills/kilocode-cli`（採用時。Kilo への委譲時のみ。ローカル作業では使わない） |
| 規約チェック依頼 | `skills/implementation-format-check`（採用時） |

新規 skill を追加するときは、この表の該当行を**同じ PR で**更新する（表と skill の食い違い防止）。

## コード変更後（1行）

アプリ本体またはテストを編集したら、プロジェクトの **testing workflow** に従う。

## Rules / Skills / 長文 docs の役割

| 層 | 役割 |
|----|------|
| always-on rules | 短い強制ガードレール |
| glob / 条件付き rules | 該当ファイル編集時の詳細 |
| skills | 手順書・スキャン脚本 |
| agent / architecture docs | 背景・パターン・長い説明 |
| notes（ナレッジ） | 案件アーキ依存の TIPS。常時 rules にしない |

索引に手順を複製しない。正本へのリンク（またはパス）だけを更新する。

## 呼称の分離（同名フォルダ）

`tools/agent/` という同名フォルダが2つあるため、文脈で区別する（本節では誤認防止のためファイル名だけで示す）。

| 呼称 | 中身 | 例（ファイル名） |
|------|------|----|
| ライブラリ運用側のフォルダ | 本リポの自己検証・配布スクリプト（非配布） | `self-check.ps1`、`init-project.ps1` |
| プロジェクト側のフォルダ | 配布済みハーネス（各プロジェクト） | `verify.ps1`、`session-brief.ps1` |

他スキル本文の検証スクリプト参照はプロジェクト側を指す。本リポで検証するときはライブラリ運用側の自己検証スクリプトを使う。
