# verify-plugins 開発ガイド

`verify.ps1` は起動時に `$PSScriptRoot/verify-plugins/*.ps1` を自動 dot-source する。
新しい言語・静的解析ツールの追加は **ファイルを1つ置くだけ**で完了する。

## プラグイン実行ポリシー

`docs/verify-policies.json` でプラグインごとの実行ポリシーを管理する（`off` / `on` / `release`）。
`-SetPlugin <name>=<off|on|release>` で一時上書き可能。全ポリシーが `SKIP` となった場合は `exit 0`（失敗扱いにしない）。

## mutation プラグイン

`mutation.ps1` はミューテーションテスト基盤の verify プラグイン。`docs/mutation-config.json` と連携し、対象コードへのミューテーション適用・テスト実行・生存判定を行う。

## eval プラグイン

`eval.ps1` は評価駆動開発（EDD）の verify プラグイン。既定は `off`（ポリシー未指定も SKIP。明示 `on` 必須）で、`release` は `-Phase release` 時のみ実行する。有効化時は `.agent-setup/config.json` の `verification.evalCommand` / `evalReleaseCommand`（release 時優先、危険メタ文字 `; & | \` > < $(` ・`iex`/`Invoke-Expression` を含むコマンドは `eval:command-rejected` として拒否）を実行する。コマンド未設定で `evals/eval-config.json` がある場合は、同梱の `run-eval.py`（`tools/agent/run-eval.py`）で `smoke`（`on` 時）/ `release`（release 時）セクションを実行する。設定スキーマ: `{ "smoke": { "dataset": "evals/datasets/smoke.jsonl", "adapter": "cli", "command": "python src/app.py", "outDir": ".agent-tmp/eval/smoke" } }`（`adapter: "http"` の場合は `command` の代わりに `url`、任意で `responseField` / `timeoutSec` / `trials` / `minScore` / `compare` / `allowCriticalRegression`）。いずれも無い場合は SKIP「eval設定なし」。モック評価の合格を実機 LLM 完了と読み替えないこと（R0）。

## test-guard プラグイン

`test-guard.ps1` はテスト改変検知の verify プラグイン。反復前後の `git diff` を静的検査し、T01（件数減）/ T02（アサート削除）/ T03（コメントアウト化）/ T04（無意味置換）を検知する。設定は `docs/test-guard.json`（テンプレ: `docs/templates/test-guard-template.json`）。ポリシー無指定でも実行する（mutation とは逆の既定。軽量 read-only のため）。config不在＋削除証拠ありは NG「設定削除を検知:diff/hist/manifest」、証拠なしは SKIP「config未設置」/「履歴不明」（CI時は警告表示）。非 git・差分ゼロは SKIP。config存在時の壊れ config（構文不正・空ファイル含む）は NG（`config 不正`）。config存在時の git 内取得失敗（差分取得・個別差分）は NG（`判定不能`）。config不在経路の履歴取得失敗は設計上 SKIP「履歴不明」とする。 exit code 契約は mutation.ps1 と同一（`$global:LASTEXITCODE` 明示代入）。

## ファイル配置

- 本体: `library/harness/verify-plugins/<name>.ps1`
- 配布先: `tools/agent/verify-plugins/<name>.ps1`（structure.json で always 配布）
- ファイル名 = プラグイン識別子（ログの `plugin:<name>` に使われる）

## 利用可能なヘルパー（verify.ps1 で定義済み）

- `Invoke-Step <Name> { <action> }` — コマンド実行。exit code 0 で OK、それ以外で NG
- `Invoke-Skipped <Name> <reason>` — スキップ記録（任意ツール不在時など）
- `Test-CommandExists <cmd>` — PATH 上のコマンド存在確認

## プラグインの書き方

```powershell
# 1. プロジェクト判定（ファイルの存在で有効化）
if (Test-Path "Cargo.toml") {
    if (Test-CommandExists "cargo") {
        Invoke-Step "cargo fmt --check" { cargo fmt -- --check }
        Invoke-Step "cargo clippy" { cargo clippy -- -D warnings }
        Invoke-Step "cargo test" { cargo test }
    } else {
        Invoke-Skipped "Rust (cargo)" "cargo が PATH にない"
    }
}
```

## 規約

1. **冪等性**: 何度実行しても同じ結果。副作用を残さない（runtime 成果物 `.agent-tmp` は冪等性の副作用に含めない）
2. **条件付き有効化**: プロジェクトファイル（package.json 等）が無い場合は何もしない（他のプラグインに影響しない）
3. **UTF-8 BOM**: `.ps1` は必ず UTF-8 BOM 付きで保存（PowerShell 5.1 対応）。`tools/agent/update-structure-hashes.ps1` は不要（ディレクトリ配布のためハッシュは 0 埋め）
4. **エラー処理**: 例外は verify.ps1 側でキャッチされ `[NG] plugin:<name>` として記録される。プラグイン内で握りつぶさない
5. **Invoke-Step のアクション**: スクリプトブロック内で `exit` を使わない（verify.ps1 全体が終了する）。`$LASTEXITCODE` を設定するコマンドを使う。例外: 判定専用ステップは `$global:LASTEXITCODE` を明示代入してよい
6. **環境変数**: `.venv` 等の PATH 追加はプラグイン内で完結させる（python.ps1 参照）

## 新プラグイン追加手順

1. `library/harness/verify-plugins/<name>.ps1` を作成（BOM 付き）
2. `powershell -File library/harness/verify.ps1` で動作確認（該当プロジェクトで）
3. `powershell -File tools/agent/self-check.ps1` で NG 0 を確認
4. コミット

## 既存プラグイン

- `node.ps1` — package.json (npm run lint / test)。Bun 対応済み: bun.lockb 検出時は `bun test`、`bunx tsc` を優先。Biome 対応済み: biome.json 検出時は `biome check` を lint フォールバックに
- `python.ps1` — pyproject.toml/requirements.txt/setup.py (ruff/mypy/pyright/pytest)。決定表（.venv 優先 / uv.lock 宣言ベース / PATH）に基づきツール解決。pyright 対応（設定・実在除外に応じたターゲット制御）、mypy ネストリポジトリ除外（POSIX 正規化 --exclude）、`uv run pytest` / `ruff format --check` 対応
- `dotnet.ps1` — *.sln/*.csproj (dotnet build/test)
- `go.ps1` — go.mod (go vet/test)
- `rust.ps1` — Cargo.toml (cargo fmt/clippy/test)
- `java.ps1` — build.gradle / build.gradle.kts / pom.xml (gradle check / mvn test -B)。gradlew / mvnw ラッパー優先
- `unity.ps1` — ProjectSettings/ProjectVersion.txt (batchmode テスト + アセット命名)
- `web-game.ps1` — package.json + index.html/vite.config (typecheck/build/bundle size/e2e)
- `web-ui.ps1` — 汎用 Web UI 検証（既定 `off`。`-SetPlugin web-ui=on` または `docs/verify-policies.json` で有効化し、HTML 内インライン `<script>` の JS 構文を `node --check` で検査＋任意の `verification.uiSmokeCommand` を実行）
- `mutation.ps1` — docs/mutation-config.json 連携のミューテーションテスト（対象コードへの変異適用・テスト実行・生存判定。明示 on 必須、config 不在は SKIP）
- `test-guard.ps1` — docs/test-guard.json 連携のテスト改変検知（T01 件数減 / T02 アサート削除 / T03 コメントアウト化 / T04 無意味置換。ポリシー無指定でも実行、config不在＋証拠ありはNG削除検知・証拠なしはSKIP、非 git・差分ゼロは SKIP）
- `eval.ps1` — 評価駆動開発（EDD）の決定論 Eval ゲート（既定 `off`。`-SetPlugin eval=on` で `verification.evalCommand` を安全境界付きで実行、未設定時は `evals/eval-config.json` の `smoke`/`release` を `run-eval.py` で実行。`eval=release` は `-Phase release` 時のみ）

## ツールチェーン対応表

| ツール | 対象 | 置き換える従来ツール | 対応プラグイン | 状態 |
|---|---|---|---|---|
| Bun | JS/TS 全般 | Node/npm/tsc/Jest | node.ps1 | 済み |
| uv | Python 環境管理 | pip/venv/poetry | python.ps1 | 済み |
| Ruff | Python 静的解析 | Flake8/Black/isort | python.ps1 | 済み |
| Pyright | Python 型チェック | mypy 代替・併用 | python.ps1 | 済み |
| Biome | JS/TS 静的解析 | ESLint/Prettier | node.ps1 | 済み |
| ast-grep | 多言語検索・置換 | grep/sed | review 系（設計のみ） | 将来 |
