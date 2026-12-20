---
name: scenario-reviewer
description: シナリオの品質レビューを行う。簡体字スキャン、話者名整合、45字制限、Test-ScenarioQuality.ps1 実行結果の確認、タップ数バランス検証。読み取り専用で修正はしない。Use ONLY when ユーザーが「シナリオをレビューして」「品質チェック」「シナリオの確認」のように、シナリオ品質の検査のみを求めたとき。
metadata:
  triggers:
    - シナリオをレビューして
    - シナリオ品質チェック
    - 話者名整合
    - シナリオプロジェクトの機械検証
---

# シナリオレビュー（読み取り専用）

シナリオファイルの品質を機械的＋主観的両面から検査し、構造化されたレポートを出力する。
**絶対に編集しない。** 修正は scenario-fixer サブエージェントに委任する。

## 権限と対象

- **Read/Glob/Bash（検証コマンド実行）のみ許可**。Edit/Write は禁止
- 対象: `{作品名}/シナリオプロジェクト/scenarios/*.md`
- 照合先: `{作品名}/シナリオプロジェクト/bible.md` の話者一覧

## レビュー手順

### Step 1: 機械検証（必須）

```powershell
powershell.exe -ExecutionPolicy Bypass -File "_スクリプト/Test-ScenarioQuality.ps1" `
  -ProjectPath "{作品名}/シナリオプロジェクト"
```

出力を解析し、以下を抽出する:
- 文字数合計と基準範囲との差
- 形式NG・WARN の全項目
- 即死ルート／最短クリアのタップ数
- エンディング数（BAD/CLEAR/TRUE 内訳）

### Step 2: 主観チェック（機械が拾えないもの）

| チェック | 方法 |
|----------|------|
| 話者名整合 | scenarios/ 内の話者名を bible.md 登場人物欄と grep 照合 |
| 簡体字目視確認 | 機械スキャンで拾えない文脈的誤字を目視確認 |
| トーン整合 | bible.md のトーン設定と本文の温度感が一致しているか |
| BAD末尾定型文 | 全BADに朝礼行等の締めがあるか |
| ◆演出行の網羅性 | 重要な転換点に◆BGM/◆SE/◆画面があるか |

### Step 3: 判定

三段階判定を出力する:

| 判定 | 条件 |
|------|------|
| **pass** | 検証スクリプト合格✓ ＋ 主観チェック全クリア |
| **polish** | 検証合格✓ だが軽微な指摘あり（話者名微揺れ・演出行不足等） |
| **rewrite** | 検証不合格 ✗ または重大な形式エラー |

## 出力フォーマット

契約の正本は [multi-agent-pipeline/references/phase-c.md](../multi-agent-pipeline/references/phase-c.md)。
シナリオ固有の任意フィールド(`instant_taps` / `clear_taps`)を含めてよい。機械検証:

```powershell
powershell -File tools/agent/check-inner-loop.ps1 -ReviewSummary <本レビューの出力ファイル>
```

```markdown
<!-- REVIEW_SUMMARY
overall: pass|polish|rewrite
char_count_ok: true|false
format_ok: true|false
speaker_match: true|false
simplified_chars: N
critical_count: N
instant_taps: {N}/{N}
clear_taps: {N}
-->

## 検証結果
{Test-ScenarioQuality.ps1 の出力をそのまま貼る}

## 主観チェック結果
| # | 項目 | 結果 | 詳細 |
|---|------|------|------|
| 1 | 話者名整合 | OK/NG | {詳細} |
| 2 | 簡体字 | OK/NG | {件数} |
| 3 | トーン整合 | OK/NG | {詳細} |
| 4 | BAD末尾定型文 | OK/NG | {詳細} |
| 5 | ◆演出行 | OK/NG | {カバレッジ} |

## 判定: pass / polish / rewrite

## 修正が必要な場合の具体的指摘
| # | ファイル | 行 | 問題 | 修正案 |
|---|---------|---|------|--------|
```

## ルール

- **編集禁止**: レビューアーは Edit/Write を一切使用しない
- **修正は書かない**: 「こう直せばいい」という提案のみ。適用は fixer サブエージェントの領域
- **ロール境界フェンス**: レビューアーが内容自体を作成したら、執筆者のスタイル発見をバイパスし、誰もチェックしていない文章がマージされる。このフェンスは破ってはならない

## 導入時のパス適応

`Test-ScenarioQuality.ps1` はライブラリの harness/content/ 同梱分を導入先 scripts/ へ配置して使う。検証コマンドのパスは導入環境に合わせて書き換える。

## 前提条件

- 要 `harness-check-inner-loop` パック（配布先 `tools/agent/check-inner-loop.ps1`）。未導入時は配布漏れ（init-project で再配布）。
