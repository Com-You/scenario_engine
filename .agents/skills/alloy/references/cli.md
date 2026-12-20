# Alloy 6.2 CLI リファレンス（`run-alloy` 用）

## `exec` の使い方

```
alloy exec --solver sat4j --quiet --output /out/<uid> --command <sel> [--nooverflow] [<追加 argv>] -- <model>
```

- `--command`: index またはラベル glob。省略時は全コマンド実行（自機実測）。
- `--output <dir>`: `receipt.json`（各コマンドの解の有無）の取得に必須。`--output -` は UNSAT で無出力のため使わない。
- `--quiet`: 進捗抑制。`-- <path>`: オプション終端（自機実測で受理を確認）。
- `-c/--command`・`-o/--output`・`-t/--type`・`-s/--solver` は `-AlloyArg` で上書き不可（exit 2）。
- 一次根拠: Alloy 6.2 実機 help 転記＋自機 `alloy help`／`exec` 実測（`docs/deploy/alloy-skill.md` の実行ログ）。

## 終了コード表（ラッパー確定値）

| code | 意味 |
|---|---|
| 0 | 期待一致 |
| 1 | 期待不一致（反例検出・インスタンス不在） |
| 2 | 入力・モデル誤り（構文/scope エラー・引数不正・選択不一致） |
| 3 | 環境・ツール誤り（java/alloy 不在・タイムアウト・イメージ欠如） |
| 4 | 内部誤り |
| 5 | 判定不能（receipt 破損／レコード形状不正／不整合。0/1 へ写像しない） |

Alloy の終了コード値は verdict に使わない（実測: 期待一致＝0／`expect` 不一致＝1。ただし exit 1 は CLI 誤りでも出るため整合性クロスチェックのみ）。

## 期待値の導出

`-Expect` > ソース `expect 0|1` 注釈（`expect 0`→UNSAT／`expect 1`→SAT。選択コマンド行のみ）> 種別既定（run→SAT/check→UNSAT）。

## 判定入力の契約

`receipt.json` の `commands` は**ラベルキー**（`check$1`・宣言名等）。**`solution` が無いか空＝UNSAT／非空＝SAT**（自機実測確定）。`receipt` の `expects` フィールドは使わない（注釈ありでも欠落し得る）。

## 注意

- `expect 1` は対称性破壊を既定 off にする副作用が知られる（SAT/UNSAT 判定は不変）。出典の断定はしない。
- 実行イメージは `-Image` で差し替え可能だが、完全性の保証範囲はビルド時 jar のみ。実行時は digest 固定 `ref@sha256:…` を推奨する。
- `wsl.exe` 経由では `*`/`?`/`[` 含有引数を `'…'` で包む（`'` 含有は拒否）。起動は `pwsh -File` 形式。
