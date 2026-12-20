---
trigger: model_decision
description: "重要な設計判断を行い ADR を起票・変更するときに適用。"
---

# ADR 運用規約

- 重大な設計判断は ADR/AI-ADR に記録する（背景・決定・選択肢・影響を必須）
- 保存場所:
  - ADR: `docs/decisions/ADR-XXXX.md`
  - AI-ADR: `docs/decisions/AI-ADR-XXXX.md`
  - AJR: `docs/decisions/AJR-XXXX.md`
  - セッションログ: `docs/session-logs/YYYY-MM-DD_<トピック>.md`
- ステータス遷移:
  - ADR/AI-ADR: 提案 → 承認 → 実装済 → 置換/破棄
  - AJR: 提案 → 承認/却下
- タスク開始前に `docs/decisions/` を検索し、関連 ADR を読み込む
- 四半期ごとに棚卸しし、実装と矛盾する ADR を更新する

<!-- 出典: 文書・エージェント運用還流 (2026-11-03) -->

## 未決事項台帳（ADR になる前の保留）

- 未決は **1件1ファイル** で管理する（`undecided/YYYYMMDD-<slug>.md`＋README索引）。1ファイルに複数件を詰め込まない
- 決着したら内容を ADR または仕様 SSOT へ反映し、ファイルを `undecided/archive/` へ移して status を decided にする。→ `doc-templates/undecided-item-template.md`
- 未決が仕様本文に残り続けると実装が止まる・勝手に決まる。台帳化して「blocks: 何」を明示する
