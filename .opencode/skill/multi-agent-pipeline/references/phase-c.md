# Phase C: 執筆・レビュー・修正の詳細

## Phase C-1: 執筆サブエージェント

1. 設計書（bible.md / flow.md 等）を読ませる。
2. ハード制約を明示する（文字数上限・行数上限・使用禁止文字等）。
3. 過去の失敗パターン集（lessons.md 等）をプロンプト末尾に注入する。
4. 本文のみを書かせてファイルに保存する。**検証・レビューはさせない。**

## Phase C-2: レビューサブエージェント

1. **Read/Glob/Bash のみ許可。Edit/Write は禁止。**
2. 決定的検証を実行する（Test-ScenarioQuality.ps1 等のスクリプト）。
3. 主観チェックを行う（話者名整合・トーン整合・構造確認）。
4. 判定を機械可読ブロックで出力する(契約の正本。任意フィールドはドメイン別):

```
<!-- REVIEW_SUMMARY
overall: pass|polish|rewrite
char_count_ok: true|false
format_ok: true|false
speaker_match: true|false
simplified_chars: N
critical_count: N
rewrite_count: N
instant_taps: N/N
clear_taps: N
notes: ...
-->
```

- **必須**: `overall` / `char_count_ok` / `format_ok` / `speaker_match` / `simplified_chars` / `critical_count`
- **任意**: `rewrite_count`(overall が rewrite のときは必須) / `instant_taps` / `clear_taps` / `notes`
- 機械検証: `tools/agent/check-inner-loop.ps1 -ReviewSummary <レビュー出力>`(exit 1=契約違反・自己矛盾・rewrite 上限超過)

5. 具体的な修正指摘をテーブル形式で出力する。

## Phase C-3: 分岐ロジック

| レビュー判定 | 対応 |
|-------------|------|
| pass | 次フェーズへ進む |
| polish | fixer サブエージェントで軽微修正 → 再検証 |
| rewrite | 執筆サブエージェントで該当箇所を再書き直し（最大2回。`rewrite_count` を REVIEW_SUMMARY に載せ、上限到達は check-inner-loop が NG） |

## 前提条件

- 要 `harness-check-inner-loop` パック（配布先 `tools/agent/check-inner-loop.ps1`）。未導入時は配布漏れ（init-project で再配布）。
