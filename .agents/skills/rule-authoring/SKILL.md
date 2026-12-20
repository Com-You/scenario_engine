---
name: rule-authoring
description: ユーザーとの対話を通じて、新しいコーディング規約・ルール・文書テンプレート(元ネタ)を作成する。Use when creating or extending coding rules, conventions, or document templates via interview.
metadata:
  triggers:
    - ルール作成
    - 規約を追加して
    - ルールの元ネタ
---

# ルール作成メタスキル

## 目的
LLM がユーザーに質問しながら、新しい rules / doc-templates を既存元ネタと同じ品質・形式で作成する。
「ライブラリへの元ネタ追加」と「プロジェクト固有ルールの作成」の両方に対応する。

## 手順

1. **現状把握**
   - 既存の `.agents/rules/`・`doc-templates/` を読み、作ろうとしているものと重複・矛盾がないか確認する
   - 作成先を判定する(不明なら質問):
     - 元ネタ → このライブラリの `library/rules/` または `library/doc-templates/`(CATALOG.md も更新)
     - プロジェクト固有 → プロジェクトの `.agents/rules/`(AGENTS.md の詳細ルール一覧にも追記)

2. **インタビュー**(未確定の項目だけ質問。一度に全部聞かず、テーマごとにまとめる)
   - 対象: 言語 / フレームワーク / バージョン
   - ツールチェーン: linter / formatter / 型チェッカー / テストランナー
   - 決め事: docstring スタイル、エラー処理方針、ディレクトリ構成、命名以外の特別規約
   - 既定値を提案し「これでよいか」確認する形にすると答えやすい

3. **執筆ガイドライン**(既存元ネタと同じ基準)
   - **モデルが標準で守れることは書かない**(命名規約の列挙、基本構文など)。プロジェクトとしての「選択」だけを書く
   - 未確定項目は【要編集】+ 具体例を併記
   - 1ファイル = 1トピック。既存 `.agents/rules/*.md` の見出し構成(セクション + 表 or 箇条書き)に合わせる
   - コード例は最小限で、実際に動く形で書く(few-shot 例示の乱用は機械的模倣を誘発するため禁止)
   - 既存ルール(.agents/rules/security.md 等)と重複する内容は参照に置き換える

4. **コンテキスト品質基準**(agent-usage スキルと同一の基準。作成・追記の前に必ず適用)
   - 1 ファイル **200 行以下を目標**。超えるならトピック分割、または詳細を参照先へ切り出して本体は地図化
   - 見出しは実際の作業語彙で書く(`## Miscellaneous` 等への埋め込みは検索されず遵守されない)
   - 追記前のプルーニング質問: **「この行を消しても間違い方は変わらないか?」** → NO(=不要な行)なら追加せず既存内容を見直す
   - 完成後、`library/harness/context-audit.ps1` を実行して WARN / NG を解消してから登録する

5. **スキルの progressive disclosure**(SKILL.md を新規作成・肥大改修するとき)
   - 本文が **120行を超える**、または手順に **明確な分岐が3つ以上**ある場合は、詳細を `references/` に切り出し、本体は目的・発火・骨格・誘導だけにする
   - `description` は本体 frontmatter に残す。行動・ゲートの意味は変えない
   - 一斉分割は不要。伸びやすいスキルから先に適用する（既存例: setup / multi-agent-pipeline / library-incorporate / loop / sync-library 等）
   - self-check の 500行 WARN しきい値は別指標。120行は改修時の分割検討目安

6. **保存と登録（AGENTS.md ルール4〜6準拠）**
   - ライブラリ側: ファイル保存後、コンテキスト品質基準の context-audit を通す
   - CATALOG.md の該当セクション表に1行追加する（ルール5。README の構成ツリーも同期）
   - カテゴリ・配布単位が変わる場合: `library/structure.json` を更新する（ルール4。新規スキルは `skills-core` 常時か optional パックかを決めて members に登録）
   - 登録後に `powershell -File tools/agent/self-check.ps1` を実行し NG を解消する（ルール6。structure の file モード src 変更時は事前に `update-structure-hashes.ps1`）
   - プロジェクト側: AGENTS.md の「詳細ルール」一覧に追記する
   - **スキル(SKILL.md)を新規作成した場合**: `doc-templates/skill-eval-template.md` による3評価(トリガー/非発火/実行)を作成し、全合否を確認してから公開する。評価は SKILL.md と同じフォルダの `eval.md` に添付

7. **報告**
   - 作成物の要約(何を決めたか)
   - ユーザーが埋めるべき【要編集】箇所の一覧
   - 今後に回した未決事項

## setup ターン3からの呼ばれ方

セットアップ確認ターン（`skills/setup` ターン3）で、**元ネタの無い言語**向けに本スキルが呼ばれることがある。

- **作成先の既定**: プロジェクトの `.agents/rules/<lang>.md`（セットアップ中はライブラリ `library/rules/` へ広げない）
- **AGENTS.md**: 「詳細ルール」に1行追記（採用分のみ。未採用言語は載せない）
- **還流**: 汎用化して元ネタへ入れるのは後続の sync-library / library-incorporate。セットアップ完了報告では「後から還流可」と添える程度にする
- インタビューは短く、**最小の選択だけ**書いて 200 行目標を守る

## 禁止
- 推測だけで確定させない。質問して決まったことだけ書く
- 既存ルールとの矛盾を放置しない。気づいたら修正案を提示する

## 前提条件

- 要: ライブラリ直下での実行（`tools/agent/self-check.ps1` は配布対象外のため、未導入の配布先では実行不可）。代替手段は無い（原本側の操作が前提）。
