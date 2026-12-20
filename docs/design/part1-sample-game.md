# Design: 1部 日本一編 サンプルゲーム

- ステータス: approved（2026-12-20 ユーザー指示）
- 対応 spec: `docs/spec/part1-sample-game.md`（approved）
- 既存設計との関係: `docs/design/world-foundation-concept.md` / `saga-flow.md` / `game-integration.md` / `ui-interaction.md` のアイデアを、既存3D基盤を改造せず単一HTMLサンプルとして具体化する。

## 全体構成

```text
data/part1_dialogue.json (33場面) ─┐
data/part1_story.json (16 Beat) ───┼─ src/scenario_engine/sample_game_export.py
src/scenario_engine/world/presets.py (part1_preset: 5キャラ/5場所/4時間帯/3軸) ─┘
        │ export
        ▼
scripts/export_part1_sample_game.py → sample_game/part1_japan1/src/game_data.js
        │                                      │
        ▼                                      ▼
sample_game/part1_japan1/src/engine.js  ← 純関数ゲームエンジン（UMD: browser global + CommonJS）
sample_game/part1_japan1/src/main.js    ← DOM UI コントローラ（window.PART1_ENGINE / PART1_GAME_DATA を使用）
sample_game/part1_japan1/src/styles.css / index.html
        │ scripts/build_part1_sample_game.py（インライン化）
        ▼
sample_game/part1_japan1/dist/part1_japan1.html（単一HTML・外部参照なし）
```

- 実行時にLLM・ネットワーク・外部アセットは使わない。数値・フラグ・関係値はすべて engine.js の純関数が更新し、UI は表示と入力のみを担う。
- 層宣言: `docs/architecture-rules.json` の `sample-game-export-isolation` が既存層（domain / pool / selection / generation / infrastructure / cli / world / story）から `sample_game_export` への依存を禁止する（`sample_game_export` は外側のアダプタで、逆方向の world / story 利用は許可）。
- 既存 Python の `part1_preset` / `load_templates` / `BeatPack` を正本として export し、ゲーム側にデータを手書き複製しない。

## Python 側 API（`src/scenario_engine/sample_game_export.py`）

- `SAMPLE_GAME_SCHEMA_VERSION = 1`
- `load_part1_story(path: str | Path | None = None) -> BeatPack`: 既定 `data/part1_story.json` を `BeatPack.from_dict` で検証して返す。入力境界として 1 MiB（`STORY_JSON_MAX_BYTES = 1024 * 1024`）以下・UTF-8（BOM なし）・NaN/Infinity なし・過深ネストなしを要求し、違反は `ValueError`（ファイル不在・`OSError` は `OSError` のまま、JSON 不正・BeatPack 検証失敗は `ValueError`）。サイズ超過は `stat` で読込前に拒否し、読込時にも再確認する（TOCTOU 緩和）。
- `export_part1_sample_game_data(*, seed: int = 0, settings: WorldSettings | None = None, templates: Iterable[dict] | None = None, story: BeatPack | None = None) -> dict[str, Any]`:
  - 決定的。返す辞書のトップレベルキー: `schemaVersion`, `title`, `theme`, `worldRules`, `victoryCondition`, `slots`, `places`, `axes`, `characters`, `scenes`, `story`。
  - `slots`: `["午前","午後","夕方","夜"]`。`places`: `["部室","アリーナ控室","ゲーセン","屋上","商店街"]`。
  - `axes`: enabled 軸のみ `[{key,label,initial}]`（affinity/trust/romance）。
  - `characters`: 5人。各 `{id,name,role,gender,personality,speech,goal,forbidden,catchphrase,firstPerson,honorific,isPlayer,romanceInterest,romanceTendency,sociability}`。`romanceInterest` は `"any"`/`"none"`/文字列/文字列リストのまま JSON 化。
  - `scenes`: 33関数。各 `{id,label,minPrimary,maxPrimary,places,time,requiresAll,requiresAny,forbids,setsFlag,needsSharedEvent,aRole,bRole,cRole,requiresRomanceAllowed,relationships,lines,linesVariants,effects,effectsByAxis}`。未指定の任意項目は省略可（キーがある場合のみ値）。`places`/`time` は未指定なら省略または null（runtime は配列がある場合のみ判定）。`lines`/`linesVariants` は深いコピー（`by_character` 等を保持）。数値は int（bool 不可）。
  - `story`: `beat_pack.to_dict()` の結果（`beats` は ID 昇順、`initial_flags`/`external_flags` はソート済み。各 Beat は `id,kind,when,participants,once,cooldown,priority,lines,effects,sets_flags,clears_flags`）。
- `to_js_module(data: Mapping[str, Any], *, variable: str = "PART1_GAME_DATA") -> str`:
  - 変数名は `^[A-Za-z_$][A-Za-z0-9_$]*$` のみ許可（不正は ValueError）。
  - 出力は手編集禁止コメント＋以下形式（JSON は `ensure_ascii=False`）:
    ```js
    // 自動生成: scenario_engine.sample_game_export.to_js_module
    // 手で編集しない（正本は Python の export とテスト）。
    (function (root) {
      root.PART1_GAME_DATA = { ...JSON... };
      if (typeof module !== "undefined" && module.exports) {
        module.exports = root.PART1_GAME_DATA;
      }
    })(typeof globalThis !== "undefined" ? globalThis : this);
    ```
- `build_single_html(source_dir: str | Path, *, output: str | Path | None = None) -> str`:
  - `source_dir/index.html` の開発用参照（`<link rel="stylesheet" href="src/styles.css">`、`<script src="src/game_data.js"></script>`、`<script src="src/engine.js"></script>`、`<script src="src/main.js"></script>`）を、それぞれ `<style>...</style>` と `<script>...</script>` に置換してインライン化する。置換対象が欠けている場合は ValueError。
  - 結果に外部参照の `src="` / `href="http` / `@import` 等が残っていないことを検証する（コメント内の説明文は可）。プロトコル相対（`src="//…"` / `href="//…"` / `url(//…)`）も外部参照として拒否し、`url(#gradient)` 等の同一文書内参照は許可する。`output` 指定時は UTF-8 で書き出す。
- `scripts/export_part1_sample_game.py`: `--out`（既定 `sample_game/part1_japan1/src/game_data.js`）。`to_js_module(export_part1_sample_game_data())` を書き出し、場面数・Beat数を表示。
- `scripts/build_part1_sample_game.py`: `--out`（既定 `sample_game/part1_japan1/dist/part1_japan1.html`）。`build_single_html` を呼び出す。

## ゲームエンジン API（`sample_game/part1_japan1/src/engine.js`）

UMD 形式:
```js
(function (root, factory) {
  const api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.PART1_ENGINE = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () { ... return { ... }; });
```
すべての状態更新関数は入力を破壊せず、`JSON.parse(JSON.stringify(state))` 相当で複製した新 state を返す。`data` は常に `window.PART1_GAME_DATA` / `require('./game_data.js')` のオブジェクトを第1引数で受ける。

ルール定数は `RULES`（`Object.freeze`）として公開し、エンジン内部もリテラルでなくこれを参照する。UI は表示・disabled 判定に `RULES` を使い、数値を複製しない。キー: `STAT_MAX`(100) / `PRACTICE_GAIN`(9) / `PRACTICE_GAIN_LOW`(3) / `PRACTICE_LOW_STAMINA`(20) / `PRACTICE_STAMINA_COST`(12) / `REST_GAIN`(30) / `GEAR_COST`(1200) / `GEAR_MAX`(5) / `WORK_BASE`(700) / `WORK_PER_PRECISION`(8) / `WORK_STAMINA_COST`(14) / `FINAL_THRESHOLD`(60) / `FRESH_WINDOW`(4) / `LOG_MAX`(50) / `LAST_EFFECTS_MAX`(20)。

### state スキーマ（version 1）

```json
{
  "version": 1,
  "seed": 1,
  "tick": 0,
  "playerId": "player",
  "locations": {"player": "部室", "minato": "...", "...": "..."},
  "feelings": {"from|to|axis": 50},
  "pairFlags": {"id1|id2": ["助言済み"]},
  "pairHistory": {"id1|id2": [{"tick": 0, "place": "部室", "summary": "..."}]},
  "sceneLastUsed": {"id1|id2|sceneId": 0},
  "story": {"flags": ["物語開始"], "used": [], "lastFired": {}, "finished": false},
  "stats": {"skill": 20, "stamina": 80, "funds": 2000, "gearLv": 0},
  "finalDone": false,
  "lastEffects": [],
  "log": []
}
```
- ペアキーは常に `[id1,id2].sort().join("|")`。`feelings` は全キャラペア×有効軸を軸 initial で初期化し、0〜100 の整数。
- `locations` の NPC は tick ごとに `hash(seed, tick, charId, "loc") % pool.length`（キャラ別プール）で決定。プレイヤーは初期「部室」、`talk` でのみ変更。プール: minato=`["部室","アリーナ控室","部室","屋上"]`, sena=`["部室","商店街","アリーナ控室","部室"]`, akagi=`["ゲーセン","アリーナ控室","屋上","ゲーセン"]`, kurogane_jr=`["ゲーセン","屋上","アリーナ控室","ゲーセン"]`。`pumpStory` 開始時に現在 tick の配置へ同期する。
- `lastEffects` は直近イベントの効果記録（`{from,to,axis,delta,before,after}` の配列、上限 20）、`log` は直近イベント要約（`{tick, type, text}` 上限 50）。

### 公開関数

- `createNewGame(data, seed = 1) -> state`: 上記初期状態。locations は tick0 で同期済み。
- `slotLabel(data, state) -> string`: `data.slots[state.tick % data.slots.length]`。`dayLabel(state, data?)` は `Math.floor(state.tick / slots.length) + 1` を `"N日目"` で返す（`dayLabel(data, state)` に統一）。
- `getRelationship(state, from, to, axis) -> number`: feelings 参照（欠測は 50）。
- `pumpStory(data, state) -> {state, event}`: 複製し locations 同期。`finished` なら event=null。`nextBeat` が無ければ event=null。あれば Beat を発火し、effects 適用（romance ゲート含む）・flags を `clears_flags` 除去→`sets_flags` 追加・used/lastFired 更新・`finished |= kind==="ending"`・参加者全ペアの pairHistory 記録（summary は Beat ID と参加者名）・tick+1・log 追加し、event を返す。
  - `event`: `{type:"story", beatId, kind, title, lines:[{speaker,text,inner?}], effects, place, tick:発火時tick, flagsSet, flagsCleared}`。`lines` の speaker はキャラIDまたは `"narrator"`。`title` は `kind==="ending" ? "エンディング" : kind==="special" ? "特別シーン" : "ストーリー"`（UIが使う）。
- `needsFinalBattle(state) -> boolean`: `!finished && !finalDone && tick >= 18 && story.flags.includes("決勝戦開始")`。
- `performAction(data, state, action) -> {state, ok, event?, error?}`:
  - `action.type`: `"practice" | "rest" | "gear" | "work" | "talk"`。
  - 複製して現在 tick の locations を同期。不正な type / place 外 / precision 非数値は `ok:false`・`error` を返し、**元 state を変更しない**（返す state は元と等価）。
  - 成功時は必ず `tick += 1` し、event を返す:
    - 共通 event: `{type:"action"|"fieldTalk", actionType, title, lines, effects, statChanges:{...}, place, tick:実行時tick, sceneId?, pair?}`。
    - `practice`: `delta = stats.stamina < 20 ? 3 : 9`、skill=min(100,skill+delta)、stamina=max(0,stamina-12)。statChanges は実変化量。lines はシステムナレーション1行（speaker:"narrator"）。
    - `rest`: stamina=min(100,stamina+30)。statChanges 実変化量。lines ナレーション1行。
    - `gear`: 条件 `funds >= 1200 && gearLv < 5`。満たさなければ `ok:false`・state不変。成功で funds-1200、gearLv+1。lines ナレーション1行。statChanges に `funds:-1200, gearLv:+1`。
    - `work`: `precision` は 0〜100 の有限数（範囲外/非数値は ok:false）。`gain = 700 + Math.round(precision * 8)`。funds += gain、stamina = max(0, stamina-14)。lines ナレーション1行。statChanges に `funds:+gain, stamina:実変化量`。
    - `talk`: `action.place` が places に無ければ ok:false。locations.player = place。同席 NPC（player 以外）と条件を満たす場面候補を収集し、無ければ `type:"action"`・`sceneId:null` のナレーション（「誰もいない」「会話は生まれなかった」等）で tick+1。候補があれば直近4tickで未使用のものを優先し、`hash(seed, tick, "talk", candidateKey)` で決定的に1件選択。台詞展開・effects 適用（AC-G10）・sets_flag・pairHistory 追加（参加者全ペア）・sceneLastUsed 更新・lastEffects/log 更新・tick+1。event は `type:"fieldTalk"`, `sceneId`, `pair:[playerId, npcId]`（向きは選択した a,b）、`lines`（speaker はキャラID/narrator、`inner` は保持）、`effects`、`statChanges:{}`。
- `finalBattleResult(data, state, timingScores) -> {power, threshold, won, avgTiming, avgBond}`: `timingScores` は長さ3の 0〜100 の有限数の配列（不正は例外 TypeError/RangeError）。`avgTiming`=平均、`avgBond`=非プレイヤー4人の `(affinity(player,o)+trust(player,o))/2` の平均。`power = Math.round(skill*0.5 + avgTiming*0.3 + gearLv*4 + avgBond*0.2 + (stamina>=20 ? 5 : -5))`、`threshold=60`、`won=power>=60`。
- `applyFinalBattle(data, state, timingScores) -> {state, event, result}`: `needsFinalBattle` が false でも計算は行うが `ok` フィールドは付けない（UIが前提を保証）。複製し `result` を計算、`finalDone=true`、`tick=Math.max(tick,20)`、勝利なら `story.flags` に external flag `決勝勝利` を追加（重複しない）。event は `{type:"finalBattle", actionType:"final", title:"日本一決定戦", lines:結果ナレーション, effects:[], statChanges:{}, place:locations.player, tick:実行時tick, result}`。`tick` フィールドは更新前の tick でよい。log 追加。
- `getEndingInfo(data, state) -> {ended, clear, beatId, rank, tagline}`: `ended = state.story.finished`。beatId は used に含まれる ending beat の ID（p1_13_ending_win / p1_14_ending_lose）または null。clear は win なら true、lose なら false、未終了は null。rank は win=`"日本一の新人"`、lose=`"あと一歩"`、未終了=`""`。tagline は win=`"弱小チームの新人が日本一に輝いた！"`、lose=`"決勝の扉は目前で閉じた。次はきっと掴める。"`、未終了=`""`。
- `moodOf(state, charId) -> string`: `lastEffects` を新しい順に見て、`to===charId || from===charId` の最初の記録の `delta > 0` → `"上機嫌"`、`delta < 0` → `"不機嫌"`、なければ `"穏やか"`（lastEffects は新しい記録を末尾に追加する実装でよいが、moodOf は末尾から探索）。UI の状態ラベル。
- `serializeState(state) -> string`: `JSON.stringify(state)`。
- `deserializeState(data, raw) -> {ok, state?}`: `raw` が文字列かオブジェクト。JSON parse、`version===1`、必須キー・型、playerId/キャラ/場所/軸の妥当性、story.flags/used 等の配列、feelings の数値範囲を検証。不正は `{ok:false}` を返し例外を投げない。正常は `{ok:true, state}`（deep clone で返す）。
- 追加の純関数（テスト補助・UI補助）は公開してよいが、上記シグネチャ・挙動は維持する。

### フィールド会話選択の詳細

- 候補は現在地の同席 NPC ごとに、`[player, npc]` と `[npc, player]` のうち役割条件（a_role/b_role）を満たす向き。両方満たす場合は `[player, npc]` を優先。
- 条件: primary=affinity の双方向最小値が minPrimary..maxPrimary、places がある場合は現在地を含む、time がある場合は現在スロットを含む、requires_all ⊆ (pairFlags ∪ story.flags)、requires_any は空でない限りいずれか含む、forbids ∩ (pairFlags ∪ story.flags) = ∅、needs_shared_event なら pairHistory が空でない、relationships の各条件を向き付き feelings（欠測50）で評価（min/max 両端含む）、requires_romance_allowed なら `romanceAllowed(a,b)`（両者の romance_interest が相手の gender を許容: "none" false, "any" true, 配列 includes, 文字列一致）が true。
- c を必要とする場面（c_role がある、または lines/lines_variants に speaker "c" や `{c...}` トークンがある）は、同じ場所にいる a,b 以外の NPC（player を含まない、ID 昇順）から c_role 一致者を探し、いなければ候補外。選ばれた c は台詞置換・effects には使わない（effects は a/b のみ）。
- 候補キーは `pairKey|sceneId|a,b`。候補が複数なら `hash(seed, tick, "talk", candidateKey) % candidates.length` で選択（簡潔・決定的でよい）。
- 直近4tick以内に同一ペアキー＋同一 sceneId を使用した候補は fresh でなく、fresh 候補が1件以上あれば fresh のみから選ぶ。
- 台詞選択: `lines`（非空）＋ `linesVariants`（非空各配列）を選択肢とし、`hash(seed, tick, "lines", sceneId, pairKey) % choices.length` で決定。`by_character` は話者ID一致で本文上書き。置換は長いトークン（`_first` 等）を短い `{a}` 等より先に置換する。
- `past_event`: needs_shared_event の場合、該当ペアの pairHistory の最新 summary（無ければ空文字）。
- `sets_flag`: 正準ペアキーの pairFlags に追加（重複なし）。

### ストーリー条件評価

`data.story.beats` の `when` を評価する。コンテキストは flags=story.flags、place=locations.player、participants_here=player と同じ場所の全キャラ集合、time_label=slotLabel、tick、feelings。対応キー: `flags_all`（全て含む）、`flags_any`（いずれか）、`forbids`（どれも含まない）、`place_any_of`（place ∈ 配列）、`time_any_of`、`all_participants_here`（beat.participants ⊆ participants_here の真偽が値と一致）、`relationship`（from/to をキャラIDとして feelings の axis を min/max 両端含みで判定; 欠測は50、a/b トークンは participants の先頭/2番目）、`min_tick`、`last_event_kind`（実装簡略化の場合は未使用として扱うが、条件に存在したら直前イベント種別で判定）。未知キーは無視せず条件不成立とする。

## UI 設計（`main.js` / `styles.css` / `index.html`）

- 単一HTML（`dist/part1_japan1.html`）と同じソースを開発用 `index.html` で提供。外部CDN・画像・フォント読み込みなし（絵文字・CSSグラデーション・SVGインラインのみ）。
- 画面:
  1. **タイトル画面**: 作品名「鉄屑の戦記 第1部 日本一編」、サブタイトル「scenario-engine サンプルゲーム」、説明（日常で仲間と過ごし、選択と関係値が決勝へ効く）、「はじめから」「つづきから」（セーブがある時のみ有効）、操作説明。
  2. **メイン画面**:
     - ヘッダ: 日付・時間帯（例 `1日目 午前`）、現在地、目標表示（決勝まで/エンディング）、「タイトルへ」ボタン。
     - キャラステージ: 4 NPC のカード（名前・役割・現在地バッジ・moodOf の状態ラベル・3軸の関係バー（player→相手 と 相手→player の数値を併記））。プレイヤーの場所にいるキャラは強調。
     - ステータス: 実力/体力/資金/機体Lv をバー・数値で表示。
     - アクションパネル: 「行動を選ぶ」→ 練習 / バイト / 休む / 整備（資金不足・Lv5時は disabled と理由）/ 交流（場所選択を開く）。決勝戦条件を満たす時は行動の代わりに「日本一決定戦へ」ボタン。
     - 場所選択: 5場所ボタン、現在の同席 NPC 名を表示。
     - タイムライン: 直近の出来事と関係値変化の要約、NPC の移動ティッカー（薄め表示）。最新行はアニメーション。
     - 背景アクセント色はプレイヤー現在地に連動（部室=橙/アリーナ控室=赤/ゲーセン=紫/屋上=青/商店街=緑）。
  3. **会話オーバーレイ**: タイトル・場所、台詞を1行ずつクリック/「次へ」/Enter で追加表示（チャット風バブル、narrator は中央、inner は斜体の心の声表示）。最後に「閉じる」。effects の変化サマリー（例: ハヤト→ミナト 信頼 +2）を表示。閉じたら自動で次の `pumpStory` ループへ。
  4. **タイミングミニゲーム**（バイト・決勝共通の部品）: ゲージが左右に往復し、「ストップ」クリック/ボタンで中心からの距離から精度 0..100 を算出。バイトは1回、「決勝戦」は3回（ラウンド表示、対戦相手・予想 power 表示）。requestAnimationFrame を使用し、テストしやすいよう `data-*` 属性・主要ボタン id を付ける。決勝終了で `applyFinalBattle` → 結果表示 → `pumpStory`。
  5. **エンディング画面**: `getEndingInfo` で CLEAR「日本一の新人」/ ENDING「あと一歩」を大きく表示、最終ステータス・関係値サマリー、「もう一度あそぶ」「タイトルへ」。
- セーブ: 状態変化後（ストーリー・行動・決勝・エンディング）に `localStorage` キー `part1_sample_game_save_v1` へ `serializeState` を保存。タイトル「つづきから」は `deserializeState` 成功時のみ再開。新規開始時は上書き。破損セーブは黙って無視（ボタン無効）。
- デバッグ補助: `window.PART1_SAMPLE_APP = { getState, data, engine }` を公開（E2E・手動検証用。ゲーム進行には影響しない）。
- アクセシビリティ: 全操作ボタンにテキスト、`aria-live` をタイムラインに、`role="dialog"` をオーバーレイに、フォーカス可能なボタン、キーボード Enter/Space で会話送り。
- モバイル幅（<= 720px）で1カラムに折り返すレスポンシブ。

## テスト方針（独立テスト担当が契約から作成）

- Python `tests/test_sample_game_export.py`: export schema/件数/決定性/JSON往復、`to_js_module` 識別子検証・出力形式、build_single_html のインライン化・外部参照除去・欠落エラー、スクリプト実行で再現。既存 `tests/test_part1_data.py` の制約を壊さない。
- Node `sample_game/part1_japan1/tests/engine.test.cjs`（`node:test` + `assert/strict`）: AC-G4〜G13 の純関数（初期状態、story発火順・cooldown/once・両エンディング、日常行動境界、NPC配置決定性、フィールド会話条件・向き・c・relationships・romanceゲート・shared event・fresh優先、effects clamp/floor/romance gate、台詞展開/by_character、決勝式の境界・勝敗、save/load 正常・不正）。`game_data.js` を require して実データで表明。UI DOM はブラウザ実操作で補完。
- Node `sample_game/part1_japan1/tests/dom_wiring.test.cjs`: `main.js` の `#id` 参照がすべて `index.html` に存在すること（動的生成 ID は根拠コメント付きで除外）、単一HTMLビルド用の exact タグ4つ、`</script>` / `</style` 文字列の不在、外部 URL の不在を静的に監査する（実ブラウザ操作の代替ではなく補完）。
- Python から Node テストを呼ぶ統合テスト（`tests/test_part1_sample_game_engine.py`）を入れ、`verify.ps1` で engine / dom_wiring 両方の Node テスト失敗が検出されるようにする（parametrize で独立実行、失敗を握り潰さない）。Node が無い環境では明示メッセージで失敗する（この環境では Node 実行を必須とする）。
- ブラウザ実操作（進行役が実施）: ローカルサーバーで開き、タイトル→はじめから→会話送り→日常行動→場所交流→会話→セーブ→リロード→つづきから→（デバッグ/状態注入で決勝画面）→ミニゲーム→エンディングの結線を実クリックで確認し、スクリーンショットとコンソールエラーなしを確認。単一HTML（`dist/part1_japan1.html`）でも起動確認。

## リスク

- 既存3Dゲーム基盤とは別成果物（サンプル）であり、3D戦闘は簡易タイミングミニゲームで代替する。
- ブラウザ実操作の自動化は進行役の手動確認に依存するため、DOM の主要 id / `data-*` と `window.PART1_SAMPLE_APP` を安定させる。
- `hash` ベースの乱数は Python の `random.Random` と一致しない（ゲーム側は独自の決定的進行で、シミュレータの数値正本ではなくサンプルとしての一貫性を優先）。
