# Tasks: ending-composition

- ループ: `docs/loop/ending-composition.md`（L4）
- 正本: `docs/design/part1-sample-game.md`（合成エンディング節）・`docs/spec/part1-sample-game.md`（AC-G36）

## 合成エンディングの契約

`epilogueFor(data, content, state, collection)` は次を **決定的に** 合成して `{id, title, text, hidden}` を返す。

1. 基礎: 既存の `cardId` 決定（関係スコア＋final 決断 +20・同点規則）は維持。
2. パート選択: `content.endingParts` の各カテゴリから、`hash(state.seed, "ending", <part>) % variants.length` で1文選ぶ。パートの順序は固定:
   `outcome` → `relationship` → `romance` → `decision` → `arc` → `witness` → `hidden`。
3. 各パートの条件:
   - `outcome`: 常に。キーは `state.ending` の outcome（`champion|finalist|bad_burnout|bad_broken|hidden|true`。`endingKey` から registry の outcome を引く）。
   - `relationship`: 常に。キーは `cardId`（`epi_minato|epi_sena|epi_sena_romance|epi_akagi|epi_kurogane|epi_none`）。
   - `romance`: 最上位関係相手の `player→相手` romance が 40 以上のとき。
   - `decision`: 選ばれた決断のうち優先順で1つ（`final` → `yuki` → `semi`）。キーは decisionId→optionId。
   - `arc`: いずれかの NPC の `arcs` が 3 のとき。キーはその最大段階のキャラ。
   - `witness`: `world.log` のうち `witnessMask` にプレイヤーが含まれる件数が 3 以上のとき。
   - `hidden`: `collection.cards` に `cardId` が含まれるとき（2周目）。
4. 文章はパートを `\n\n` で連結。パートが無い/空/型不正なら黙ってスキップ（例外を出さない）。
5. `title` は `endings.cards[cardId].title`、`hidden` は空文字（隠しは合成本文に含める）。
6. 同一 state・同一 content なら完全一致。`Math.random`/`Date.now` 不使用。文字列は静的テンプレート＋置換のみ（`{a}` 等は使わず、名詞は content の文面に埋め込む）。
7. 200〜400 字程度を目標（パート数と文長で調整）。

`game_content.js` に `endingParts` を追加する（各カテゴリ 2〜4 バリアント、合計 40 文以上）。日本語として自然で、キャラの声を保つ。

## 状態

| ID | 内容 | 状態 |
|---|---|---|
| 801 | `endingParts` の執筆（game_content.js） | done |
| 802 | `epilogueFor` の合成実装（engine.js） | done |
| 803 | 独立テスト（合成の決定性・パート条件・スキップ・既存契約の維持） | done |
| 804 | 実ブラウザ確認・verify・architecture・実装ゲート・記録 | in_progress |
