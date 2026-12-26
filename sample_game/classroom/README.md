# 放課後の教室

役を演じるLLMによる生成と、SLMによる選択を通した最初の小さな例。仕様は `docs/spec/roleplay-engine.md`。

## 遊ぶ

`dist/classroom.html` をブラウザで開く。最初は乱数で選ぶ設定なので、モデルが無くても動く（自由入力の意味は読み取らない）。

SLMを使うときは、画面の「SLMの設定」で場所を選び、OpenAI 互換 API のURLとモデル名を入れる。LM Studio なら、サーバーを起動してCORSを有効にし、`http://127.0.0.1:1234/v1` を指定する。SLMが選ぶ速さは、サーバーが確率（`top_logprobs`）を返すかで変わる。返さない場合も動くが、番号を書かせる遅い方法になる。llama.cpp の `llama-server` は返すことを確認した。同時に4つの前半を覚えられるよう、次のように起動する。

```bash
llama-server -m model.gguf -c 8192 -np 4 --no-kv-unified --port 8080
```

鍵が必要なAPIをブラウザから直接呼ばず、自分のサーバーを経由させる。

「放課後」「休日」のボタンを押すと、話さずに別行動をとる。その間、たかしとなつめがそれぞれ過ごし、関係が変わる。この例では、起きたことをすべて表示する。

## 物語を作り直す

役ごとのモデル設定（`models.json`）を用意する。`api_key_env` には、鍵を入れた環境変数の名前を書く。

```json
{
  "takashi": { "base_url": "http://127.0.0.1:1234/v1", "model": "model-a" },
  "natsume": { "base_url": "https://api.example.com/v1", "model": "model-b", "api_key_env": "MODEL_B_KEY" },
  "player": { "base_url": "http://127.0.0.1:1234/v1", "model": "model-c" }
}
```

```bash
PACK=data/packs/classroom/pack.json
OUT=data/generated/classroom
LIB=sample_game/classroom/library.json
python scripts/roleplay_cli.py run  --pack $PACK --models models.json --out $OUT --runs 20
python scripts/roleplay_cli.py odd  --pack $PACK --models models.json --out $OUT
# 台詞が行動に合っているかを、別のモデルに検査させる（judges.json は models.json と同じ形）
python scripts/roleplay_cli.py check --pack $PACK --models judges.json --out $OUT
python scripts/roleplay_cli.py build --pack $PACK --out $OUT --library $LIB
# 足りない場面を自動プレイで調べ、その役のLLMに演じさせて補う（不足が減るまで繰り返す）
node scripts/roleplay_autoplay.cjs --library $LIB --plays 300 --misses misses.json
python scripts/roleplay_cli.py fill --pack $PACK --models models.json --out $OUT --slots misses.json
python scripts/roleplay_cli.py check --pack $PACK --models judges.json --out $OUT
python scripts/roleplay_cli.py build --pack $PACK --out $OUT --library $LIB
python scripts/build_classroom_game.py
```

サーバーが `json_schema` 形式の出力指定に対応しない場合（llama-cpp-python など）は、その役に `"json_format": "json_object"` を足す。検査役には、手に入る中で賢いモデルを使う。今回の試しでは、20問の見本に qwen3-4b は全問、gemma3-4b は13問しか正しく答えられなかった。`run` は途中で止めても、同じコマンドで残りの周から再開する。

## SLMが入力を正しく読めるか測る

接続先を書いた `slm.json` を用意し、期待する行動を付けた例を分類させる。

```json
{ "mode": "device", "device": { "base_url": "http://127.0.0.1:1234/v1", "model": "small-model", "timeout_ms": 60000 } }
```

```bash
node scripts/roleplay_eval_input.cjs --pack data/packs/classroom/pack.json --slm slm.json
node scripts/roleplay_eval_input.cjs --pack data/packs/classroom/pack.json --slm slm.json --cases runtime/eval/free_input_holdout.json
```

読み違いが多いときは、設定パックの `acts[].examples` に言い方の例を足す。測定用の文は例に使わない。
