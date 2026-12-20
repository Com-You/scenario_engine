---
name: complexity-check
description: 既存 linter（Ruff / ESLint / Biome / clippy / golangci-lint）を検出して複雑度（循環的・認知的・ネスト深さ・関数長・引数数）を測り、 1つの設定・ベースライン・ゲートで新規の悪化だけを止めるスキル。PowerShell は同梱ヒューリスティックで近似する。 Use when 複雑度を測りたい、循環的複雑度や関数の長さ・ネストの深さを確認したい、 複雑度の閾値やベースラインを設定したい、複雑度ゲートを運用したいとき。
metadata:
  triggers:
    - 複雑度チェック
    - 循環的複雑度を測って
    - 認知的複雑度を確認して
    - 関数が複雑すぎないか
    - ネストが深すぎる
    - 関数が長すぎる
    - 引数が多すぎる
    - 複雑度の閾値
    - 複雑度ゲート
    - complexity-check
---

# complexity-check スキル

設定駆動の複雑度チェック。新しい測定エンジンは作らず、既存 linter を検出・実行して
出力を共通スキーマへ正規化する。ツールが無い言語は SKIP し、PowerShell だけ同梱の
ヒューリスティックで近似する。

## 鉄則

1. **測れないものを合格にしない。** ツール不在は `skipped`、測れない指標は
   `coverage: unavailable`、近似は `heuristic` と明示する。空の結果を緑と呼ばない。
2. **ヒューリスティックは近似。** PowerShell の値は `confidence: heuristic` が付き、
   既定（`heuristic.canFail: false`）ではゲートの fail にならない。
3. **既定は advisory。** 合否を exit code に反映するのは `-Gate` または設定
   `mode: "gate"` のときだけ。まず測り、運用が固まってからゲートにする。
4. **閾値は許容上限。** `value > threshold` で発火し、等値は発火しない。
   ツール側の比較意味論（`gt` / `gte`）はレジストリの宣言に従って補正する。
5. **既存違反を一括で赤くしない。** ベースラインを取り、`new-or-worse`
   （新規・悪化のみ）を止めるラチェットで運用する。
6. **ツールを勝手に導入・設定変更しない。** `installHint` は表示のみ。既存の
   linter 設定ファイルも書き換えず、閾値は CLI 引数か一時設定で渡す。
7. **秘密情報を出力に載せない。** 生の stderr・トークン・環境変数の値をレポートへ
   書かない。`reason` は固定語彙の理由コードと短い非秘密メッセージに限る。

## 手順

`<skill>` は導入先のスキルフォルダ（例: `.agents/skills/complexity-check`）。
Windows は `powershell -File`、pwsh 環境は `pwsh -File` で読み替える。

### 1. 設定

初回だけ雛形を配置する（既存設定は上書きしない）。

```
powershell -File "<skill>/scripts/measure-complexity.ps1" -Init
```

- 生成先はプロジェクトの `docs/complexity-config.json`。
- 既定値の正本は [references/complexity-config.example.json](references/complexity-config.example.json)。
  部分指定は既定へ深いマージされる。
- `overrides` はルート相対 glob の後勝ち。`null` はその閾値の無効化。
- 閾値の順序は `report < warn < fail`（`null` は比較対象外）。違反は exit 2。

### 2. 測定（advisory）

```
powershell -File "<skill>/scripts/measure-complexity.ps1" -Root .
powershell -File "<skill>/scripts/measure-complexity.ps1" -Root . -Format json
```

変更差分だけを見る場合は `-ChangedOnly -BaseRef <ref>` を付ける（非 git は exit 2）。

### 3. ベースライン

```
powershell -File "<skill>/scripts/measure-complexity.ps1" -Root . -UpdateBaseline
```

`docs/complexity-baseline.json` に現状の最大値を記録する。ベースラインは
プロジェクトの履歴としてコミットし、レビューで更新理由を説明する。
`-ChangedOnly` 併用時は対象ファイルのキーだけを置換し、他は保持する。

### 4. ゲート

```
powershell -File "<skill>/scripts/measure-complexity.ps1" -Root . -Gate
powershell -File "<skill>/scripts/measure-complexity.ps1" -Root . -ChangedOnly -BaseRef origin/main -Gate
```

ブロックするのは `level: fail` かつ（`new` または `worse`）のみ。
`warn` / `report` は記録だけ。`-NoBaseline` は絶対閾値で判定する
（履歴を持てない導入初期・単発検査用）。

### 5. 解釈と改善

Findings を [references/refactoring-playbook.md](references/refactoring-playbook.md) の
5原因（分岐過多 / 深いネスト / 長すぎる関数 / 引数過多 / 責務混在）へ分類し、
下げ方・リスク・テスト案を提示する。**コード変更は依頼・承認後にだけ行う。**
リファクタ後は同じ設定で再測定し、値とゲート結果を比較する。

## レポートの読み方

Markdown の必須見出しは `## Summary` / `## Tools` / `## Coverage` /
`## Findings` / `## Baseline`。JSON は `complexity-report/v1`。

### Tools（実行できたか）

| status | 意味 | ゲートでの扱い |
|---|---|---|
| `used` | 実行成功。閾値まで強制できた | 対象 |
| `report-only` | 実行・値取得はできたが閾値を強制できない | findings は残すが gate の used に数えない |
| `skipped` | 未導入・設定なし・無効化・不透明スクリプト | 合格ではない。`reasonCode` を確認 |
| `error` | 実行失敗・タイムアウト・解析不能 | gate では失敗（測れていないため） |

`reasonCode` は `not-installed` / `no-config` / `disabled` /
`cannot-enforce-threshold` / `timeout` / `exit-code` / `parse-error` などの固定語彙。
`semanticsVerified: false` は「閾値の等値挙動を実機で確認していない」の意味。
`available (unverified)` は警告として読む。

### Coverage（指標ごとに測れたか）

- `available`: 正確なツールで測れた。`used` のツールだけから判定する。
- `heuristic`: 近似のみ。正確値として扱わない。
- `unavailable`: 測れるツールが無い。**合格として集計しない。**

### Findings（どこがどれくらい複雑か）

`file` / `line` / `function` / `metric` / `value` / `level` / `tool` / `confidence`。
`level` は `report` / `warn` / `fail`、`confidence` は `exact` / `heuristic`。
Markdown は上位 50 件をスコア降順で出し、全件は `-Format json` で確認する。

### Baseline（悪化したか）

`new`（ベースラインに無い）/ `worse`（値が増えた）/ `resolved`（消えた）/
`unchanged`。`summary` は免除前の生の集計、`baseline` は比較結果。
`configHash` が変わった場合は警告のみで、自動無効化はしない。

## 終了コード

| code | 意味 |
|---|---|
| 0 | 成功。advisory は常に 0（設定・使い方エラーを除く） |
| 1 | ゲート失敗。new/worse の fail、ゲート時のツール `error`、exact の `used` 0 件 |
| 2 | 使い方・設定エラー。不正 JSON、未知 schema、閾値順序違反、ルート外パス、baseline 不在の gate など |

## ゲート運用

1. **advisory で慣らす。** 初回から gate にせず、レポートとベースラインの妥当性を確認する。
2. **ベースラインを固定する。** 更新は意図した変更のときだけ。値の悪化を隠す更新はしない。
3. **新規・悪化だけを止める。** 既存の負債は `resolved` を増やす方向で返済する。
4. **PR では差分に絞る。** `-ChangedOnly -BaseRef <base>` でレビュー対象だけを見る。
5. **`-AllowNoTools` は最後の手段。** 対象言語にアダプタが無いと分かっている場合の
   明示オプトイン。ツール不在を黙って成功にしない。
6. **`heuristic.canFail` は検証後。** fixture で近似値の妥当性を確認してから true にする。
7. **閾値を下げて緑にしない。** 直せない場合はベースライン更新の理由を残すか、
   `overrides` で対象を限定する。

## 参照資料

- [references/linters.json](references/linters.json) — アダプタレジストリ
  （`complexity-linters/v1`）。対応ツール・検出方法・引数・指標・出力形式。
- [references/linters.md](references/linters.md) — 人間向け能力表。
  ツール / 指標 / フラグ / 閾値の意味 / 出力形式 / 実測状況。
- [references/complexity-config.example.json](references/complexity-config.example.json)
  — 既定値の唯一の正本。`-Init` のコピー元。
- [references/refactoring-playbook.md](references/refactoring-playbook.md)
  — 原因別の下げ方・リスク・テスト案。

## 制約

- v1 の対象言語は Python / TypeScript / JavaScript / Go / Rust / PowerShell。
  Java / C# などは既定 `include` に含めない。明示追加した場合は coverage が
  `unavailable` になる（黙って無視しない）。
- 不透明な lint スクリプト（`npm run lint` 等）は実行しない。
  `skipped`（`cannot-enforce-threshold`）と案内を記録する。
- 読み書きは `-Root` 配下のみ。ルート外・UNC・`..` 脱出は exit 2。
- 自動修正・自動リファクタはしない。測定と提案まで。
