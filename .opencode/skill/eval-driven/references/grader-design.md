# 採点器設計（Layer 1〜3）と Red → Green Eval 手順

評価駆動開発（EDD）で「何をどう採点するか」の設計指針。ランナーが担うのは Layer 1 と Layer 3（Judge）であり、Layer 2 はアダプタ側の工夫である。Judge の契約・較正・還流の詳細は [judge-rubric.md](judge-rubric.md) を正本とする。

## Layer 1: 決定論アサーション（Phase 1 標準）

コスト 0・高速・再現可能。まず Layer 1 で落とせるものは全部 Layer 1 で落とす。

| 種別 | 必須キー | 判定 | 使いどころ |
|---|---|---|---|
| `contains` | `value`（文字列） | 出力文字列に `value` が含まれる | 必須要素・見出し・ID の有無 |
| `not_contains` | `value`（文字列） | 出力文字列に `value` が含まれない | 禁止表現・内部情報の混入検知 |
| `regex` | `pattern`（文字列） | 出力文字列が正規表現にマッチする | 形式（番号・日付・メール等）の検証 |
| `json_valid` | なし | 出力文字列が有効な JSON | 構造化出力の前提条件 |
| `json_path_eq` | `path` / `value` | 出力 JSON のドット区切りパスが `value` と等しい | `result.status` のような構造化結果の一致 |
| `max_latency_ms` | `max_ms`（数値） | 1 試行のレイテンシが上限以下 | 応答時間の回帰検知 |

設計上の注意:

- 1 ケースに複数アサーションを並べ、弱い条件（緩い `contains`）だけで合格にしない。
- `json_path_eq` は出力 JSON が前提。JSON でない出力に対して使うと、そのアサーションだけが失敗する（スキーマ異常の終了コード 2 にはならない）。
- レイテンシは試行ごとに測る。`max_latency_ms` はケースごとに宣言し、対象の実測レンジより少し上に置く（きわきわの値にすると実行環境の差でフレークする）。

## Layer 2: 参照／実行ベース（アダプタ側で実現する）

生成物そのものの正しさを、参照や再実行で確かめる層。ランナー自体は Layer 1 の 6 種しか知らないため、Layer 2 の判定は対象アプリ側（アダプタ）の出力に載せて Layer 1 で受ける形にする。

| 手法 | 実装の置き場所 | ランナーでの受け方 |
|---|---|---|
| 生成コードのテスト実行 | `--command` 先の CLI がコードを生成→テスト実行まで行い、結果コードや成功マーカーを標準出力へ出す | `contains`（成功マーカー）/ 終了コード（CLI 自体が失敗なら試行失敗） |
| SQL・計算結果の一致 | CLI がクエリや計算を実行し、結果値だけを出力する | `json_path_eq` / `contains` |
| モック／録画レスポンスの再現 | HTTP アダプタの先（モックサーバ）が録画応答を返す | Layer 1 アサーション一式 |

- Layer 2 の成否はアダプタの実装品質に依存する。アダプタが常に成功マーカーを出すような形にすると偽の緑になるため、アダプタ側にも単体テストを置く。
- モック／録画での合格は実機 LLM の完了ではない（R0）。Layer 2 の証跡と実機の証跡は分けて残す。

## Layer 3: LLM-as-a-Judge（Phase 2 実装済み）

意味品質は `--judge-adapter cli|http` の Judge で採点する（詳細・契約・較正手順は [judge-rubric.md](judge-rubric.md)）。

- 固定ルーブリック（採点軸・重み・合格線）を先に固定し、採点中にルーブリックを変えない。ケース側 `rubric` が共通ルーブリック（`--judge-rubric`）に優先し、どちらも無いケースは Judge スキップ（Layer 1 のみ）。
- 判定には根拠（`reason`）の出力を必須とし、空根拠・不正 JSON・タイムアウトは `judge_empty_reason` / `judge_error` として fail-closed で不合格にする。
- 人手ラベルとの一致率を `--calibrate` でキャリブレーションし、一致率の回帰（`--min-agreement` 未満）をゲートに使う（Judge の単体合格だけを信じない）。
- 失敗は 5 分類に集計され `failure_breakdown` に出る。`--emit-reflux` の還流ブロックは起案材料であり、`rules/`・`skills/` への昇格は人間の承認必須（自動昇格禁止）。

## Red → Green Eval 手順

1. **赤を作る**: 対象の不具合や改善したい挙動を再現するケースをデータセット先行で追加し、`critical: true` を付ける。修正前に実行して終了コード 1（目的ケースの失敗）を確認する。緑で終わるケースは検知になっていないので、`contains` の値を具体化する／`json_path_eq` を足す等で強める。
2. **直す**: 対象アプリ・プロンプト側を直す。データセット側を「通るように」緩めるのは、仕様変更の場合だけにし、理由を評価仕様書の更新履歴に残す。
3. **緑を確認する**: 同じデータセットで終了コード 0。あわせて `--compare` の Baseline 差分で `critical_regressions` が 0 件であることを確認する。
4. **試行数を上げる判断**: 対象が非決定的な場合は `--trials` を増やし、`pass@k` と `pass^k` を見る。1 回だけ成功する（`pass@k` は上がるが `pass^k` は低い）状態を合格とみなすかどうかは、評価仕様書の合格条件に明記する。
5. **実機との境界を守る**: モックで緑になったことを実 LLM の完了と報告しない。実機確認が必要な変更は `eval=release` で別証跡を残す。
6. **実 LLM 初回評価の定石**: 実モデル初回ランが 0% になるのは正常（```` ```json ```` フェンス付与・自由カテゴリ名・社内規定の未注入が主因）。まずは出力 JSON 正規化（フェンス／前後文抽出）と system プロンプトへの仕様・列挙制約の注入で `run1 → run2` を `--compare` 付きで改善する。

## pass@k と pass^k の読み方

1 ケースを k 回試行し、成功回数を数える。

- `pass_any`（1 回以上成功）→ ケース単位の `passed`。全体集計の `passed_cases` / `score_pct` / `pass_at_k` はこの数から作る。
- `pass_all`（全試行成功）→ 全体集計の `pass_all_k`。
- k=1 のとき両者は一致する。k を上げると `pass@k` は上がりやすく `pass^k` は下がりやすいため、片方だけ見て合格条件にしない。
- フレーキーな失敗（時々だけ落ちる）は `pass_all:false` として `cases.jsonl` の失敗アサーションと出力に残る。`failed_assertions` は試行をまたいだ和集合なので、複数試行で出た失敗理由をまとめて読める。

## Baseline 差分と critical リグレッション

- Baseline は合格ランの出力ディレクトリ（`cases.jsonl` を持つ）を保存して固定する。
- 今回 `passed=false` かつ Baseline で `passed=true` のケースが `regressions`。そのうち今回 `critical=true` のケースが `critical_regressions`。
- `critical_regressions` が 1 件でもあれば、平均スコア（`score_pct`）が閾値を超えても終了コード 1（fail-closed）。`--allow-critical-regression` を付けた場合だけ、スコア閾値の判定に戻る。
- 逆に、新規ケースの追加で Baseline に無い `id` は回帰として数えない。ケースの削除で分母が変わる点には注意する。

## evals/eval-config.json の形

コマンド未設定時に verify の eval プラグインが読む設定。`smoke`（`eval=on` 時）と `release`（`eval=release` かつ `-Phase release` 時）の 2 セクションを持つ。

```json
{
  "smoke": {
    "dataset": "evals/datasets/smoke.jsonl",
    "adapter": "cli",
    "command": "python src/app.py",
    "outDir": ".agent-tmp/eval/smoke",
    "trials": 1,
    "minScore": 100
  },
  "release": {
    "dataset": "evals/datasets/release.jsonl",
    "adapter": "http",
    "url": "http://127.0.0.1:8000/eval",
    "responseField": "output",
    "timeoutSec": 60,
    "trials": 3,
    "minScore": 90,
    "compare": ".agent-tmp/eval/baseline",
    "outDir": ".agent-tmp/eval/release"
  }
}
```

| キー | 意味 |
|---|---|
| `dataset` | データセット JSONL のパス（プロジェクトルート相対） |
| `adapter` | `cli` / `http`（省略時は `cli`） |
| `command` | `cli` 時の実行コマンド文字列（必須） |
| `url` / `responseField` | `http` 時の POST 先と応答抽出キー |
| `timeoutSec` / `trials` / `minScore` | ランナーの `--timeout-sec` / `--trials` / `--min-score` に対応 |
| `compare` | Baseline ディレクトリまたは `cases.jsonl` |
| `allowCriticalRegression` | `true` のとき `--allow-critical-regression` を付ける |
| `judgeAdapter` / `judgeCommand` / `judgeUrl` / `judgeRubric` / `judgeTimeoutSec` | Layer 3 Judge の `--judge-adapter` / `--judge-command` / `--judge-url` / `--judge-rubric` / `--judge-timeout-sec` へ透過 |
| `emitReflux` | 還流 Markdown の出力先 `--emit-reflux` へ透過 |
| `outDir` | 成果物出力先（省略時は `.agent-tmp/eval/<セクション名>`） |

セクションに必須項目（`dataset` と adapter 別必須項目）が欠けると、プラグインは設定不足として失敗する。セクション自体が無い場合は SKIP になる。

## アダプタの入出力契約（ランナー側）

- `cli`: `input` が文字列ならそのまま、それ以外は JSON 文字列化して入力にする。`--command` に `{input}` があれば置換して引数に渡し、無ければ stdin へ渡す。終了コード非 0 やタイムアウトは試行失敗として記録する（シェルは経由せず、引数として直接実行する）。
- `http`: `{"input": ..., "case_id": ...}` を JSON で POST し、2xx 応答の JSON から指定キーの文字列を取り出す（キーが無い／非 JSON の場合は生本文）。
