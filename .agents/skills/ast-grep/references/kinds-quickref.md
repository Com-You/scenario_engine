# kinds-quickref: 主要言語の kind 早見表（ast-grep スキル）

`dump` の結果から作成する。対象コード 1〜2 行を `.sg/snippet.py` 等に保存し、`dump -l <lang> --code-file` で確認した kind をここへ追記する。

## 1. 主要言語の確認済み kind 一覧

### Python
| やりたいこと | kind の例 | field の例 | 備考 |
|---|---|---|---|
| 関数定義 | `function_definition` | `name`, `body` | SKILL.md 手順3で使用 |
| await 式 | `await_expression` | — | rule-cookbook で使用 |
| with 文 | `with_statement` | — | rule-cookbook で使用 |

### bash
| やりたいこと | kind の例 | field の例 | 備考 |
|---|---|---|---|
| 関数定義 | `function_definition` | `name`, `body` | `search` は不可、rule で指定 |

### Rust
| やりたいこと | kind の例 | field の例 | 備考 |
|---|---|---|---|
| 関数定義 | `function_item` | `name`, `type_parameters`, `parameters`, `return_type`, `body` | ジェネリクスや型注釈付き |

### Go
| やりたいこと | kind の例 | field の例 | 備考 |
|---|---|---|---|
| メソッド定義 | `method_declaration` | `receiver`, `name`, `parameters`, `result`, `body` | 構造体メソッド |
| 関数定義 | `function_declaration` | `name`, `parameters`, `result`, `body` | 通常の関数 |

### Java
| やりたいこと | kind の例 | field の例 | 備考 |
|---|---|---|---|
| メソッド定義 | `method_declaration` | `modifiers`, `type`, `name`, `parameters`, `body` | 修飾子・型注釈付き |

### TypeScript / JavaScript
| やりたいこと | kind の例 | field の例 | 備考 |
|---|---|---|---|
| 関数定義 | `function_declaration` | `name`, `parameters`, `return_type`, `body` | `export` 付きは包まれる |
| export 文 | `export_statement` | `declaration` | `export function ...` の外枠 |

## 2. bash 等での `$` リテラルの注意書き

`echo $HOME` や `echo "$1"` のようなシェル変数リテラルは、ast-grep のパターン内では **`$VAR`（メタ変数）として解釈され、任意の単一ノードに一致（誤爆）**します（oh-my-bash の実機検証で 28 件の一致を確認）。
現時点で ast-grep においてシェル変数としての `$` リテラルを厳密にエスケープして検索する仕様は未確立のため、**「正確な記法が判明するまで、`$` 混じりの bash 検索結果は目視確認する」** ようにしてください。

## 3. 追記手順

1. 対象コード 1〜2 行を `.sg/snippet.<ext>`（言語に応じた拡張子）に保存する。
2. `python scripts/sg_tool.py dump -l <lang> --code-file <ファイル>` を実行する。
3. 出力（既定 `sexp`）に現れた kind 名を上の表へ追記する。
4. `$VAR` を含むパターン自体の解釈を調べたい場合は `--format pattern` を指定する（`sexp` / `ast` / `cst` では `$VAR` が ERROR 表示になるため）。

## 4. 注意

- kind 名は言語・文法版（Tree-sitter パーサー）により変わることがある。迷ったら常に `dump` で現物確認し、当て推量でルールを書かない。

