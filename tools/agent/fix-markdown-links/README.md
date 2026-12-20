# fix-markdown-links (harness tool)

Markdown の相対リンク切れを「スキャン → 分類 → 決定論的修正」の3段で扱うハーネスツール。
プロジェクト固有の移動表はコードに埋めず、config にだけ書く。

## 構成

| ファイル | 役割 |
|---|---|
| `link_utils.py` | 共通ロジック(フェンス判定・走査・分類・安全な置換・BOM/改行保持の読み書き) |
| `scan_broken_links.py` | 切れリンクの列挙(exit 1=切れあり / 0=なし) |
| `classify_broken_links.py` | rewrite 設定に照らした分類(AUTO / MANUAL) |
| `apply_deterministic_fixes.py` | 決定論的に直せるものだけ適用。**既定は dry-run** |
| `config.example.json` | 設定のプレースホルダ例 |

## 前提

- Python 3.10 以上(標準ライブラリのみ)
- リポジトリ内に `__pycache__` を残したくない場合は `PYTHONDONTWRITEBYTECODE=1` を付ける

## 使い方

```text
python scan_broken_links.py --repo-root <repo> --scan-root docs
python classify_broken_links.py --repo-root <repo> --config config.json
python apply_deterministic_fixes.py --repo-root <repo> --config config.json            # dry-run
python apply_deterministic_fixes.py --repo-root <repo> --config config.json --write    # 実書込み
```

`config.example.json` を `config.json` にコピーし、`path_rewrites` / `basename_rewrites` をプロジェクト用に埋める。
`scan_roots` はリポジトリからの相対パス(ファイルでもディレクトリでもよい)。

## config

| キー | 意味 |
|---|---|
| `repo_root` | `--repo-root` 未指定時の基準ディレクトリ(既定 `.`) |
| `scan_roots` | 走査対象(`docs`, `README.md` など)。既定 `["docs"]` |
| `skip_parts` | パスに含まれたら除外するディレクトリ名 |
| `path_rewrites` | 旧パス→新パス。ファイル単位(`old.md`→`new.md`)とディレクトリ接頭辞(`old/`→`new/`)の両対応 |
| `basename_rewrites` | ファイル名だけの移動(親ディレクトリは維持) |

rewrite は「安全で決定論的な移動だけ」を書く。空の maps なら全件 MANUAL になる。

## 安全策(元スクリプトからのハードニング)

- **コードフェンス外の本文だけ**を走査・書換えする(```` ``` ```` / `~~~` 内の例は触らない)。フェンス判定は行頭 0〜3 空白を対象とする CommonMark 準拠の範囲で、リスト配下の深いインデントや blockquote 内のフェンスは対象外(リンク例がその中にある場合は書き換わり得る)
- 置換は `safe_replace`: 壊れていると判定したリンクの位置(開始/終了オフセット)を1件ずつ検証して置換する。全文一括 `replace` はしない
- 書込み時は **UTF-8 BOM の有無と CRLF/LF をそのまま保持**する(改行変換せずバイトで読み書き)
- `apply_deterministic_fixes.py` は既定 dry-run。`--write` を明示したときだけ書く
- 同じツリー・同じ config への2回目の `--write` は無変更(冪等)。ただし `path_rewrites` が連鎖する場合(例: `a-old.md→b.md`、`b.md→c.md` で `b.md` が存在しない)は 2 回目にも書き換わり得る

## 既存ツールとの関係

- `library/harness/context-audit.ps1`: `.md` リンクの参照切れを WARN で検査するだけ(分類・修正なし)。本ツールは分類と決定論的修正まで行う
- `library/skills/sync-related-docs`: パスは正しいが内容が古い docs の同期。リンクのパス解決は本ツールの領分

## テスト

```text
powershell -ExecutionPolicy Bypass -File library\harness\tests\run-fix-markdown-links-tests.ps1
```

## 終了コード

| CLI | コード |
|---|---|
| scan | 0=切れなし / 1=切れあり |
| classify | 0 |
| apply | 0=dry-run、または write 後に切れなし / 1=write 後に切れが残る |
