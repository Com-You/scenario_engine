# 100人ネームド対戦アリーナ 音声差し替え管理ドキュメント

本書は「100人ネームド対戦アリーナ（Arenaモード）」に登場する全100名のネームドパイロット用ボイスについて、現在の**機械音声（Web Speech API）代替再生の仕組み**と、後日**自然AI音声（Gemini TTS MP3）へ差し替えるための全情報・手順・パラメータ一覧**を一元管理するドキュメントです。

後日「**音声差し替えやって**」と指示された際は、本書の「差し替え手順」および「100名分 音声生成パラメータ一覧」に従ってAI音声ファイルを生成・登録してください。

---

## 1. 現在の運用ステータスと影響範囲

| 項目 | 内容 |
| :--- | :--- |
| **既存モードの自然AI音声** | 戦記モード・サバイバルモード・汎用敵無線用の **245件**（`assets/audio/vo/` 等）は配置済み。**変更・影響なし** |
| **アリーナ用AI音声（前口上）** | 配置済み（100 / 100件）。パス: `assets/audio/vo/arena_001_intro.mp3` ～ `arena_100_intro.mp3`（`GENERATED_ARENA_VOICE_IDS` 登録済み） |
| **現在のアリーナ音声再生方式** | 全100名の前口上は自然AI音声（Gemini TTS MP3）を優先再生。万一クリップ欠損／再生失敗時や未生成の戦闘中セリフは Web Speech API へ自動フォールバック |
| **前口上演出との連携** | 回転カメラ演出中に前口上を発声し、再生完了後（0.35秒後）に自動で戦闘開始。任意のキー／クリック／ゲームパッドボタンでスキップ時は `speechSynthesis.cancel()` で即座に停止 |
| **戦闘中セリフの対応** | アリーナ対戦中の挑発（HP50%以下）および撃破セリフも、各キャラの登録済みパラメータ（ピッチ・話速・性別）を用いて同様に機械音声フォールバック発声 |
| **マスター定義ファイル** | `src/voice_profiles.ts` / `src/arena_pilots.ts` / `src/voice.ts` / `assets/audio/voice_profiles.json` |

---

## 2. AI音声ファイルの仕様・フィルタ設定

### 2.1 生成フォーマット仕様（`generate_speech` 共通）
- **エンジン**: `gemini-tts`（ツール: `generate_speech`）
- **言語コード**: `language_code: "ja-JP"`
- **出力形式**: `.mp3`（24,000 Hz / モノラル 1ch）
- **出力先ディレクトリ**: `assets/audio/vo/`
- **命名規則**:
  - 前口上（最優先・100件）: `assets/audio/vo/arena_XXX_intro.mp3`（`voiceId = "arena_XXX_intro"`）
  - 撃破セリフ（オプション拡張・100件）: `assets/audio/vo/arena_XXX_defeat.mp3`（`voiceId = "arena_XXX_defeat"`）
- **セリフの正規化**: 生成時は鍵括弧 `「」` を除き、`――` / `……` は読点 `、` に置換したテキストを渡します（`src/arena_pilots.ts` の `buildArenaIntroSpeechManifest()` と同一ルール）。

### 2.2 ランタイム WebAudio フィルタ設定（`src/voice.ts` / `src/voice_profiles.ts`）

| プリセットID | 用途 | フィルタ設定 | ゲイン倍率 |
| :--- | :--- | :--- | :--- |
| `cutscene_clean` | **前口上（回転カメラ演出）** | 無加工（クリーン再生・自然な声質を維持） | `1.05` |
| `radio_clarity` | **戦闘中無線・撃破セリフ** | ハイパス `135 Hz` ＋ ピーキング `2600 Hz`（`Q=0.8`, `+1.5 dB`） | `0.98` |

---

## 3. AI音声への差し替え手順（「音声差し替えやって」実行フロー）

### ステップ1: AI音声MP3の生成
下記「5. 100名分 キャラクター別・音声生成パラメータ一覧」の各行を参照し、`generate_speech` でMP3を生成して `assets/audio/vo/arena_XXX_intro.mp3` に保存します。

```json
{
  "voice": "ALNILAM",
  "language_code": "ja-JP",
  "style": "commanding, regal veteran champion, deep resonant firm male voice, noble battlefield majesty, confident duel entrance challenge",
  "text": "よくぞこの玉座まで登り詰めたな。鉄冠の覇王ガレン・クロフォード、全力を以て迎え撃とう！",
  "output_path": "assets/audio/vo/arena_001_intro.mp3"
}
```

> **ポイント**: `src/arena_pilots.ts` の `buildArenaIntroSpeechManifest()` および `assets/audio/voice_profiles.json` の `voiceClipManifest` に、全100名分の `generateSpeechPayload` がそのまま実行可能なJSON形式で格納されています。
> また、生成上限がある場合は **S級（#001～#005）→ A級（#006～#020）→ …** のように段階的・部分的に差し替えることも可能です。

### ステップ2: `GENERATED_ARENA_VOICE_IDS` への登録
MP3を配置した `voiceId` を、`src/voice_profiles.ts` の `GENERATED_ARENA_VOICE_IDS` に追記します。

```ts
// src/voice_profiles.ts
export const GENERATED_ARENA_VOICE_IDS: ReadonlySet<string> = new Set<string>([
  'arena_001_intro',
  'arena_002_intro',
  // ...生成済みの voiceId を追加
]);
```

- `GENERATED_ARENA_VOICE_IDS` に追加された `voiceId` は、**自動的にAI音声MP3の再生が優先**されます。
- まだ未生成の `voiceId` だけは引き続き機械音声フォールバックで再生されるため、段階的な差し替えでも404エラーは発生しません。

### ステップ3: メタデータ同期とビルド・確認
1. `assets/audio/voice_profiles.json` の `_meta.arenaIntroClipsGenerated` および差し替え済みエントリの `status` を `"generated"` に更新します。
2. `pf-build` を実行して `dist/bundle.js` を再ビルドします。
3. アリーナモードで差し替えた対戦相手を選び、回転カメラ前口上で自然AI音声が再生されること・スキップで即停止することを確認します。

---

## 4. 機械音声フォールバックの解除方法

### 方法A: 個別・自動解除（推奨／段階差し替え対応）
- `src/voice_profiles.ts` の `GENERATED_ARENA_VOICE_IDS` に該当 `voiceId`（例: `'arena_001_intro'`）を追加するだけで、そのボイスは機械音声フォールバックを通らずAI音声MP3再生に切り替わります。

### 方法B: 機械音声フォールバックの完全無効化（全100名差し替え完了後）
- 全100名分の差し替えが完了したあと、または機械音声フォールバック自体を完全にオフにしたい場合は、`src/voice_profiles.ts` の以下のフラグを `false` に変更して `pf-build` を実行してください。

```ts
// src/voice_profiles.ts
export const ENABLE_ARENA_SPEECH_SYNTHESIS_FALLBACK = false;
```

- `false` にすると、未配置のアリーナボイスがあっても Web Speech API は呼び出されず、無線スケルチ音とタイマー待機のみになります。
- 既存モード（戦記モード・サバイバルモード・汎用敵無線）の245件の自然AI音声は、このフラグの真偽にかかわらず常にAI音声MP3で再生されます。

---

## 5. 100名分 キャラクター別・音声生成パラメータ一覧

- **前口上フィルタ**: 全員 `cutscene_clean`（戦闘中無線・撃破時: `radio_clarity`）
- **前口上 `style` 生成時の推奨サフィックス**: `", confident duel entrance challenge"`（`src/arena_pilots.ts` の `situationStyles.intro` と一致）
- **代替音声パラメータ**: Web Speech API フォールバック時に `src/voice.ts` が参照する `pitch` / `rate` / `blipFreq`

| Rank | ID | 名前（通り名） | 性別 / Tier | 話者プリセット | 代替パラメータ (`pitch`/`rate`/`blip`) | フィルタ | 想定音声ファイルパス（前口上） | 前口上セリフ | 演技指示 (`style` / 日本語演出メモ) |
| ---: | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| #001 | `arena_001` | ガレン・クロフォード（鉄冠の覇王） | 男性 / S (伝説級) | `ALNILAM` | `0.81` / `0.93` / `580Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_001_intro.mp3` | 「よくぞこの玉座まで登り詰めたな。鉄冠の覇王ガレン・クロフォード――全力を以て迎え撃とう！」 | `commanding, regal veteran champion, deep resonant firm male voice, noble battlefield majesty` ／ 絶対王者の威厳と誇りを持つ重厚な低音。挑戦者を認め、堂々と正面から迎え撃つ風格。 |
| #002 | `arena_002` | セレスティア・ノヴァ（白銀の戦乙女） | 女性 / S (伝説級) | `KORE` | `1.07` / `1.06` / `1030Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_002_intro.mp3` | 「空を制する者が決闘を制します。白銀の戦乙女セレスティア――あなたの翼、試させていただきます。」 | `poised, radiant elite female ace pilot, crisp firm voice, graceful fierce intensity` ／ 凛とした気品と鋭い闘志を併せ持つ澄んだ中音。優雅でありながら容赦ないエースの佇まい。 |
| #003 | `arena_003` | カイン・ヴォルコフ（黒雷の死神） | 男性 / S (伝説級) | `ORUS` | `0.89` / `0.93` / `657Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_003_intro.mp3` | 「……無駄な会話は不要だ。俺の照準が定まった瞬間、貴様の敗北は決まる。」 | `icy, stoic lethal sniper ace, low-mid firm clipped voice, restrained deadly calm` ／ 感情を極限まで排した冷徹な低音。短く鋭い言葉で獲物を追い詰める凄み。 |
| #004 | `arena_004` | レイナ・カグラ（紅蓮の剣鬼） | 女性 / S (伝説級) | `ZEPHYR` | `1.17` / `1.12` / `1153Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_004_intro.mp3` | 「刀を抜け、挑戦者！ 紅蓮の剣鬼レイナ・カグラ――この一太刀、受け切ってみせよ！」 | `fiery, proud female swordmaster pilot, bright sharp energetic delivery, thrilling battle passion` ／ 誇り高く気迫に満ちた鋭い声。正々堂々とした剣士の風格と激しい闘志。 |
| #005 | `arena_005` | バルタザール・ドレイク（終末の要塞） | 男性 / S (伝説級) | `ALGENIB` | `0.74` / `0.92` / `527Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_005_intro.mp3` | 「ハハハ！ よく来たな小僧！ 俺の砲火の嵐を生き延びた者は一人も居らんぞ！」 | `booming, gravelly elderly fortress general, deep thunderous hearty laugh and commanding roar` ／ 地鳴りのように響く豪快でしゃがれた重低音。老将らしい迫力と懐の深さ。 |
| #006 | `arena_006` | イリス・ヴァレンティン（蒼穹の魔女） | 女性 / A (覇王級) | `DESPINA` | `1.09` / `0.96` / `1060Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_006_intro.mp3` | 「ふふ、私とドローンたちの輪舞へようこそ。逃げる隙間なんて残してあげないわ。」 | `smooth, enchanting confident female tactician, playful yet dangerous silky tone` ／ 余裕と妖艶さを漂わせる滑らかな声。戦況を遊びのように楽しむ天才肌。 |
| #007 | `arena_007` | ドミトリ・クラスノフ（極寒の熊） | 男性 / A (覇王級) | `SADACHBIA` | `0.84` / `1.00` / `580Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_007_intro.mp3` | 「凍土の厳しさを教えてやる。極寒の熊ドミトリ――貴様の装甲ごと砕いてやろう。」 | `deep, lively rugged northern bear-like veteran, bold booming confident voice` ／ 太く力強い頼もしさと獰猛さを秘めた低音。豪快な戦士の気質。 |
| #008 | `arena_008` | ソフィア・エルム（静寂の審判者） | 女性 / A (覇王級) | `ERINOME` | `1.04` / `0.97` / `1037Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_008_intro.mp3` | 「査察対象を確認。静寂の審判者ソフィア――これより適格試験を開始します。」 | `clear, poised strict female adjudicator, crisp analytical voice, calm unwavering composure` ／ 明晰で揺るぎない規律を感じさせるクールな声。淡々と的確に相手を評価する。 |
| #009 | `arena_009` | マルクス・ブレイズ（業火の鍛冶師） | 男性 / A (覇王級) | `FENRIR` | `1.07` / `1.15` / `813Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_009_intro.mp3` | 「さあ鉄を打つ時間だ！ 俺の業火で貴様の機体を真っ赤に焼き上げてやるぜ！」 | `excitable, fiery passionate blacksmith warrior, energetic gritty high-energy male voice` ／ 熱気と勢いに満ちた豪快な声。戦いを鍛冶仕事のように楽しむ情熱家。 |
| #010 | `arena_010` | ユナ・シノノメ（暁の疾風） | 女性 / A (覇王級) | `LAOMEDEIA` | `1.15` / `1.10` / `1160Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_010_intro.mp3` | 「あたしのスピードについてこれるかな？ 暁の疾風ユナ――一瞬で決めてあげる！」 | `upbeat, energetic fast-paced young female speedster, bright playful competitive spirit` ／ 明るくスピード感溢れる快活な中高音。軽快な挑発と素直な負けっぷり。 |
| #011 | `arena_011` | ヴィクトル・ザルツ（鉄壁の老将） | 男性 / A (覇王級) | `CHARON` | `0.83` / `0.88` / `600Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_011_intro.mp3` | 「若造よ、戦場とは生き残る者のための場所だ。老兵の意地、見せてやろう。」 | `seasoned, dignified older military colonel, deep informative steady voice with calm gravitas` ／ 経験と品格を滲ませる落ち着いた老将の低音。厳しくも温かい指導者の響き。 |
| #012 | `arena_012` | カミラ・ロッソ（深紅の猟豹） | 女性 / A (覇王級) | `AUTONOE` | `1.17` / `1.09` / `1129Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_012_intro.mp3` | 「いい獲物を見つけたわね。深紅の猟豹カミラ――逃がさないわよ！」 | `fierce, bold charismatic female hunter, bright confident predatory edge` ／ 勝ち気で躍動感ある姉御肌の中音。狩りを楽しむような力強い抑揚。 |
| #013 | `arena_013` | リュウジ・クロダ（鉄砕の拳） | 男性 / A (覇王級) | `PUCK` | `1.04` / `1.11` / `786Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_013_intro.mp3` | 「小細工はなしだ！ 拳と拳で語り合おうぜ、挑戦者！」 | `bold, energetic street-brawler male fighter, punchy upbeat gritty delivery` ／ 威勢が良く真っ直ぐな格闘家の声。荒々しくも爽やかなスポーツマン気質。 |
| #014 | `arena_014` | エレオノーラ・シュタイン（雷帝の娘） | 女性 / A (覇王級) | `GACRUX` | `1.01` / `0.99` / `963Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_014_intro.mp3` | 「最新兵器の実験台になっていただきますわ。光栄に思いなさい！」 | `aristocratic, haughty yet capable mature female noble test pilot, crisp commanding elegance` ／ 高貴で自信に満ちたお嬢様口調の凛とした声。プライドが高くも実力を認める潔さ。 |
| #015 | `arena_015` | ハンス・グラウ（灰色の亡霊） | 男性 / A (覇王級) | `ENCELADUS` | `0.85` / `0.88` / `620Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_015_intro.mp3` | 「俺の姿が見えたなら褒めてやる。だが、見えた時にはもう遅い。」 | `quiet, breathy weathered veteran sniper, low-key calm ominous whisper-like steadiness` ／ 息遣いを抑えた渋く静かな低音。歴戦の狙撃手らしい落ち着いた佇まい。 |
| #016 | `arena_016` | ナディア・ファルコン（砂嵐の女王） | 女性 / A (覇王級) | `SULAFAT` | `1.03` / `0.95` / `1000Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_016_intro.mp3` | 「砂嵐の中で私を捉えられるかしら？ 砂漠の流儀を教えてあげるわ。」 | `warm, confident commanding desert queen, rich expressive female mid-register voice` ／ 包容力と芯の強さを併せ持つ艶やかな声。砂漠を統べる姉御の貫禄。 |
| #017 | `arena_017` | オットー・ハンマー（破城槌の鬼） | 男性 / A (覇王級) | `ZUBENELGENUBI` | `0.94` / `0.99` / `680Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_017_intro.mp3` | 「お前の機体、いい鉄屑になりそうだな！ 俺のハンマーでペシャンコにしてやるぜ！」 | `casual, boisterous heavy-machinery foreman, deep rough-and-tumble cheerful grit` ／ 豪快で気さくな現場親方の低音。荒っぽい言葉遣いの中に陽気さがある。 |
| #018 | `arena_018` | シエラ・アークライト（蒼炎の狙撃手） | 女性 / A (覇王級) | `AOEDE` | `1.08` / `0.99` / `1087Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_018_intro.mp3` | 「蒼炎の狙撃手シエラ。あなたの機体の弱点、もう見えていますよ。」 | `breezy, calm sharp female laser sharpshooter, clear poised delivery` ／ 爽やかで知的な落ち着きのある声。冷静に戦局を楽しむスマートな口調。 |
| #019 | `arena_019` | ザック・バレット（弾幕の狂犬） | 男性 / A (覇王級) | `PULCHERRIMA` | `1.09` / `1.15` / `833Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_019_intro.mp3` | 「ヒャッハー！ 弾はいくらでもあるぜ！ 蜂の巣になる準備はいいか！？」 | `wild, forward hyper-energetic gunner, loud manic excitement and fast pace` ／ ハイテンションで荒ぶる狂犬ガンナー。早口で勢いのある挑発的な声。 |
| #020 | `arena_020` | アリア・クロノス（時計仕掛けの姫） | 女性 / A (覇王級) | `VINDEMIATRIX` | `1.05` / `0.90` / `1060Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_020_intro.mp3` | 「開戦時刻ちょうどです。時計仕掛けの精密砲撃、ご堪能ください。」 | `gentle, precise polite female clockwork tactician, soft articulate composed cadence` ／ 穏やかで丁寧な口調の中に冷徹な計算高さが光る上品な声。 |
| #021 | `arena_021` | レオン・ハルト（獅子の盾） | 男性 / B (紅蓮級) | `IAPETUS` | `0.93` / `0.97` / `680Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_021_intro.mp3` | 「誇り高き決闘を望む！ 獅子の盾レオン・ハルト――いざ参る！」 | `noble, clear heroic knight-like pilot, resonant firm earnest male voice` ／ 誠実で力強い騎士道精神を感じさせる明瞭な中低音。 |
| #022 | `arena_022` | クロエ・ヴァイス（白雪の毒針） | 女性 / B (紅蓮級) | `ACHERNAR` | `1.28` / `0.98` / `1229Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_022_intro.mp3` | 「凍えるような一撃を届けてあげる。……動かない方が楽よ。」 | `soft, cool delicate yet deadly female assassin pilot, high gentle voice with icy undertone` ／ 柔らかく透き通った高音に冷たい刃を忍ばせた静かなトーン。 |
| #023 | `arena_023` | ダリウス・ケイン（鉄路の暴君） | 男性 / B (紅蓮級) | `SCHEDAR` | `0.88` / `0.99` / `677Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_023_intro.mp3` | 「線路を塞ぐ雑魚はどけ！ 俺のキャタピラで轢き潰してやる！」 | `stern, forceful rough armored train commander, steady gravelly low-mid male voice` ／ 重厚で圧の強い暴君的な中低音。力押しを信条とする豪快さ。 |
| #024 | `arena_024` | ミカ・タチバナ（電光の整備娘） | 女性 / B (紅蓮級) | `LEDA` | `1.22` / `1.13` / `1203Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_024_intro.mp3` | 「あたしの自作カスタム機、舐めないでよね！ フルチューンの力、見せてあげる！」 | `youthful, bright spirited female mechanic pilot, lively energetic playful cadence` ／ 元気で親しみやすい若々しい声。メカ好きらしいワクワク感が弾ける口調。 |
| #025 | `arena_025` | イヴァン・モロゾフ（赤鉄の砲兵） | 男性 / B (紅蓮級) | `RASALGETHI` | `0.93` / `0.98` / `710Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_025_intro.mp3` | 「砲撃座標、入力完了。赤鉄の砲火から逃げ切れるかな？」 | `measured, analytical veteran artillery officer, informative mid-register male voice` ／ 落ち着いた軍人らしい解説調の中音。冷静に砲撃座標を読み上げる。 |
| #026 | `arena_026` | ヘレナ・ヴァンス（紫煙の狙撃手） | 女性 / B (紅蓮級) | `CALLIRRHOE` | `1.07` / `0.99` / `1060Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_026_intro.mp3` | 「煙の向こうから撃たれる気分はどうかしら？ じっくり味わってね。」 | `easy-going, sly cool female tactician, relaxed teasing mid-register voice` ／ 余裕たっぷりで飄々とした大人の女性の声。相手を煙に巻くような軽妙さ。 |
| #027 | `arena_027` | ケンゴ・アラシ（嵐の突撃槍） | 男性 / B (紅蓮級) | `ACHIRD` | `1.02` / `1.02` / `760Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_027_intro.mp3` | 「真っ向勝負だ！ 嵐の突撃槍ケンゴ――貴様の懐を一気に貫く！」 | `friendly, spirited passionate young warrior, upbeat earnest male mid voice` ／ 真っ直ぐで熱く、爽やかな青年戦士の声。正々堂々とした勝負を好む。 |
| #028 | `arena_028` | ローザ・カスティージョ（灼熱の薔薇） | 女性 / B (紅蓮級) | `SULAFAT` | `1.02` / `0.97` / `997Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_028_intro.mp3` | 「アミーゴ、熱いダンスを踊りましょう！ 灼熱の薔薇ローザが相手よ！」 | `passionate, fiery warm female duelist, dramatic expressive lively cadence` ／ 情熱的で華やかな大人の女性の声。戦いをダンスのように楽しむドラマチックな抑揚。 |
| #029 | `arena_029` | ギデオン・ブラック（黒鉄の処刑人） | 男性 / B (紅蓮級) | `UMBRIEL` | `0.90` / `0.94` / `647Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_029_intro.mp3` | 「賞金首か、挑戦者か……どちらにせよ、仕事はきっちり片付ける。」 | `smooth, brooding low-mid bounty hunter, calm gravelly understated menace` ／ 低く滑らかで凄みのある賞金稼ぎの声。感情を抑えたプロの冷徹さ。 |
| #030 | `arena_030` | ノア・リンデン（蒼穹の観測者） | 女性 / B (紅蓮級) | `ZEPHYR` | `1.13` / `0.99` / `1140Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_030_intro.mp3` | 「風向きよし、視界良好。蒼穹の観測者ノア、交戦に入ります。」 | `clear, bright calm aerial observer, crisp composed polite female tone` ／ 澄み渡る空のように明瞭で落ち着いた声。丁寧で冷静な戦術家。 |
| #031 | `arena_031` | ブルータス・ゴードン（鉄塊の狂牛） | 男性 / B (紅蓮級) | `ALGENIB` | `0.75` / `0.93` / `530Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_031_intro.mp3` | 「ブォオオ！ 俺の突進を止められるもんなら止めてみろ！」 | `rough, gravelly aggressive powerhouse brawler, loud guttural charging energy` ／ 野太く荒々しいパワーファイターの声。突進力と迫力に満ちた叫び。 |
| #032 | `arena_032` | フィーネ・ベルク（銀糸の操手） | 女性 / B (紅蓮級) | `VINDEMIATRIX` | `1.11` / `0.96` / `1080Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_032_intro.mp3` | 「私のドローンたちと遊んでくれますか？ 逃がしませんよ。」 | `soft, slightly eerie polite female drone operator, gentle poised delivery` ／ 物静かで丁寧な口調の柔らかい声。冷静に相手を追い詰める知性派。 |
| #033 | `arena_033` | トマス・グリム（墓守の重砲） | 男性 / B (紅蓮級) | `ENCELADUS` | `0.83` / `0.91` / `614Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_033_intro.mp3` | 「ここは鉄屑の墓場だ。お前の機体も並べてやろうか。」 | `weary, gravelly dry-humored older scrapyard guardian, deep unhurried cadence` ／ 乾いた渋みと哀愁を帯びた老獪な低音。皮肉を交えつつも潔い。 |
| #034 | `arena_034` | サヤ・カザマ（翠嵐の双銃） | 女性 / B (紅蓮級) | `LAOMEDEIA` | `1.19` / `1.14` / `1173Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_034_intro.mp3` | 「翠嵐の双銃サヤ、いくよっ！ 撃ち合いで負けはしないから！」 | `cheerful, energetic agile female twin-gunner, bright lively upbeat pacing` ／ 明るく弾むような快活な声。撃ち合いを全力で楽しむポジティブな性格。 |
| #035 | `arena_035` | ロドリゴ・メンドーサ（荒野のガンマン） | 男性 / B (紅蓮級) | `ALGIEBA` | `0.91` / `0.97` / `690Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_035_intro.mp3` | 「決闘の合図はいらないぜ。……早撃ち勝負、始めようか！」 | `easy-going, stylish suave gunslinger, smooth mid-low confident cowboy swagger` ／ 粋で余裕のある伊達男の声。軽快なリズムとクールな決め台詞。 |
| #036 | `arena_036` | タチアナ・ベロワ（白銀の防壁） | 女性 / B (紅蓮級) | `KORE` | `1.04` / `1.01` / `1020Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_036_intro.mp3` | 「私の盾を破れるかしら？ 持久戦なら誰にも負けないわ。」 | `firm, stoic steadfast female defender, composed resonant mid-register authority` ／ 揺るぎない安心感と威厳のある芯の通った声。落ち着いた重装戦士の風格。 |
| #037 | `arena_037` | ジン・ハヤブサ（蒼天の隼） | 男性 / B (紅蓮級) | `FENRIR` | `1.09` / `1.13` / `819Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_037_intro.mp3` | 「地面に張り付いてる奴に勝ち目はないぜ！ 空から決着をつけてやる！」 | `cocky, excitable aerial ace pilot, brisk energetic confident male mid-high voice` ／ 自信家でキレのあるスピード派の青年声。空中戦の爽快さを楽しむ口調。 |
| #038 | `arena_038` | マルガリータ・ノヴァク（毒蛾の舞姫） | 女性 / B (紅蓮級) | `DESPINA` | `1.05` / `0.98` / `1047Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_038_intro.mp3` | 「毒蛾の鱗粉みたいに、じわじわ焼き尽くしてあげるわ。」 | `sultry, teasing dark-humored female pilot, smooth measured alluring tone` ／ 妖艶でミステリアスな落ち着いた声。じわじわ追い詰める余裕の口調。 |
| #039 | `arena_039` | クルト・ウェーバー（精密機械の鬼） | 男性 / B (紅蓮級) | `SADALTAGER` | `0.96` / `0.99` / `713Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_039_intro.mp3` | 「弾道計算、補正完了。貴機の装甲強度なら三射で十分だ。」 | `knowledgeable, precise analytical engineer pilot, articulate even male mid voice` ／ 理知的で明晰な理論派の声。数値を扱うような落ち着いた口調。 |
| #040 | `arena_040` | リリア・クロウ（漆黒の鴉） | 女性 / B (紅蓮級) | `ERINOME` | `1.02` / `0.94` / `1030Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_040_intro.mp3` | 「闇夜の鴉に狙われたら最後よ。……さあ、お休みの時間。」 | `quiet, sharp nocturnal female ambush pilot, cool crisp stealthy delivery` ／ 静かで鋭い夜戦エースの声。無駄口を叩かず淡々と仕留めにかかる。 |
| #041 | `arena_041` | アダム・スティール（鋼の傭兵） | 男性 / C (蒼銀級) | `ORUS` | `0.90` / `0.95` / `660Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_041_intro.mp3` | 「基本に忠実な奴が一番強い。それを今から証明してやるよ。」 | `steady, reliable veteran mercenary, grounded firm mid-low male voice` ／ 落ち着きと安心感のある堅実な傭兵声。誇張のないリアルな佇まい。 |
| #042 | `arena_042` | メイ・リン（双龍の舞手） | 女性 / C (蒼銀級) | `ZEPHYR` | `1.19` / `1.10` / `1159Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_042_intro.mp3` | 「機体も体の一部！ 双龍の拳、受けてみなさい！」 | `bright, spirited martial-artist female pilot, crisp rhythmic energetic voice` ／ 気合とキレのある快活な武闘家少女の声。リズミカルで元気な掛け声。 |
| #043 | `arena_043` | セバスチャン・グレイ（紳士の砲火） | 男性 / C (蒼銀級) | `CHARON` | `0.81` / `0.94` / `594Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_043_intro.mp3` | 「お待たせいたしました。極上のプラズマ砲火でおもてなしいたしましょう。」 | `polite, refined elderly butler pilot, dignified smooth deep voice with dry wit` ／ 礼儀正しく品格のある老執事の低音。丁寧な言葉遣いと圧倒的火力のギャップ。 |
| #044 | `arena_044` | カルラ・ディアス（雷鳴の砲手） | 女性 / C (蒼銀級) | `AUTONOE` | `1.16` / `1.11` / `1126Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_044_intro.mp3` | 「高圧電流、チャージ完了！ 痺れる一撃をくらわせてあげるわ！」 | `strong, energetic bold female gunner, bright punchy confident voice` ／ パワフルでさっぱりした姉御肌の声。豪快に高出力兵器をぶっ放す爽快さ。 |
| #045 | `arena_045` | マルコ・ヴェネツィア（仮面の決闘者） | 男性 / C (蒼銀級) | `PUCK` | `0.99` / `1.03` / `770Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_045_intro.mp3` | 「さあショータイムだ！ 仮面の決闘者マルコが、最高の舞台を演出してやろう！」 | `theatrical, flamboyant upbeat male showman, expressive lively stage-performer delivery` ／ 芝居がかった華やかで陽気な声。観客を意識したエンターテイナー気質。 |
| #046 | `arena_046` | アンナ・リンドグレーン（氷河の狙撃手） | 女性 / C (蒼銀級) | `ACHERNAR` | `1.22` / `0.93` / `1210Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_046_intro.mp3` | 「……照準固定。極北の吹雪のように、静かに終わらせます。」 | `calm, soft quiet northern sniper, delicate serene steady female voice` ／ 静謐で透明感のある穏やかな声。感情の起伏が少ないプロのスナイパー。 |
| #047 | `arena_047` | ボリス・カバノフ（重装甲の猪） | 男性 / C (蒼銀級) | `SADACHBIA` | `0.84` / `1.00` / `580Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_047_intro.mp3` | 「細かい作戦なんざ知らねえ！ 正面から突っ込んで吹き飛ばすだけだ！」 | `boisterous, hearty heavy-set male brawler, deep lively booming laugh` ／ 豪快で細かいことを気にしない太い低音。真っ直ぐなパワーバカ。 |
| #048 | `arena_048` | ヒカリ・アオヤマ（閃光の電子娘） | 女性 / C (蒼銀級) | `LAOMEDEIA` | `1.17` / `1.13` / `1166Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_048_intro.mp3` | 「ハッキング準備オッケー！ あなたの機体、丸裸にしてあげる！」 | `playful, quirky tech-savvy young female hacker, bright fast cheerful cadence` ／ お調子者で明るいハッカー少女の声。軽快なテンポと無邪気な驚き。 |
| #049 | `arena_049` | エドガー・ストーン（岩盤の守護者） | 男性 / C (蒼銀級) | `ALNILAM` | `0.82` / `0.97` / `584Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_049_intro.mp3` | 「ここを通るなら俺を倒していけ。岩盤の守護者エドガー、参る。」 | `firm, immovable steadfast male guardian, deep solid composed voice` ／ 岩のように動じない重厚で誠実な低音。堅牢な守り手の誇り。 |
| #050 | `arena_050` | クリスティーナ・ベル（蒼銀の弾丸） | 女性 / C (蒼銀級) | `KORE` | `1.01` / `0.99` / `1010Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_050_intro.mp3` | 「ここから先が上位戦線よ。蒼銀の弾丸クリスティーナ――あなたの実力、測らせてもらうわ！」 | `confident, crisp gatekeeper ace female pilot, firm encouraging competitive tone` ／ 凛として頼もしい中堅筆頭の女エース。挑戦者の実力を認める爽やかな強さ。 |
| #051 | `arena_051` | サムエル・ホーク（砂漠の鷹） | 男性 / C (蒼銀級) | `IAPETUS` | `0.93` / `0.97` / `680Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_051_intro.mp3` | 「鷹の目からは逃げられんぞ。まずは脚を止めさせてもらう。」 | `sharp, experienced scout sniper, clear confident mid-low male tone` ／ 鋭く引き締まった偵察兵の中低音。冷静に獲物の動きを読む。 |
| #052 | `arena_052` | ユリア・コワルスキー（爆炎のエンジニア） | 女性 / C (蒼銀級) | `CALLIRRHOE` | `1.10` / `1.00` / `1070Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_052_intro.mp3` | 「発破作業、開始するわよ！ 吹き飛ばされないように気をつけてね！」 | `lively, fearless female demolition expert, upbeat breezy confident tone` ／ 気さくで度胸のある爆破技師の女性声。派手な爆発を楽しむ陽気さ。 |
| #053 | `arena_053` | デビッド・マーサー（鉄屑の海賊） | 男性 / C (蒼銀級) | `ZUBENELGENUBI` | `0.90` / `1.00` / `667Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_053_intro.mp3` | 「ヒャハッ、いいパーツを積んでるな！ 全部置いていきな！」 | `rowdy, cocky scrapyard pirate, casual rough mid-low male swagger` ／ 荒っぽく柄の悪い海賊風の声。どこか憎めない三枚目的な勢い。 |
| #054 | `arena_054` | サラサ・ミズノ（流水の剣士） | 女性 / C (蒼銀級) | `AOEDE` | `1.10` / `1.00` / `1093Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_054_intro.mp3` | 「流れに逆らわず、静かに斬り伏せます。……いざ、尋常に。」 | `flowing, serene graceful female blade duelist, breezy calm poise` ／ 流水のように滑らかで涼やかな声。落ち着いた武人の品格。 |
| #055 | `arena_055` | フランツ・ケラー（重火器の番人） | 男性 / C (蒼銀級) | `RASALGETHI` | `0.93` / `0.98` / `710Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_055_intro.mp3` | 「新型火器の耐久テストに協力してもらうぞ。さあ、データを取らせてくれ！」 | `focused, methodical weapons test pilot, informative enthusiastic male mid tone` ／ 研究熱心で真面目な技術者の声。戦闘中もデータ収集を楽しむ知的好奇心。 |
| #056 | `arena_056` | エマ・カーター（黄昏の射手） | 女性 / C (蒼銀級) | `SULAFAT` | `1.03` / `0.95` / `1000Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_056_intro.mp3` | 「村の修理費がかかってるの。悪いけど、ここで勝たせてもらうわ！」 | `earnest, warm determined female militia pilot, heartfelt steady tone` ／ 実直で温かみのある芯の強い声。守るべきもののために戦うひたむきさ。 |
| #057 | `arena_057` | ガブリエル・サントス（疾風の跳躍者） | 男性 / C (蒼銀級) | `ACHIRD` | `1.02` / `1.02` / `760Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_057_intro.mp3` | 「高所から見下ろす景色は最高だぜ！ さあ、追いかけっこの始まりだ！」 | `upbeat, agile friendly parkour pilot, breezy lively male voice` ／ 軽やかで人懐っこい青年声。跳躍とスピードを楽しむ陽気なスタイル。 |
| #058 | `arena_058` | オルガ・ペトロワ（鉄槌の女傑） | 女性 / C (蒼銀級) | `GACRUX` | `0.98` / `0.98` / `954Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_058_intro.mp3` | 「ひ弱な機体じゃ私のハンマーは受けられないわよ！ かかってきなさい！」 | `robust, hearty commanding female industrial powerhouse, mature resonant laugh` ／ 肝っ玉の据わった豪快な姉御声。力強くもさっぱりとした気風。 |
| #059 | `arena_059` | ニコライ・ヴォルフ（灰狼の斥候） | 男性 / C (蒼銀級) | `UMBRIEL` | `0.93` / `0.98` / `656Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_059_intro.mp3` | 「狼の狩りを見せてやる。……噛みついたら離さないぞ。」 | `low, smooth intense lone-wolf scout, cool controlled predatory male voice` ／ 低く落ち着いた一匹狼の声。静かな闘志と野性味を秘めた口調。 |
| #060 | `arena_060` | リナ・フォンテン（虹色の分光師） | 女性 / C (蒼銀級) | `ZEPHYR` | `1.13` / `1.03` / `1140Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_060_intro.mp3` | 「最新の光学レンズ、試させてもらいますね！ 眩しいですよ！」 | `bright, enthusiastic female optics engineer, clear sparkling upbeat delivery` ／ 明るく好奇心旺盛なエンジニア女性の声。光や技術を愛する爽やかな口調。 |
| #061 | `arena_061` | ハリー・スミス（鉄屑の砲手） | 男性 / D (鋼鉄級) | `ALGIEBA` | `0.94` / `0.98` / `700Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_061_intro.mp3` | 「古い装備だって整備すりゃ一級品だ！ ロケットの雨を食らいな！」 | `easy-going, practical working-class mechanic pilot, warm mid-low male tone` ／ 気さくで生活感のある現場傭兵の声。実直で憎めないベテラン。 |
| #062 | `arena_062` | ユミ・ハセガワ（疾風の配達人） | 女性 / D (鋼鉄級) | `LEDA` | `1.24` / `1.11` / `1209Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_062_intro.mp3` | 「お届け物でーす！ 鉛玉の特急便、サインはいらないよっ！」 | `energetic, cheerful fast-talking female courier, bright youthful enthusiasm` ／ 元気いっぱいで早口な配達員少女の声。明るくコミカルなノリ。 |
| #063 | `arena_063` | パブロ・ルイス（溶岩の盾） | 男性 / D (鋼鉄級) | `SCHEDAR` | `0.91` / `0.99` / `687Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_063_intro.mp3` | 「俺の装甲は溶岩にも耐えるぜ。熱い勝負をしようじゃないか！」 | `steady, tough rugged miner guard, firm mid-low male cadence` ／ タフで落ち着いた鉱山警備員の中低音。熱戦を楽しむ逞しさ。 |
| #064 | `arena_064` | ソフィー・デュポン（硝煙の画家） | 女性 / D (鋼鉄級) | `VINDEMIATRIX` | `1.09` / `0.98` / `1073Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_064_intro.mp3` | 「素敵なシルエットですね。私のキャンバスに、閃光の一筆を添えましょう。」 | `dreamy, artistic gentle female painter pilot, soft refined whimsical cadence` ／ おっとりしつつ独特の芸術観を持つ柔らかな声。マイペースな強さ。 |
| #065 | `arena_065` | カール・ハインツ（鉄橋の守衛） | 男性 / D (鋼鉄級) | `ALGENIB` | `0.74` / `0.92` / `527Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_065_intro.mp3` | 「通行料は払ってもらうぞ！ 払わんと言うなら砲弾で徴収だ！」 | `grumpy, stubborn older bridge warden, gravelly gruff comic grit` ／ 頑固でぶっきらぼうな親父のしゃがれ声。実直でどこか愛嬌がある。 |
| #066 | `arena_066` | レイラ・ハッサン（砂丘の閃光） | 女性 / D (鋼鉄級) | `CALLIRRHOE` | `1.10` / `0.99` / `1070Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_066_intro.mp3` | 「砂丘の閃光、見切れるかしら？ 真っ向から勝負よ！」 | `confident, nimble bright female desert fighter, smooth spirited pace` ／ ハキハキと勢いのある凛とした声。潔く爽やかな戦いぶり。 |
| #067 | `arena_067` | ジャック・スパーク（過負荷の男） | 男性 / D (鋼鉄級) | `PULCHERRIMA` | `1.08` / `1.13` / `830Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_067_intro.mp3` | 「安全装置？ そんなもん捨てちまったぜ！ フルスロットルで行くぞ！」 | `hyper, reckless adrenaline-junkie tuner, fast loud excited male voice` ／ 勢い任せでテンションの高い無鉄砲キャラ。早口でスリルを楽しむ。 |
| #068 | `arena_068` | ニーナ・モレノ（鉄線の踊り子） | 女性 / D (鋼鉄級) | `AOEDE` | `1.11` / `1.08` / `1096Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_068_intro.mp3` | 「あたしのステップ、目で追える？ 楽しく踊ろうよ！」 | `breezy, rhythmic playful female street dancer pilot, light energetic cadence` ／ 軽快でリズム感あふれる明るい声。ストリート風の気さくな口調。 |
| #069 | `arena_069` | ハインリヒ・バウアー（重砲の教官） | 男性 / D (鋼鉄級) | `IAPETUS` | `0.92` / `1.00` / `677Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_069_intro.mp3` | 「姿勢が甘い！ 射撃の基本から叩き直してやろう！」 | `strict, booming military instructor, clear crisp authoritative male voice` ／ 厳格だが面倒見の良い鬼教官の声。ハキハキとした号令調。 |
| #070 | `arena_070` | マヤ・クリスタル（水晶の盾） | 女性 / D (鋼鉄級) | `ERINOME` | `1.02` / `0.94` / `1030Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_070_intro.mp3` | 「護衛任務の延長ね。私が倒れる前に、あなたの弾が尽きるわ。」 | `calm, steady composed female escort guard, clear dependable tone` ／ 落ち着いた信頼感のある護衛官の声。焦らず淡々と対応する。 |
| #071 | `arena_071` | ディエゴ・バルガス（錆錨の甥） | 男性 / D (鋼鉄級) | `ACHIRD` | `1.02` / `1.01` / `760Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_071_intro.mp3` | 「見た目は無骨だが中身は極上だぜ！ 整備屋の意地、見せてやる！」 | `friendly, down-to-earth young mechanic, warm cheerful male mid voice` ／ 人懐っこく気さくな整備士の青年声。機体への愛情が伝わる口調。 |
| #072 | `arena_072` | アイリス・チェン（翡翠の狙撃手） | 女性 / D (鋼鉄級) | `KORE` | `1.07` / `0.97` / `1030Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_072_intro.mp3` | 「距離は十分。翡翠の照準に捉えられたら逃げられませんよ。」 | `composed, sharp disciplined female marksman, crisp focused delivery` ／ 冷静で的確な狙撃手の声。落ち着きと鋭さを兼ね備える。 |
| #073 | `arena_073` | トニー・スパイク（鉄杭の暴れん坊） | 男性 / D (鋼鉄級) | `FENRIR` | `1.05` / `1.14` / `806Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_073_intro.mp3` | 「一発当てりゃ俺の勝ちだ！ パイルバンカーのロマン、味わっていきな！」 | `enthusiastic, loud romantic brawler, excitable cheerful male mid-high voice` ／ ロマン派でノリの良い熱血漢。勢い満点で気持ちのいい叫び声。 |
| #074 | `arena_074` | クララ・シュミット（鋼の衛生兵） | 女性 / D (鋼鉄級) | `SULAFAT` | `1.04` / `0.98` / `1003Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_074_intro.mp3` | 「怪我をする前に降参してくださいね。……では、始めます！」 | `kind, steady caring female field medic, warm gentle yet firm voice` ／ 優しく包容力のある衛生兵の声。相手を気遣いつつも腕は確か。 |
| #075 | `arena_075` | ベンジャミン・コルト（連射の保安官） | 男性 / D (鋼鉄級) | `ORUS` | `0.84` / `0.94` / `641Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_075_intro.mp3` | 「法と秩序の時間だ。大人しく武器を捨てる気はないようだな！」 | `firm, righteous frontier sheriff, steady gravelly mid-low male authority` ／ 正義感と落ち着きのある保安官の声。渋く堂々とした語り口。 |
| #076 | `arena_076` | ハンナ・リンド（霧の追跡者） | 女性 / D (鋼鉄級) | `DESPINA` | `1.06` / `0.92` / `1050Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_076_intro.mp3` | 「霧が濃くなってきたわね。私のレーダーからは逃げられないわよ。」 | `cool, smooth misty coastal scout, calm poised female voice` ／ しっとりと落ち着いた涼やかな女性の声。霧のように捉えどころのない雰囲気。 |
| #077 | `arena_077` | ロッコ・フェラーリ（赤錆の暴走族） | 男性 / D (鋼鉄級) | `PUCK` | `1.08` / `1.10` / `799Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_077_intro.mp3` | 「バリバリ行くぜ！ 俺のターボサウンド、聴きながら吹き飛びな！」 | `brash, loud street-racer pilot, upbeat energetic fast male voice` ／ ヤンチャで景気のいい走り屋の青年声。スピードとエンジン音に酔うノリ。 |
| #078 | `arena_078` | ベラ・ノヴァ（星屑の砲手） | 女性 / D (鋼鉄級) | `ACHERNAR` | `1.21` / `0.95` / `1207Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_078_intro.mp3` | 「流星群のように降り注ぐミサイル……綺麗でしょう？ 避けてみてくださいね。」 | `gentle, dreamy soft-spoken female missile gunner, sweet calm cadence` ／ おっとり優しくロマンチストな高音。穏やかな口調と派手なミサイル弾幕の対比。 |
| #079 | `arena_079` | ゴードン・マック（鉄筋の親方） | 男性 / D (鋼鉄級) | `ZUBENELGENUBI` | `0.90` / `1.01` / `667Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_079_intro.mp3` | 「安全第一、ヘルメットよし！ さあ、現場仕込みのパワーを見せてやる！」 | `jovial, hearty construction foreman, casual deep friendly male voice` ／ 陽気で頼もしい現場の親方声。安全第一を口癖にする愛嬌のある男。 |
| #080 | `arena_080` | カレン・アッシュ（灰色の狙撃娘） | 女性 / D (鋼鉄級) | `AUTONOE` | `1.11` / `1.02` / `1110Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_080_intro.mp3` | 「獲物発見。……深呼吸して、確実に仕留めるわ。」 | `focused, determined young female hunter, bright crisp earnest voice` ／ 真剣でまっすぐな若手狩人の声。集中力と向上心に溢れている。 |
| #081 | `arena_081` | レオ・パーカー（新星の突撃兵） | 男性 / E (錆鉄級) | `ACHIRD` | `1.02` / `1.06` / `760Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_081_intro.mp3` | 「俺だっていつかはトップランカーになるんだ！ 全力でぶつかります！」 | `earnest, energetic rookie male pilot, bright youthful hopeful voice` ／ 爽やかで熱意あふれる新人パイロットの青年声。ひたむきな向上心。 |
| #082 | `arena_082` | ミナ・サトウ（元気な斥候） | 女性 / E (錆鉄級) | `LEDA` | `1.24` / `1.06` / `1209Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_082_intro.mp3` | 「はじめまして！ ミナ・サトウ、元気にいきまーす！」 | `bright, bubbly cheerful rookie female scout, youthful upbeat delivery` ／ 元気いっぱいで愛嬌のある新米女子パイロットの声。 |
| #083 | `arena_083` | ダグ・ミラー（錆鉄の古兵） | 男性 / E (錆鉄級) | `CHARON` | `0.81` / `0.90` / `594Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_083_intro.mp3` | 「よっこらしょっと……若いもんにはまだ負けんぞ。」 | `warm, relaxed older retired soldier, gentle deep unhurried cadence` ／ 穏やかで味のある退役老兵の低音。気負わずマイペースな語り口。 |
| #084 | `arena_084` | リサ・ブラウン（火花の見習い） | 女性 / E (錆鉄級) | `LAOMEDEIA` | `1.19` / `1.09` / `1173Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_084_intro.mp3` | 「溶接トーチだって立派な武器なんだから！ いくよっ！」 | `plucky, spirited young female apprentice, bright determined voice` ／ 一生懸命で勝ち気な工場見習いの声。素直でエネルギッシュ。 |
| #085 | `arena_085` | ケビン・ウォーカー（散弾の用心棒） | 男性 / E (錆鉄級) | `ALGIEBA` | `0.88` / `0.97` / `681Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_085_intro.mp3` | 「酒場で暴れる奴は許さねえ。……ここはアリーナだったか、まあいいや！」 | `casual, easy-going tavern bouncer, relaxed gravelly friendly male voice` ／ 気さくでちょっと抜けたところのある用心棒の声。リラックスした低音。 |
| #086 | `arena_086` | チヒロ・ナカムラ（精密な優等生） | 女性 / E (錆鉄級) | `ZEPHYR` | `1.13` / `1.04` / `1140Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_086_intro.mp3` | 「実戦実習、開始します！ お手柔らかにお願いします！」 | `polite, earnest studious female cadet, clear crisp well-mannered delivery` ／ 礼儀正しく真面目な優等生の声。ハキハキと一生懸命なトーン。 |
| #087 | `arena_087` | ピート・グリフィン（煙幕のいたずら者） | 男性 / E (錆鉄級) | `PUCK` | `1.08` / `1.10` / `799Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_087_intro.mp3` | 「へへっ、俺を捕まえられるかな？ 煙幕サービスしちゃうぜ！」 | `mischievous, cheeky fast-talking scavenger, playful upbeat male mid voice` ／ いたずら好きで調子のいい小悪党風の声。軽妙でコミカル。 |
| #088 | `arena_088` | アンジェラ・クルス（陽気な砲手） | 女性 / E (錆鉄級) | `CALLIRRHOE` | `1.09` / `1.01` / `1066Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_088_intro.mp3` | 「荷物の代わりに榴弾を投げてあげるわよ！ キャッチしてね！」 | `cheerful, loud upbeat harbor worker, breezy hearty female mid voice` ／ 底抜けに明るく豪快な港町の姉さん声。笑顔が浮かぶような陽気さ。 |
| #089 | `arena_089` | マックス・ターナー（鉄屑の挑戦者） | 男性 / E (錆鉄級) | `FENRIR` | `1.04` / `1.10` / `803Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_089_intro.mp3` | 「寄せ集めだって馬鹿にするなよ！ 賞金は俺がいただくぜ！」 | `eager, scrappy ambitious young freelancer, lively determined male voice` ／ ハングリー精神旺盛なガレージ系の青年声。勢いと諦めの悪さが魅力。 |
| #090 | `arena_090` | エヴァ・ワグナー（静かな整備員） | 女性 / E (錆鉄級) | `VINDEMIATRIX` | `1.05` / `0.90` / `1060Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_090_intro.mp3` | 「あ、もう始まるんですか？ ええと、一応撃ちますね。」 | `relaxed, sleepy matter-of-fact female night mechanic, gentle unhurried calm voice` ／ マイペースで力の抜けた落ち着いた声。戦場でも淡々と整備目線。 |
| #091 | `arena_091` | スタン・リーマン（慎重派の狙撃兵） | 男性 / E (錆鉄級) | `SADALTAGER` | `0.95` / `0.96` / `710Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_091_intro.mp3` | 「えーと、不審者発見。……遠くから撃たせてもらうよ。」 | `cautious, nervous ordinary security guard, polite slightly hesitant male mid voice` ／ 慎重でちょっと臆病な一般警備員の声。親しみやすい等身大の反応。 |
| #092 | `arena_092` | モモ・タカハシ（桃色の突撃娘） | 女性 / E (錆鉄級) | `LEDA` | `1.24` / `1.11` / `1209Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_092_intro.mp3` | 「カメラ回ってるー？ 桃色の突撃娘モモ、可愛く決めちゃうよーっ！」 | `bubbly, idol-like energetic young female pilot, bright sparkling cheerful voice` ／ アイドル志望らしい明るくキュートな高音。カメラ目線の元気な口調。 |
| #093 | `arena_093` | ウォルター・クック（厨房の重装兵） | 男性 / E (錆鉄級) | `ZUBENELGENUBI` | `0.93` / `1.00` / `676Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_093_intro.mp3` | 「今日のメニューは鉄板焼きだ！ 強火でこんがり焼いてやるぜ！」 | `jolly, warm field-cook male pilot, hearty cheerful friendly low-mid voice` ／ 気さくで陽気なコック長の中低音。料理に例えた楽しい掛け声。 |
| #094 | `arena_094` | ゾーイ・アダムス（見習いホバー手） | 女性 / E (錆鉄級) | `AOEDE` | `1.14` / `1.04` / `1106Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_094_intro.mp3` | 「レースの応用で戦ってみせるわ！ コーナーワークなら負けないから！」 | `breezy, sporty young female hover racer, bright smooth competitive cadence` ／ スポーティで爽やかなレーサー女性の声。軽快なリズム感。 |
| #095 | `arena_095` | フレッド・ボーンズ（骨董コレクター） | 男性 / E (錆鉄級) | `RASALGETHI` | `0.93` / `1.03` / `710Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_095_intro.mp3` | 「ああっ、塗装に傷をつけないでくれよ！ ……いくぞ、骨董砲の底力だ！」 | `nervous, excitable vintage-collector male pilot, expressive comedic urgency` ／ マニアックで少し慌てん坊なコレクターの声。愛機を傷つけられるのを嫌がる。 |
| #096 | `arena_096` | リリー・ホワイト（白百合の新米） | 女性 / E (錆鉄級) | `ACHERNAR` | `1.22` / `0.97` / `1210Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_096_intro.mp3` | 「よろしくおねがいします。精一杯、頑張りますね！」 | `soft, polite gentle female beginner pilot, warm sweet encouraging voice` ／ 礼儀正しく優しい柔らかな高音。穏やかながら芯のある新人。 |
| #097 | `arena_097` | ボブ・スレッジ（ハンマー見習い） | 男性 / E (錆鉄級) | `PUCK` | `1.08` / `1.10` / `799Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_097_intro.mp3` | 「バイト代より賞金の方がデカいって聞いたんで来ました！ いくっす！」 | `casual, goofy energetic part-timer youth, upbeat comedic male mid voice` ／ 気楽で元気なバイト青年の声。勢いだけの可愛げがある。 |
| #098 | `arena_098` | ケイ・タナカ（無名の新人） | 女性 / E (錆鉄級) | `AUTONOE` | `1.13` / `1.10` / `1116Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_098_intro.mp3` | 「初戦だけど、絶対に負けない！ ここから駆け上がってみせる！」 | `determined, fresh rookie female challenger, bright earnest energetic voice` ／ 真っ直ぐで負けん気の強い新人女性の声。初戦の緊張と気迫。 |
| #099 | `arena_099` | テリー・ボルト（ネジ巻き男） | 男性 / E (錆鉄級) | `ACHIRD` | `1.03` / `1.04` / `763Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_099_intro.mp3` | 「よし、エンジン止まらずに動いたぞ！ 練習機だけど手加減なしだ！」 | `cheerful, tinkerer hobbyist male pilot, friendly upbeat enthusiastic tone` ／ 朗らかで機械いじりが大好きなアマチュア愛好家の声。 |
| #100 | `arena_100` | ジミー・スクラップ（最下層の門番） | 男性 / E (錆鉄級) | `ZUBENELGENUBI` | `0.88` / `0.97` / `660Hz` | `cutscene_clean` (無線:`radio_clarity`) | `assets/audio/vo/arena_100_intro.mp3` | 「ようこそ100人アリーナへ！ まずはこの100位、ジミー・スクラップが相手してやるぜ！」 | `friendly, upbeat welcoming bottom-rank veteran, warm rough encouraging male voice` ／ 気さくで面倒見の良い最下層の兄貴分。挑戦者の背中を押す明るい低音。 |

---

## 6. オプション拡張: 撃破セリフ（`arena_XXX_defeat.mp3`）について

各パイロットには撃破時ボイスID（`arena_001_defeat` ～ `arena_100_defeat`）も定義済みです。
撃破セリフもAI音声化する場合は、各キャラクターの `ttsVoice` と `situationStyles.defeat`（`"<ttsStyle>, strained breathless defeat reaction acknowledging opponent"`）を用いて `assets/audio/vo/arena_XXX_defeat.mp3` を生成し、`GENERATED_ARENA_VOICE_IDS` に `'arena_XXX_defeat'` を追加してください。再生時は自動で `radio_clarity` フィルタが適用されます。
