# 鉄屑の戦記 日本一までの七日間

> 旧版。新しい見本は `sample_game/knock/`。

1週間の物語（`data/stories/part1_week.json`）を、読みながら遊べるゲームにしたもの。主人公ハヤトの行動は自分で選び、ほかの4人の行動はSLMが選ぶ。3つの試合は「鉄屑の逃走経路」の3D戦闘で戦う。

## 遊ぶ

```bash
python scripts/build_week_game.py   # dist/week.html（約18MB）を作る
```

できた `dist/week.html` をブラウザで開く。インターネット接続もサーバーも要らない。

- **試合**: 「3Dで戦う」「読み合いの試合で戦う」「読むだけで進む」から選ぶ。3Dにはキーボードとマウスが要る。
- **一週間の影響**: 仲間の信頼は自分の機体の力に、ハヤトの調子は相手の手ごわさに効く。物語で知ったことは、試合中の助言になる。
- **決勝**: 3Dで戦うと、その勝ち負けで優勝か準優勝かが決まる。3Dで戦わないときは、一週間の積み上げ（調子と信頼）で決まる。
- **SLM**: 最初は、前にqwen3-1.7bで20周回したときの傾向（`plays.json`）でほかの4人の行動を決める。設定で端末のSLM（OpenAI 互換 API）につなぐと、毎回SLMが選ぶ。

## 中身

| 場所 | 役割 |
|---|---|
| `src/game.js` | 画面と進行。物語の状態は `runtime/story_runtime.js` が持つ |
| `src/art.js` `src/stage.js` `src/sound.js` | 人物・背景・機体の絵（SVG）、表情と場所の演出表、音 |
| `src/battle.js` | 3D戦闘の埋め込みと、物語の状態から試合の内容への変換 |
| `src/duel.js` | 読み合いの試合 |
| `battle/match.ts` | 3D戦闘の本体を使って1試合を行う。強さと武器はここで決める |
| `battle/dist/battle.html` | 3D戦闘を素材ごとまとめたもの。`build_week_game.py` が取り込む |

3D戦闘を直したとき:

```bash
cd sample_game/week/battle && npm install && npm run build
```

元のゲーム（リポジトリ直下の `鉄屑の逃走経路-…`）は読むだけで、変えていない。3Dのモデル、床と壁の画像（縮小版）、試合の曲、フォントはそこから使う。使っているライブラリの表示は、そのフォルダの `LICENSES.txt` にある。

絵や文章を変えたときは `python scripts/build_week_game.py` だけでよい。
