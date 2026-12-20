# Design: 1部 日本一編 サンプルゲーム（2026-12-20 再設計「5日間の大会キャンプ」）

- ステータス: approved（2026-12-20 ユーザー指示。**制作基盤は不変・ゲーム層のみ再設計**）
- 対応 spec: `docs/spec/part1-sample-game.md`（2026-12-20 再設計節が本設計の契約）
- ループ: `docs/loop/part1-sample-game-rework.md`（L4）
- 前版: 同日の初版（日常ポチポチ型）。本版がゲーム進行・演出・コンテンツの契約を置き換える。export/build の外部契約（`sample_game_export.py` の API）は維持し、インライン対象だけ拡張する。

## 目的

scenario-engine の1部データ（5キャラ・5場所・4時間帯・3軸・33場面・16 Beat）を活かし、
「5日間の大会キャンプ」を舞台付きで遊ぶ。**ユーザーが15〜30分プレイして満足できる**ことをゴールにする。

## 不変条件

- `src/scenario_engine/{domain,pool,selection,story,world,generation}` と `data/part1_dialogue.json`・`data/part1_story.json`・`part1_preset` は変更しない。
- 単一HTML・実行時 LLM なし・外部アセットなし（CSS / インライン SVG のみ。効果音は Web Audio 合成のみ）・オフライン。
- ゲームロジックは決定的: 乱数は `hash(seed, tick, key)` の FNV-1a のみ。`Math.random` / `Date.now` をロジックに使わない（演出の rAF は可）。
- 依存追加なし。Node 26 / Python 3.13。UI は `engine.RULES` / 公開 API のみを参照し、ルール数値を複製しない。

## ファイル構成

```text
sample_game/part1_japan1/
  index.html
  src/game_data.js      自動生成（基盤データ export。手編集禁止）
  src/game_content.js   ゲーム専用コンテンツ（実況・掛け合い・スポットライト・後日談・称号・章カード）
  src/engine.js         純関数ゲームエンジン v2（UMD。状態・進行・試合・サポート・エンディング）
  src/main.js           UI コントローラ（場面・会話・フェーズ・効果・音）
  src/styles.css        舞台・レスポンシブ・reduced-motion
  tests/engine.test.cjs / dom_wiring.test.cjs
  dist/part1_japan1.html
```

- `sample_game_export._INLINE_TARGETS` に `src/game_content.js` を追加し、単一HTMLへ5ファイルを順にインライン化する（`index.html` の exact タグ `<script src="src/game_content.js"></script>` は `engine.js` より前）。`build_single_html` はインライン化時に、script 対象の内容が終了タグ（`</script`、大小文字非依存）を含む場合・style 対象が `</style` を含む場合を `ValueError` で拒否する（データ JS は従来どおり `</` を `<\/` へエスケープ）。
- `game_content.js` は `globalThis.PART1_GAME_CONTENT = {...}` を設定する（UMD 風、`module.exports` も可）。

## 基盤データの使い方

- `data.characters`: 5人（player/minato/sena/akagi/kurogane_jr）。
- `data.places` 5・`data.slots` 4・`data.axes` 3（affinity=好感度, trust=信頼, romance=恋愛好感）。
- `data.scenes`: 33場面を交流の会話プールとして使う（条件 DSL・effects は初版の規則を維持）。
- `data.story.beats`: 16 Beat を `when`（flags_all/any/forbids/place/time/all_participants_here/relationship/min_tick）・`once`・`cooldown`・`priority`・`kind`（ending→special→fixed の順）で判定し、1 tick 最大1件発火する。
- レンは決勝の相手（調査で確認した基盤の意図）。ゲーセンの p1_05 は「好敵手としての助言」として読む（データ不変）。

## ゲーム進行（5日×4時間帯 = 20 tick）

- `version: 2`。`tick` は 0 から 1 ずつ進み、ハード上限は 24（到達したらクランプして強制的にエンディング評価へ）。Day 1〜5 は tick 0〜19（`day = Math.floor(tick / slots.length) + 1`、`slot = slots[tick % slots.length]`）。決勝は tick 18 予定で、エンディング Beat（min_tick 20）のため最終盤は tick 20 以降に進み得る。**終了条件はエンディングの確定（`state.ending != null`。通常は ending Beat の発火で確定し、tick 24 の fallback でも確定する）であり、tick 数ではない**。
- 1 tick = 1 時間帯。1 tick 解決すると必ず tick が 1 増える（試合・ストーリー・自由行動のいずれも消費量は 1）。解決順:
  1. **試合予定**: `MATCH_SCHEDULE` の tick に達していて未消化なら試合フェーズ（試合終了で 1 tick 消費）。
  2. **ストーリー**: `chapterGoalsMet` または強制発火（章ウィンドウ末尾）または場所条件 Beat が成立していれば `pumpStory` で 1 件発火し、1 tick 消費。
  3. **自由行動**: プレイヤーが行動を選び、1 tick 消費。
- **試合予定（`MATCH_SCHEDULE`）**: 地区予選 = tick 6（Day2 夕方）、準決勝 = tick 10（Day3 午後。p1_06 の min_tick 10 より先に試合を置く）、決勝 = tick 18（Day5 午後）。予定 tick を過ぎても未消化なら次 tick で優先する。**決勝は `決勝戦開始`（p1_09）が発火済みのときだけ開始**し、未発火なら試合を保留してストーリーを強制発火する（END 到達保証）。試合終了後の次 tick はストーリーを強制発火する（p1_06 等の試合後 Beat を確実に消化）。
- **章ディレクター**（演出上の区切り。Beat を章の締めに寄せる）。章は tick で決まる: 第1章 0〜7 / 第2章 8〜15 / 第3章 16〜24（`CHAPTERS`）。章が変わった時点で章カードのイベントを出し、`chapterGoals` をリセットする。
  - 第1章「拾われた新人」: 目標 `talk:1, practice:1`。
  - 第2章「壁と仲間」: 目標 `talk:2, gear:1`。
  - 第3章「日本一」: 目標なし（試合と決勝に集中）。
  - カウント規則: `talk` はフィールド会話が成立した行動のみ（誰もいない・会話不成立のナレーションは数えない）。`practice` は練習メニューのいずれか。`gear` は整備成功のみ。
  - 発火規則: 目標達成、または章ウィンドウ最終 tick（7 / 15 / 23）、または場所条件付き Beat（例 p1_16）の条件が現在地で成立した時に `pumpStory` を許可する。それ以外は自由行動を受け付ける。目標カウントは章内の累積（章切替でリセット）。
  - `pumpStory` が `event=null` を返した場合は tick を消費せず自由行動へフォールバックする。

### tick 解決アルゴリズム（`resolveTick` の契約）

```text
s = clone(state)
if s.ending: return {state: s, event: null}
ch = min(3, floor(s.tick / 8) + 1)
if ch != s.chapter:                      # 章カードは tick を消費しない
    s.chapter = ch; s.chapterGoals = {talk:0, practice:0, gear:0}
    return {state: s, event: {type: "chapter", chapter: ch, ...}}
if s.tick >= 24: return _forceFinish(s)
need = pendingDecision(s)               # semi: 試合予定tick到達で未選択 / yuki: tick>=15 で未選択 /
                                        # final: 決勝開始直前で未選択（章カード同様 tick 非消費）
if need: return {state: s, event: {type: "decision", decisionId: need, ...}}
kind = dueMatch(s)                      # 予定 tick 以上で未消化の試合
if kind:
    if kind == "final" and "決勝戦開始" not in s.story.flags:
        r = pumpStory(s); if r.event: return r      # 決勝開始までストーリー優先
        return startMatchForced(s)                    # Beat が無ければ強制開始
    return startMatchEvent(s, kind)
if chapterGoalsMet(s) or s.tick == windowEnd or s.tick == (s.chapter - 1) * 8
   or placeBeatAvailable(s) or s.forceStory:
    r = pumpStory(s)
    if r.event: s.forceStory = false; return r
return {state: s, event: null}          # 自由行動待ち
```

- `performAction` は action を適用し tick を 1 進める（`resolveTick` を跨がずに行動だけを解決する）。
- **`_forceFinish`（tick >= 24）**: ここだけは「1 tick で +1」の例外区間とし、tick を 24 に固定する。手順:
  1. 決勝が未消化なら、`決勝戦開始` の有無に関わらず試合開始イベント（`type:"match", stage:"start", kind:"final"`）を返す。UI は通常どおり作戦・タイミングを実施し、`finishMatch` で完了する。
  2. 決勝済みなら、勝利時に `決勝勝利` を、必要なら `決勝戦開始` を story flags に補完する（重複なし）。
  3. `pumpStory` を1件返す。Beat が無ければ `state.ending` を敗北扱い（clear=false、beatId=null、カードは関係スコアで決まるもの、称号は勝敗称号×関係称号）で確定し、`ending` イベントを返す。
  4. ending Beat が発火した時点で `state.ending` を確定し `ending` イベントを返す（story の `finished` はそのまま）。
  **これにより tick 24 以降は必ず終了する**。
- `state.phase` は UI が更新する表示ヒントで、engine は読み書きしない。`deserializeState` は `forceStory` を必須の boolean として検証する。
- **終了判定は `state.ending != null` を正**とする。`_forceFinish` の fallback 敗北 ending では `story.finished` を変更しない（StoryState の不変条件を壊さない）。
- 試合終了時は `forceStory = true`。章カードは `chapter` イベントとして1回だけ返し、UI が表示する。

## 状態スキーマ（state version 2）

```json
{
  "version": 2,
  "seed": 1,
  "tick": 0,
  "playerId": "player",
  "chapter": 0,
  "phase": "action",
  "locations": {"player": "部室", "minato": "部室", "sena": "部室", "akagi": "ゲーセン", "kurogane_jr": "ゲーセン"},
  "feelings": {"from|to|axis": 50},
  "pairFlags": {"id1|id2": ["助言済み"]},
  "pairHistory": {"id1|id2": [{"tick": 0, "place": "部室", "summary": "..."}]},
  "sceneLastUsed": {"id1|id2|sceneId": 0},
  "story": {"flags": ["物語開始"], "used": [], "lastFired": {}, "finished": false},
  "stats": {"skill": 20, "stamina": 80, "funds": 2000, "gearLv": 0},
  "match": null,
  "bracket": {"region": "pending", "semi": "pending", "final": "pending"},
  "decisions": {"semi": null, "yuki": null, "final": null},
  "chapterGoals": {"talk": 0, "practice": 0, "gear": 0},
  "matchCount": 0,
  "forceStory": false,
  "supportUsed": [],
  "lastEffects": [],
  "log": [],
  "ending": null
}
```

- `match` は試合中のみ: `{"kind": "region|semi|final", "strategy": "attack|guard|bond", "rounds": 1-3, "round": 0, "scores": [], "support": ["sena_heal"], "rank": null, "power": null, "won": null}`。
- `bracket` の値は `pending|won|lost`。`decisions` は選択 ID。
- `feelings` は全キャラペア×有効軸を軸 initial で初期化（0〜100）。
- `ending` は終了時に `{clear, outcomeTitle, relationTitle, cardId, beatId}`。`getEndingInfo` / `ending` イベントの `{clear, rank, tagline, card, title}` はこの state から導出する（`rank`=勝敗称号、`card`=cardId、`title`=「rank×関係称号」、`tagline`=後日談の要約）。
- `phase` は UI の表示ヒントで、engine の判断には使わない（UI が更新し、保存にも含める）。`forceStory` は試合後の強制ストーリー消化フラグで、保存対象（true なら次回解決時にストーリーを優先）。
- `chapter` は 0 で開始し、最初の `resolveTick` が第1章カード（tick 非消費）を返して 1 になる。以後 8 / 16 で 2 / 3 へ進む。
- `lastEffects` 上限 20、`log` 上限 50（`RULES`）。
- セーブキーは `part1_sample_game_save_v2`。旧 `part1_sample_game_save_v1` は version 違いとして `ok:false` で無視し、削除・移行しない（既存値は破壊しない）。生のセーブ文字列は 256 KiB を上限とし、超過は `ok:false`。`sceneLastUsed` / `pairHistory` / `story.lastFired` のキー数にも上限を設け、validator とエンジンで一致させる。
- 別キーの `part1_sample_collection_v1` に `{cards: [], titles: [], clears: 0}` を保存（既存セーブとは独立）。読込は外部入力として厳格に検証し、不正（JSON 不正・型不正・未知 ID・重複・上限超過・負数）は例外を投げず**空コレクションとして扱う**（既存の保存値は破壊しない）。`cards` / `titles` は既知 ID の文字列配列（各上限 100 件・要素 100 文字）、`clears` は 0 以上の整数（上限 10000）。旧 v1 セーブキーは version 違いとして `ok:false` で無視し、破壊しない。

## RULES（engine.js が公開）

最終キー集合（これが正本。初版の `FINAL_THRESHOLD` は `MATCH_THRESHOLDS.final` に置換され削除）:
`STAT_MAX`(100) / `PRACTICE_GAIN`(9) / `PRACTICE_GAIN_LOW`(3) / `PRACTICE_LOW_STAMINA`(20) /
`PRACTICE_STAMINA_COST`(12) / `REST_GAIN`(30) / `GEAR_COST`(1200) / `GEAR_MAX`(5) / `WORK_BASE`(700) /
`WORK_PER_PRECISION`(8) / `WORK_STAMINA_COST`(14) / `FRESH_WINDOW`(4) / `LOG_MAX`(50) /
`LAST_EFFECTS_MAX`(20) / `SUPPORT_MIN`(55) / `MATCH_THRESHOLDS`(`{region:40, semi:55, final:60}`) /
`MATCH_ROUNDS`(`{region:1, semi:2, final:3}`) / `SUPPORT_POWER_BONUS`(6) / `FINAL_WORDS_BONUS`(3) /
`RANK_S_GAP`(15) / `RANK_A_GAP`(5) / `CHAPTER_COUNT`(3) / `RENKEI_AFFINITY`(2) / `RENKEI_TRUST`(2) /
`RENKEI_STAMINA_COST`(8) / `CHOUSEI_STAMINA_GAIN`(12) / `CHOUSEI_SKILL_GAIN`(2) / `GAUGE_PERIOD_MS`(1600)。
UI は `RULES` のみ参照し、数値を複製しない。練習メニューの表示名・説明は `game_content.js` が持つ。

## エンジン API（公開・UMD）

- 状態・基礎: `createNewGame(data, content, seed = 1)`, `slotLabel(data, state)`, `dayLabel(data, state)`,
  `getRelationship(state, from, to, axis)`, `moodOf(state, charId)`, `serializeState(state)`,
  `deserializeState(data, raw) -> {ok, state?}`（version 2 を厳格検証、不正は例外を投げず ok:false）。
- 進行: `resolveTick(data, content, state) -> {state, event}`（上の解決順。イベントが無ければ自由行動待ちを返す）,
  `pumpStory(data, state) -> {state, event}`, `needsMatch(state) -> match kind | null`,
  `performAction(data, content, state, action) -> {state, ok, event?, error?}`,
  `chapterGoalsMet(state) -> boolean`, `chapterInfo(state) -> {chapter, title, goals}`。
- 試合: `startMatch(data, content, state, kind) -> {state, ok, event, error?}`（`needsMatch` の kind のみ）、
  `chooseStrategy(state, strategy) -> {state, ok, error?}`,
  `submitTiming(data, state, precision) -> {state, roundEvent}`（0..100 の有限数のみ。スコアは `Math.round(precision)` の整数。範囲外・非数は `ok:false`。ラウンド数は kind 別）,
  `finishMatch(data, content, state) -> {state, event, result}`（rank・power・won・支持効果の内訳）。
- 決断: `chooseDecision(data, content, state, decisionId, optionId) -> {state, event, ok, error?}`。
- 行動の確定値（`performAction`）: `suguri`=実力 +9（体力<20 は +3）・体力 -12 / `renkei`=同席 NPC 必須（不在は `ok:false`）で affinity +2・trust +2（相手→自分は +1）・体力 -8 / `chousei`=体力 +12（上限 100）・実力 +2 / `work`=資金 += 700 + round(precision*8)・体力 -14 / `rest`=体力 +30（上限 100）/ `gear`=資金 1200 以上かつ Lv<5 で資金 -1200・Lv+1。交流で会話が成立しない場合は tick を消費せず、`{type:"action", actionType:"talk", noTalk:true}` を返す（log 追記のみ）。
- コレクション: `parseCollection(raw)`, `mergeCollection(collection, ending)`, `serializeCollection(collection)`
  （上記エンディング節の契約）。
- 終了: `getEndingInfo(data, content, state, collection) -> {ended, clear, rank, tagline, card, title}`,
  `epilogueFor(data, content, state, collection) -> card`。
- 補助: `timingGaugePeriod(state, kind) -> number`（基本 `GAUGE_PERIOD_MS`=1600。`kurogane_analyze` 発動中は ×1.1 の 1760）。
- すべて入力を破壊せず新 state を返す。失敗は `ok:false`（または例外は引数型のみ）。

### イベント型（`event.type` と主フィールド）

| type | 主フィールド |
|---|---|
| `story` | `beatId, kind, title, lines, effects, place, tick, flagsSet, flagsCleared` |
| `fieldTalk` | `sceneId, pair, lines, effects, place, tick, actionType:"talk", title` |
| `action` | `actionType, title, lines, effects, statChanges, place, tick` |
| `match` | `stage:"start|round|result", kind, strategy?, round?, scores?, power?, threshold?, rank?, won?, supports?` |
| `chapter` | `chapter, title, text` |
| `decision` | `decisionId, optionId, title, lines, effects` |
| `ending` | `clear, rank, tagline, card, title` |

`lines` は `{speaker, text, inner?}`（speaker はキャラIDか `"narrator"`）。イベントは UI が表示に必要な最小限を持ち、状態更新はすべて engine が行う。

## 試合の計算

- ラウンド数: 地区予選 1 / 準決勝 2 / 決勝 3（`RULES.MATCH_ROUNDS`）。各ラウンドのスコアはタイミング精度 0..100 の整数。
- `avgTiming` = 全ラウンドの平均（小数可）、`avgBond` = 非プレイヤー4人の `(affinity(player,o) + trust(player,o)) / 2` の平均（小数可）。
- サポートの適用順（`finishMatch` 内で固定）:
  1. `minato_command`: 各スコアを `max(score, 50)` に補正。
  2. `sena_heal`: 補正後の最小スコア（同値なら最初）を、補正後の全スコア平均を `Math.round` した値で置換。
  3. `power` を計算（下記）。
  4. `akagi_spirit`（決勝のみ）: power に +6。
- `power = Math.round(skill * 0.5 + avgTiming * 0.3 + gearLv * 4 + bondTerm + staminaMod + strategyMod)`。
  - `bondTerm = avgBond * 0.3 * (strategy === "bond" ? 1.5 : 1)`（連携作戦は絆の寄与を 50% 増）。
  - `staminaMod` = 体力 >= 20 ? 5 : -5。
  - `strategyMod`: attack +3 / guard -5 / bond 0。
  - `avgTiming` はサポート補正後・丸め前の平均を使う。
- しきい値（`RULES.MATCH_THRESHOLDS`）: region 40 / semi 55 / final 60。
- 判定とブラケット:

| 試合 | `result.won`（表示） | 進行 | `bracket` | `rank` | 追加効果 |
|---|---|---|---|---|---|
| region | `power >= 40` | **常に保証** | `"won"` | 表示しない | チュートリアル文言 |
| semi | `power >= 55` | **常に保証**（p1_06 の勝利固定に合わせる） | `"won"` | S/A/B | 赤城 affinity/trust: S +2/+3、A +1/+2、B +0/+1 |
| final | `power >= 60` | 勝敗で分岐 | `won ? "won" : "lost"` | S/A/B | 勝利で external flag `決勝勝利`。敗北は p1_11 へ |

- `rank`（semi/final）: `power - threshold >= 15` → S、`>= 5` → A、それ未満 → B。`result` は `{power, threshold, rank, won, supports: [{id, name, detail}], avgTiming, avgBond}` を持つ。
- サポートは各試合で最大4種まで同時発動でき、`supportUsed` に試合ごとに追記する。`akagi_spirit` は決勝のみ数値効果を持つ（他試合では内訳に表示しない）。

## サポート（関係値 55 以上で試合ごとに1回ずつ）

| ID | キャラ | 軸 | 効果 |
|---|---|---|---|
| `minato_command` | ミナト | trust | 采配: 各ラウンドのスコアを 50 未満から 50 へ底上げ（結果表示に「采配」） |
| `sena_heal` | ユキ | affinity | 手当て: 最低スコア1つを平均値で置換 |
| `akagi_spirit` | 赤城 | affinity | 気合: 決勝 power +6 |
| `kurogane_analyze` | レン | trust | 解析: ゲージ速度 -10% |

- 判定は `player → 相手` の該当軸値で `>= 55`（54 は非発動、`RULES.SUPPORT_MIN`）。どのサポートが使えるかは `finishMatch` の内訳に出る。`supportUsed` に記録。`akagi_spirit` は決勝のみ。

## 決断（選択の意味）

| ID | 時点 | 選択肢（optionId） | 効果（player→相手） |
|---|---|---|---|
| `semi` | 準決勝前 | `cheer` 激励 / `provoke` 挑発 / `silent` 無言 | cheer: 赤城 affinity+3・trust+2 / provoke: affinity+1・trust+3 / silent: trust+1 |
| `yuki` | Day4 夜 | `honest` 本音を話す / `dodge` ごまかす | honest: ユキ affinity+4・romance+3・フラグ `ユキに本音` / dodge: affinity-2 |
| `final` | 決勝前 | `minato` / `yuki` / `akagi` / `kurogane` の言葉を持つ | 決勝 power +3（`RULES.FINAL_WORDS_BONUS`）・導入台詞。選んだ相手は関係スコア比較に +20 のボーナス（後日談・称号の優先。同点規則より前に適用） |

- 各決断は1回のみ（`decisions` に optionId を記録し、再選択は `ok:false`）。効果は clamp 0..100。
- 選択の要求は `resolveTick` が `decision` イベント（`{type:"decision", decisionId, title, prompt, options:[{id,label}]}`、tick 非消費）で通知する: `semi` は準決勝の予定 tick 到達時、`yuki` は tick 15 以降の最初の解決時、`final` は決勝開始直前。選択後は次の解決で試合へ進む。

## エンディング・周回

- 基盤の p1_13（勝利）/ p1_14（敗北）発火後にエピローグカードを表示する。
- **関係スコア**: 非プレイヤー4人それぞれの `player→相手` の `affinity + trust + romance`。決断 `final` で選んだ相手には +20 を加算して比較する。同点は `trust` が高い方、さらに同点なら `data.characters` の順。全員が初期値（軸 initial の合計）から変化していなければ「なし」カード。
- カード ID: `epi_minato` / `epi_sena` / `epi_sena_romance`（ユキの romance >= 40 かつ `ユキに本音`）/ `epi_akagi` / `epi_kurogane` / `epi_none`（最大関係スコアが 130 未満）。カードは「勝敗タイトル（日本一の新人／あと一歩）」と後日談本文を持つ。
- **称号**: `{勝敗称号}×{関係称号}`（例「日本一の新人・信頼の監督」）。関係称号はカード ID から決まる。
- **コレクション API**（純関数）: `parseCollection(raw: string | null) -> {cards, titles, clears}`（不正は空。上記検証規則）、`isValidCollection(raw) -> boolean`（例外なしの可否判定）、`mergeCollection(collection, ending) -> {collection, newCard, newTitle}`（保存上限を超える分は切り詰め、結果は常に `parseCollection` で受理される）、`serializeCollection(collection) -> string`（常に有効な文字列）。UI が `part1_sample_collection_v1` を読み書きし、不正値は `part1_sample_collection_v1.corrupt` へ退避してから空で再開する。
- **合成エンディング**: `epilogueFor(data, content, state, collection)` は固定カードの選択だけでなく、`content.endingParts` から `outcome` → `relationship` → `romance` → `decision` → `arc` → `witness` → `hidden` の順に文を選んで `\n\n` で連結する（各パートは `hash(seed, "ending", パート名) % バリアント数` で決定的に選択。条件を満たさないパートはスキップし例外を出さない）。契約の詳細は `docs/tasks/ending-composition/README.md`、AC は AC-G36。
- **回収率** = `cards` のうち重複を除いた数 / `content.epilogues` の総カード数（`epi_none` を含む。%・整数切り捨て）。表示は UI（`main.js`）が計算し、engine はコレクションの検証・統合・直列化のみを担う。`mergeCollection` の `clears` は `ending.clear === true` のときだけ加算する（敗北ではカード/称号のみ追加）。
- コレクションに既にカードがある相手は、2周目に後日談へ隠し台詞を1行追加する（`epilogueFor(data, content, state, collection)` が参照）。

## UI（main.js / styles.css / index.html）

- **フェーズ**: `data-phase="morning|action|dialogue|match|night|ending"` をアプリ要素に付ける。
  朝ボード（今日の固定イベント・同席予報・目標）→ 自由行動 → 会話 → 試合 → 夜の振り返り、の順。
- **舞台（stage）**: 上部に 16:9。CSS グラデーション＋インライン SVG の多層（空・遠景・中景・床・前景）。
  - 場所5種（部室=棚/ホワイトボード/ソファ、アリーナ控室=ロッカー/モニタ/スポットライト、ゲーセン=ネオン筐体、
    屋上=フェンス/夕空、商店街=提灯/看板）。
  - 時間帯4種で空・光源色・影を変える（午前=淡青、午後=白、夕方=橙、夜=紺＋灯り＋星）。
  - NPC は立ち位置スロット（左/中央/右）にスタンドアップ（SVG バスト＋アクセント色、mood で眉/口差分）。
    NPC は `<button>` で直接クリック → その場で交流（talk）。同席でない NPC は表示しない。
  - 場所移動は暗転ワイプ＋クロスフェード、キャラはスライドイン。`prefers-reduced-motion` では即時。
- **ミニマップ**: 5場所のノードを SVG で表示。行き先クリックで移動（交流）。ノードに同席者の頭文字。
- **行動パネル**: 練習（3メニュー）、バイト、休む、整備、ミニマップ。`RULES` から数値を参照。
- **会話ドック**: 舞台下部にドッキング。タイプライター（約20ms/字、句読点で小休止）。クリック/Enter で全文→次へ。
  narrator は中央、inner は斜体の心の声、話者は色付きバブル＋名前。effects の差分をフローティング表示。
- **関係値ダッシュボード**: 軸タブで切替、向き付きバー（あなた→相手 / 相手→あなた）。
- **手触り**: バー幅遷移 0.5s、数値フローティング、成功キラキラ・失敗シェイク（CSS）、決勝勝利で紙吹雪。
  効果音は Web Audio 合成（クリック 60ms 矩形波、成功2音上昇、失敗下降、関係上昇は鈴）。ミュートトグル。
  ユーザー操作起点で `AudioContext.resume()`。BGM はなし。
- **試合画面**: ブラケット（3枠）、相手機体ビジュアル（SVG）と自機、ラウンド表示、作戦選択、タイミングゲージ、
  結果内訳（power / threshold / rank / 発動サポート）。地区予選・準決勝は進行保証のため結果ラベルを「通過/突破」とし
  敗北表現を使わない（辛勝の注記可）。「勝利/敗北」は決勝のみ。
- **試合の再開**: ロード時に `match.scores.length >= match.rounds` ならゲージを再開せず `finishMatch` へ直行する。
  失敗時は1回だけエラーを表示し、無限リトライしない（メニュー/Esc は常に有効）。
- **タイトル**: 舞台背景を流用した一枚絵風。「はじめから」「つづきから」、回収率、遊び方。
- **エンディング**: CLEAR/ENDING 見出し、称号、後日談カード、最終ステータス・関係サマリー、回収帳、「もう一度」「タイトルへ」。
- **キーボード**: Enter/Space で会話送り・ゲージ停止、数字キーで行動、Esc でタイトル確認。フォーカスリング常時表示。
- **レスポンシブ**: <=720px で舞台→行動→タブ（仲間/ログ/ステータス）の1カラム。ボタンは 44px 以上。
- **デバッグ**: `window.PART1_SAMPLE_APP = { getState, data, engine, content }`。
- **ウォッチモード**（眺めるだけの自動再生）: タイトルの `#btn-watch` で新規ゲームを開始し `#app[data-watch="on"]` にする。会話は全文表示後 600ms（2x は 300ms）で自動送り、章カードも自動で閉じる。決断は先頭の選択肢を自動選択。自由行動は同席 NPC がいれば交流、体力 30 未満なら休む、それ以外は素振り。試合は attack 作戦で、各ラウンドの精度を `hash(seed, tick, "watch", round) % 36 + 60`（60〜95）から `submitTiming` へ適用する。エンディングは 8 秒表示後に seed+1 で次の周を開始してループする。`#btn-watch-pause`（aria-pressed）・`#btn-watch-speed`・`#btn-watch-exit` を持ち、タイマーは pause/exit/ending で必ず clear する。手動プレイ・セーブ・エンジンは不変。
- **機械可読な UI 契約**（dom_wiring テストの対象）: `#app` の `data-phase`（5種以上）、`#stage` の `data-place` / `data-slot`、`#btn-mute` の `aria-pressed`、試合内訳 `#match-power` / `#match-threshold` / `#match-rank` / `#match-supports`、ミニマップの各ノード `[data-place]`、主要ボタンはクラス `.btn` で CSS `min-height: 44px`。

## コンテンツ（game_content.js）

`globalThis.PART1_GAME_CONTENT`（UMD 風）に、基盤データを変更せずゲーム層の台詞・テキストを持つ。契約:

```js
{
  chapters: { "1": {title, text}, "2": {...}, "3": {...} },
  practice: { suguri: {name, desc}, renkei: {name, desc}, chousei: {name, desc} },
  actions: { practice: "練習", work: "バイト", rest: "休む", gear: "整備", talk: "交流", final: "決勝" },
  places: { "部室": {name, desc}, /* 5場所 */ },
  slots: { "午前": "...", "午後": "...", "夕方": "...", "夜": "..." },
  matches: {
    region: { title, intro, tips: [string], strategy: {attack, guard, bond}, roundLines: [string],
              resultWin: [string], resultLose: [string] },
    semi:   { ... 同形 ... },
    final:  { ... 同形 ... }
  },
  decisions: {
    semi:  { title, prompt, options: { cheer: {label, lines:[string]}, provoke: {...}, silent: {...} } },
    yuki:  { title, prompt, options: { honest: {...}, dodge: {...} } },
    final: { title, prompt, options: { minato: {...}, yuki: {...}, akagi: {...}, kurogane: {...} } }
  },
  epilogues: { epi_minato: {title, text, hidden}, epi_sena: {...}, epi_sena_romance: {...},
               epi_akagi: {...}, epi_kurogane: {...}, epi_none: {...} },
  titles: { win: "日本一の新人", lose: "あと一歩",
            relation: { epi_minato: "信頼の監督", epi_sena: "隣で支えた人", epi_sena_romance: "恋も勝ち取った日本一",
                        epi_akagi: "越えた赤城", epi_kurogane: "認め合ったレン", epi_none: "新しい予選の紙" } },
  ui: { stats: {skill, stamina, funds, gearLv}, axes: {affinity, trust, romance}, logTypes: {...} }
}
```

- engine は `content.epilogues`（回収率の分母・既知 ID）と `content.titles`（称号）だけを参照し、表示用テキストは UI が引く。
- すべて静的文字列で、実行時生成はしない。`</script>` / `</style` を含めない。


## テスト方針（独立テスト担当が契約から作成）

- Node `engine.test.cjs`: 初期状態 v2、tick 解決順（試合→ストーリー→自由行動）、章ディレクター、Beat 条件/once/cooldown/種別順、試合の開始・作戦・ラウンド・power の しきい値境界（59/60、40/55）、rank、サポート 54/55 境界と各効果、準決勝は進行保証・決勝は勝敗、決断の効果、エピローグ・称号・コレクション永続化、save/load の version 2 境界・不正拒否、決定性、入力非破壊。
- Node `dom_wiring.test.cjs`: `main.js` の `#id` 参照が `index.html` に存在、`data-phase` 5種以上、exact タグ5つ、`</script>`/`</style` 不在、外部 URL 不在、allowed[] に sample_game_export 抑止なし。
- Python `test_sample_game_export.py`: export/build（5ファイルインライン化含む）の既存表明を維持・更新。`game_content.js` の存在。
- Python `test_part1_sample_game_engine.py`: 両 Node テストを parametrize 実行。
- 実ブラウザ: タイトル→はじめから→朝ボード→行動→舞台移動→NPC クリック会話→試合（作戦→3R）→エンディング→セーブ/コンティニューを実クリックし、コンソールエラー0・場面切替・4時間帯の区別を確認。
- **初版から維持する契約**（engine テストに残す）: フィールド会話の条件評価（帯域・場所・時間・requires_all/any/forbids・a/b/c 役割と向き・relationships の向き付き min/max・requires_romance_allowed・needs_shared_event・fresh 4tick）、effects の適用規則（primary/secondary・floor/2・romance ゲート・0..100 clamp）、台詞のプレースホルダ展開と by_character / inner。
- **AC → 主テスト**の対応（新規分）: AC-G20=進行解決順と終了到達、AC-G21=章カードと目標、AC-G22=試合のしきい値・rank・進行保証、AC-G23=サポート 54/55、AC-G24=決断の数値効果、AC-G25=後日談・称号・コレクション、AC-G26=場面データ属性（静的）、AC-G27=会話状態（静的/実ブラウザ）、AC-G28=効果音/ミュート・reduced-motion（静的/実ブラウザ）、AC-G29=試合内訳 id、AC-G30=data-phase、AC-G31=基盤 diff ゼロと既存テスト、AC-G32=save/load 境界、AC-G33=実ブラウザ。
- **AC-G31 の「すべて利用」の測定**: export の `scenes` の ID 集合が `data/part1_dialogue.json` の全場面 ID と一致し、`story.beats` の ID 集合が `data/part1_story.json` の全 Beat ID と一致する（未知・欠落なし）。ゲームの選択経路が場面を恒久的に除外しないこと（無効軸・データ不正による警告対象がない）をテストで表明する。全 ID の実プレイ到達は確率のため求めない。

## リスク

- UI とエンジンの結合面が広い。イベント型と公開 API を本設計で固定し、実装を「エンジン」「UI」「コンテンツ」に分離する。
- 試合のバランス（しきい値・サポート）は実測で調整する。境界はテストで固定し、数値は `RULES` に集約する。
- 舞台の SVG 表現は外部画像を使わないため、作り込みの上限がある。時間帯×場所の組合せを CSS 変数で一貫させる。
- ブラウザ実操作の自動化は依存追加の人間ゲートのため、静的 DOM 監査＋エージェント/手動の実ブラウザ検証で補完する。


