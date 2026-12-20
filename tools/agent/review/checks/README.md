# review/checks/

OWASP Top 10 の各項目に対応する決定論的チェックモジュール。
各ファイルは `review-security.ps1` からドットソース読み込みされ、
`Invoke-A*Check -Result $result` インターフェースで呼ばれる。

**Tier とゲートは別軸**（[ADR-007](../../../../docs/adr/007-review-severity-and-gate.md)）。
T1 = 機械が確定検出して LLM は転記する。既定の `review-all` が exit 1 になるのは **severity=`重大` のみ**。
T1 かつ `警告` は検出するが既定では止まらない。`-FailOn warning` で警告もゲートにする。

## 実装済みチェック

| ファイル | OWASP | Tier | severity | 既定ゲート | 方式 |
|---|---|---|---|---|---|
| A01-AuthMissing.ps1 | A01 Broken Access Control | T2 | （候補） | 止まらない | RouteScanner によるデコレータ欠落候補抽出 |
| A02-WeakHash.ps1 | A02 Cryptographic Failures | T1 | 重大 | **止まる** | 弱いハッシュ(MD5/SHA1)の正規表現検出 |
| A03-SqlInjection.ps1 | A03 Injection | T2 | （候補） | 止まらない | SQL文字列連結候補の正規表現抽出 |
| A05-DebugCors.ps1 | A05 Security Misconfig | T1 | 警告 | 止まらない | デバッグ設定・CORS全開放の正規表現検出 |
| A06-DependencyAudit.ps1 | A06 Vulnerable Components | T1 | 混在 | npm/pip/govuln の High 相当は**止まる**。dotnet は警告。pip は Task 028 で過剰に `重大` | npm audit / pip-audit / govulncheck / dotnet |
| A09-SensitiveLog.ps1 | A09 Logging Failures | T2 | （候補） | 止まらない | ログへの機密情報混入候補抽出 |

scan-secrets HIGH（`A02-secret`）も T1・`重大` で止まる。**verify 失敗（exit 1）も `重大`**（ADR-007 / Task 022）。verify exit 2（検証 0 件）は検査エラーで review-all が非ゼロ。

## T3 項目(A04 / A07 / A08 / A10)が実装されていない理由

`TierDefinition.psm1` の定義通り、これらは **Tier3(LLM専任)** に分類されている。
機械的なパターンマッチでは判定できない設計判断・認証設計・整合性設計・SSRF等が対象であり、
スクリプトを追加しても誤検知が増えるだけで価値がない。
これらは `phases/review/SKILL.md` の観点表で「👀目視」として扱われる。

## 新しいチェックを追加するには

1. `checks/A{N}-{Name}.ps1` を作成し `Invoke-A{N}*Check -Result $result` 関数を定義する
2. `TierDefinition.psm1` の `owasp_items` / `tool_tier1_mapping` を更新する
3. **severity を ADR-007 に照らして決める**（T1 だからといって `重大` にしない。誤検知が多いものは `警告`）
4. `bundled-manifest.json` に追加エントリが不要かを確認する(`dirs: ["review/checks"]` で自動収集済み)
5. `sync-bundled-harness.ps1` を実行して bundled-harness を同期する
