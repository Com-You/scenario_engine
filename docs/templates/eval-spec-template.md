# 評価仕様書（EDD）

LLM アプリケーションを評価駆動開発（EDD）で継続検証するための評価仕様書雛形です。
`docs/templates/eval-spec-template.md` として配布先プロジェクトへ複製し、案件ごとに埋めて使います。
データセット雛形は `docs/templates/eval-dataset-sample.jsonl` を参照してください。

> **R0 未検証境界**: モック／録画レスポンスでの合格は、実機 LLM での完了を意味しません。
> 「モックで合格したので実 LLM でも完了した」と読み替えないこと。実 LLM 評価は
> `eval=release`（マイルストーン出口・リリース前）で別途実施し、その証跡を残すこと。

## 1. 評価対象

| 項目 | 内容 |
|---|---|
| 対象アプリ／エンドポイント | （例: `src/app.py` のチャット応答、HTTP `/eval`） |
| 入力契約 | （文字列／JSON の形。例: `{"input": "...", "case_id": "..."}` の `input` 部分） |
| 出力契約 | （文字列、または JSON。抽出キーの場合は `--response-field` の値） |
| 呼び出し方法 | `cli` アダプタ／`http` アダプタ のどちらか |

## 2. 評価軸と採点器

| 層 | 内容 | Phase 1 での扱い |
|---|---|---|
| Layer 1（決定論） | `contains` / `not_contains` / `regex` / `json_valid` / `json_path_eq` / `max_latency_ms` | `run-eval.py` が標準で採点する必須 6 種 |
| Layer 2（参照／実行ベース） | 生成コードのテスト実行、SQL・計算結果の一致、モック／録画レスポンスの再現 | アダプタ（対象アプリ側コマンド）で実現し、結果を出力文字列へ載せて Layer 1 で判定する |
| Layer 3（LLM-as-a-Judge） | 固定ルーブリック＋根拠必須の LLM 採点 | `--judge-adapter cli\|http`（雛形: `docs/templates/eval-judge-openai-sample.py`・`eval-judge-rubric-template.json`） |

## 3. データセット

- 配置先: `evals/datasets/<名前>.jsonl`（1 行 1 ケース）
- 必須キー: `id`（文字列） / `input`（文字列または JSON 値） / `assertions`（アサーションの配列）
- 任意キー: `category` / `critical`（既定 `false`） / `expected` / `tags`

各層のケース数と代表例をここに列挙する（正常系・境界・`critical: true` の回帰ケースを必ず含める）。

| 分類（category） | 件数 | 目的 |
|---|---|---|
| （例: core） | | 正常系の中核ケース |
| （例: boundary） | | 境界値・空入力・想定外入力 |
| （例: regression） | | 過去の不具合再発防止。`critical: true` を付ける |

## 4. 合格条件とゲート

| 項目 | 既定値 | 案件での決定 |
|---|---|---|
| `score_pct` 閾値（`--min-score`） | 100.0 | |
| 試行回数（`--trials`）／`pass@k`・`pass^k` の解釈 | 1 | フレーキーな対象は複数試行とし、`pass_at_k` と `pass_all_k` の両方を見る |
| `critical` リグレッション | 0 件必須（fail-closed） | 平均スコアが上がっても `critical` の `PASS -> FAIL` があれば不一致として終了コード 1 |
| レイテンシ上限 | ケースごとに `max_latency_ms` で宣言 | （ms） |

- 日常の反復確認は `eval=on`（モック／録画＋Layer 1/2、高速・コスト 0）。
- マイルストーン出口・リリース前は `eval=release`（実 LLM・複数試行・Layer 3 は Phase 2）。
- `verify.ps1` のポリシー設定は `docs/verify-policies.json`（雛形: `docs/templates/verify-policies-template.json`、既定 `"eval": "off"`）。

## 5. Baseline

- 基準点（Baseline）は直近の合格ラン出力ディレクトリ（`cases.jsonl` / `summary.json`）を保存して固定する。
- 比較は `--compare <baseline-dir>` で行い、回帰一覧（`regressions` / `critical_regressions`）を `summary.json` と `report.md` で確認する。
- Baseline の更新は「スコアを落としてよい理由（仕様変更・データ是正）」とセットで行い、無言で更新しない。

## 6. 実行方法

```text
# CLI アダプタ（--command の {input} は入力文字列へ置換される。無ければ stdin へ渡す）
python tools/agent/run-eval.py --dataset evals/datasets/example.jsonl --adapter cli --command "python src/app.py" --out-dir .agent-tmp/eval/smoke

# HTTP アダプタ
python tools/agent/run-eval.py --dataset evals/datasets/example.jsonl --adapter http --url http://127.0.0.1:8000/eval --out-dir .agent-tmp/eval/smoke --compare .agent-tmp/eval/baseline
```

終了コード: `0` = 合格 / `1` = 不合格（閾値未達または `critical` 回帰） / `2` = 設定・データセット異常。

## 7. 成果物

| ファイル | 内容 |
|---|---|
| `cases.jsonl` | ケース単位の結果（`passed` / `pass_any` / `pass_all` / 失敗アサーション / 出力） |
| `summary.json` | スコア・`pass@k` / `pass^k`・レイテンシ・回帰一覧・終了コード |
| `report.md` | 人間可読サマリー（失敗ケース詳細つき） |

## 8. 失敗時の対応（Red → Green Eval）

1. 失敗ケースを特定し、先にデータセットへ回帰ケース（`critical: true`）を追加して「赤」を再現する。
2. 対象アプリ／プロンプトを直し、同じデータセットで「緑」になることを確認する。
3. Baseline との差分で `critical` 回帰が 0 件であることを確認してからマージする。
4. モックでの緑を実 LLM 完了と読み替えない（R0）。実機確認が必要な変更は `eval=release` の証跡を別に残す。

### 実機検証設定の記録（R0 解除証跡）

モックではなく実 LLM / 実 Judge で検証した場合は、以下を埋めて証跡を残す：

| 項目 | 値 |
|---|---|
| 実施日 / コミット | （YYYY-MM-DD / commit） |
| 生成エンドポイント / モデル | （例: `http://127.0.0.1:1234/v1/chat/completions` / `gemma-4-e4b-it`） |
| Judge エンドポイント / モデル | （生成側と別モデル推奨） |
| タイムアウト / 試行数 | （例: `60s` / `--trials 3`） |
| Judge キャリブレーション結果 | （一致率 `100.0%`・FP `0`・FN `0`・`judge_errors 0`） |
| `pass@k` / `pass^k` / `p95` | （例: `100.0%` / `100.0%` / `4840ms`） |

## 9. 更新履歴

| 日付 | 変更内容 |
|---|---|
| YYYY-MM-DD | 初版 |
