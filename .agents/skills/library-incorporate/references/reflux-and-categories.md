# 書き出し品質ゲート・カテゴリ判定・還流ゲート

## Step 0.5: 書き出し品質ゲート

本配属の前にバッチを機械検証する(欠落したまま統合しない):

```powershell
powershell -File library/harness/check-import-batch.ps1 -BatchDir import-knowledge/YYYY-MM-DD-<proj>
```

- **NG あり**: 修正をユーザーに返し、再検証まで Step 1 以降へ進まない
- **manifest 無し**: `doc-templates/import-knowledge-manifest-template.md` での作り直しを要求する
- 検証 OK でも還流ゲート・重複・無害化の対話確認は Step 2 で継続する

## Step 1: 格納ファイルの解析（カテゴリ・提案種別判定）

1. 対象フォルダ内の全ファイルを読む。`manifest.md` を候補一覧の正本とする(必須)
2. **提案種別（type）の判定**:
   - `type: reflux`（未指定含む）: 従来の現場知見・ルール・スキル還元。
   - `type: enhancement` / `bugfix`: ライブラリ自体の機能拡張・構造改善・不具合修正。
     - **例外規定（ロール境界フェンス緩和）**: `enhancement` または `bugfix` の場合に限り、既存コンテンツの直接編集、新規ファイル作成、ライブラリスクリプトの改修を許可する。
      - 本配属前に `tools/agent/self-check.ps1 -Strict` を実行し、`NG 0 かつ BWARN 0`（完全合格）であることを確認する。`[WARN]`(triggers空・本文500行超)は許容。
3. 各ファイルを以下の分類に判定する:

| 分類 | 判定基準 | 統合先 |
|------|----------|--------|
| **ルール追加** | 常時適用すべき規約・制約 | `library/rules/<種別>.md` |
| **スキル追加** | 特定タスクの手順書(SKILL.md 形式) | `library/skills/<名前>/SKILL.md` |
| **フェーズ追加** | 開発サイクルの特定フェーズの手順 | `library/phases/<名前>/SKILL.md` |
| **文書テンプレート追加** | 定型的な文書の雛形 | `library/doc-templates/<名前>.md` |
| **ドメイン知識追加** | 業界固有の用語・ルール・パターン | `library/domain/<業界>/<種別>.md` |
| **教訓追加** | 失敗パターン・成功パターンの蓄積 | `library/domain/<業界>/lessons.md` への追記(本文は lessons-delta 書式) |
| **ハーネス追加** | 検証・監査用スクリプト | `library/harness/<名前>.ps1` |
| **イメージ追加** | 汎用的な派生パターン（Dockerfile 例・タグ運用知見） | `docker/` 配下の examples 追記または README 追記 |

4. 分類できないファイルは「要確認」としてユーザーに質問する。
5. 還流ゲート相当の確認を各候補に行う(再利用性・環境非依存・新規性・無害化)。1つでも「いいえ」なら本配属せず報告する
6. **匿名化確認（無害化の一部）**: 顧客名・社内コードネーム・個人メール・実作品タイトル・製品専用 Path・テナント実名・ローカル実パスが本文・manifest・例示に無いこと。あれば除去するか本配属を拒否する（正本は `skills/knowledge` の匿名化表）
7. **重複スキャン**: `check-import-overlap.ps1` を実行する。OVERLAP は本配属前の必須ブレーキ（詳細は dedup-conflict.md）

## 配布先視点→正本視点の変換（enhancement / bugfix 受付時）

他プロジェクトで書かれた報告・パッチは配布先レイアウト（例: `tools/agent/...`）基準のため、そのまま適用しない。以下で正本化する：

1. パスは `library/structure.json` の `dest→src` 逆引きで正本パス（例: `library/harness/...`）に直す。配布先にしかない中間パスを含む unified diff は `git apply` できないため、hunk 単位で正本ファイルへ手当てする。
2. 「マスター削除済み」「本リポジトリで修正済み」等の主語は報告側視点として読み替え、受付側の前提（正本＝当リポジトリ）で検証する。
3. 変更パターンで `library/harness` を全文検索し、同型の報告漏れ（例: `simplified-char-scan.ps1` の `$skipDirRe`）を洗い出す。
4. 生成物（`library/mcp-server/bundled-harness/`）は手編集せず、正本修正後に `sync-bundled-harness.ps1` で再同期する。

## 前提条件

- 要: ライブラリ直下での実行（`tools/agent/self-check.ps1` は配布対象外のため、未導入の配布先では実行不可）。代替手段は無い（原本側の操作が前提）。
