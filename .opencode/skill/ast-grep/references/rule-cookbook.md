# rule-cookbook: ルール定型集（ast-grep スキル）

`pattern:` の値は `|`（ブロックスカラー）で書き、インデントは揃える。`inside` / `has` で子孫まで探す場合は `stopBy: end` を付ける（付けないと直近の隣接ノードだけが対象）。

## 1. 関数定義の中にある特定呼び出し（`has`）

```yaml
id: func-with-call
language: python
rule:
  kind: function_definition
  has:
    pattern: |
      logger.error($MSG)
    stopBy: end
```

## 2. 特定ブロックの内側だけ（`inside`）

```yaml
id: inside-async-with
language: python
rule:
  kind: await_expression
  inside:
    kind: with_statement
    stopBy: end
```

## 3. 複合条件（`all` / `any` / `not`）

```yaml
id: complex-condition
language: python
rule:
  all:
    - kind: function_definition
    - has:
        pattern: |
          await $EXPR
        stopBy: end
    - not:
        has:
          pattern: |
            return $VAL
          stopBy: end
```

## 4. 関数・メソッド定義の定型（型注釈・修飾子・bash 対応）

素の検索パターン（`def $F($$$A): $$$BODY` 等）では、型注釈やジェネリクスが付いた定義が拾えないことがあります。以下の定型を用います。

### 4.1 Python: 戻り値型注釈付き関数
- **なぜ必要か**: 素の `def $F($$$A): $$$BODY` では戻り値注釈 `-> $R` 付きの定義が拾えないため（requests 実機検証で 3 件 → 265 件に跳ね上がる）。
```yaml
id: python-typed-func
language: python
rule:
  pattern: |
    def $F($$$A) -> $R:
      $$$BODY
```

### 4.2 Rust: ジェネリクス付き関数
- **なぜ必要か**: ジェネリクス `<$T>` や戻り値型注釈 `-> $R` があると素の `fn $F($$$A) { $$$BODY }` では不一致になるため（serde 実機検証で 3 件漏れを解消）。
```yaml
id: rust-generic-func
language: rust
rule:
  pattern: |
    fn $F<$T>($$$A) -> $R {
      $$$BODY
    }
```

### 4.3 TypeScript: 型注釈・export 付き関数
- **なぜ必要か**: 戻り値型注釈や `export` が付いていると素の `function $F($$$A) { $$$BODY }` では拾えないため。
```yaml
id: ts-typed-func
language: typescript
rule:
  pattern: |
    function $F($$$A): $R {
      $$$BODY
    }
```
※ `export` 付きを拾う場合は `export function $F($$$A): $R { $$$BODY }` とするか、`kind: function_declaration` を指定します。

### 4.4 Go: レシーバー付きメソッド
- **なぜ必要か**: 通常の関数 `func $F($$$ARGS) $RET { $$$BODY }` ではレシーバー（構造体メソッド）が拾えないため。
```yaml
id: go-method
language: go
rule:
  pattern: |
    func ($RECV $TYPE) $F($$$ARGS) $RET {
      $$$BODY
    }
```

### 4.5 Java: メソッド定義
- **なぜ必要か**: パターン先頭に `$MOD $RET` と並べると構文解析エラー（Multiple AST nodes）になるため、修飾子を明示するか `kind: method_declaration` を使います。
```yaml
id: java-public-method
language: java
rule:
  pattern: |
    public $RET $NAME($$$ARGS) {
      $$$BODY
    }
```
※ 修飾子を問わず全メソッドを対象とする場合は `kind: method_declaration` ルールを用います。

### 4.6 bash: 関数定義
- **なぜ必要か**: bash の関数定義は `search` パターンで書くとエンジンが "Multiple AST nodes" で拒否するため、YAML ルールで記述します。
```yaml
id: bash-func
language: bash
rule:
  kind: function_definition
```

## 5. 注意点

- `pattern:` の素の値に `": "`（コロン＋空白）を含むと YAML として壊れる。`|` を使うか引用符で囲む（H-COLON）。
- `inside` / `has` に `stopBy` が無いと 0 件・不一致の原因になる（H-STOPBY）。`field:` を使う場合は不要。
- `rule` の `id:` が無い場合はラッパーが `id: sg-adhoc` を補う（H-ID）。
- 複数ルールは `---` 区切りで 1 ファイルに書ける。ヒットしたエントリの先頭に ID が付記される。
