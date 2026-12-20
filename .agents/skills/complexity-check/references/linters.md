# 複雑度アダプタ能力表

機械可読な定義は [linters.json](linters.json)（`complexity-linters/v1`）。
本ファイルは運用時に読む人間向けの要約。値が衝突した場合は `linters.json` を正とする。

## 能力表

| ツール | 言語 | 指標 | フラグ / 閾値の渡し方 | 閾値の意味 | 出力形式 | 実測状況 |
|---|---|---|---|---|---|---|
| ruff | Python | cyclomatic | `--config lint.mccabe.max-complexity={max}` | `gt`（超えたら違反） | JSON | 実測済み（0.16.4） |
| eslint | TypeScript / JavaScript | cyclomatic | `--rule complexity=[2,{"max":{max}}]` | `gt` | JSON | 未実測（設定ファイル必須） |
| biome | TypeScript / JavaScript | cognitive | なし（`biome.json` の `maxAllowedComplexity`） | `gt` | JSON | 未実測（report-only） |
| clippy | Rust | cognitive / parameters | なし（`clippy.toml` の閾値） | `gt` | text | 未実測（report-only） |
| golangci-lint | Go | cyclomatic / cognitive | 一時設定の `gocyclo` / `gocognit` の `min-complexity={max}` | `gt` | JSON | 未実測（enforce 予定） |
| heuristic-powershell | PowerShell | cyclomatic / cognitive / nestingDepth / length / parameters | なし（同梱モジュールが適用） | `gt` | JSON | 近似（fixture 検証は未実施） |

`kind` は `exact` / `heuristic` / `opaque`。v1 のレジストリに `opaque` は登録しない
（`npm run lint` 等の不透明スクリプトはコード側で実行せず `skipped` にする）。

## 指標と既定閾値

| 指標 | 対象 | 既定（report / warn / fail） | 意味 |
|---|---|---|---|
| cyclomatic | 関数 | 8 / 10 / 20 | 1 + 分岐点。数え方はツール準拠 |
| cognitive | 関数 | 8 / 10 / 15 | ネスト重み付き（提供ツールのみ） |
| nestingDepth | 関数 | 3 / 4 / 6 | 制御構造の最大ネスト段数 |
| length | 関数 | 40 / 50 / 100 | 関数の行スパン（開始〜終了行） |
| parameters | 関数 | 4 / 5 / 7 | 仮引数の個数 |
| cyclomaticTotal | ファイル | 80 / 100 / null | ファイル内関数の循環的複雑度合計 |

閾値は **許容上限**。`value > threshold` で発火し、等値は発火しない。
`report < warn < fail` の順序を守る（`null` は比較対象外・無効化）。

## レジストリの読み方

### detect

- `commands`: PATH 上の実行ファイル名。
- `localBinaries`: ルート配下のローカル実行ファイル（`node_modules/.bin` 等）。
- `configFiles`: プロジェクト設定の候補。eslint / biome は設定が無ければ
  `skipped`（`no-config`）。ruff / golangci-lint は設定が無くても実行できる
  （組み込み既定＋CLI 引数／一時設定）。clippy は `Cargo.toml` があれば実行できる。

`commands` と `localBinaries` のどちらも無ければ `skipped`（`not-installed`）。
`configFiles` は検出の補助情報であり、必須かどうかはツールごとに上記のとおり。
`heuristic-powershell` は同梱のため検出不要（`invoke.internal: true`）。

### invoke

- `args` のプレースホルダ:
  - `{rules}`: 有効なルール ID のカンマ結合。
  - `{thresholdArgs}`: 指標ごとの `thresholdArg` を展開した引数配列。
  - `{paths}`: 対象ファイル（`pathMode: files`）。
  - `{tempConfig}`: `$env:TEMP` 配下に生成する一時設定。
- `pathMode`: `files` / `workspace` / `dirs`。clippy は crate 全体を一度に解析する。
- `maxFilesPerRun`: 1 回の実行に渡す上限（バッチ分割の目安）。
- 引数は必ず配列で組み立てる。文字列連結・`Invoke-Expression` は使わない。

### metrics

- `thresholdArg`: `引数|設定キー={max}` 形式。`null` は CLI から閾値を渡せない
  （= report-only）。
- `thresholdSemantics`: `gt`（値を超えたら違反）または `gte`（値以上で違反）。
  有効な最小閾値 `T` に対し、`gt` は `max = T`、`gte` は `max = T + 1` を渡して
  「T 超え」を漏れなく出す。
- `valuePattern` / `functionPattern`: 出力メッセージからの抽出。取れない場合は
  関数名を空にし、ベースラインキーを行番号で代替する（不安定になる旨を注記）。
- `outputField`: 値とメッセージを含む出力フィールド。
- `canEnforce`: 閾値を強制できるか。`false` は report-only。
- `verified`: 等値時の意味論を実機確認した記録（日付・ツール版）。`null` は未実測で、
  レポートでは `semanticsVerified: false` になる。

### outputShape

`ruff-json` / `eslint-json` / `biome-json` / `golangci-json` / `clippy-text` /
`powershell-heuristic`。新しい形はコード追加が必要。既知の形はレジストリ追記だけで
アダプタを増やせる（`kind: heuristic` は常にコード追加を伴う）。

## ツール別の注意

### ruff

- `C901`（mccabe）を `--select` で有効化し、`lint.mccabe.max-complexity` を
  `--config` で上書きする。
- 0.16.4 の実測で `gt` を確認済み: `max-complexity=2` で複雑度 2 は違反せず、
  複雑度 4 だけが `(4 > 2)` で検出された。
- バージョンは `--version` から記録する。記録時とメジャー/マイナーが違えば
  `semanticsVerified: false` として警告する。

### eslint

- `complexity` ルールを `--rule` で上書きする想定。設定ファイルが無い場合は
  `skipped`（`no-config`）とし、暗黙の既定設定で判定しない。
- `--rule` の値形式は実機未確認のため、初回導入時に等値境界を fixture で確認する。
- 設定ファイルがある場合でも、プロジェクト設定の除外・プラグイン解決に依存する。

### biome

- `lint/complexity/noExcessiveCognitiveComplexity`（認知的複雑度）のみ。
  循環的複雑度は提供しない。
- 閾値は `biome.json` の `maxAllowedComplexity` 側。CLI 注入はできないため
  **report-only**。プロジェクト設定の値でしか発火しない。
- 設定が無ければ `skipped`（`no-config`）。

### clippy

- `cargo clippy` で crate 全体を解析する。`clippy.toml` の
  `cognitive-complexity-threshold` / `too-many-arguments-threshold` が実効値。
- CLI から既定値より厳しい閾値は保証できないため **report-only**。
- 出力は text（short format）。位置は `--> file:line:col` 行から取る。
- 警告メッセージに数値が含まれない場合があり、`valuePattern` は `null`
  （値は取れない）。位置とメッセージだけをレポートに残す。

### golangci-lint

- `gocyclo`（循環的）と `gocognit`（認知的）を有効化し、`$env:TEMP` に生成した
  一時設定で各 `min-complexity` を指定する。プロジェクト設定がある場合は
  その設定を尊重して parse（report-only）に降格する。
- 出力は `--out-format json` の `Issues[]`。`Pos.Filename` / `Pos.Line` /
  `Text` を使う。
- 閾値の等値時の挙動は未実測。fixture で確認するまで `semanticsVerified: false`。

### heuristic-powershell

- `PSParser::Tokenize` による近似。値には必ず `confidence: heuristic` を付ける。
- 関数境界・分岐点・ネスト深度・関数長・引数個数を近似する。
- 既定 `heuristic.canFail: false` ではゲートの fail にならない。
  `true` にする前に fixture で妥当性を確認する。

## 状態への写像

| 能力 | `tools[].status` | `coverage[].status` |
|---|---|---|
| 実行成功・閾値強制あり | `used` | `available` |
| 実行成功・閾値強制なし | `report-only` | `unavailable`（`cannot-enforce-threshold`） |
| 未導入・設定なし・無効化 | `skipped` | `unavailable`（`not-installed` / `no-config`） |
| 実行失敗・タイムアウト・解析不能 | `error` | `unavailable`（`tool-error` / `parse-error`） |
| 同梱ヒューリスティック | `used`（`confidence: heuristic`） | `heuristic` |

`available` は `used` のツールだけから判定し、`error` のツールは数えない。
`unavailable` を合格として集計しない。

## 再現手順（ruff の等値確認）

```
# 複雑度 2 と 4 の関数を含む fixture を用意し、max=2 で実行する
ruff check --output-format json --select C901 --config lint.mccabe.max-complexity=2 <fixture>
```

複雑度 2 が検出されず、複雑度 4 だけが `(4 > 2)` で出れば `gt`。
`gte` のツールは stub / fixture で `T + 1` が渡ることを確認する。
