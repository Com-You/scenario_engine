---
name: eval-driven
description: >-
  LLM アプリケーションの評価駆動開発（EDD）を運用する。評価データセット（JSONL）の作成、Layer 1 決定論アサーションによる
  Red → Green Eval、run-eval.py の cli/http 実行、pass@k / pass^k の測定、Baseline 差分と critical リグレッションの
  fail-closed 判定、verify の eval ポリシー（off/on/release）設定、Layer 3 LLM-as-a-Judge（固定ルーブリック＋根拠必須＋
  人手ラベルキャリブレーション）、失敗分類と還流、promptfoo 等の外部ツール連携を進める。
  Use when 評価駆動開発でLLMアプリを検証したい、EDDで評価データセットを作りたい、run-eval.pyで回帰を検知したい、
  pass@kとpass^kを測りたい、criticalケースのリグレッションを止めたい、Layer 1の決定論アサーションを書いて、
  LLM-as-a-Judgeで意味品質を採点したい、Judgeのキャリブレーションと失敗分類還流をして、と言われたとき。
triggers:
  - "評価駆動開発でLLMアプリを検証したい"
  - "EDDで評価データセットを作りたい"
  - "run-eval.pyで回帰を検知したい"
  - "pass@kとpass^kを測りたい"
  - "criticalケースのリグレッションを止めたい"
  - "Layer 1の決定論アサーションを書いて"
  - "LLM-as-a-Judgeで意味品質を採点したい"
  - "Judgeのキャリブレーションと失敗分類還流をして"
---

# eval-driven スキル

## 概要

LLM アプリケーションの出力を「勘や目視」でなく、データセットと決定論アサーションで継続検証する入口。
**Eval First（Red → Green Eval）** を原則とし、バグ修正やプロンプト改善の前に必ず失敗する評価ケースを追加してから直す。

- 評価仕様の雛形: `docs/templates/eval-spec-template.md`（評価対象・評価軸・閾値・Baseline・R0 未検証境界を埋める）
- データセット雛形: `docs/templates/eval-dataset-sample.jsonl`（正常系・境界・`critical: true` の例）
- Judge ルーブリック雛形: `docs/templates/eval-judge-rubric-template.json`（Layer 3 共通ルーブリック。`--judge-rubric` で指定）
- OpenAI 互換 / ローカル LLM Judge 雛形: `docs/templates/eval-judge-openai-sample.py`（LM Studio / Ollama / OpenAI 互換 API 用 CLI アダプタ）
- 採点器の設計指針: [references/grader-design.md](references/grader-design.md)
- Judge・キャリブレーション・還流の手順: [references/judge-rubric.md](references/judge-rubric.md)
- 外部ツール連携: [references/external-frameworks.md](references/external-frameworks.md)（promptfoo / inspect_ai / deepeval / pytest）
- ポリシー雛形: `docs/templates/verify-policies-template.json`（既定 `"eval": "off"`）を `docs/verify-policies.json` へ複製・リネームして使う

### 使い分け（既存スキルとは置き換えない）

| スキル | 対象 | 本スキルとの関係 |
|---|---|---|
| `tdd` | 通常コードの単体テスト（RED-GREEN-REFACTOR） | コードの正しさ。LLM の出力品質は本スキル |
| `atdd` | 受け入れ仕様（GWT）から受け入れテストを先行作成 | 仕様の受入条件。評価データセットの設計は本スキル |
| `mutation-testing` | テストコードの検知力（変異殺傷率） | テスト自体の質。評価の採点は本スキル |
| `bench/` 系のベンチマーク | エージェント×スキル×ハーネスの比較 | ライブラリ自己評価。配布先プロジェクトの LLM 評価は本スキル |

「単体テストが欲しい」「受け入れ条件を蒸留して」が主要求なら本スキルでは発火させず、そちらへ委ねる。

## 4 本柱

1. **Eval First**: 失敗するケース（`id` / `input` / `assertions`）を先に追加し、赤（終了コード 1）を確認してから直す。
2. **決定論を最優先**: Layer 1（コード決定論アサーション、コスト 0・高速）→ Layer 2（参照／実行ベース）→ Layer 3（LLM-as-a-Judge）の順に採点器を選ぶ。採点器設計は `references/grader-design.md`、Judge の詳細は `references/judge-rubric.md`。
3. **2 段階ゲート**: `eval=on` は日常の反復確認（モック／録画＋Layer 1/2）。`eval=release` はマイルストーン出口・リリース前（実 LLM・複数試行・Layer 3 Judge 本番）。既定は `off`。
4. **Baseline 差分＋誠実性（R0）**: 平均スコアだけで合格にせず、`critical: true` の `PASS -> FAIL`（リグレッション）を 0 件に制限する（fail-closed）。モック評価の合格を実機 LLM 完了と読み替えない。

## 入口フロー

### 1. 評価対象と契約を固定する

- 対象アプリの入出力契約（文字列か JSON か、HTTP の場合は応答から出力文字列を取り出すキー）を確認する。
- `docs/templates/eval-spec-template.md` を `evals/eval-spec.md` 等へ複製し、評価軸・閾値・Baseline・R0 境界を埋める。

### 2. データセットを作成する

- 配置先は `evals/datasets/<名前>.jsonl`（1 行 1 ケース）を基本にする。
- 必須キー: `id`（文字列） / `input`（文字列または JSON 値） / `assertions`（配列）。
- 任意キー: `category` / `critical`（既定 `false`。回帰させてはいけないケースに `true`） / `expected` / `tags`。
- Layer 1 アサーション 6 種: `contains`（`value`） / `not_contains`（`value`） / `regex`（`pattern`） / `json_valid` / `json_path_eq`（`path`＋`value`） / `max_latency_ms`（`max_ms`）。
- 正常系だけでなく境界（空入力・想定外入力・長い入力）と、過去の不具合の再発防止ケース（`critical: true`）を含める。
- 入力には秘密情報（鍵・個人情報）を書かない。データセットは対象アプリの入力としてそのまま渡る。

### 3. Red を確認する（Eval First）

- 修正前に実行し、目的のケースが失敗すること（終了コード 1）を確認する。ここで緑なら、そのケースは回帰検知になっていないので強める。
- JSON の構文不正・未知のアサーション種別・必須キーの欠落は終了コード 2（設定異常）になる。赤と混同しない。

### 4. 実行する（cli / http）

CLI アダプタ（`--command` の `{input}` は入力文字列へ置換される。プレースホルダが無ければ stdin へ入力文字列または JSON 文字列を渡す）:

```text
python tools/agent/run-eval.py --dataset evals/datasets/example.jsonl --adapter cli --command "python src/app.py" --out-dir .agent-tmp/eval/smoke
```

HTTP アダプタ（`{"input": ..., "case_id": ...}` を POST し、応答 JSON の `output`（無ければ `reply` / `text` / 本文全体）を出力文字列にする）:

```text
python tools/agent/run-eval.py --dataset evals/datasets/example.jsonl --adapter http --url http://127.0.0.1:8000/eval --response-field output --out-dir .agent-tmp/eval/smoke
```

- `--trials k`: ケースごとに k 回試行する。`pass@k` は 1 回以上の成功率、`pass^k`（`pass_all_k`）は全試行成功率。フレーキーな対象では両方を見て、合格条件に明記する。
- `--min-score`: 合格に必要な `score_pct` の下限（既定 100）。
- `--timeout-sec`: 1 試行のタイムアウト（既定 30 秒）。
- 成果物は `--out-dir` の `cases.jsonl` / `summary.json` / `report.md` の 3 点。完了条件の証跡はこの 3 点で示す。

### 5. Green＋回帰なしを確認する（Baseline 差分）

```text
python tools/agent/run-eval.py --dataset evals/datasets/example.jsonl --adapter cli --command "python src/app.py" --out-dir .agent-tmp/eval/candidate --compare .agent-tmp/eval/baseline
```

- `--compare` は Baseline の `summary.json` があるディレクトリ、または `cases.jsonl` を指す。今回 `passed=false` かつ Baseline で合格だったケースが `regressions`、`critical: true` のものが `critical_regressions` になる。
- `critical_regressions` が 1 件でもあれば、平均スコアが閾値を超えても終了コード 1 で止まる（fail-closed）。意図的に許す場合のみ `--allow-critical-regression` を付け、理由を評価仕様書に残す。
- Baseline の更新は「スコアを落としてよい理由（仕様変更・データ是正）」とセットで行い、無言で差し替えない。

### Layer 3 Judge を使う（意味品質・固定ルーブリック＋根拠必須）

Layer 1 で判定できない意味品質は `--judge-adapter cli|http` で Judge 採点する。詳細は [references/judge-rubric.md](references/judge-rubric.md)。

```text
python tools/agent/run-eval.py --dataset evals/datasets/example.jsonl --adapter cli --command "python src/app.py" --judge-adapter cli --judge-command "python tools/judge.py" --judge-rubric evals/rubric.json --out-dir .agent-tmp/eval/smoke
```

- Judge 入力は `{case_id, input, output, expected, rubric}` JSON（cli は stdin、http は POST）。ルーブリックはケース側 `rubric` が優先、無ければ `--judge-rubric` の共通雛形（`docs/templates/eval-judge-rubric-template.json`）、どちらも無ければ Judge をスキップして Layer 1 のみで判定する。
- Judge 応答 `{score, passed, reason, failure_tag}` は根拠必須。`reason` 空・`passed` 非 bool・不正 JSON・タイムアウトは `judge_empty_reason` / `judge_error` として fail-closed で不合格にする。根拠のない合格判定を信じない。
- 本番投入前に人手ラベルで校正する: `--calibrate <human-labels.jsonl> --min-agreement 80` で一致率・`false_positives` / `false_negatives` / `judge_errors` を `calibration.json` に記録し、一致率が下限未満なら終了コード 1。Judge・ルーブリックを変えたら再校正する。
- 失敗は 5 分類（`prompt_or_context` / `retrieval_or_tool` / `model_limit` / `eval_defect` / `latency_or_infra`）に集計され `summary.json` の `failure_breakdown` に出る。`--emit-reflux <md>` で ranking＋代表ケース＋対策起案欄（promote は人間承認必須・自動昇格禁止）付き還流 Markdown を書き、`self-improve-loop` / `knowledge` へ起案する。
- 外部ツール（promptfoo / inspect_ai / deepeval / pytest）は `verification.evalCommand` 接続とし、使い分けは [references/external-frameworks.md](references/external-frameworks.md)。`evals/eval-config.json` の `judgeAdapter` / `judgeCommand` / `judgeUrl` / `judgeRubric` / `judgeTimeoutSec` / `emitReflux` は同梱ランナーへ透過される。

### 6. verify ポリシーとゲートへ組み込む

- ポリシーは `docs/verify-policies.json` の `"eval"`（`off` / `on` / `release`）。一時上書きは verify の `-SetPlugin eval=on`、`eval=release` は `-Phase release` のときのみ実行される。未指定・`off` では SKIP する（厳格オプトイン）。
- 外部コマンドで回す場合は `.agent-setup/config.json` の `verification.evalCommand`（release 時は `evalReleaseCommand` を優先）に安全なコマンド文字列を置く。シェルメタ文字（セミコロン、アンパサンド、パイプ、リダイレクト、コマンド置換）や `iex` / `Invoke-Expression` を含むコマンドは拒否される（fail-closed）ので、複数コマンドの直列実行は設定に書かず、対象側のスクリプトに寄せる。

```json
{
  "verification": {
    "evalCommand": "python tools/agent/run-eval.py --dataset evals/datasets/smoke.jsonl --adapter cli --command \"python src/app.py\" --out-dir .agent-tmp/eval/smoke"
  }
}
```

- コマンド未設定で `evals/eval-config.json` がある場合は、`smoke`（`on` 時）/ `release`（release 時）セクションが同梱ランナーで実行される。スキーマと例は `references/grader-design.md` の「eval-config.json の形」参照。
- CI 環境ではプロジェクト側のポリシー設定を信頼しない（verify 本体の SEC-005 既定に従う）。CI で評価を実行する場合は CI 側のジョブ手順として明示する。

## 終了コード契約

| コード | 意味 |
|---|---|
| 0 | 合格（`score_pct >= min-score` かつ `critical_regressions` が 0。または `--allow-critical-regression` 指定時） |
| 1 | 不合格（スコア閾値未達、`critical_regressions` あり、Judge 不合格、またはキャリブレーション一致率が `--min-agreement` 未満） |
| 2 | 設定・データセットスキーマ・アダプタ定義の異常（ファイル不在、JSON 不正、未知のアサーション等） |

## 関連リファレンス

- [references/grader-design.md](references/grader-design.md) — Layer 1〜3 の採点器設計、Red → Green Eval 手順、`pass@k` / `pass^k` の読み方、`evals/eval-config.json` の形
- [references/judge-rubric.md](references/judge-rubric.md) — Layer 3 Judge 契約（根拠必須・fail-closed）、ルーブリック適用順序、キャリブレーション、失敗 5 分類と還流
- [references/external-frameworks.md](references/external-frameworks.md) — promptfoo / inspect_ai / deepeval / pytest を `evalCommand` で接続する手順と使い分け

## 前提パック

- 要 `harness-run-eval` パック（配布先 `tools/agent/run-eval.py`、optional。未導入時は上記コマンドが起動できない）
- 要 `harness-verify` パック（配布先 `tools/agent/verify.ps1`。ポリシー制御の本体）
- 要 `harness-verify-plugins` パック（配布先 `tools/agent/verify-plugins/eval.ps1`、`tools/agent/verify.ps1` のプラグインディレクトリ）

導入時は本スキルと `harness-run-eval` をセットで選ぶこと（既定ではどちらも配布されないオプトイン）。

## 注意

- **R0（未検証境界）**: モック／録画での合格は実機 LLM の完了ではない。モック評価・スタブ Judge の結果を「実 LLM / 実 Judge で確認済み」と報告しない。実機確認は `eval=release` の証跡として分けて残す。
- Layer 3 Judge はキャリブレーション未実施のまま本番ゲートに使わない。根拠（`reason`）のない判定・校正で一致率が下限未満の Judge は不合格扱い（fail-closed）として扱い、その旨を評価仕様書に残す。
- 還流ブロックからの `rules/`・`skills/` 本体への昇格（promote）は **人間の承認必須**（自動昇格禁止）。`--emit-reflux` の出力は起案材料であり、自動反映しない。
- 1 ケースのレイテンシ上限は `max_latency_ms` でケースごとに宣言する。全体の平均値だけで遅延劣化を見逃さない。
- `--command` へ `{input}` を埋め込む場合、入力が空白や引用符を含むと引数の区切りが変わる。空白を含む入力は stdin 経路（プレースホルダなし）を基本にする。
