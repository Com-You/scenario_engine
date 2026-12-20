---
id: generation-pipeline-205
status: done
priority: high
depends_on: [generation-pipeline-203, generation-pipeline-204]
phase: implement
spec: docs/spec/generation-pipeline.md
design: docs/design/generation-pipeline.md
touches: [docs/architecture-rules.json, README.md, docs/glossary.md, docs/spec/generation-pipeline.md, docs/loop/generation-pipeline.md]
do_not_touch: [tests/, src/]
---

# Task 205: 層宣言と文書更新

## 目的

generation 層の境界を機械検証可能にし、文書を実装と一致させる。

## 対象・変更内容

- `docs/architecture-rules.json`: generation-isolation 契約（generation → world/selection/story 禁止、world/selection/story → generation 禁止）。必要なら allowed[]（from/to/file/reason）。
- `docs/spec/generation-pipeline.md`: ログ必須キーに `stage` を追加。実装で確定した値の同期（この loop のユーザー指示で先行実装は承認済み）。
- `docs/loop/generation-pipeline.md`: 対象に architecture 更新を追加（同指示で承認済みの記録）。
- README: 現状・アーキテクチャ表・検証手順・ドキュメントマップ（generation の spec/design/tasks/CLI）。
- 用語集: 生成パイプライン、PackEffectTable、承認ストア、chunk、redaction。

## 受け入れ基準

- [x] `powershell -File tools/agent/review-architecture.ps1 -FailOn warning` が exit 0
- [x] README のドキュメントマップに generation-pipeline が載る
- [x] `powershell -File tools/agent/verify.ps1` OK
