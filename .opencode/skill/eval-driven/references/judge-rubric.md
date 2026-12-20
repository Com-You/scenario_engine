# Layer 3 LLM-as-a-Judge: ルーブリック・根拠必須・キャリブレーション

コード決定論（Layer 1）だけでは判定できない意味品質（根拠忠実性・要約品質・トーン等）を LLM-as-a-Judge で採点する手順。実装は `run-eval.py` の `--judge-adapter cli|http` で、Judge 引数未指定時は Phase 1 と同一挙動になる。

## Judge 契約

### 入力 JSON（CLI は stdin、HTTP は POST JSON）

```json
{
  "case_id": "c1",
  "input": "質問文または JSON 値",
  "output": "対象アプリの出力文字列",
  "expected": null,
  "rubric": { "criteria": "...", "scale": "1-5", "pass_threshold": 4 }
}
```

### 応答 JSON（この形でなければ不合格として扱う = fail-closed）

```json
{ "score": 5, "passed": true, "reason": "根拠を伴う判定理由（必須・非空）", "failure_tag": "" }
```

| 項目 | 型 | 必須 | 備考 |
|---|---|---|---|
| `passed` | bool | 必須 | bool でなければ `judge_error` |
| `reason` | 非空文字列 | 必須 | 空・空白のみ・欠落は `judge_empty_reason`。根拠なし判定は信用しない |
| `score` | 数値 | 任意 | 数値でなければ `null` として記録する（合否は `passed` で決まる） |
| `failure_tag` | 文字列 | 任意 | 5 分類タグ（後述）のいずれかなら失敗分類に優先採用される |
| `error_type` | 文字列 | 任意 | パース失敗等でアダプタが fail-closed JSON を返す場合に指定すると `judge_errors` に計上される |

JSON パース失敗・タイムアウト・終了コード異常・HTTP エラーも `judge_error` として当該試行を不合格にする（fail-closed）。Judge の不調で「とりあえず合格」にはならない。

## ルーブリックの適用順序

1. ケース行の `rubric` フィールドがあれば最優先で使う（ケース固有の採点軸）。
2. 無ければ `--judge-rubric <json-path>` の共通ルーブリックを使う。
3. どちらも無いケースは Judge をスキップし、Layer 1 のみで判定する。

雛形は `docs/templates/eval-judge-rubric-template.json`、OpenAI 互換 / LM Studio / Ollama 向けアダプタ雛形は `docs/templates/eval-judge-openai-sample.py`。採点軸（`criteria`）・尺度（`scale`）・合格線（`pass_threshold`）を評価対象に合わせて固定し、**採点の途中でルーブリックを変えない**。変える場合は Baseline を取り直し、理由を評価仕様書に残す。

## 実行例

CLI Judge:

```text
python tools/agent/run-eval.py --dataset evals/datasets/example.jsonl --adapter cli --command "python src/app.py" --judge-adapter cli --judge-command "python tools/judge.py" --judge-rubric evals/rubric.json --out-dir .agent-tmp/eval/smoke
```

HTTP Judge は `--judge-adapter http --judge-url http://127.0.0.1:8001/judge` とする。1 回あたりの上限は `--judge-timeout-sec`（既定 30 秒）。

## キャリブレーション（Judge を信じる前の校正）

人手ラベル JSONL（必須: `id` / `input` / `output` / `human_passed`(bool)、任意: `expected` / `rubric` / `human_score`）に対して Judge を実行し、一致率を測る。対象アプリの実行は行わない。

```text
python tools/agent/run-eval.py --calibrate evals/labels/human.jsonl --judge-adapter cli --judge-command "python tools/judge.py" --judge-rubric evals/rubric.json --min-agreement 80 --out-dir .agent-tmp/eval/calibration
```

- 成果物: `cases.jsonl` / `calibration.json` / `summary.json` / `report.md`（`--out-dir` 配下）。
- 指標: `total_labeled` / `agreed` / `agreement_rate`（0.0〜100.0）/ `false_positives`（人手 false・Judge true）/ `false_negatives`（人手 true・Judge false）/ `judge_errors` / `min_agreement`（既定 80.0）。
- `agreement_rate < min_agreement` の場合は終了コード 1（fail-closed）。`--judge-adapter` 未指定は終了コード 2。
- ラベルは「採点したい出力の代表分布」から取る（簡単な正常系だけでは一致率が水増しされる）。false positive（人間は不合格・Judge は合格）が多い Judge は、合格の証跡に使えない。
- Judge のモデル・プロンプト・ルーブリックを変えたら再キャリブレーションし、一致率の回帰があれば Judge 側を直す。キャリブレーション未実施の Judge 判定だけでマイルストーンを合格にしない。

## 失敗分類と還流（`--emit-reflux`）

失敗ケースは 5 分類に集計され、`summary.json` の `failure_breakdown`（タグ → 件数、失敗 0 件時は `{}`）に出力される。

| タグ | 意味の目安 | 推定の起点 |
|---|---|---|
| `prompt_or_context` | プロンプト・文脈不足 | `json_valid` / `json_path_eq` の失敗 |
| `retrieval_or_tool` | 検索・ツール側の問題 | Judge / データセット行の `failure_tag` がこの場合 |
| `model_limit` | モデル能力の限界 | `contains` / `not_contains` / `regex` / `judge_failed` 等 |
| `eval_defect` | 評価定義側の欠陥 | `judge_error` / `judge_empty_reason` |
| `latency_or_infra` | 遅延・基盤の問題 | `max_latency_ms` / `adapter_error` |

分類の優先順位: Judge 応答またはデータセット行の `failure_tag` が正規タグなら優先採用し、無ければ失敗アサーション種別から決定論推定する。

```text
python tools/agent/run-eval.py --dataset evals/datasets/example.jsonl --adapter cli --command "python src/app.py" --emit-reflux eval-out/reflux.md --out-dir eval-out
```

還流 Markdown には頻出失敗ランキング・代表ケース ID・対策起案欄が含まれ、末尾に「**人間の承認必須**（自動昇格禁止）」の注記が必ず入る。本ブロックから `rules/`・`skills/` 本体への昇格（promote）は自動で行わず、`self-improve-loop` / `knowledge` の起案を経て人間が承認する。

## 注意

- **R0（未検証境界）**: スタブ Judge での合格は実機 LLM-Judge の完了ではない。モック採点の結果を「実 Judge で確認済み」と報告しない。実機 Judge の証跡は `eval=release` で分けて残す。
- Judge への入力には秘密情報（鍵・個人情報）を書かない。`input` / `output` / `expected` はそのまま Judgeへ渡る。
- Layer 1 で落とせるものは Layer 1 で落とす。Judge は意味品質専用とし、形式検証を Judge に寄せない（コストとブレが増えるだけで再現性が落ちる）。

### 実機 LLM-Judge 運用の落とし穴（実測知見）

1. **推論モデルの `reasoning_content` 枯渇**: 推論系モデルでは `max_tokens` が小さい（例: 400）と `reasoning_content` で上限を使い切り `content` が空（`finish_reason=length`）になる。対策: (a) `max_tokens` に十分余裕を持たせる（例: 2500）、(b) system プロンプトで「思考は書かず簡潔に JSON のみ」を明示、(c) 空 `content` を明示検知して `error_type: "judge_empty_content"` で fail-closed にする。
2. **小型日本語ローカルモデルの揺らぎ**: 断片的に不正 UTF-8（`U+FFFD`）や表記揺れが出ることがあるため、Judge の理由文キーワード完全一致のような脆い判定に頼らない。
3. **自己採点バイアス回避**: 可能なら生成側と Judge 側で別モデル（または上位モデル）を使い、人手ラベルによる `--calibrate` で FP が増えていないか確認する。
