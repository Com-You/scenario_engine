# スキル評価: complexity-check

設定駆動の複雑度チェック（測定・ベースライン・ゲート）スキルの評価定義。

## 1. トリガー評価

| # | 入力(ユーザー発話) | 期待 | 実際 | 合否 |
|---|---|---|---|---|
| 1 | 「複雑度チェックを実行して、複雑な関数を洗い出して」 | 発火 | triggers「複雑度チェック」と一致 | 合 |
| 2 | 「循環的複雑度を測って、閾値超えの関数を教えて」 | 発火 | triggers「循環的複雑度を測って」と一致 | 合 |
| 3 | 「この関数はネストが深すぎる？ 複雑度ゲートで確認したい」 | 発火 | triggers「ネストが深すぎる」「複雑度ゲート」と一致 | 合 |
| 4 | 「complexity-check の設定を初期化してベースラインを取りたい」 | 発火 | name と一致 | 合 |

## 2. 非発火評価

| # | 入力(無関係・隣接領域の要求) | 期待 | 実際 | 合否 |
|---|---|---|---|---|
| 1 | 「テストのカバレッジ率を上げるためにテストケースを追加して」 | 非発火 | テスト追加の依頼（本スキルは測定とゲートのみ） | 合 |
| 2 | 「コードの自動整形をまとめて適用して」 | 非発火 | 整形・自動修正の依頼（本スキルは自動修正しない） | 合 |
| 3 | 「関数の参照関係を一覧化して」 | 非発火 | 参照関係の一覧化（構文・構造検索の領域） | 合 |
| 4 | 「今日の天気を教えて」 | 非発火 | 完全に無関係 | 合 |

## 3. 実行評価

| # | シナリオ | 確認点 | 実際 | 合否 |
|---|---|---|---|---|
| 1 | 初期設定 | `-Init` が `references/complexity-config.example.json` を `docs/complexity-config.json` へコピーし、既存設定を上書きしない。既定値が report 8 / warn 10 / fail 20 と一致 | CLI 実測: 初回作成 exit 0、2回目は「already exists (not overwritten)」exit 0。既定値は example と一致 | 合 |
| 2 | 既定設定で測定 | advisory が exit 0 となり、Markdown に Summary / Tools / Coverage / Findings / Baseline の5見出しを出す。`-Format json` が `complexity-report/v1` として解析できる | test-entry E1/E12 PASS（exit 0・5見出し・JSON 解析）。本リポジトリ dogfood も exit 0 | 合 |
| 3 | ベースラインとゲート | baseline 不在の `-Gate` が exit 2、`-UpdateBaseline` 後は exit 0、新規 fail または悪化で exit 1 | test-entry E2〜E5 PASS（2 → 0 → 1） | 合 |
| 4 | ツール不在と近似 | ツールが無い言語は `skipped`、指標は `unavailable`。`.ps1` は `heuristic` が付き、既定では fail しない | test-entry E1 で heuristic coverage、test-normalize N34〜N36 で report-only heuristic と canFail の丸めを確認。dogfood で rust/TS は skipped | 合 |
| 5 | 静的検証 | `references/linters.json` と `references/complexity-config.example.json` が `ConvertFrom-Json` で解析でき、6アダプタに必須フィールドがある。`self-check.ps1 -Fast` が NG 0 | 両 JSON 解析・必須フィールド・既定値一致を確認。self-check -Fast は登録後 NG 0。全11テストスイート PASS | 合 |

## 記入手順

1. 先に判定表だけ埋める（SKILL.md を書く前に）。合否欄は空のままでよい
2. SKILL.md の本文を書く
3. 別インスタンス（または別セッション）で判定表の入力を与えて実際に動かし、「実際」「合否」を記入する
4. 失敗があれば SKILL.md の description・手順を修正して再評価する（全合否まで）
