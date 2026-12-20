# Retro: ending-composition

- 日時: 2026-12-21
- ループ: `docs/loop/ending-composition.md`（L4）
- 結果: `epilogueFor` を固定カード選択から決定的合成へ拡張。outcome→relationship→romance→decision→arc→witness→hidden の7パートを `endingParts`（71バリアント）から `hash(seed, "ending", part)` で選択し連結。条件を満たさないパートはスキップ、`endingParts` 不在時はカード本文へフォールバック、旧4引数形式も後方互換。実行時 LLM は不使用。Node engine 107 pass（合成8テスト＋seed差分1テスト含む）/ verify passed / architecture exit 0 / 実装ゲート承認。

## うまくいったこと

- 固定カードの選別を保ちながら、本文だけを状態から合成する形にしたため、エンディング ID・回収帳・ギャラリーの既存契約を壊さずに「生成される」体験を足せた。
- パートごとの条件（romance 40、decision 優先、arc 3段、witness 3件、hidden 回収）がすべて決定的で、同じ状態なら同じ文章になる。
- 境界（39/40、2/3、2/3件）をテストで固定できた。

## 詰まったこと

- 合成に変えたことで、固定カード本文・`hidden` フィールドを期待する既存テスト2件の更新が必要だった。
- `endingParts` の文面はパート単体で自然に見える必要があり、前後パートとの接続を意識した執筆が難しい。
- seed による選択差分は、同値衝突があると失敗し得るため、複数 seed での差分表明にした。

## 改善提案（次回）

1. 合成結果の通し読みレビュー（全エンディング×複数 seed で文章の破綻がないか）を自動化する。
2. パート選択の重みや文脈適合（同じパートの連続回避、章の空気）を将来検討する。
3. 合成文の最大長を決め、UI の表示領域を検証する。
