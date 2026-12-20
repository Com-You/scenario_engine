# Loop Iterations: ending-composition

自律ループの反復ログ（記録面）。制御面のスペックは `docs/loop/ending-composition.md`。

## 開始（2026-12-21）

- ユーザー指示「エンディングも生成されるようにして」を受けて開始。
- 実行時 LLM は使わない制約のため、固定カードの選択ではなく、積み重なった状態から後日談を**決定的に合成**する方式を採る（同じ状態なら同じ文章）。

## Iteration 1（2026-12-21）: 文面と合成の実装

- コンテンツ担当が `game_content.js` に `endingParts` を追加（outcome 18・relationship 18・romance 3・decision 18・arc 8・witness 3・hidden 3 = 71 バリアント、約1,800字）。
- エンジン担当が `engine.js` の `epilogueFor` を合成対応:
  - パート順 `outcome → relationship → romance → decision → arc → witness → hidden`、選択は `hash(state.seed, "ending", パート名) % variants.length`（決定的）。
  - 条件: romance は最上位相手の romance ≥ 40、decision は final→yuki→semi の優先1つ、arc は最大段階 3、witness はプレイヤー目撃 ≥ 3、hidden はコレクションに cardId。
  - 欠落・空・型不正はスキップ、`endingParts` 無しはカード本文へフォールバック。旧4引数形式も受理（後方互換）。

## Iteration 2（2026-12-21）: 独立テスト

- 独立テスト担当が `engine.test.cjs` に8テストを追加（決定性、7パート固定順、romance 39/40 境界、decision 優先、arc 2/3 境界、witness 2/3 と他人目撃のみ除外、hidden 付与/対象違い/除去、型不正スキップ、フォールバック）。既存2件を新契約へ更新。engine 106 pass。
- 検証: `verify.ps1` → `inspectionStatus=passed`。`review-architecture.ps1 -FailOn warning` → Tier1 0 / exit 0。Node 124 pass。
- 実装ゲート: 依頼者・セキュリティ・アーキテクト=承認、QA=条件付き（ウォッチ側の監査追加待ち。合成側は承認）。
