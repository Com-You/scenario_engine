# 外部フレームワーク連携（promptfoo / inspect_ai / deepeval / pytest）

汎用 EDD コア（`run-eval.py`＋ verify の eval ゲート）と同じ入口で外部評価ツールを回すための接続手順。本ライブラリは外部ツール自体を同梱しない。ツール本体の導入・更新は対象プロジェクト側で行い、`verify` の eval ゲートからは「安全な 1 コマンド」として呼び出す。

## 接続の考え方（2 経路）

| 経路 | 設定場所 | 向き |
|---|---|---|
| 外部コマンド直指定 | `.agent-setup/config.json` の `verification.evalCommand`（日常）/ `evalReleaseCommand`（release 時優先） | promptfoo / pytest 等、CLI で完結するツール全般 |
| 同梱ランナー fallback | `evals/eval-config.json` の `smoke` / `release` セクション | `run-eval.py`（cli/http）＋ Judge / reflux 透過を使う自前評価 |

- 外部コマンドはシェルメタ文字（`;` `&` `|` `<` `>` 改行、コマンド置換 `$(...)`）や `iex` / `Invoke-Expression` を含むと拒否される（fail-closed）。複数コマンドの直列実行は設定に書かず、対象側の単一スクリプト（例: `python tools/run-promptfoo-eval.py`）に寄せて 1 コマンドで呼ぶ。
- 既定ポリシーは `"eval": "off"`。日常確認は `eval=on`（`-SetPlugin eval=on`）、実機・複数試行・Judge 本番は `eval=release` ＋ `-Phase release` の証跡として分ける（R0: モック合格を実機完了と読み替えない）。

## promptfoo

リポジトリに `promptfoo` の設定（例: `promptfooconfig.yaml`）と評価データがある前提で、`.agent-setup/config.json` に 1 コマンドとして置く。

```json
{
  "verification": {
    "evalCommand": "npx promptfoo eval --no-cache",
    "evalReleaseCommand": "npx promptfoo eval --repeat 3"
  }
}
```

- 日常は `eval=on`、マイルストーン出口は `eval=release`（`-Phase release` 時のみ `evalReleaseCommand` が優先される）。
- promptfoo 側のアサーション結果は promptfoo の出力が正本。`run-eval.py` の `summary.json` とは別系統であることを評価仕様書に明記し、両者を同一スコアとして混ぜない。

## inspect_ai

Python 製評価枠組み。公式 CLI でサブタスクを実行する形を 1 コマンド化する。

```json
{
  "verification": {
    "evalCommand": "python -m inspect_ai eval evals/inspect_task.py --log-dir .agent-tmp/inspect"
  }
}
```

- ログ・スコアの正本は inspect_ai のログ出力。基底パスを `.agent-tmp/` 等の作業領域に寄せ、成果物の置き場所を評価仕様書に明記する。
- inspect_ai 側の scorer と `run-eval.py` の Layer 1/3 は別々に育てる。二重採点が目的ならどちらの判定をゲートにするかを先に決める。

## deepeval

pytest 風の評価実行を 1 コマンドで呼ぶ。

```json
{
  "verification": {
    "evalCommand": "python -m deepeval test run evals/test_eval.py"
  }
}
```

- deepeval のテストファイル側に採点ロジックを置く。終了コードは deepeval が返すものをそのままゲート判定に使う。
- LLM-as-a-Judge 相当の採点器を deepeval 側に置く場合は、`run-eval.py` の Judge と同じく「根拠必須・キャリブレーション」を個別に担保する（[judge-rubric.md](judge-rubric.md) 参照）。片方の校正結果を他方の校正として読み替えない。

## pytest（生成コード・参照／実行ベース＝ Layer 2）

生成物の正しさをテスト実行で確かめる Layer 2 は、pytest を外部コマンドとして接続するのが素直である。

```json
{
  "verification": {
    "evalCommand": "python -m pytest evals/test_generated.py -q"
  }
}
```

- `run-eval.py` 経由で回す場合は、CLI アダプタ側（`--command` の先）が生成→テスト実行まで行い、成功マーカーを標準出力に出して Layer 1（`contains` 等）で受ける形にする（[grader-design.md](grader-design.md) の Layer 2 参照）。
- pytest の成否と `run-eval.py` のスコアは別証跡として残す。

## 使い分けの目安

| 場面 | 経路 |
|---|---|
| 自前データセット＋ Layer 1 / Judge を CI・verify ゲートに組みたい | 同梱ランナー（`evals/eval-config.json` fallback。Judge / `emitReflux` 透過対応） |
| promptfoo のプロバイダ比較・アサーション体系を使いたい | `evalCommand` に promptfoo を直指定 |
| inspect_ai のログ・サブタスク体系を使いたい | `evalCommand` に inspect_ai を直指定 |
| deepeval の採点器・エコシステムを使いたい | `evalCommand` に deepeval を直指定 |
| 生成コードの実行検証（Layer 2） | pytest 直指定、または CLI アダプタに寄せて Layer 1 で受ける |

いずれの経路でも、評価仕様書（`eval-spec-template.md`）に「どのツールの、どの証跡をもって合格とするか」と R0 未検証境界を明記する。
