---
name: adr-management
description: 設計判断を ADR/AI-ADR/AJR として記録・検索・棚卸しし、セッションログを残す。重大な判断はテンプレートで文書化し、古くなった決定を検出する。Use when recording design decisions, searching past ADRs, reviewing agent-delegation decisions, logging sessions, or checking stale decisions.
metadata:
  triggers:
    - ADR
    - ADR作成
    - 決定記録
    - 決定を教えて
    - ADRの棚卸し
    - ADR棚卸し
    - エージェント化
    - AJR作成
    - セッションログ
---

# ADR 管理: 設計判断の記録と棚卸し

## 目的

「なぜそうしたか」を失わせない。重大な設計判断（後から参照される可能性のある技術選択）は ADR/AI-ADR に記録し、後から検索・再利用できる状態にする。

**重大さの目安**: 複数の選択肢があり、将来の変更コストが高い判断は ADR。単なる作業メモはセッションログ、技術知見は knowledge ノートへ。

## 手順

1. **記録**: テンプレートを複製して保存する
   - ADR: `docs/templates/adr-template.md` → `docs/decisions/ADR-XXXX.md`
   - AI-ADR: `docs/templates/ai-adr-template.md` → `docs/decisions/AI-ADR-XXXX.md`
   - AJR: `docs/templates/ajr-template.md` → `docs/decisions/AJR-XXXX.md`
   - セッションログ: `docs/templates/session-log-template.md` → `docs/session-logs/YYYY-MM-DD_<トピック>.md`
2. **検索**: タスク開始前に `docs/decisions/` を grep し、関連する ADR を読み込む
3. **棚卸し**: 四半期ごとに `docs/decisions/` を走査し、実装と矛盾する ADR を `置換/破棄` に更新する
4. **AJR 評価**: エージェント化の判断は開放性・非構造化・横断性・安全性の4基準で評価し、却下時は代替案を記録する

## 備考

- hooks による自動強制は本スコープ外（将来拡張）。PostToolUse での提案は手動運用。
- `skills/knowledge` との使い分け: ノート=知見の記録 / ADR=意思決定の公式記録。
