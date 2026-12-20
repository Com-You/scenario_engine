# loop-cost/v1 — 走行実績スキーマ

L3/L4 の停止／完了時点の実績を機械可読で残す。**正本は `runs/*.json`（1走行または1停止 = 1ファイル）**。

## ファイル名

`<goal>__<yyyyMMdd-HHmmss>.json`（同一ゴールの履歴が並ぶ）

例: `my-goal__20260907-120000.json`

## 必須フィールド（A）

| キー | 型 | 説明 |
|---|---|---|
| `schema` | string | 固定 `"loop-cost/v1"` |
| `goal` | string | ループゴール名 |
| `level` | string | `"L3"` または `"L4"`（この実績の対象） |
| `observed_at` | string | ISO 8601（タイムゾーン付き推奨） |
| `iterations_used` | number | 使用した反復数 |
| `wall_time_minutes` | number \| null | 壁時計（分）。不明なら `null`（推測しない） |
| `hard_limit_hit` | string | `"none"`（正常完了）/ `"max_iterations"` / `"time_limit"` / `"budget"` / `"no_progress"` / `"spec_tampered"` / `"verify_failed_3x"` / `"iteration_timeout_2x"` など停止理由の短い識別子（`stopReason` を写す） |
| `budget_declared` | string \| null | loop-spec の宣言 budget（実測ではない） |
| `source_loop_spec` | string \| null | 例: `docs/loop/my-goal.md` |
| `iterations` | array | 反復要約（下記）。空配列可 |

### 書き手（任意だが推奨）

| キー | 型 | 説明 |
|---|---|---|
| `written_by` | string \| null | `"loop-runner"`（機械）または `"agent"`（対話ループでエージェント記入）。runner 走行では runner のみが書き、エージェントは二重書き込みしない |

### iterations[] 要素

| キー | 型 | 説明 |
|---|---|---|
| `n` | number | 反復番号 |
| `at` | string \| null | 日時 |
| `task` | string \| null | 対象タスク要約 |
| `verify` | string \| null | 例: `"OK"` / `"NG"` |
| `cost_note` | string \| null | 任意メモ。金額・トークンの**推測を書かない** |

## 任意フィールド（B）— 取れたときだけ

| キー | 型 | 説明 |
|---|---|---|
| `tokens` | object \| null | 実測があるときだけ。例: `{ "input": 0, "output": 0, "total": 0 }` |
| `cost` | object \| null | 実測があるときだけ。例: `{ "amount": 0, "currency": "JPY" }` |

### null / unknown — 推測禁止

- トークン数・金額・単価換算が**観測できていない**ときは必ず `null`（またはフィールド省略せず `null`）。
- UI・エージェント・人が「だいたいこれくらい」で埋めてはならない。
- `budget` との突合は **B（tokens/cost）が非 null のときだけ**。`null` なら停止判断は `max_iterations` / `time_limit` に依存する。
- `"unknown"` や `0` を「分からない」の代用にしない（`0` は実測ゼロのみ）。

## 書かないこと

- 毎反復の必須ダンプ（停止／完了時の1ファイルが既定）
- 課金 API・単価表からの自動換算
- maps（agent-cycle）への混在

## 閲覧

```powershell
powershell -File tools/agent/build-loop-cost-viewer.ps1
```

生成された `docs/loop/cost/viewer.html` をブラウザで開く（`file://` 可・外部 fetch なし）。エージェント可視化スキルは不要。

## 例

- 例 JSON: [example.json](example.json)
- サンプル run: [runs/](runs/)
