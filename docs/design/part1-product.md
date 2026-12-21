# Design: 鉄屑の戦記 第1部 日本一編 — 製品版（part1-product-build）

- ステータス: approved（2026-12-20 ユーザー指示「骨格じゃないで本気で製品版レベルでやってください」）
- 関係: 基盤サンプルの契約は `docs/spec/part1-sample-game.md` / `docs/design/part1-sample-game.md`。本書は製品版の契約で、サンプル契約のうちエンジン API・state・UI の詳細を置き換える。export/build の外部契約（5資産→7資産に拡張）は本書で更新する。
- ループ: `docs/loop/part1-product-build.md`（L4）
- 不変条件: 単一HTML・実行時 LLM なし（LLM 意図モードは任意 ON の例外で、既定は OFF・オフライン）・外部アセットなし（CSS/インラインSVG/Web Audio 合成のみ）・オフライン・依存追加なし・基盤 `src/scenario_engine/{domain,pool,selection,story,world,generation}` と `data/*.json` は変更しない・ゲームロジックは決定的（`hash(seed, tick, key)` のみ。`Math.random`/`Date.now` をロジックに使わない）。

## 1. 製品目標（計測可能）

| 指標 | 目標 |
|---|---|
| エンディング登録 ID | ≥ 18（全 ID が到達可能。到達可能性テストで保証） |
| キャラクターアーク | NPC 4人 × 3段階（フラグ連鎖。プレイヤーはアーク対象外で、成長は数値と物語 Beat が担う） |
| NPC 間サブプロット | ≥ 6 |
| 1周のオフスクリーン出来事 | ≥ 20 |
| 噂・再会・日記の話題 | ≥ 15 |
| 新規ゲーム層の場面 | ≥ 60（既存33 + 追加） |
| ゲーム層の台詞量 | ≥ 25,000 字（バリアント込み） |
| 1周のプレイ時間 | 30〜45 分（想定） |
| state サイズ | ≤ 128 KiB |
| dist サイズ | ≤ 1.5 MiB |
| 検証 | `verify.ps1` passed / architecture exit 0 / Node engine テスト / DOM 静的監査 / 実ブラウザ通し |

## 2. ファイル構成

```text
sample_game/part1_japan1/
  index.html
  src/game_data.js      自動生成（基盤データ export）
  src/game_content.js   コア: chapters / matches / decisions / practice / places / slots / actions / ui / titles / topics
  src/game_cast.js      キャスト: 各キャラの goal / worry / secret / arc[3] / spotlights / hiddenLines / bios
  src/game_endings.js   エンディング・レジストリ（END-*）/ 後日談カード / 裏 vignettes / ギャラリー
  src/engine.js         純関数エンジン v3（UMD）
  src/main.js           UI コントローラ
  src/styles.css
  tests/engine.test.cjs / dom_wiring.test.cjs / world.test.cjs
  dist/part1_japan1.html
```

- インライン対象は 7 資産（styles / game_data / game_content / game_cast / game_endings / engine / main）。`index.html` の exact タグ順: styles, data, content, cast, endings, engine, main。
- 各コンテンツファイルは `globalThis.PART1_GAME_CONTENT` / `PART1_GAME_CAST` / `PART1_GAME_ENDINGS` を設定する（UMD 風、`module.exports` も可）。

## 3. state v3

初版（v2）のキーは `ending` を除いて維持し（`endingKey` が後継）、以下を追加する（version: 3）。`ending` は v3 のキー集合に含めない（旧セーブからの移行時のみ消費する）。

```json
{
  "version": 3,
  "world": {
    "lastTick": -1,
    "log": [{"id": 1, "tick": 3, "pairKey": "akagi|kurogane_jr", "place": "ゲーセン", "kind": "rivalry", "summaryKey": "w_akagi_ren_1", "witnessMask": 9, "knowMask": 9}],
    "mood": 0,
    "pairCooldown": {"akagi|kurogane_jr": 3},
    "intents": {"akagi": {"kind": "rival", "target": "kurogane_jr"}, "minato": {"kind": "rest", "target": null}}
  },
  "arcs": {"minato": 0, "sena": 0, "akagi": 0, "kurogane_jr": 0},
  "routeFlags": {"minato_notebook": false, "sena_tired": false, "akagi_confession": false, "ren_past": false},
  "endingKey": null
}
```

- `world.lastTick` は最後に world を進めた tick（同一 tick での二重実行ガード。`advanceWorld` は `lastTick === tick` なら何もしない）。
- `endingKey` がエンディングの正本（`endingKey != null` が終了確定）。`getEndingInfo` は `endingKey` と `ctx` から導出し、v2 の `state.ending` は使わない。`mergeMeta(meta, endingKey, cardId, title)` は `seenEndings`/`cards`/`titles` を一意・上限内で追加し `clears` を +1 し、`serializeMeta` は常に `parseMeta` で受理される文字列を返す。
- `world.log` は 80 件上限（古い順に削除）。`witnessMask` は実際に同席して目撃したキャラのビット、`knowMask` は目撃＋噂で知ったキャラのビット（5キャラ、`data.characters` の順）。噂は `knowMask` を広げるだけで `witnessMask` は変えない。会話の話題は `witnessMask` なら直接、`knowMask` のみなら伝聞として導出する。
- `arcs` は 0〜3 の段階（NPC 4人）。`routeFlags` は各キャラのルートフラグ。
- 既読・メタ・設定・バックログは state の外（別 localStorage キー）に置く。
- セーブは state をラップする: `{"slot": 1..3|"auto", "label", "savedAt", "state": <state v3>}`。既存 `part1_sample_game_save_v2` は「スロット1（旧）」として読み込み互換を保つ。
- メタ `part1_meta_v1`: `{"seenEndings": [], "seenVignettes": [], "readLineIds": [], "clears": 0, "cards": [], "titles": [], "secretsOpened": {}, "hiddenLinesSeen": []}`。NG+ はこのうち `seenEndings` / `seenVignettes` / `readLineIds` / `cards` / `titles` / `secretsOpened` / `hiddenLinesSeen` のみを引き継ぎ、数値・関係値・試合結果・arcs・routeFlags は初期化する。
- 設定 `part1_settings_v1`: `{"volume": 0..100, "muted": bool, "textSpeed": "instant|fast|normal|slow", "auto": bool, "skipRead": bool, "fontScale": "s|m|l", "reducedMotion": "auto|on|off"}`。

## 4. RULES v3

v2 の全キーに加え:
`WORLD_LOG_MAX`(80) / `WORLD_EVENTS_PER_TICK`(2) / `WORLD_PAIRS_MAX`(6) / `RUMOR_SPREAD_MAX`(3) /
`RUMOR_CHANCE`(40) / `RUMOR_TTL`(3) / `PAIR_COOLDOWN`(4) / `WORLD_EVENT_CHANCE`(60) /
`ARC_STAGES`(3) / `PAIR_DRAMA_GAP`(25) /
`PAIR_DRAMA_BOND`(70) / `ENDING_REGISTRY_MIN`(18) / `SAVE_SLOTS`(3) / `READ_LINES_MAX`(5000) /
`BACKLOG_MAX`(200) / `STATE_MAX_BYTES`(128 * 1024) / `DAY_MOODS`(5) / `NG_PLUS_MIN_CLEARS`(1)。

UI は `RULES` のみ参照し、数値を複製しない。

## 5. エンジン API v3（UMD・純関数）

v2 の全公開関数（`createNewGame`, `slotLabel`, `dayLabel`, `getRelationship`, `moodOf`, `serializeState`,
`deserializeState`, `resolveTick`, `pumpStory`, `needsMatch`, `performAction`, `chapterGoalsMet`, `chapterInfo`,
`startMatch`, `chooseStrategy`, `submitTiming`, `finishMatch`, `chooseDecision`, `parseCollection`,
`isValidCollection`, `mergeCollection`, `serializeCollection`, `getEndingInfo`, `epilogueFor`,
`timingGaugePeriod`, `RULES`）を維持し、次を追加する:

- **引数規約（v3）**: 状態や複数データを扱う関数は第1引数に `ctx = {data, content, cast, endings, meta?}` を取り、
  第2引数に `state` を取る形へ統一する（例: `resolveTick(ctx, state)`、`performAction(ctx, state, action)`、
  `startMatch(ctx, state, kind)`、`chooseDecision(ctx, state, decisionId, optionId)`）。`slotLabel(data, state)` /
  `dayLabel(data, state)` / `getRelationship(state, ...)` / `moodOf(state, charId)` / `serializeState` /
  `deserializeState(data, raw)` / `parseCollection` 等のデータ種別ごとの関数は従来の形を維持する。
  `ctx` の `data`/`content`/`cast`/`endings` は省略不可（欠落は例外）。`meta` は任意で、省略時は空メタ
  （`parseMeta(null)` 相当）。メタは state に持たず、UI が localStorage から読み込んで `ctx.meta` として渡し、
  エンディング時に `mergeMeta` の結果を保存する。
- `createNewGame(ctx, seed = 1) -> state`: NG+ の引き継ぎは `ctx.meta` から読む。
- `advanceWorld(ctx, state) -> state`: 1 tick の世界更新（下記）。`resolveTick` の先頭で呼ばれる。
- `resolveEnding(ctx, state) -> {key, entry, state} | null`: エンディング解決（下記。`ctx.meta` を参照）。返す `state` は `endingKey` を確定した新しい state。
- `getCharacterProfile(ctx, state, charId) -> {arcStage, goal, worry, secret, relationship, recentTopics}`
  （秘密の開示段階は `ctx.meta.secretsOpened` を参照）。
- `getDiary(state, cast, content?, data?) -> [{charId, text}]`: 各 NPC の知っている出来事から1行を導出（保存しない）。任意引数は表示名・話題テンプレートの解決に使う。
- `getRumors(state, cast, content?, data?) -> [{pairKey, text, witnessed}]`: 直近の world log から導出。`witnessed` はプレイヤーが witnessMask に入っているか。
- `parseMeta(raw) / mergeMeta(meta, endingKey, cardId, title, known?) / serializeMeta(meta)`: 不正は空扱い・非破壊。`known` は任意の `{endingIds, cardIds, hiddenIds}`（コレクション）で、指定時は追加前に既存の未知 ID を除去し、追加する終了 ID・カード・称号も既知のものだけにする（UI は endings/cast から既知集合を渡す）。
- `parseSettings(raw) / serializeSettings(settings)`: 不正は既定値。
- `galleryEntries(meta, endings) -> [{id, unlocked, title, hint}]`: ギャラリー表示用。
- `getTopicLines(state, cast, content, speakerId, listenerId, data?) -> [{kind: "witnessed"|"heard", text}]`: 会話への話題注入（任意の `data` はビット順解決に使う）。
- `endingReachable(key, endings) -> boolean`: レジストリ上の条件から到達し得るかの静的判定（テスト補助。到達可能性の保証はテストレシピが担う）。

すべて入力を破壊せず新 state を返す。失敗は `ok:false`（引数型エラーは例外可）。公開関数は design のイベント型を維持し、新規イベント型は `world`（噂・日記・ドラマ）、`arc`（キャラの弧）、`ending`（エンディング確定）を追加する。

## 6. ワールド tick（生きた世界）

`resolveTick` の先頭で `advanceWorld` を実行する（tick は消費しない）。

1. **NPC の意図と移動**: `charId` ごとに `intents[charId] = {kind, target}` を決める（契約: `docs/tasks/npc-autonomy/README.md`。traits・関係値・直近ペナルティ・jitter の決定的スコア、同点は jitter 小→`kind:target` 辞書順）。`seek|support|rival|avoid` は対象の居る場所へ移動し、`practice|rest` は `hash(seed, tick, charId, "loc") % cast[id].schedule.length` のスケジュール場所に留まる。プレイヤー位置は変えない。
2. **遭遇とオフスクリーン出来事**: 同場所のペアのうち、どちらかが相手を対象にした意図を持つもの（相互優先）を最大 `WORLD_EVENTS_PER_TICK` 件、`PAIR_COOLDOWN` 制限で処理する。候補は `cast` の `worldEvents`（`{id, summaryKey, kinds, minBond?, maxBond?, requiresFlags?, effects?}`）から帯域・フラグで絞り、kind の優先は「affinity 非対称（A→B と B→A の差）が `PAIR_DRAMA_GAP` 以上なら `conflict` → 意図（`avoid`: conflict→daily / `rival`: rivalry→conflict→daily / `seek|support`: bond→daily / なし: daily）→ 候補が無ければ daily」。同一 kind 内は `hash(seed, tick, pairKey, "pick") % candidates.length`（ID 順）。`effects` は `[{"from": "a"|"b"|キャラID, "to": ..., "axis": "affinity|trust|romance", "delta": int}]` で、`a`/`b` は pair の ID 昇順の1人目/2人目に解決し、既存 `applyEffect`（数値はプログラム適用）で反映する。`witnessMask` は参加者2人と同席した第三者、`knowMask` の初期値は `witnessMask`。会話の話題は `witnessMask` に含まれれば直接、`knowMask` のみなら伝聞として扱う（参加者自身は直接）。`pairCooldown[pairKey] = tick + PAIR_COOLDOWN`。旧来のハッシュ抽選による遠隔イベントは行わない。
3. **知識と噂**: log に `witnessMask`（同席者＝目撃ビット）と `knowMask`（初期は witnessMask）で追記。生成から `RUMOR_TTL` tick 以内、`hash(seed, tick, "rumor:" + pairKey + ":" + charId) % 100 < RUMOR_CHANCE` を満たす非知識 NPC（ID 順）へ最大 `RUMOR_SPREAD_MAX` 人まで伝播させ `knowMask` を広げる（`witnessMask` は不変）。プレイヤーは目撃したものだけを直接知り、それ以外は「噂」として扱う。
4. **非対称ドラマ**: ペアの A→B と B→A の affinity 平均差 ≥ `PAIR_DRAMA_GAP` で「すれ違い」、両者平均 ≥ `PAIR_DRAMA_BOND` で「意気投合」をクールダウン付きで検出し、専用イベント（log kind）を起こす。
5. **NPC の目標と悩み**: `cast[id].goal / worry / secret` を人物帳に表示。`arcs[id]` は `cast[id].arc[stage].requires` を満たすと進み、`arc` イベント（tick 非消費ではなく、その tick の通常イベントに併記するか世界イベントとして log に残す）を出す。
6. **章の空気**: `world.mood = min(4, floor(tick / 4))`（Day 進行）。`content.slots` の情景と候補重みに反映する。

決定性: 全経路 `hash(seed, tick, key)` のみ。`Math.random` / `Date.now` 不使用。

## 7. エンディング解決

- `endings.registry` はオブジェクト（キー = 明示 ID、値 = `{id, order, title, cardId, outcome: "champion|finalist|bad_burnout|bad_broken|hidden|true", requires: {...}, tagline, hint}`）。`order` は解決順（小さいほど優先）で、`true > hidden > bad > character > none` の序列を番号で表現する。読込時にキーと `id` の一致・`order` の一意性・必須フィールド・既知の `cardId` を検証し、不正は Error にする。
- 解決は `resolveEnding` がレジストリを `order` 昇順に走査し、`requires` を最初に満たした1件を採る（同 order は読込時に禁止）。条件は `{outcome?, minRelationship?: {charId, axis, min}, flags?, romance?, arcMin?, clearsMin?, secretsOpened?}` の AND。`endingKey` を state に保存し、`meta` に記録する。
- 回収帳は `meta.seenEndings`（分母はレジストリ件数）。ギャラリーは未回収を `???`＋`hint` で表示。
- **導出フラグ**: `resolveEnding` は条件評価のフラグ集合に、state から決定的に導出した次のフラグを加える（state は書き換えない）: `燃え尽き`（体力 0）、`孤立`（非プレイヤー全員について player→相手 の全軸が初期値以下）、`部の亀裂`（world log の conflict イベント ≥ 3、または player→相手 affinity 平均 < 40、または決断で `semi="provoke"` かつ `yuki="dodge"` を選んだ）。これにより bad 系エンディングは実プレイで到達し得る。
- **到達可能性テストの契約**: テスト側はエンディング ID ごとに独立の「レシピ」を持つ（公開 API のみを使い、`createNewGame` → 行動・試合・決断を順に適用して状態を作る）。レシピはレジストリの `requires` フィールドを写経せず、プレイ戦略（練習と試合、交流の有無、決断の選択など）だけを記述し、期待は `resolveEnding(state).key === id`。bad 系は導出フラグに至る戦略で到達させる。全レジストリ ID にレシピがあり、全件成功することを表明する。`endingReachable` は補助的な静的判定に留め、これ単独で到達可能性を主張しない。
- NG+: `ctx.meta.clears >= NG_PLUS_MIN_CLEARS` のとき `createNewGame(ctx, seed)` が `seenEndings` / `seenVignettes` / `readLineIds` / `cards` / `titles` / `secretsOpened` / `hiddenLinesSeen` のみを引き継ぎ、数値・関係値・試合結果・arcs・routeFlags は初期化する。真 ED は NG+ 限定（`clearsMin`）。

## 8. コンテンツ契約

### game_content.js（コア）
既存キー（chapters / practice / actions / places / slots / matches / decisions / epilogues / titles / ui）を維持し、追加:
- `topics`: `{witnessed: [...], heard: [...], diary: [...], rumor: [...]}`（`{topic}` 差し込み用の短文テンプレート。`{name}` `{place}` 使用可。`heard` は「〜らしい」で伝聞と分かる文にする）。
- `matchDrama`: 試合中・前後の掛け合い。
- `ui.endingOutcome`: outcome 別の見出し（日本一 / 準優勝 等）。
- `extraScenes`: ゲーム専用の追加場面（`data.scenes` と同じ形のオブジェクト配列。id は `gx_` 接頭辞で一意）。エンジンは `data.scenes` と連結してフィールド会話プールにする。合計（`data.scenes` + `extraScenes`）が 60 以上になること。
- **台詞量の計測**: `game_content.js` / `game_cast.js` / `game_endings.js` の全文字列値に含まれる日本語文字（ひらがな・カタカナ・漢字）の総数で数え、25,000 以上。計測はテストで行う（手作業の概算ではなく機械計測）。

### game_cast.js
`{ "minato": { goal, worry, secret, bio, schedule: ["部室", ...], arc: [{flag, requires, title, line}, {..}, {..}], worldEvents: [{id, summaryKey, kinds, minBond?, maxBond?, requiresFlags?, effects?}], spotlights: [...], hiddenLines: [...] }, ...NPC 4人（minato / sena / akagi / kurogane_jr） }`。プレイヤー（player）はアークを持たず、`data.characters` の設定と物語 Beat で扱う。
- `arc` は3段。`requires` は engine の条件 DSL のサブセット（`{minRelationship: {axis, min}, flagsAny, flagsAll, tickMin}`）。
- `worldEvents` は6件以上/キャラ（うち少なくとも1件は誰かとの pair）。

### game_endings.js
`{ registry: {"END-champion-minato-bond": {...}, ...}, cards: {cardId: {title, text, hidden}}, galleryHints: {id: "..."}, vignettes: [{id, title, requires, lines}] }`。
- レジストリは18件以上（champion/finalist × 6関係 = 12 + bad 3 + hidden 2 + true 1 = 18 以上）。
- 後日談カードは `epi_*` 16種以上（勝敗 × 関係・恋愛・特殊）。
- `vignettes` は8本（固定 tick・条件・短い裏話。目撃で後日談が変わる）。

### 既読・バックログ・設定
- 既読行 ID は `readLineIds`（meta）。バックログは UI 側の直近200行リングバッファ（state 外）。
- 設定は `part1_settings_v1`。音量・ミュート・文字速度・オート・既読スキップ・文字サイズ・reduced-motion を保存。

## 9. UI

- **画面**: タイトル（はじめから / つづきから / ギャラリー / 設定）、ゲーム（朝ボード / 舞台＋行動 / 会話 / 試合 / 夜ボード / エピローグ）、エンディング、モーダル（メニュー・設定・バックログ・キャラ詳細・ギャラリー）。
- **舞台**: 場所×時間帯の背景に加え、表情差分（眉・目・口・頬）、まばたき・呼吸・視線、場所別立ち位置、話者のスポットライト、心情グリフ（好感度=ハート / 信頼=盾 / 恋愛=星）。
- **関係値マップ**: プレイヤー中心の放射ネットワーク（SVG）。有向エッジ、軸色、ノードクリックでキャラ詳細。表形式の代替テキスト併設。
- **キャラ詳細**: バスト、3軸バー、goal/worry/secret（開示段階）、arc段階、最近の話題。
- **日記・噂**: 夜ボードに「今日の噂」「関係の変化」。各 NPC の知っている範囲だけを表示（知識分離）。
- **ギャラリー**: エンディング一覧（未回収は `???`＋ヒント）、後日談カード、称号、回収率。
- **エンディング演出**: 結果スタンプ → 称号 → 後日談カード → 回収帳フリップ → 紙吹雪の段階表示（スキップ可、reduced-motion は即時）。
- **試合**: VS カットイン、ラウンドごとのゲージ速度上昇、PERFECT ゾーン、停止時のヒットストップと揺れ、サポート発動バナー、結果内訳。
- **効果音**: Web Audio 合成のみ（UI・文字音・関係値・試合・章・エンディング）。マスター音量・ミュートを設定に保存。メロディ付き BGM は作らない。
- **モバイル**: ≤720px で舞台上部固定・下部タブ（舞台 / 仲間 / 記録 / メニュー）、主要ターゲット 44px 以上。
- **キーボード**: Enter/Space 送り・停止、数字キー行動、B バックログ、A オート、S 既読スキップ、Esc で最上位モーダルを閉じる。モーダル中は背後ショートカット無効。
- **LLM 意図モード（任意・既定 OFF）**: 設定で ON にしたときだけ、各 NPC の文脈（`buildIntentContexts`: 本人の性格・関係値・目撃した直近イベント）を LM Studio 等の OpenAI 互換ローカル API へ送り、返った意図を `setExternalIntents` で注入する。全員分が揃わなければ従来の決定的意図で進め、失敗はトースト後に 3 tick 再試行しない。CSP の `connect-src` は loopback（`http://127.0.0.1:*` / `ws://127.0.0.1:*`）のみを許可し、OFF では通信しない。詳細は `docs/tasks/llm-everywhere/README.md`、AC は AC-G37。
- **機械可読な DOM 契約**（dom_wiring の対象）: `#app[data-phase]`、`#stage[data-place][data-slot]`、`#btn-mute[aria-pressed]`、`#match-power` / `#match-threshold` / `#match-rank` / `#match-supports`、`#minimap-svg [data-place]`、`#gallery-screen`、`#gallery-list [data-ending-id]`、`#settings-modal`、`#backlog-modal`、`#character-modal`、`#relationship-map`、`#save-slots [data-slot]`、`#diary-panel`、`#rumor-feed`、`#ending-sequence`。`.btn` は `min-height: 44px` 以上。

## 10. テスト方針

- Node `engine.test.cjs`: 既存契約の維持＋world tick（移動・オフスクリーン・knowMask・噂・ドラマ・arc・mood の決定性と上限）、エンディング解決（順序・重複排除・境界）、NG+、meta/settings の parse、save slot ラッパ、既読、日記/噂の導出、topic 注入。
- Node `world.test.cjs`: 世界更新とエンディング解決の golden（seed 固定の状態列）と到達可能性（レジストリ全 ID がテスト内レシピで到達）。
- Node `dom_wiring.test.cjs`: 既存＋新画面の ID（ギャラリー・設定・バックログ・キャラ詳細・関係マップ）・データ属性・外部参照なし。
- Python `test_sample_game_export.py`: 7資産インライン化、終了タグ拒否、決定性、dist 一致。
- 実ブラウザ: タイトル→開始→行動→会話→試合→決断→エンディング→ギャラリー→設定→バックログ→つづきから、モバイル幅、キーボードのみ、reduced-motion。

## 11. セーブ・メタ・設定の検証契約（外部入力）

- **スロットラッパ** `{"slot", "label", "savedAt", "state"}`: キーはちょうど4つ（未知キー拒否）。`slot` は要求スロット（`1|2|3|"auto"`）と一致。`label` は文字列 ≤100、`savedAt` は文字列 ≤40。`state` は state v3 として `deserializeState` の厳格検証（version 3・既存のキー集合・型・値域・上限）。生文字列は 256 KiB 以下、`state` の直列化は `STATE_MAX_BYTES`（128 KiB）以下。いずれかの違反は `ok:false`（例外を投げない）。
- **旧セーブ互換**: `part1_sample_game_save_v2`（version 2 の state）は読み込み時のみ v2 検証を通し、成功したら既定値で v3 へ移行してスロット1の「旧セーブ」として扱う。失敗時は無視して既存値を破壊しない。
- **メタ** `part1_meta_v1`: キーはちょうど `{seenEndings, seenVignettes, readLineIds, clears, cards, titles, secretsOpened, hiddenLinesSeen}`。`seenEndings`/`seenVignettes`/`cards` は文字列配列で一意・各 ≤100（`parseMeta` は構造・型・上限のみ検証し、既知 ID の照合は `mergeMeta(..., known?)` と `galleryEntries` で行い、未知 ID は保存・表示から除外する）、`titles` は文字列 ≤100 で ≤100、`readLineIds` は `^[0-9a-f]{8}$` の一意な配列 ≤5000、`clears` は 0〜100000 の整数、`secretsOpened` は NPC ID → 0〜3 の arc 開示段階の辞書（値域は `parseMeta` が検証し、未知キーは `mergeMeta` と UI 正規化で除外）、`hiddenLinesSeen` は隠し台詞 ID の一意な配列 ≤100（未知 ID は `mergeMeta` で除外）。不正は例外を投げず空メタを返し、破損時は `part1_meta_v1.corrupt` へ退避してから再開する。
- **設定** `part1_settings_v1`: キーはちょうど `{volume, muted, textSpeed, auto, skipRead, fontScale, reducedMotion}`。`volume` は bool 不可の整数 0〜100、`muted`/`auto`/`skipRead` は bool、`textSpeed` は `instant|fast|normal|slow`、`fontScale` は `s|m|l`、`reducedMotion` は `auto|on|off`。不正項目は既定値に落とし、例外を投げない。
- **旧コレクション** `part1_sample_collection_v1`: 有効なら v2 メタへ移行して読み込み、無効なら空扱い（既存値は保持）。
- **DOM/通信の安全契約**: データ由来文字列は `textContent`。`innerHTML` は静的テンプレートの許可制のみ。CSP meta（`default-src 'none'`, `form-action 'none'`, `base-uri 'none'`）を維持。`eval` / `new Function` / `fetch` / `XMLHttpRequest` / `WebSocket` は dom_wiring で不在を機械検査する。Web Audio は失敗しても進行を止めない（try/catch）。
- 7資産インライン化は既存の `build_single_html` の終了タグ拒否（`</script` / `</style`）と外部参照検出を継承する。

## 12. リスク

- コンテンツ量が大きく、執筆品質のばらつき・口調の揺れ。口調シートを cast ファイルに置き、執筆者間で共有する。
- UI とエンジンの結合面が広い。データ属性とイベント型を本書で固定する。
- エンディングの到達可能性はテストで保証するが、実際の遊びでの偏りはプレイテストで調整する。
- dist が 1.5 MiB を超えそうならコンテンツを分割・圧縮ではなく削減する。


