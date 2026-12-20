# 鉄屑の戦記 第1部 日本一編 — scenario-engine サンプルゲーム

scenario-engine の 1部データ（`part1_preset`・`data/part1_dialogue.json` 33場面・`data/part1_story.json` 16 Beat）を
export して動かす、単一HTMLのサンプルゲームです。実行時に LLM・ネットワーク・外部アセットは使いません。

## 遊び方

- 配布物: `dist/part1_japan1.html` をブラウザで開くだけで遊べます（単一HTML・オフライン）。
- 開発版: `index.html` を開くか、リポジトリルートで `python -m http.server 8765` → `http://127.0.0.1:8765/sample_game/part1_japan1/`。
- タイトルで「はじめから」を選ぶと、第1章カードから始まります。
- 1回の行動で 1時間帯（午前→午後→夕方→夜）が進み、5日間の大会キャンプを過ごします。条件を満たすストーリービートは自動で割り込みます。
- 行動:
  - **素振り**: 実力 +9（体力 20 未満なら +3）、体力 -12。
  - **連携**: 同席する仲間と絆を深める（好感度 +2・信頼 +2、体力 -8）。同席者がいないと選べません。
  - **調整**: 体力 +12（最大 100）、実力 +2。
  - **バイト**: タイミングミニゲームの精度に応じて資金 +700〜+1500、体力 -14。
  - **休む**: 体力 +30（最大 100）。
  - **整備**: 資金 -1,200 で機体Lv +1（最大 5）。決勝の力になります。
  - **交流**: 行き先（部室／アリーナ控室／ゲーセン／屋上／商店街）を選び、同席する仲間と条件に合うフィールド会話が発生。関係値が動きます。会話が生まれない場合は時間帯を消費しません。
- 関係値は向き付きの3軸（好感度・信頼・恋愛好感、0〜100）。キャラカードで「あなた→相手」「相手→あなた」を確認できます。
- 試合はブラケット式で3回（地区予選・準決勝・日本一決定戦）。作戦（攻め／守り／連携）を選び、タイミングを3回決めます（予選1・準決勝2・決勝3）。
  関係値が 55 以上の仲間は試合をサポートします（采配・手当て・気合・解析）。地区予選と準決勝は物語上必ず突破し、決勝の勝敗がエンディングを決めます。
- 準決勝前・Day4 夜・決勝前には決断があります（選んだ相手は後日談と称号に反映）。
- エンディングは勝敗と関係で決まり、後日談カード・称号・回収帳に記録されます。
- 進行はブラウザの `localStorage`（`part1_sample_game_save_v2`）、回収帳は `part1_sample_collection_v1` に自動保存されます。
- 操作: 会話は「次へ」クリックまたは Enter / Space。ミニゲームは「ストップ」または Enter / Space。Esc でメニュー。
- 見どころ: 同席する仲間・場所・時間帯・フラグ・関係値の帯域・恋愛許可（相互の設定）で 33 場面から会話が選ばれます。屋上での特別シーンや、三人での振り返りなども条件次第で発生します。

## ファイル構成

```text
sample_game/part1_japan1/
  index.html                 開発用ページ（src を直接読み込む）
  dist/part1_japan1.html     単一HTML配布物（CSS・データ・コンテンツ・エンジン・UIをインライン化）
  src/game_data.js           自動生成: scenario-engine 1部データの export 結果
  src/game_content.js        ゲーム専用コンテンツ（章カード・実況・掛け合い・決断・後日談・称号）
  src/engine.js              ゲームエンジン（純関数・UMD・決定的・セーブ/ロード）
  src/main.js                DOM UI コントローラ
  src/styles.css             スタイル（場所連動アクセント色・レスポンシブ）
  tests/engine.test.cjs      Node エンジンテスト
  tests/dom_wiring.test.cjs  DOM 結線の静的監査テスト
```

- データの正本は Python 側の `src/scenario_engine/world/presets.py` の `part1_preset`、`data/part1_dialogue.json`、`data/part1_story.json` です。`game_data.js` は手編集せず、下記コマンドで再生成します。
- 仕様・設計: `docs/spec/part1-sample-game.md` / `docs/design/part1-sample-game.md`。
- ゲームアイデアの参照元: `docs/design/world-foundation-concept.md`、`docs/design/saga-flow.md`、`docs/design/game-integration.md`、`docs/design/ui-interaction.md`。

## 再生成・ビルド・テスト

```powershell
python scripts/export_part1_sample_game.py    # src/game_data.js を生成
python scripts/build_part1_sample_game.py     # dist/part1_japan1.html を生成
node --test sample_game/part1_japan1/tests/engine.test.cjs
node --test sample_game/part1_japan1/tests/dom_wiring.test.cjs
python -m pytest tests/test_sample_game_export.py tests/test_part1_sample_game_engine.py -q
powershell -File tools/agent/verify.ps1
```

## 設計メモ

- **実行時LLMなし**: 数値・フラグ・関係値はすべて `engine.js` が決定的に更新します（乱数は `seed + tick + key` のハッシュ）。
- **ストーリー**: `BeatPack` の `when`（flags_all/any/forbids・place_any_of・time_any_of・all_participants_here・relationship・min_tick 等）、`once` / `cooldown`、`ending → special → fixed` の種別順、priority 降順・ID 昇順、1tick1件を再現しています。
- **フィールド会話**: 帯域・場所・時間・フラグ・共有イベント・役割・向き付き relationships・恋愛許可を評価し、直近4tick未使用の候補を優先。effects は Python シミュレータと同じ規則（`primary`/`secondary` の向き、`floor(delta/2)`、恋愛ゲート、0〜100 clamp）で適用します。
- **既存3D基盤との関係**: 「鉄屑の逃走経路」の3D戦闘基盤は改造せず、その設計ドキュメントの「単一HTML・実行時LLMなし・フィールド会話・日常/関係値」の考え方を1部日本一編で体感できる軽量サンプルとして独立実装しています。決勝・バイトのミニゲームはサンプル用の簡易タイミング方式です。
- **制約**: セーブはブラウザローカル1枠、seed は既定 1、実機の Firefox/Safari・タッチ操作は未検証です。
