# Tasks: m2-hardening

M2 の最終レビュー残 [提案] とフレーク修正。正本は `docs/loop/m2-hardening.md`、契約は `docs/design/story-layer.md`。

| # | 内容 | 担当 | 対象ファイル | 状態 |
|---|---|---|---|---|
| 1 | `tests/test_story.py` 冒頭 docstring の現状化 | test | tests/test_story.py | done |
| 2 | `Beat.conditions` の深い不変化＋`next_beat` のコピー返却 | impl | src/scenario_engine/story/beats.py, runner.py | done |
| 3 | デモの発火観測を `last_fired` 差分へ | impl | scripts/story_demo.py | done |
| 4 | `--dump-pack` の help と README 記載 | impl | scripts/story_demo.py, README.md | done |
| 5 | 403/415 応答前のボディ読み切り（フレーク対策） | impl | src/scenario_engine/server.py | done |
| 6 | AST 検査の対象拡張と generation チェックの AST 化 | test | tests/test_story.py | done |
| 7 | 外部 pack 成功経路に最終行一致を追加 | test | tests/test_story.py | done |

- 担当が impl と test で分かれる理由: 実装・独立テストの分離方針（`docs/design/story-layer.md`）。
- 完了時に verify と architecture を実行し、ペルソナレビューで承認を得る。
