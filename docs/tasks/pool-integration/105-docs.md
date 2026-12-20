---
id: pool-integration-105
status: todo
priority: medium
depends_on: [pool-integration-103]
phase: implement
spec: docs/spec/pool-integration.md
design: docs/design/pool-integration.md
touches: [README.md, docs/glossary.md]
do_not_touch: [tests/, src/]
---

# Task 105: 文書更新

## 目的

pool 統合後の現状を README と用語集に反映する。

## 対象・変更内容

- README: 現状、アーキテクチャ表（pool が world から使われる）、検証手順、ドキュメントマップ（pool-integration の spec / design / tasks、`scripts/pool_demo.py`、golden fixture `tests/fixtures/golden_pool_none.json`）。
- 用語集: 候補プール統合、ペア文脈、pending 理由（no_candidates / policy_none）、golden。

## 受け入れ基準

- [ ] README のドキュメントマップに pool-integration と関連物が載る
- [ ] 用語集に新規用語が載る
- [ ] `powershell -File tools/agent/verify.ps1` OK
