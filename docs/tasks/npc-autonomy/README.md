# Tasks: npc-autonomy

- ループ: `docs/loop/npc-autonomy.md`（L4）
- 正本: 本ファイル（契約）＋ `docs/design/part1-product.md`（追補）

## 契約

### 意図（intent）
毎 tick、プレイヤー以外の NPC（minato / sena / akagi / kurogane_jr）が1つ選ぶ。
種別は `seek`（会いに行く）/ `support`（支える）/ `rival`（挑む）/ `avoid`（避ける）/ `practice`（練習）/ `rest`（休む）。
`seek|support|rival|avoid` は対象（他の NPC 1人）を持つ。`practice|rest` は持たない。

`state.world.intents` = `{charId: {kind, target}}`（4人分。保存対象・deserialize で検証）。

### 選び方（決定的）
候補 = 全 `kind`（対象ありは各 NPC ごと）。
`score(kind, target) = base[kind] + traitTerm + relationTerm + recentPenalty + jitter`

| 要素 | 規則 |
|---|---|
| base | seek 10 / support 5 / rival 5 / avoid 0 / practice 8 / rest 4 |
| traitTerm | seek: `traits.social` / support: `traits.caring` / rival: `traits.rivalry` / avoid: `traits.reserve` / practice: `traits.diligent` / rest: `100 - traits.diligent` |
| relationTerm（from→to） | seek: `(affinity - 50) * 0.4 + trust * 0.2` / support: `trust * 0.4` / rival: `(100 - affinity) * 0.3` / avoid: `(50 - trust) * 0.4` / practice・rest: 0 |
| recentPenalty | 同一ペアの world イベントが直近 `INTENT_RECENT_TICKS`(2) tick 以内なら -20。前 tick と同じ kind なら -8 |
| jitter | `hash(seed, tick, charId, kind, target || "") % INTENT_JITTER`(7) |

最大スコアの候補を選ぶ。同点は jitter の小さい方、さらに `kind:target` の辞書順で決める。

### 移動と遭遇
- `seek|support|rival|avoid` の NPC は対象の居る場所へ移動する（その tick の `locations` に反映）。`practice|rest` はスケジュールの場所のまま。
- 同場所の NPC ペアについて、どちらかが相手を対象にした意図を持つなら遭遇候補にする（相互なら優先）。最大 `WORLD_EVENTS_PER_TICK`(2) 件、`PAIR_COOLDOWN`(4) で制限。
- 遭遇イベントは既存の `worldEvents` から選ぶ。kind の優先:
  1. ペアの `affinity` 非対称（A→B と B→A の差）が `PAIR_DRAMA_GAP`(25) 以上なら `conflict`。
  2. 意図: `avoid` → `conflict` → `daily` / `rival` → `rivalry` → `conflict` → `daily` / `seek|support` → `bond` → `daily` / 意図なし → `daily`。
  3. 該当候補が無ければ `daily`。
  （候補が存在する kind のみ選び、選択自体は既存のハッシュ規則で決定的に行う。）
- 遭遇の effects は既存の `applyEffect`。`witnessMask`/`knowMask`/log は既存規則。
- 旧来のハッシュ抽選による遠隔イベントは行わない（同場所の遭遇に一本化する）。1周の world イベント数 ≥ 20 を維持する（テストで実測）。

### 表示
- 舞台の NPC カードに意図ラベル（例「レンを支えたい」）を表示。
- ティッカー／日記に意図と遭遇の要約を出す（知識分離は維持）。
- `content` / `cast` に意図の表示名とフレーバー文を持つ。

## 状態

| ID | 内容 | 状態 |
|---|---|---|
| 901 | エンジン: 意図スコア・移動・遭遇・state/save/RULES | done |
| 902 | キャスト: traits と意図の表示名・フレーバー | done |
| 903 | UI: 舞台カード・ティッカー・日記への表示 | done |
| 904 | 独立テスト（境界・決定性・性格/関係/直近の効果・遭遇条件・save） | done |
| 905 | verify / architecture / 実ブラウザ / 実装ゲート / 記録 | done |
