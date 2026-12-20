# Spec: 1部 日本一編 サンプルゲーム（scenario-engine 活用）

- ステータス: approved（2026-12-20 ユーザー指示「実際のサンプルゲームをこのシステムを利用して第一部の日本一編を作成してください」）
- 日付: 2026-12-20
- 関係: `docs/design/world-foundation-concept.md`（日常行動・関係値・時間帯）、`docs/design/saga-flow.md`（1ミッションの流れ）、`docs/design/game-integration.md`（単一HTML・実行時LLMなし・export）、`docs/design/ui-interaction.md`（キャラステージ・関係値バー・場所連動色）

## 目的

scenario-engine の1部データ（`part1_preset` の5キャラ・5場所・4時間帯・3軸、`data/part1_dialogue.json` の33場面、`data/part1_story.json` の16 Beat）を export し、**実行時にLLMを呼ばず**、ブラウザで遊べる単一HTMLのサンプルゲーム「鉄屑の戦記 第1部 日本一編」を作る。日常の選択→フィールド会話→ストーリービート→決勝戦→勝敗エンディングの1周を、関係値・フラグ・体力・実力・資金・機体Lv の決定的なプログラム更新で体験できることをゴールとする。

## スコープ

1. Python 側 export: 1部データをゲーム向け JSON / JS 定数へ変換するモジュール・CLI・テスト。
2. ゲーム本体: `sample_game/part1_japan1/` に HTML / CSS / JS（engine / UI）と開発用 `index.html`、単一HTMLビルド成果物 `dist/part1_japan1.html` を置く。
3. ゲーム内: タイトル / ニューゲーム / コンティニュー（localStorage）、日常行動、NPC自律配置、フィールド会話33場面、ストーリービート16 Beat、決勝前のタイミングミニゲーム、バイトのタイミングミニゲーム、決勝戦、勝敗エンディング、セーブ/ロード、タイムライン・キャラステージ・関係値バー・場所連動アクセント色。
4. テスト: Python（export / build）と Node（engine 純関数）の独立テスト。ブラウザ実操作での確認。
5. 文書: 本 spec / `docs/design/part1-sample-game.md` / `docs/tasks/part1-sample-game/README.md` / ループ記録 / `sample_game/part1_japan1/README.md` / ルート README 導線。
6. git: ルートでローカル管理し、作業単位でコミット履歴を残す（push はしない）。

## 非スコープ

- 既存の3Dゲーム基盤「鉄屑の逃走経路」の改造・再ビルド。
- 実 LLM の実行・有料 API・オンライン通信・外部アセット配信。
- 6部全体・複数セーブスロット・クラウド保存。
- `鉄屑の戦記-1部日本一編/シナリオプロジェクト` のチャット型シナリオ（別作品）の取り込み。本サンプルゲームの物語・会話の正本は scenario-engine の `part1_preset` / `part1_dialogue.json` / `part1_story.json`。

## ゲーム要件（受け入れ基準）

| ID | シナリオ | Given | When | Then | 具体値／期待値 |
|---|---|---|---|---|---|
| AC-G1 | export 決定性 | 固定 seed・1部データ | export を2回実行 | 完全一致 | schemaVersion=1、characters 5人（player/minato/akagi/sena/kurogane_jr）、scenes 33件、story beats 16件、axes 3・places 5・slots 4。JSON 往復で不変 |
| AC-G2 | JS データ書き出し | export 結果 | `scripts/export_part1_sample_game.py` | 再現可能 | `src/game_data.js` が生成され、再実行で同一内容。手編集禁止ヘッダ付き |
| AC-G3 | 単一HTMLビルド | ソース一式 | `scripts/build_part1_sample_game.py` | 自己完結 | `dist/part1_japan1.html` に CSS/data/engine/main がインライン化され、外部 `src=` / `href=` 参照・CDN・通信なし。再実行で同一内容 |
| AC-G4 | 初期状態 | ニューゲーム（seed=1） | 開始 | 1部の初期状態 | tick=0、場所=部室、実力20・体力80・資金2000・機体Lv0、feelings は軸 initial（affinity50/trust45/romance30）で全ペア初期化、story flags=["物語開始"]、used=[]、finalDone=false |
| AC-G5 | ストーリー発火 | ニューゲーム | pumpStory を進める | BeatPack の規則で1件ずつ発火 | 種別順 ending→special→fixed、同種 priority 降順→ID 昇順、once/cooldown、1tick最大1件。発火で tick+1。p1_01_opening が最初に発火し flags に 予選前夜・日常期間 |
| AC-G6 | ストーリー完走 | 通常プレイ | 決勝結果を注入して進行 | 勝利/敗北の両エンディングに到達 | 勝利: p1_10→p1_12→p1_13_ending_win、敗北: p1_11→p1_12→p1_14_ending_lose。ending 発火で finished=true |
| AC-G7 | 日常行動 | 日常 tick | practice/rest/gear/work/talk を実行 | 決定的に更新し tick+1 | practice: 実力+9（体力<20なら+3）・体力-12、上限/下限 clamp。rest: 体力+30上限100。gear: 資金>=1200かつLv<5で資金-1200・Lv+1、不可なら状態不変・tick不変。work: 資金 += 700 + round(precision*8)・体力-14。talk: 選択場所へ移動し場面成立または不成立、必ず tick+1 |
| AC-G8 | NPC自律配置 | 同 seed・同 tick | 配置を計算 | 決定的 | 各 NPC はキャラ別場所プールから seed+tick+charId のハッシュで決まり、tick で変化し得る。プレイヤー位置は行動でのみ変わる |
| AC-G9 | フィールド会話選択 | 同席 NPC・条件成立 | talk | 場面が選ばれ effects 適用 | minPrimary<=min(affinity(a,b),affinity(b,a))<=maxPrimary、places/time、requires_all/any/forbids（ペアフラグ∪storyフラグ）、needs_shared_event、a_role/b_role/c_role、relationships の向き付き条件、requires_romance_allowed（両者の romance_interest 相互適合）を満たす。向きは [player,npc] を優先し役割条件不一致時のみ [npc,player]。c が必要なら同席の他 NPC から ID 昇順で c_role 一致者を選ぶ。直近4tick未使用の候補を優先。候補が無ければナレーションのみで tick+1 |
| AC-G10 | effects とフラグ | 場面発火 | effects 適用 | sim と同一規則 | primary 軸: a→b +effects.primary、b→a +secondary。2番目軸: a→b +secondary、b→a +floor(primary/2)。effectsByAxis 各軸: a→b +delta、b→a +floor(delta/2)。romance 軸は romance_allowed(from,to) でなければ delta=0。0〜100 clamp。sets_flag は正準ペアキー（IDソート）のペアフラグへ追加 |
| AC-G11 | 台詞展開 | 場面/Beat 発火 | 台詞表示データ生成 | プレースホルダ解決 | `{a}`,`{b}`,`{c}` と `_first`/`_honorific`/`_catch`、`{place}`、`{past_event}` を名前・一人称・呼称・口癖・場所・共有履歴要約へ置換。`by_character` は話者一致行を上書き。narrator はそのまま、`inner:true` は保持 |
| AC-G12 | 決勝戦 | 決勝戦開始 flag・tick>=18・finalDone=false | 決勝戦実行 | 勝敗が stats とタイミングで決まる | 3回の精度 0..100 の平均 avgTiming、avgBond=4 NPC の (affinity(player,o)+trust(player,o))/2 の平均。power=round(実力*0.5+avgTiming*0.3+機体Lv*4+avgBond*0.2+(体力>=20?5:-5))、power>=60 で勝利。勝利時 external flag 決勝勝利 を立てる。finalDone=true、tick=max(tick,20) |
| AC-G13 | セーブ/ロード | 任意の状態 | シリアライズ→復元 | 同一状態 | version 1、JSON 往復で deep equal。不正 JSON・version 不一致・欠落・未知キャラ/場所は `ok:false` で拒否し既存状態を破壊しない |
| AC-G14 | UI 実入力 | 単一HTMLまたは開発ページ | 実際のクリックで操作 | 画面が進行 | タイトル→ニューゲーム→ストーリー送り→日常行動→場所選択→フィールド会話→セーブ/コンティニュー→（状態注入で）決勝ミニゲーム→エンディング表示まで、コンソールエラーなし。ボタン結線漏れなし。場所でアクセント色が変わる |
| AC-G15 | 非回帰・層 | 既存実装 | verify/architecture | 既存が緑のまま | `verify.ps1` inspectionStatus=passed、`review-architecture.ps1 -FailOn warning` exit 0。ゲームJSは外部通信・eval/exec なし。Python テストから Node テストを呼ぶ場合も失敗を握り潰さない。`docs/architecture-rules.json` に既存層→`sample_game_export` の禁止契約がある |
| AC-G16 | 境界・重複排除 | 不正な story JSON（1 MiB+1・BOM・NaN・過深）と、外部参照を含む HTML（`src="//cdn"`・`url(//…)`）、UI のルール表示 | 読込・ビルド・表明 | 拒否・一本化 | `load_part1_story` は `ValueError`。`build_single_html` はプロトコル相対参照で `ValueError`（`url(#x)` は可）。`RULES` の値とエンジン挙動が一致し、`main.js` にルール数値の複製がない。DOM の `#id` 参照がすべて `index.html` に存在する静的監査テストがある |

## 検証方法

- `powershell -File tools/agent/verify.ps1`（既存テストを維持しつつ追加テストを実行。2026-12-20 時点 899 passed）
- `powershell -File tools/agent/review-architecture.ps1 -FailOn warning`
- `python scripts/export_part1_sample_game.py` / `python scripts/build_part1_sample_game.py`
- `node --test sample_game/part1_japan1/tests/engine.test.cjs`
- `node --test sample_game/part1_japan1/tests/dom_wiring.test.cjs`（DOM 結線の静的監査）
- ローカル HTTP サーバー + ブラウザ実操作（クリック・入力・スクリーンショット、コンソールエラーなし）
- `git log --oneline` で作業履歴を確認可能
