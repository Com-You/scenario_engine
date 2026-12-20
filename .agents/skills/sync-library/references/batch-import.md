# バッチ還流(複数プロジェクト運用)

プロジェクトごとにスキル・ルールを育て、区切りでマスターへ返す場合の手順。
push権限があれば簡易還流（`push-import-branch.ps1 -Target library`。報告→検証→push自動）を使い、
オフライン・push不可時のみ下記の手動配置（経路A・予備）を使う。

1. プロジェクト側で候補を汎化し、マスターの `import-knowledge/YYYY-MM-DD-<プロジェクト名>/` に書き出す(`knowledge` の inbox 手順: manifest テンプレ必須 → `check-import-batch.ps1` で NG ゼロ)。ライブラリ側の取り込み経路規約（`docs/ops/import-routes.md`）に従う
2. 原本側で `library-incorporate` を起動し、当該バッチを本配属(再検証・判定・CATALOG・self-check)
3. 必要なら他プロジェクトへ「ライブラリから更新」で再配布（本体 SKILL の再配布参照へ）

フルスキャン吸収(本体 SKILL のフェーズ1〜4)は、inbox が無く散在する notes/retro から拾うときや、対話で広く洗い出したいときに使う。**育てたスキル一式を返す日常運用はバッチ還流を優先する。**
