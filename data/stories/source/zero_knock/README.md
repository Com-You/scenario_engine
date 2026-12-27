# 「零時のノック」の原稿

`data/stories/zero_knock.json` は、ここの原稿から作る。文章や条件を変えるときは、JSON ではなく原稿を直す。

```bash
python data/stories/source/zero_knock/build.py     # JSON を作る
python scripts/build_knock_game.py                 # ゲームの HTML を作る
```

| ファイル | 中身 |
|---|---|
| `people.py` | 人物、場所、手帳の項目、物と部屋の対応、始まりの場面 |
| `acts.py` | 宿の人が自分で選ぶ行動 |
| `talks.py` | 声をかける言葉、部屋を調べる文章、零時の出来事、最後の夜、結末、場面のつなぎ |
| `takes/` | 役ごとのLLMが書いた、別の書き方と別れぎわの一言 |
| `replies/` | 2人の場面で、話しかけられた役のLLMが書いた返事 |

文章は `名前(表情)「台詞」` か地の文で、1行に1つ書く。行の先頭に条件を付けられる。

| 書き方 | 意味 |
|---|---|
| `[@irori,kitchen]` `[!@irori]` | その場所でだけ出す、その場所では出さない |
| `[+sayo]` `[-sayo]` | その事実を知っているとき、知らないとき |
| `[^riku_knows]` `[~riku_knows]` | その印が立っているとき、立っていないとき |
