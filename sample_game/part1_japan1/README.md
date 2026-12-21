# 鉄屑の戦記 第1部 日本一編 — scenario-engine サンプルゲーム（製品版）

scenario-engine の 1部データ（`part1_preset`・`data/part1_dialogue.json` 33場面・`data/part1_story.json` 16 Beat）を
export して動かす、単一HTMLのシナリオゲームです。実行時に LLM・ネットワーク・外部アセットは使いません。

## 遊び方

- 配布物: `dist/part1_japan1.html` をブラウザで開くだけで遊べます（単一HTML・オフライン）。
- 開発版: `index.html` を開くか、リポジトリルートで `python -m http.server 8765` → `http://127.0.0.1:8765/sample_game/part1_japan1/`。
- タイトル: 「はじめから」「つづきから」「眺める」（自動再生）「ギャラリー」「設定」「セーブデータ」。
- **眺めるモード**: 操作せずに物語・会話・決断・試合が自動で進みます。`一時停止`・`速度 1x/2x`・`終了` が使え、エンディング後は seed を変えて次の周が始まります。エンディング本文は勝敗・関係・恋愛・決断・アーク・目撃した出来事・回収状況から合成されます（同じ状態なら同じ文章）。
- 1回の行動で 1時間帯（午前→午後→夕方→夜）が進み、5日間の大会キャンプを過ごします。条件を満たすストーリービートは自動で割り込みます。
- 行動:
  - **素振り**: 実力 +9（体力 20 未満なら +3）、体力 -12。
  - **連携**: 同席する仲間と絆を深める（好感度 +2・信頼 +2、体力 -8）。同席者がいないと選べません。
  - **調整**: 体力 +12（最大 100）、実力 +2。
  - **バイト**: タイミングミニゲームの精度に応じて資金 +700〜+1500、体力 -14。
  - **休む**: 体力 +30（最大 100）。
  - **整備**: 資金 -1,200 で機体Lv +1（最大 5）。決勝の力になります。
  - **交流**: ミニマップで行き先（部室／アリーナ控室／ゲーセン／屋上／商店街）を選び、同席する仲間と条件に合うフィールド会話が発生。関係値が動きます（場面の無いときは時間帯を消費しません）。
- 関係値は向き付きの3軸（好感度・信頼・恋愛好感、0〜100）。キャラ詳細で「あなた→相手」「相手→あなた」を確認できます。
- 試合はブラケット式で3回（地区予選・準決勝・日本一決定戦）。作戦（攻め／守り／連携）を選び、タイミングを決めます（予選1・準決勝2・決勝3）。
  関係値が 55 以上の仲間は試合をサポートします（采配・手当て・気合・解析）。地区予選と準決勝は物語上必ず突破し、決勝の勝敗がエンディングを決めます。
- 準決勝前・Day4 夜・決勝前には決断があります（選んだ相手は後日談と称号に反映）。
- エンディングは 22 種。勝敗と関係、特殊条件で分岐し、後日談カード・称号・回収帳に記録されます。
- 周回: 回収帳のカード・称号を引き継いで NG+ を開始できます（真エンディングは NG+ 限定）。
- **LLM 連携（任意・既定 OFF）**: 設定から「NPC の行動を LLM に任せる」を ON にすると、各 NPC の意図（会う/支える/挑む/避ける/練習/休む）を LM Studio 等の OpenAI 互換ローカル API（既定 `http://127.0.0.1:1234/v1`）で決めます。各 NPC には本人が知っている文脈（性格・関係値・目撃した出来事）だけを渡し、失敗時は従来の決定的判断へ戻ります。OFF のときは通信しません（CSP も loopback 以外は許可しません）。
- セーブ: 手動3スロット＋オート1。`part1_sample_game_save_v2`（スロット1互換）ほか。回収帳 `part1_meta_v1`、設定 `part1_settings_v1`、既読も端末内に保存されます。

## ファイル構成

```text
sample_game/part1_japan1/
  index.html                 開発用ページ（src を直接読み込む）
  dist/part1_japan1.html     単一HTML配布物（7資産をインライン化）
  src/game_data.js           自動生成: scenario-engine 1部データの export
  src/game_content.js        コア: 章・試合・決断・練習・場所・時間帯・話題・追加場面
  src/game_cast.js           NPC 4人の目標・悩み・秘密・3段アーク・オフスクリーンイベント・見せ場
  src/game_endings.js        エンディング・レジストリ（22）・後日談カード（16）・裏 vignette（8）
  src/engine.js              ゲームエンジン v3（純関数・UMD・決定的・セーブ/ロード・世界更新）
  src/main.js                UI コントローラ（舞台・関係マップ・ギャラリー・設定・バックログ等）
  src/styles.css             スタイル（場所×時間帯の舞台・レスポンシブ・reduced-motion）
  tests/engine.test.cjs      Node エンジンテスト
  tests/world.test.cjs       世界更新・エンディング到達可能性・golden
  tests/dom_wiring.test.cjs  DOM 結線の静的監査
```

- データの正本は Python 側の `part1_preset`、`data/part1_dialogue.json`、`data/part1_story.json`。
  `game_data.js` は手編集せず再生成します。
- 仕様・設計: `docs/spec/part1-product.md` / `docs/design/part1-product.md`（基盤サンプルは `docs/spec/part1-sample-game.md`）。

## 再生成・ビルド・テスト

```powershell
python scripts/export_part1_sample_game.py    # src/game_data.js を生成
python scripts/build_part1_sample_game.py     # dist/part1_japan1.html を生成
node --test sample_game/part1_japan1/tests/engine.test.cjs
node --test sample_game/part1_japan1/tests/world.test.cjs
node --test sample_game/part1_japan1/tests/dom_wiring.test.cjs
python -m pytest tests/test_sample_game_export.py tests/test_part1_sample_game_engine.py -q
powershell -File tools/agent/verify.ps1
```

## 設計メモ

- **実行時LLMなし**: 数値・フラグ・関係値はすべて `engine.js` が決定的に更新します（乱数は `seed + tick + key` のハッシュ）。
- **生きた世界**: NPC は毎 tick 移動し、プレイヤーの見ていない所でペアの出来事が起きます。目撃者と噂で知った人を分けて記録し、会話の話題・日記・噂に反映します（知識分離）。
- **キャラの弧**: NPC 4人に目標・悩み・秘密と3段アークがあり、関係値とフラグで段階が進むと台詞と人物帳の開示が変わります。
- **エンディング**: レジストリ（明示 ID・優先順）で解決。全 ID は独立レシピのテストで到達可能性を保証します。
- **既存3D基盤との関係**: 「鉄屑の逃走経路」の3D戦闘基盤は改造せず、その設計ドキュメントの考え方を1部日本一編で体感できる独立ゲームとして実装しています。
- **制約**: 実機の Firefox/Safari・タッチ操作は未検証。ブラウザ自動化は静的監査＋手動/エージェント検証で補完しています。
