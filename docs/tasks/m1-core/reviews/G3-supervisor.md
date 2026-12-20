# G3 最終判定

- 日時: 2026-12-19
- 審査方式: 分離可（サブエージェント審査・読み取り専用・独立再実行あり）
- 対象: M1-core 全体（契約・実装・テスト・デモ・記録）
- 判定: **承認（[重大] 0 / [警告] 0）**

## 監督が独立確認した証拠

- `powershell -File tools/agent/verify.ps1` → `inspectionStatus=passed`（ruff/format/mypy OK、199 passed）
- `powershell -File tools/agent/review-architecture.ps1 -FailOn warning` → Tier1 0 / exit 0（Suppressed 2）
- `python scripts/pool_demo.py` → `DEMO OK: selected=2 pending=1 effects=2`（exit 0）
- 契約 §10 の全項目に対応テストが存在。深いコピー・決定性の両側・cooldown 境界・混合集合・used_up・truncated・自動追加なし・外部上限・例外型が実挙動で表明されている。

## 確認された G2 条件の解消

- `RecursionError` → `CandidateError`（`pool.py:243-244`, `pool.py:261-262`、テスト `tests/test_pool.py:843-849`）
- `Selectable.id` 非空・rng 検証（`policy.py:94-95,114-115`）
- feelings の一括検証（`effects.py:21-33,85`）
- 上限連動の境界テスト（1 MiB ちょうど/+1、1000/1001件、bool 拒否、DSL 12ケース、b参照1人）

## 次増分フォローアップ（確定）

1. `Candidate.slot` の削除または `metadata` 化
2. 47パラメータテストの正常系境界の切り出し
3. 層外ファイル分類の上流改善（tests/scripts を層判定から除外）
4. ハーネス修正（`review-architecture.ps1`）の `agent-setup-library` への還流（配布で失われるため早め）
5. spec の approved 化（**M2 以降へ進む前提ゲート**）
