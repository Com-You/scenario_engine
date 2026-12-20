---
name: knowledge
description: 開発中の質疑・確認・技術判断を docs/notes/ に日付付きナレッジとして記録し、重要なものはADRへ昇格提案する。ライブラリ還流時はマスターの import-knowledge/ へ候補を書き出す。Use when capturing technical Q&A, confirmations, or decisions during development, or when preparing library reflux batches into import-knowledge.
metadata:
  triggers:
    - ナレッジ記録
    - ライブラリに返す
---

# ナレッジ記録: 質疑・確認事項の資産化

## 目的
セッションをまたいで失われがちな「なぜそうしたか」「何を確認して確定したか」を、
検索可能なファイルとして蓄積する。将来の自分・他のエージェント・他プロジェクトが再利用できる状態を作る。

## 起動タイミング
- **明示**: ユーザーが「ナレッジ記録」「これをナレッジに残して」と言ったとき
- **暗黙(エージェントが自律判断)**: 次のような場面で記録を提案する
  - 質疑応答で技術的な方針・仕様が確定したとき
  - 実測値・ベンチマーク・エラー調査で新しい知見を得たとき
  - 「実は〜だった」という誤解の解消が起きたとき

## 手順
1. **内容の整理**: 今回確定したことを「質問・背景 / 結論 / 根拠」に分解する。確定していないものは status: draft とする
2. **書式**: `docs/templates/note-template.md` を複製し、`docs/notes/<YYYY-MM-DD>_<トピック名>.md` として保存する。トピック名は検索語になる短い名前(例: `2026-08-23_量子化と圧縮工程.md`)。**鮮度属性を決める**: 既定は `freshness: dated`＋`review-by` 6か月後。原理・落とし穴・判断根拠級のみ `freshness: evergreen`（理由1行を結論節に書く）
3. **反映先の特定**: 結論がコード・設定・ドキュメントの変更を要求するなら、その箇所を明記する(自動編集はしない)
4. **ADR昇格判定**: 後から参照される重大な設計判断なら ADR(`docs/templates/adr-template.md` → `docs/decisions/`)への昇格を提案する。ノートと ADR の使い分けは「ノート=知見の記録 / ADR=意思決定の公式記録」。提案時は台帳 `docs/decisions/PROPOSALS.md`（なければ作成。書式は本リポ `docs/adr/PROPOSALS.md` と同型の表）に1行追記（日付・主題・状態: 提案中・提案元リンク）し、採否決定時に状態を更新する（採用→ADRリンク／却下→理由）。放置提案は台帳の `dated` 見直し（6か月）で棚卸しする
5. **還流候補の記入**: 他プロジェクトでも通用する教訓があればノート内の「ライブラリ還流候補」節に書く
6. **原本への書き出し(inbox)**: ユーザーが「ライブラリに返す」「inbox に書く」「還流準備」などと言ったとき、または区切りで還流する合意があるとき、次を実施する(ここでは `library/` へ統合しない。本配属は受付側の `library-incorporate`):
   - **不具合・改善（推奨: 簡易還流）**:
     1. `docs/templates/bugfix-report-template.md`(元ネタは `library/doc-templates/`)を複製し、`import-knowledge/<slug>/report.md` として汎化して記入する（顧客名・コードネーム・秘密・専用パス・実作品名・個人メールを落とす。詳細は「匿名化」節。本文パスは正本基準 `library/...`）
     2. `powershell -File tools/agent/push-import-branch.ps1 -Target library -BatchDir import-knowledge/<slug> -Type <reflux|enhancement|bugfix> -Scope <rules|skills|tools|structure|docs> [-DryRun]` を実行する（`manifest.md` 自動生成＋`check-import-batch` 検証＋clone・配置・`reflux-*` push・後片付けまで自動。NGは解消して再実行）
     3. 出力された `gh pr create` コマンドでドラフトPRを作成する
   - **知識ノート還流（予備。オフライン・push不可時のみ。手順は簡易還流と同一形式）**:
      1. ライブラリルートを確認する(不明なら質問する)
     2. `import-knowledge/YYYY-MM-DD-<汎化スラッグ>/` を作り、本文を汎化して配置する（顧客名・コードネーム・秘密・専用パス・実作品名・個人メールを落とす。詳細は「匿名化」節）
     3. `docs/templates/import-knowledge-manifest-template.md`(元ネタは `library/doc-templates/`)をコピーして `manifest.md` を埋め、候補ごとに**還流ゲート4問をすべて「はい — 根拠」**にする
     4. 教訓なら `docs/templates/lessons-delta-template.md` に従い `domain/<業界>/lessons-delta.md` 等へ書き、manifest の本文パスから参照する
     5. **検証**: `powershell -File <ライブラリルート>/library/harness/check-import-batch.ps1 -BatchDir <バッチDir>` を実行し、NG を解消してから「取り込み可」と報告する。報告前に固有情報の残存を目視する

## 記録すべきもの / しないべきもの
| 記録する | 記録しない |
|---|---|
| 技術選定の確定事項と理由 | コードの説明で読めば分かること |
| 実測の**要約**(数値・結論・再現条件) | E2E/verify/テストの生ログ・PASS/FAIL 全表・一時ディレクトリ付き実行レポート |
| ツールの挙動・落とし穴・誤解の解消 | 秘密情報・認証情報(.agents/rules/security.md 参照) |
| ユーザーの制約・好みの明示 | 未確定の憶測(status: draft なら可) / タスク管理(`docs/tasks/` へ) |
| 汎化した手順・方針 | **固有情報**(下記「匿名化」を必ず守る) |

### 匿名化（notes / import-knowledge 共通・必須）
次は**書かない**。書く必要があるときはプレースホルダ（`{作品名}` / `{案件}` / `example.com`）に置き換える。

| 禁止 | 例（書いてはいけない） |
|---|---|
| 顧客・社名・社内コードネーム | 実プロジェクト名、社内略称 |
| 個人の実名・メール・社内 ID | コミット作者・担当者メール |
| 実作品タイトル・世界観固有語 | 小説・ゲームの正式タイトルを例示に使う |
| 製品 API Path・画面名・テナント実名 | `/api/...` の本番パス、実テナント ID |
| ローカル実パス・マシン名 | `C:\Users\実名\...`、社内ホスト名 |
| 秘密・鍵・接続文字列 | API キー、証明書、AccountKey |

還流バッチのフォルダ名は `YYYY-MM-DD-<汎化スラッグ>`（例: `2026-09-07-saas-gateway`）。コードネームや顧客名を付けない。出典ヘッダも「業界・アーキ種別 + 日付」のみ（例: `マルチテナント SaaS 還流 (2026-09-07)`）。

検証が通ったことの証跡は、タスクの受け入れチェック・スクリプト出力 JSON・CI ログに残す。notes は「そこから得た気づき」専用。受け入れに「結果を docs/notes に残す」と書かない(タスク分解時も同様)。

## 禁止
- 承認されていない設計変更をノート記録を口実にコードへ反映しない
- 1ノートに複数トピックを混在させない(検索性が落ちる)。別ファイルに分ける
- プロジェクト固有の文脈だけの内容を「還流候補」に入れない
- 上記「匿名化」表の固有情報を notes / manifest / 出典ヘッダ / 例示コードに残さない
- 還流候補をマスターの `library/` 配下へ直接書き込まない(`import-knowledge/` が inbox)
- `*-e2e.md` や `Validation Report` 形式で notes に実行結果をダンプしない

## 前提条件

- 要 `harness-push-reflux` パック（配布先 `tools/agent/push-import-branch.ps1`）。未導入時は配布漏れ（init-project で再配布）。
