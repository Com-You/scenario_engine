# Tasks: llm-everywhere（全キャラの行動を LLM でも決められるようにする）

- ループ: `docs/loop/llm-everywhere.md`（L4）
- 正本: 本ファイル＋ `docs/design/part1-product.md`（ゲーム側追補）＋ `docs/spec/scenario-engine.md`
- 前提: LM Studio が OpenAI 互換 API（既定 `http://127.0.0.1:1234/v1`）でホストされる。依存追加なし・標準ライブラリのみ。
- 不変条件: 既定は従来の決定的動作。LLM は明示的に有効化したときだけ呼ぶ。失敗時は従来のテンプレート/決定的方針へフォールバックし、進行を止めない。API キーはログ・例外に出さない。

## 1. 基盤（scenario-engine）

### 1.1 `world/actors.py` に `OpenAICompatibleActor` を追加
- `OpenAICompatibleActor(fallback: TemplateActor, base_url: str, model: str, timeout_sec: int = 60)`
- `choose_action(ctx)`: `POST {base_url}/chat/completions` へ
  `{"model": model, "messages": [{"role": "system", "content": SYSTEM}, {"role": "user", "content": json.dumps(ctx, ensure_ascii=False)}], "temperature": 0.7, "max_tokens": 400}`。
  `SYSTEM` は `OpenCodeCLIActor` と同じ指示: 「あなたは次のキャラクターとして、次の行動を1つ選んでください。出力はJSONのみ（例: {"kind":"talk","place":"部室","target":"minato"}）。説明文は付けないでください。」
- 応答は `choices[0].message.content`（無ければ `choices[0].text`）を文字列として取り出し、最後の `{...}` を `json.loads`。`_action_valid` で検証し、成功時のみ `stats["llm_ok"]` を増やして `{kind, place, target}` を返す。失敗（接続不可・タイムアウト・非JSON・不正行動）は `fallback.choose_action(ctx)` し `stats["fallback"]` を増やす。
- 応答本文は 256 KiB を上限に読む（超過は失敗扱い）。HTTP ヘッダは JSON のみ。
- `resolve_llm_config()` を追加: 環境変数 `SCENARIO_LLM_BASE_URL`（既定 `http://127.0.0.1:1234/v1`）、`SCENARIO_LLM_MODEL`、`SCENARIO_LLM_TIMEOUT`（既定 60、1〜600）、`SCENARIO_LLM_API_KEY`（設定時のみ `Authorization: Bearer`。値は決してログに出さない）。不正な値は既定へ。

### 1.2 `generation/llm_cli.py` に `OpenAICompatibleGenerator` を追加
- `Generator` Protocol を満たす `generate(request, prompt, *, attempt) -> str`。
- `POST {base_url}/chat/completions` に prompt を user メッセージとして送り、`choices[0].message.content` を返す。
- タイムアウト・接続失敗・巨大応答（256 KiB 超）・不正 JSON は `GeneratorError`（`GeneratorTimeoutError` はタイムアウト時）。
- `__init__.py` で公開し、`__all__` に追加。

## 2. ゲーム層

### 2.1 Engine（`sample_game/part1_japan1/src/engine.js`）
- `buildIntentContexts(ctx, state) -> {charId: {self: {id, name, personality, speech, goal, worry, secret}, traits, place, others: [{id, name, place, affinity, trust, romance}], recent: [string]}}`
  - 各 NPC の文脈は**本人が知っていることだけ**: 自分の traits・設定、自分から見た関係値、自分が witness した直近イベントの summary（最大5件）、現在地。
- `setExternalIntents(state, intents) -> {state, ok, error?}`: `{charId: {kind, target}}` を `world.intents` の検証と同じ規則で検証して設定し、`world.intentsFixedTick = state.tick` を立てる。
- `advanceWorld` は `intentsFixedTick === tick` のとき自前の意図選択をスキップして与えられた意図を使い、処理後に `intentsFixedTick` を `null` に戻す。
- `deserializeState` は `intentsFixedTick`（null または 0〜24 の整数）を検証する。
- `RULES` に `INTENT_CONTEXT_RECENT`(5) を追加。

### 2.2 UI（`src/main.js` / `index.html` / `styles.css`）
- 設定に「NPC の行動を LLM に任せる」トグル（既定 OFF）と「LLM 接続先」（既定 `http://127.0.0.1:1234/v1`）とモデル名入力を追加。UI 固有設定は `part1_ui_settings_v1`（engine 所有の `part1_settings_v1` とは分離）に保存。
- ON のとき、各 tick で `buildIntentContexts` の各 NPC 分を LM Studio へ 1 リクエストずつ送り（同時 1 本ずつ、タイムアウト 15 秒）、返ってきた JSON を検証して `setExternalIntents` に渡す。全員分揃わなければその tick は従来の決定的意図にする。
- 失敗（接続不可・不正応答）は 1 回トーストで知らせ、以後 3 tick は再試行しない。進行は止めない。
- CSP: `connect-src` を loopback のみ許可（`http://127.0.0.1:* ws://127.0.0.1:*`）へ変更。他は維持。LLM が OFF のときは通信しない。
- 意図が LLM 由来かどうかを `#intent-ticker` に表示（例「LLM」バッジ）。

## 3. 検証（実施済み・2026-12-21）

- Node: engine 120 / world 3 / dom_wiring 19 pass。Python: 427 passed（偽 HTTP サーバーで Actor/Generator の正常・不正・フォールバック・タイムアウト）。
- `verify.ps1` passed / `review-architecture.ps1 -FailOn warning` exit 0 / 実ブラウザで OFF 動作（外部通信ゼロ）と設定画面を確認。
- 4ペルソナ実装ゲート承認（R2）。LM Studio 実接続は環境に無く未検証。
- `tests/test_world_sim.py`: 偽の HTTP サーバー（`http.server`）で `OpenAICompatibleActor` の正常・不正 JSON・タイムアウト相当・フォールバック。
- `tests/test_generation.py`: `OpenAICompatibleGenerator` の正常・不正・巨大応答。
- `sample_game/part1_japan1/tests/engine.test.cjs`: `buildIntentContexts` の知識分離、`setExternalIntents` の検証と `intentsFixedTick` の冪等、save/load。
- `dom_wiring`: 新規 ID（LLM 設定・トグル・接続先・モデル）。
- 実ブラウザ: LM Studio 無しでも OFF で従来どおり動くこと（必須）。LM Studio 接続はこの環境では未検証と記録。
