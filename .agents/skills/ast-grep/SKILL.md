---
name: ast-grep
description: AST（抽象構文木）ベースで関数定義・全呼び出し箇所・特定構文パターンを正確に構造検索するスキル。リファクタリングの影響範囲調査、同種コードの全件特定、正規表現grepではノイズ（コメント・文字列）が多い場合にテキスト検索の代わりに自動で使用する。
metadata:
  triggers:
    - 関数の呼び出し元
    - 構文検索
    - 構造検索
    - 影響範囲の調査
    - 呼び出し箇所の網羅
    - ast-grep
---

# ast-grep 構造検索スキル

構造検索は `scripts/sg_tool.py` で行います（出力は UTF-8）。

## 鉄則
1. **正規表現は使えません。** `.*` や `\d+` は効きません。普段のコードと同じ形で書きます。
2. **パターンは完結したコード片です。** ブロックは本体まで書きます（`def $F($$$A): $$$BODY`）。`def $F($$$A):` だけでは 0 件になります。型注釈付き定義は注釈も書きます（例 `def $F($$$A) -> $R: $$$BODY`。言語別の定型は `references/rule-cookbook.md`）。
3. **メタ変数**: `$VAR` は 1 ノード（例 `logger.error($MSG)`）、`$$$ARGS` は 0 個以上のノード（例 `foo($$$ARGS)`）。
4. **複数行・引用符・`$` を含む入力は必ずファイルで渡します。** `.sg/` に UTF-8 で保存し、`--yaml-file` / `--code-file` / `--pattern-file` を使います。インラインは一行だけ（PowerShell と bash は単一引用符、cmd は二重引用符）。
5. **対応言語と非対応ファイル**: Python, TS/TSX, JS, Go, Rust, C/C++, Java, Ruby, PHP, JSON, YAML 等に対応しています。**PowerShell (`.ps1`)・バッチ (`.bat`)・Dockerfile・Makefile・SQL 等は非対応**のため、通常のテキスト検索（`ripgrep` 等）を使ってください。

## 手順

### 1. `search` — 単純なパターン
```
python scripts/sg_tool.py search -l python -p 'def $F($$$A): $$$BODY' --path src
```

### 2. 0 件なら `dump` — 当て推量でリトライしない
対象コード 1〜2 行を `.sg/snippet.py` に保存し、構文木の kind を確認します（`$VAR` を含むパターン自体の解釈を調べたい場合は `--format pattern` を指定）。
```
python scripts/sg_tool.py dump -l python --code-file .sg/snippet.py
```

### 3. 複合条件は `test` — 小さなコード片で先に検証
`.sg/rule.yml`（`pattern` は `|` で書く。`inside` / `has` には `stopBy: end`）:
```yaml
id: async-with-await
language: python
rule:
  kind: function_definition
  has:
    pattern: |
      await $EXPR
    stopBy: end
```
```
python scripts/sg_tool.py test --yaml-file .sg/rule.yml --code-file .sg/snippet.py
```

### 4. `Test Passed!` なら `rule` で全体へ
```
python scripts/sg_tool.py rule --yaml-file .sg/rule.yml --path src
```

### 5. （任意）保存後ゲート
`sgconfig.yml` があるプロジェクトでは、変更したファイルに対して実行します。
```
python scripts/sg_tool.py gate src/changed.py
```

件数が多いと要約表示になります。`--path` を絞るか、パターンを具体的にしてください。出力の `Hint:` / `Tip:` に従って次の一手を決めます。シェル別の書き方は `references/windows-shell.md`、ルールの定型は `references/rule-cookbook.md` を参照。利用状況の計測は `references/usage-log.md` を参照。
