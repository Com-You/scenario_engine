---
id: story-layer-001
status: done
priority: high
depends_on: []
phase: implement
spec: docs/spec/story-layer.md
design: docs/design/story-layer.md
touches: [src/scenario_engine/pool/conditions.py, src/scenario_engine/pool/__init__.py, docs/tasks/m1-core/contract.md, tests/test_pool.py]
do_not_touch: [src/scenario_engine/story/]
---

# Task 001: 条件評価 API の切り出し（M1-core 契約は維持）

## 目的

Beat が participants を明示して条件 DSL を評価できるよう、`pool.conditions` に公開関数を切り出す。

## 対象・変更内容

- `validate_condition_set(conditions, participants)` と `evaluate_condition_set(conditions, participants, ctx)` を追加。
- 既存 `validate_conditions` / `evaluate_conditions` は同シグネチャ・同挙動の薄いラッパとして維持。
- `a` 参照は participants 1人以上、`b` 参照は2人以上を共通検証。例外型は既存の挙動を変えない（既存テストで固定）。
- `pool/__init__.py` の再エクスポートと `__all__` を更新。
- `docs/tasks/m1-core/contract.md` の該当節に新 API を追記。
- `tests/test_pool.py` に新 API の最小単体テスト（a/b の人数境界、既存ラッパとの同値）。

## 受け入れ基準

- [ ] `tests/test_pool.py` の既存テスト全件パス（回帰なし）＋新 API の単体テストがパス
- [ ] `powershell -File tools/agent/verify.ps1` OK

## メモ

- `Beat` 型は pool に持ち込まない（`pool → story` 禁止）。
- pool 配下のコード・コメント・docstring に ASCII の `story` を書かない（architecture のフォールバック grep が部分一致で誤検知するため。日本語の「ストーリー」等にする）。`tests/test_pool.py` の docstring・コメントも同様（パスに `pool` を含むため層判定の対象になる）。
