# Tasks: story-layer

M2 ストーリービート層のチケット一覧。正本は spec と design。

- spec: `docs/spec/story-layer.md`（approved）
- design: `docs/design/story-layer.md`（approved）

| ID | タイトル | 依存 | 状態 |
|---|---|---|---|
| [001](001-conditions-api.md) | 条件評価 API の切り出し（M1-core 契約は維持） | なし | done |
| [002](002-story-core.md) | story コア（beats / runner） | 001 | done |
| [003](003-world-integration.md) | world 統合と層宣言 | 002 | done |
| [005](005-demo-docs.md) | デモと文書 | 003 | done |
| [004](004-tests.md) | 独立テスト（AC-06〜AC-18） | 001, 002, 003, 005 | done |

- 001〜003 は各チケット内に最小の表明（smoke）を持つ。004 が契約からの独立した総合テストで、全 AC のゲートになる。
- 並列化: 001→002→003 は直列。005 と 004 は 003 の後、005→004 の順。
- タスク状態（本表と各チケット frontmatter）の更新はメイン進行役が行う。実装ワーカーは担当外の docs を更新しない。
