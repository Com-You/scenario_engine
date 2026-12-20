---
trigger: always_on
description: "Windows / AI コーディング環境の落とし穴。常時適用。"
---

# 環境別落とし穴（Windows / AIコーディング運用）

AIエージェントがWindows環境でコード・長文を扱う際の再発防止ルール。
**常時適用**。プロジェクト言語・フレームワークに依存しない。

---

## 1. 大容量ファイル書き込みの切断対策

- ツール内蔵のWrite系で**日本語3000字超**(実測: 2000〜6000字で確率的に発生)を一度に書くとJSON解析エラーで切断されることがある。
- 対策（標準手順）:
  1. 本文を **2000字以内の分割**で書き、末尾に `<!--MARKER-->` を置く
  2. editツールで marker を次の区間に置換(追記)する
  3. 最後にマーカー残骸スキャン(`<!--`検索)して完了判定
- 対象: 小説本文/設計書/長いソース新規作成。既存ファイルへの小修正は通常どおりeditで可。

## 2. PowerShell 5.1 の鉄則

| 症状・課題 | 対策 |
|---|---|
| `npm install` 等が実行ポリシーで失敗 | `npm.cmd` を使う(ps1ラッパ回避)。または `cmd /c "npm xxx"` |
| `Start-Job`(-File 指定)がポリシーで拒否 | `Start-Process powershell -ArgumentList '-ExecutionPolicy','Bypass','-File',... -PassThru` で別プロセス起動 |
| package.json 等の日本語破損・パース失敗 | **ツールが読む JSON は ASCII のみ**にする(UTF-8 明示読みの二重管理を回避) |
| `Copy-Item -Recurse` で二重ネスト事故 | 事前に dest フォルダを作成するか子要素を個別 Copy |
| 日本語スクリプトが構文エラー (ParseException) | **UTF-8 BOM付き**で保存（編集ルール3）。ASCII外文字の末尾バイト改行消失を防ぐ |
| ファイル読み書きでの日本語化け | `[IO.File]::ReadAllText/WriteAllText(path, [Text.Encoding]::UTF8)` を明示 |
| 三項演算子 `? :` 未対応 | PowerShell 5.1 では利用不可。`if/else` で記述する |
| `Join-Path` 複数引数でエラー | PS5.1 は子パス単一のみ。`Join-Path (Join-Path $a 'b') 'c'` とネストする |
| 関数内の `$MyInvocation` 誤爆 | スクリプト配置はトップレベルで確定する（関数内での `$MyInvocation` 使用禁止） |
| 二重引用符内の `\"` エスケープ重ね掛け | エスケープを重ね掛けしない（2段でも破綻しうる）。外側を単一引用符にするか `-f` / 引数渡しにする |
| 日本語・UTF-8 出力の文字化け（コンソール） | 出力前に `[Console]::OutputEncoding` と `$OutputEncoding` を UTF-8 へ揃える |
| `rg` 落ちる環境での検索失敗 | `Select-String` または `git grep` にフォールバック（検索コマンドを複数前提にしない） |
| `wsl -- sh -c` で改行と引用符の併用 | 解釈破綻する（改行単体は通る。引用符喪失を実証）。改行を含む値はファイル経由または `xargs` で渡す |
| 配列操作の `.Count` が null を返す | PS5.1 は `($x | Where-Object {...}).Count` が**単一 PSCustomObject のとき null** を返す（配列化されないため）。`@($x | Where-Object {...}).Count` のように **@() でラップ**してから数える（実証: docs/notes/2026-11-14_mutation-e2e.md） |
| `powershell <script> args` で引数が分断される | `-File` を付けない形式は `-Command` 構文として連結されるため、**スペース入り引数が再クォートされず分断**される。スクリプト実行は必ず `powershell -File <path> args` にする（-File なら引数はリテラルのまま渡る） |
| 単一要素配列の `Write-Output -NoEnumerate` 誤用 | PS5.1では列挙されて単要素がほどける。単要素配列を返すときは `return ,$items` とする |
| 日本語重要ファイル（JSON/structure 等）をツールで編集したら崩壊検査 | 編集ツールでの日本語大量 JSON 書き換えは**エンコーディング崩壊（閉じ引用符消失）の実測例あり**。編集前後で `ConvertFrom-Json` 成功と日本語無傷を実測してから完了判定する |
| Python 子プロセスのパイプ stdin が cp932 で文字化け | Windows のパイプ stdin はロケール既定（cp932）。UTF-8 契約の CLI は `sys.stdin.reconfigure(encoding="utf-8")` または呼び出し側 env で `PYTHONUTF8=1` / `PYTHONIOENCODING=utf-8` を付与する |

## 3. 本文一括置換の禁止範囲

- 小説本文・仕様書等の**重要文書への一括置換スクリプトは禁止**(単文字破損事故の教訓)。
- 許容: 生成物(dist等)・機械的に一意な単純置換・設定ファイル。迷ったらeditツール個別対応。

## 4. Node.js / TypeScript

- v24以降は `node --experimental-strip-types file.ts` でビルドレスのTS実行ができる。ロジック層のsmoke testに使う(描画依存はimportしないようcore分離が前提)。
- 実行時の相対importは拡張子`.ts`必須・パスは呼び出し元からの相対。

## 5. 検証の鉄則

- ライブラリ/プロジェクト変更後は必ず用意された自己検証(self-check/verify/品質スクリプト)を実行し、NG解消を報告前に済ませる。
- 文字数・文字化けは「見た目」ではなくUTF-8明示の実測で判定する。

## 6. 作業ディレクトリの confinement と一時ファイル規約

- **原則: プロジェクト外で作業しない**。フック類(`check-command.ps1`、`external_directory: deny`)は外部パスを既定でブロックする。`%TEMP%`・`/tmp`・`~` 等への書き込みは拒否される。
- **一時ファイルは `<project>/.agent-tmp/` に作る**。プロジェクト内なのでブロックされず、片付け忘れも `pre-commit` の警告で検出できる。作業終了後は中身を消す(ディレクトリ自体は残してよい)。
- `.agent-tmp/` はプロジェクトの `.gitignore` に追加する(成果物に混ぜない)。

## 7. 開発サーバーとオリジン分離保護

- `EADDRINUSE` 時に `port + 1` で空のポートを自動探索して起動する設計は、SPA 側が `localStorage` や `IndexedDB` を使用している場合に**データ消失事故**を引き起こす（同一生成元ポリシーによりポートごとにストレージが分離されるため）。
- ポート競合時は自動インクリメントせず、エラーを表示して終了させる。

---

## 8. 詳細・環境固有リファレンス

以下の深い環境固有ノウハウ・過去事例については、専用ドキュメントを参照してください。
- ライブラリ側リファレンス（docs/references/env-pitfalls-details.md）:
  - WSL2 / Docker 連携（`wsl.exe` 引数エスケープ・glob 展開規則）
  - WSL 仮想ディスクの肥大化整理（`fstrim -a` → `wsl --shutdown` → `diskpart compact vdisk`。管理者権限要・ユーザー確認なしに実行しない）
  - `Select-String -Path` 日本語名走査打切り回避手順
  - Python 3.12 (venv / ensurepip / externally-managed-environment)
  - Rust / MinGW クロスコンパイル手順
  - SCIP コードインテリジェンス生成・マージの注意点

## 9. Linux / pwsh の落とし穴

<!-- 出典: エージェントハーネス開発 (2026-12-08) -->

### 環境変数は大文字小文字を区別する

- Linux の pwsh では `$env:Path` と `$env:PATH` は別物として扱われる。`$env:Path = ...` は実際の `PATH` を変更しない。
- PATH を操作するときは `$env:PATH` を使い、区切りは `[IO.Path]::PathSeparator` を使う。戻すときも同じ綴り（`$env:PATH = $oldPath`）を使う。

### NUL 文字の判定は `[char]0`

- pwsh では `$text.IndexOf("`0")` が `IndexOf("")` 相当（常に 0）になることがある。その結果 `if ($text.IndexOf("`0") -ge 0) { continue }` は全ファイルをスキップする。
- 正しくは `$text.IndexOf([char]0)` を使う。

### ネイティブコマンドへの式の引数展開

- `& chmod +x (Join-Path $dir "a"), (Join-Path $dir "b")` は、環境によって式が展開されず `"(Join-Path"` などの文字列がそのまま渡ることがある。
- いったん配列へ代入してから渡す:

```powershell
$targets = @((Join-Path $dir "a"), (Join-Path $dir "b"))
& chmod +x $targets
```

### git フック（Windows で編集したファイル）

- `/mnt/c` 等では実行ビットが保持されない。Linux では `chmod +x .githooks/pre-commit` が必要。
- シェバン行は LF で終える（CRLF だと `#!/bin/sh\r` になり「No such file or directory」）。

## 10. 試験・検証実行の作業場所（repo直下Adhoc実行禁止）

<!-- 出典: atdd-intro Phase C (2026-12-12)。repo直下のpytest誤実行で `library/skills/ast-grep/scripts/__pycache__/*.pyc` が混入し skills-bridge適合NG。001-b-track.md 修正記録(5)参照 -->

- **repo直下（worktree直下含む）でのAdhocな試験実行を禁止**する。`pytest`・`npm test` 等をrepo直下で直接回さない（`__pycache__`・`*.pyc`・`.pytest_cache` 等の生成物がツリーに混入し、skills-bridge適合NG等の誤検出を起こす実測あり）。
- **検証用一時物は `%TEMP%` のみに作る**。試用プロジェクト・試用スクリプト・試用dirは `%TEMP%/atdd-trial` 等の分離dirに置き、repo直下・worktree直下にAdhocファイルを作らない。検証後は一時物を除去し、ツリー残留なし（`git status` クリーン）を確認してから完了判定する。
- **workdir指定ミスに注意**する。実行基盤の既定workdirはrepo直下になりがちで、意図せずrepo直下実行になる。`%TEMP%` 分離時は実行前にworkdirを `%TEMP%` 側へ明示指定し、既定値のまま回さない。
- **shellワンライナー内の `$変数`・引用符制約とファイル経由実行を使い分ける**。inline shellワンライナーでは `$変数` がハーネスに食べられる・スペース入りパスの引用符が剥離されて `-File` 相対パスが分断される等の制約がある。参照系の軽い確認のみワンライナー可とし、書き込み・検証を伴う実行は必ず一時ps1ファイル＋ `powershell -File` のファイル経由で行う（パス結合・文字化け判定等は .NET静的呼び出し等で行う）。
- **§6との区別**: §6は作業ファイルのconfinement原則（プロジェクト外で作業しない・一時ファイルは `<project>/.agent-tmp/`）である。本節は試験・検証実行の場所の**例外規定**であり、検証用一時物に限って `%TEMP%` 分離を徹底する（検証時は `.agent-tmp/` を使わない）。理由はrepo直下汚染（`__pycache__`・`*.pyc` 混入等）の再発防止である。
