# usage-log: 利用状況の計測（ast-grep スキル）

成功・失敗率の判断材料を、トークンコストゼロで集める仕組み。

## 仕組み

- `sg_tool.py` は実行ごとに1行JSONを追記する（stdoutの出力は一切変えない）。
- 記録内容はメタデータのみ: 日時・サブコマンド・言語・終了コード・エラー種別・ヒット件数・打切り有無・シム有無・実行ms。**パターン本文・コード片・パスは記録しない**。
- 既定ON。書込先はユーザーローカル（プロジェクトを汚さない）:
  - Windows: `%LOCALAPPDATA%\ast-grep-skill\usage.jsonl`
  - その他: `~/.local/share/ast-grep-skill/usage.jsonl`
- 変更: `SG_TOOL_LOG` にパスを指定（別置き。`~` 展開あり）。無効化: `SG_TOOL_LOG=off`（`0`/`no`/`false`/`disable`/`disabled`/空も可）。
- 書込失敗時は握りつぶす（コマンド本体は止めない）。

## 集計（オフライン実行）

```
python scripts/sg_stats.py             # 既定ログを集計
python scripts/sg_stats.py --log PATH  # 別ログを集計
python scripts/sg_stats.py --json       # JSON出力
```

出力: 総実行数・ok率（exit 0）・否認数（exit 1: ルール不一致等の「否」）・エラー内訳（E_YAML/E_PATH等）・0件率（search/ruleのokかつ0件）・コマンド別・平均ms。

## 読み方

- 成功率の分子はexit 0のみ。「否認」（exit 1）と「実行失敗」（exit 2〜5）を分けて見る。
- 0件率が高い＋H-INCOMPLETE多発 → パターン教育（SKILL.md鉄則2）の改善余地。
- E_YAML多発 → YAML例（`pattern: |`）の案内不足。
- E_PATH多発 → 呼び出し側のパス指定ミス。
