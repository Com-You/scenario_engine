---
id: pool-integration-102
status: todo
priority: high
depends_on: [pool-integration-101]
phase: implement
spec: docs/spec/pool-integration.md
design: docs/design/pool-integration.md
touches: [src/scenario_engine/pool/pending.py, docs/tasks/m1-core/contract.md, scripts/pool_demo.py, tests/test_pool.py, tests/test_selection.py]
do_not_touch: [src/scenario_engine/world/]
---

# Task 102: PendingQueue の上限・dropped・状態 API

## 目的

保留キューに実行時の上限・退避・ドロップ計数と状態の保存・復元を追加し、既存呼び出しを戻り値の拡張に合わせる。

## 対応 AC

AC-22 の queue 単体部分（world 経由は 104）、AC-25 の pending 状態部分。

## 対象・変更内容

- `PendingQueue(max_items: int | None = None, reason_vocabulary: Collection[str] | None = None)`。
  - `max_items=None` は上限なし（M1互換）。`reason_vocabulary` は keyword-only とし、要素は非空文字列。
- `enqueue(...) -> dict | None`: 満杯時は最古の解決済みを退避、それでも満杯なら `dropped += 1` して None。
- `dropped` プロパティ、`to_state()` = `{"next_id", "items", "dropped"}`（items は id 昇順）、`from_state(data)`（全検証後に一括適用）。
  - items 上限は `max_items if max_items is not None else 10000`。メモリ上に10000件超がある場合の保存復元は不可（既知の制約）。
  - id 一意・status 3値・reason 語彙・context 厳密スキーマ・pending 内 (pair,reason) 一意・next_id/dropped の上限と整合。
- 既存呼び出し（`scripts/pool_demo.py`、`tests/test_pool.py`、`tests/test_selection.py`）で `dict | None` を明示的に扱う。
- `docs/tasks/m1-core/contract.md` を更新。
- `tests/` に最小テスト: 上限 999/1000/1001、退避、dropped、from_state 拒否、`max_items=None` の互換、不正 `max_items`、`to_state → from_state` 往復。

## 受け入れ基準

- [ ] `python -m pytest tests/test_pool.py tests/test_selection.py -q` がパス
- [ ] `python scripts/pool_demo.py` が exit 0
- [ ] `powershell -File tools/agent/verify.ps1` OK

## メモ

`src/scenario_engine/pool/pending.py`・`tests/test_pool.py`・`tests/test_selection.py`・`scripts/pool_demo.py` のコメントや docstring で ASCII の `world` を避ける（部分一致誤検知防止）。
