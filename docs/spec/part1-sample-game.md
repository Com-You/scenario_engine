# Spec: 1部 日本一編 サンプルゲーム（scenario-engine 活用）

- ステータス: approved（2026-12-20 ユーザー指示「実際のサンプルゲームをこのシステムを利用して第一部の日本一編を作成してください」）
- 日付: 2026-12-20
- 関係: `docs/design/world-foundation-concept.md`（日常行動・関係値・時間帯）、`docs/design/saga-flow.md`（1ミッションの流れ）、`docs/design/game-integration.md`（単一HTML・実行時LLMなし・export）、`docs/design/ui-interaction.md`（キャラステージ・関係値バー・場所連動色）
- **2026-12-20 再設計**: ユーザー指示「企画段階から詰めなおして…満足できるレベルまで」により、ゲーム進行・演出・コンテンツを「5日間の大会キャンプ」へ再設計。契約は `docs/design/part1-sample-game.md`（再設計節）。旧 AC-G4〜AC-G14（日常ポチポチ型）は下記 AC-G20〜AC-G33 で置換する。AC-G1〜G3（export/build）・AC-G15/G16（非回帰・境界）は維持。

## 再設計の受け入れ基準（2026-12-20）

| ID | シナリオ | Given | When | Then | 具体値／期待値 |
|---|---|---|---|---|---|
| AC-G20 | 進行 | seed=1 の新規状態 | tick を解決する | 必ず勝/負ENDに到達 | 日程は5日20tick（Day1〜5＝tick 0〜19）。試合は tick 6/10/18 に優先し、決勝は `決勝戦開始` 発火後にのみ開始（未発火ならストーリー強制）。1 tick の解決順は試合予定→ストーリー（章目標達成/強制/場所条件）→自由行動で、いずれも 1 tick 消費。エンディング Beat 連鎖（p1_10/11→p1_12→p1_13/14）のため tick 23 前後まで進み得る（上限 24 でクランプ）。終了はエンディング発火で判定し tick 数ではない。同一seed・同一入力列は deep equal |
| AC-G21 | 章ディレクター | Day1〜Day5 | プレイ | 3章が順に進む | 章カード3回。目標（交流・練習・整備）達成で Beat 発火、日末は強制。場所条件の p1_16 は即時 |
| AC-G22 | 試合 | ブラケット | 地区予選→準決勝→決勝 | 段階的に進行 | ラウンド数 1/2/3、スコア 0..100。`power = round(skill*0.5 + avgTiming*0.3 + gearLv*4 + bondTerm + staminaMod + strategyMod)`＋気合（決勝のみ +6）。作戦 attack/guard/bond は strategyMod +3/-5/0 と絆寄与 ×1.5。しきい値 40/55/60。`won` は表示値で、region/semi は進行保証（bracket は常に won、rank は region 以外で表示）、final のみ勝敗が END を決める（勝利で external flag）。rank は power−threshold が 15 以上で S・5 以上で A・未満で B |
| AC-G23 | サポート | 関係値 54/55 | 試合結果 | 55 のみ発動 | `minato_command`/`sena_heal`/`akagi_spirit`/`kurogane_analyze` の効果が結果内訳に表示され、54 では非表示。`akagi_spirit` は決勝のみ |
| AC-G24 | 決断 | 準決勝前・Day4夜・決勝前 | 選択 | 効果が反映 | `semi` は赤城の affinity/trust、`yuki` はユキの affinity/romance フラグ、`final` は決勝 power +3・導入台詞・後日談優先・称号 |
| AC-G25 | エンディング | 勝/負 | 終了 | 後日談と称号 | 関係スコアは `player→相手` の affinity+trust+romance、同点は trust 降順→データ順。全員初期値なら「なし」カード。勝敗称号×関係称号を表示。コレクションは別キー `part1_sample_collection_v1` に永続化し（不正は例外を投げず空扱い）、回収率=収集カード/総カード数を表示。既存カード相手は2周目に隠し台詞1行 |
| AC-G26 | 舞台 | 任意の場所×時間帯 | 表示・移動 | 場面が切り替わる | 場所5種×時間帯4種で背景・照明が目視で区別でき、移動はフェード遷移。NPC は立ち位置に表示され、直接クリックで交流が実行される。ミニマップで5場所へ移動できる |
| AC-G27 | 会話演出 | 会話イベント | 表示 | タイプライター | 1字ずつ表示し、クリック/Enter で全文→次へ。narrator は中央、inner は斜体の心の声。話者名と色が付く。キーボードのみで完走できる |
| AC-G28 | 手触り | 関係値変化・成功/失敗 | 表示 | フィードバック | バーがアニメーションし浮き上がる数値が出る。効果音はユーザー操作後にのみ鳴り、ミュートできる。`prefers-reduced-motion` でアニメーションを抑制しても全機能が使える |
| AC-G29 | 試合画面 | 試合開始 | プレイ | 戦闘演出 | ブラケット・相手/自機ビジュアル・ラウンド・作戦選択・タイミングゲージ・結果内訳（power/threshold/rank/サポート）が表示される |
| AC-G30 | 画面構成 | プレイ中 | 観察 | フェーズが見える | `data-phase` が morning/action/dialogue/match/night/ending の5種以上。朝ボードと夜の振り返りがある。<=720px で1カラム、主要ボタンは 44px 以上 |
| AC-G31 | 非回帰 | 基盤 | 実装後 | 不変 | `src/scenario_engine/{domain,pool,selection,story,world,generation}` と `data/part1_dialogue.json`・`data/part1_story.json` の**本ループによる** diff がゼロ（並行セッションの台詞改訂はユーザー判断により独立コミット `cab6877` で採用済み。本ループの変更ではない）。33場面・16 Beat がすべて利用され既存テストが緑。verify passed・architecture exit 0 |
| AC-G32 | 決定性・保存 | 同一seed・同一入力列 | 実行 | 一致 | state が deep equal。version 2 の save/load が往復し、不正 JSON・version 違い・未知キャラ/場所・範囲外は例外を投げず ok:false で既存状態を壊さない。コレクションは既存セーブキーと独立 |
| AC-G33 | 実ブラウザ | 単一HTML/開発ページ | 実クリック | 動く | タイトル→はじめから→朝ボード→行動→移動→NPCクリック会話→試合→エンディング→セーブ/コンティニューが完了し、コンソールエラー0。単一HTMLで外部通信なし |
| AC-G37 | LLM 意図モード | 設定 OFF/ON | プレイ | NPC の行動が LLM でも決まる | OFF（既定）では通信せず従来の決定的意図。ON では各 NPC の本人文脈だけを loopback の OpenAI 互換 API へ送り、返った意図を検証して注入。全員分が揃わなければ従来判断。失敗は通知して 3 tick 再試行しない。LM Studio 実接続は環境依存（未検証時は記録）。CSP は loopback のみ |
| AC-G36 | 合成エンディング | 積み重なった状態（勝敗・関係・恋愛・決断・アーク・目撃） | エンディング表示 | 状態に応じた本文になる | `epilogueFor` が outcome→relationship→romance→decision→arc→witness→hidden の順に `endingParts` から決定的に選んで連結。条件を満たさないパートはスキップし例外なし。同一入力は完全一致。`endingParts` が無ければカード本文へフォールバック |
| AC-G35 | ウォッチモード | タイトルの「眺める」 | ユーザーが操作せず放置 | 物語が自動で展開する | `#app[data-watch="on"]`。会話・章カード・決断・自由行動・試合が自動で進み、エンディング後は seed を変えて次の周が始まる。`#btn-watch-pause`（一時停止/再開・aria-pressed）・`#btn-watch-speed`（1x/2x）・`#btn-watch-exit`（タイトルへ）が動き、タイマーが残らない。手動プレイ・セーブ・エンジン挙動は不変 |
| AC-G34 | レビュー修正 | 6視点レビューの [重大]/[警告] | 修正後 | 解消 | 交流の空振りは tick を消費しない／練習3メニューは効果が異なる／決勝後は余韻のみでエンディング連鎖／コレクションは上限内で常に有効な保存値になり破損時は退避して再開／256 KiB 超セーブは拒否／`epi_none`・`epi_sena_romance` に到達し得る／会話の確定行が aria-live で読み上げられる／DOM ID 監査は `$("id")` 形式も検査する。契約の詳細は `docs/tasks/sample-game-review-fixes/README.md` |

## 目的

scenario-engine の1部データ（`part1_preset` の5キャラ・5場所・4時間帯・3軸、`data/part1_dialogue.json` の33場面、`data/part1_story.json` の16 Beat）を export し、**実行時にLLMを呼ばず**、ブラウザで遊べる単一HTMLのサンプルゲーム「鉄屑の戦記 第1部 日本一編」を作る。2026-12-20 の再設計では「5日間の大会キャンプ」として、場面（場所×時間帯）の舞台、日常行動、フィールド会話、試合3回（ブラケット・作戦・タイミング・関係値サポート）、章ディレクター、決断、後日談・称号・周回を、決定的なプログラム更新で体験し、15〜30分プレイして満足できることをゴールとする。

## スコープ

1. Python 側 export: 1部データをゲーム向け JSON / JS 定数へ変換するモジュール・CLI・テスト。
2. ゲーム本体: `sample_game/part1_japan1/` に HTML / CSS / JS（engine / UI）と開発用 `index.html`、単一HTMLビルド成果物 `dist/part1_japan1.html` を置く。
3. ゲーム内: タイトル / ニューゲーム / コンティニュー（localStorage）、5日20tick の進行、舞台（場所5×時間帯4）と場面遷移、場面内 NPC の直接クリック交流、ミニマップ、日常行動（練習3メニュー・バイト・休む・整備）、フィールド会話33場面、ストーリービート16 Beat、ブラケット式の試合3回（作戦・タイミング・関係値サポート）、章ディレクターと章カード、決断3点、後日談カード・称号・コレクション、勝敗エンディング、セーブ/ロード、タイプライター会話、効果音（ミュート可）、reduced-motion 対応、レスポンシブ。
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
| AC-G3 | 単一HTMLビルド | ソース一式 | `scripts/build_part1_sample_game.py` | 自己完結 | `dist/part1_japan1.html` に CSS/data/content/engine/main の5資産が順にインライン化され、外部 `src=` / `href=` 参照（プロトコル相対含む）・CDN・通信なし。インライン対象の内容が対応する終了タグ（`</script` / `</style`）を含む場合は ValueError。再実行で同一内容 |
| AC-G15 | 非回帰・層 | 既存実装 | verify/architecture | 既存が緑のまま | `verify.ps1` inspectionStatus=passed、`review-architecture.ps1 -FailOn warning` exit 0。ゲームJSは外部通信・eval/exec なし。Python テストから Node テストを呼ぶ場合も失敗を握り潰さない。`docs/architecture-rules.json` に既存層→`sample_game_export` の禁止契約がある |
| AC-G16 | 境界・重複排除 | 不正な story JSON（1 MiB+1・BOM・NaN・過深）と、外部参照を含む HTML（`src="//cdn"`・`url(//…)`）、UI のルール表示 | 読込・ビルド・表明 | 拒否・一本化 | `load_part1_story` は `ValueError`。`build_single_html` はプロトコル相対参照で `ValueError`（`url(#x)` は可）。`RULES` の値とエンジン挙動が一致し、`main.js` にルール数値の複製がない。DOM の `#id` 参照がすべて `index.html` に存在する静的監査テストがある |

## 検証方法

- `powershell -File tools/agent/verify.ps1`（既存テストを維持しつつ追加テストを実行。実測値は README が最新）
- `powershell -File tools/agent/review-architecture.ps1 -FailOn warning`
- `python scripts/export_part1_sample_game.py` / `python scripts/build_part1_sample_game.py`
- `node --test sample_game/part1_japan1/tests/engine.test.cjs`
- `node --test sample_game/part1_japan1/tests/dom_wiring.test.cjs`（DOM 結線の静的監査）
- `python -m pytest tests/test_sample_game_export.py tests/test_part1_sample_game_engine.py -q`
- ローカル HTTP サーバー + ブラウザ実操作（クリック・キー入力・スクリーンショット、コンソールエラーなし）
- `git log --oneline` で作業履歴を確認可能
