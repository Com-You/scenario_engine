# コンテキストファイル保守とドキュメント鮮度・整合

## コンテキストファイルの保守(AGENTS.md / CLAUDE.md / .agents/rules/)
- 1 ファイル **200 行以下を目標**。本体は「地図」(どこに何があるか)にし、詳細は参照先ファイルへ切り出す
- 見出しは実際の作業語彙で書く(`## Miscellaneous` への埋め込みは検索されず遵守されない)
- 定期的なプルーニング質問: **「この行を消しても間違い方は変わらないか?」→ NO なら削除候補**
- few-shot 例示の乱用をしない(機械的模倣を誘発)。制約は例示ではなく明示ルールとして書く
- `powershell -File tools/agent/context-audit.ps1` で定期的に点検する(行数超過・未編集箇所・参照切れの検出)

## ドキュメント陳腐化・鮮度・整合性（共通入口）
次のような指示は **すべてこの節**。本文を総なめせず、機械 → 意味の順で進める。  
（**変更直後の関連 docs 内容更新**は `skills/sync-related-docs`。こちらは監査・鮮度入口。）

発火例:
- 「ドキュメントが陳腐化していないか」「鮮度を見て」
- 「ドキュメントの整合性はどうなっていますか」
- 「実装とずれていませんか」「README / CATALOG が実装と合ってる?」
- （削除系は下節）「削除候補ある?」「不要ドキュメント整理」

### A. 機械検査（先に必ず）
1. ライブラリ直: `powershell -File library/harness/check-doc-freshness.ps1`  
   配布後プロジェクト: `powershell -File tools/agent/check-doc-freshness.ps1`
2. `docs/.doc-freshness.json`(とコンソール要約)だけを読む。WARN/NG のパスを優先確認
3. 機械が見る範囲: リンク切れ・CATALOG/README/structure の欠落・残骸マーカー候補。**実装内容との意味一致は見ない**

### B. 意味的整合（実装とのずれ・目視）
機械が NG/WARN を出したあと、またはユーザーが「実装とずれ」を明示したときに行う。総なめ禁止。次の順だけ見る。

| 優先 | 見るもの | ずれの典型 |
|---|---|---|
| 1 | `README.md` / `CATALOG.md` の該当表・説明 | 機能・パス・配布区分(always/optional)・カバレッジ ✅/⚠️ が実装と違う |
| 2 | `library/structure.json` の categories / members | 実フォルダ・配布物と不一致 |
| 3 | 話題の `docs/spec|design/*.md`（status と「現行正本」注記） | implemented なのにマトリクスが着手時のまま、等 |
| 4 | 対応する `library/skills|phases|harness` の SKILL/スクリプト先頭・ヘルプ | 手順・パス・ゲート条件の陳腐化 |
| 5 | 必要なら `verify` / `review-*` の実走結果 | 文書の「対応済み」主張の裏取り |

進め方:
1. ユーザーが触っている領域（例: 言語カバレッジ、loop、MCP）にスコープを切る
2. 上表 1→2 で構造の主張を確認し、3→4 で意味を点検。5 は主張が強いときだけ
3. 並列調査してよい（ハブ文書と実装の突合は独立しやすい）
4. **修正はユーザーが直すよう求めたときだけ**。検査・報告だけなら報告で止める
5. ライブラリ原本を直したら `self-check`（NG 0）。配布物を直したらプロジェクト側の再検証も報告

ライブラリ直でよくある偽陽性: rules の【要編集】はプロジェクト埋込用プレースホルダ（マスター残留は正常）。

## ドキュメント削除候補・整理
ユーザーが「削除候補ある？」「不要ドキュメント整理」「いらない文書ない？」等と指示したら、**総なめせず先に候補列挙**する。
1. ライブラリ直: `powershell -File library/harness/check-doc-cleanup.ps1`  
   配布後: `powershell -File tools/agent/check-doc-cleanup.ps1`
2. `docs/.doc-cleanup-candidates.json` の **high → medium** だけ読む(low は参考)
3. **「削除して」と言われたら手動 Delete せず** `-Apply` を実行する:  
   `powershell -File library/harness/check-doc-cleanup.ps1 -Apply`  
   (配布後は `tools/agent/check-doc-cleanup.ps1 -Apply`)  
   既定は **high + safe-delete** のみ削除。結果の `[deleted]` / `applied` だけ報告する
4. high の `review-then-delete`(重複・`*-plan` 等)も消す合意があるときだけ `-IncludeReviewThenDelete`  
   個別パス指定は `-ExtraPaths "path1;path2"`
5. 手動 Delete はスクリプト非対応パスのときだけ。鮮度検査とは別コマンド

## 前提条件

- 要 `harness-context-audit` パック（配布先 `tools/agent/context-audit.ps1`）。未導入時は配布漏れ（init-project で再配布）。
- 要 `harness-check-doc-freshness` パック（配布先 `tools/agent/check-doc-freshness.ps1`）。未導入時は配布漏れ（init-project で再配布）。
- 要 `harness-check-doc-cleanup` パック（配布先 `tools/agent/check-doc-cleanup.ps1`）。未導入時は配布漏れ（init-project で再配布）。
