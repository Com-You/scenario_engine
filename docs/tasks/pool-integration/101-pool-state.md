---
id: pool-integration-101
status: todo
priority: high
depends_on: []
phase: implement
spec: docs/spec/pool-integration.md
design: docs/design/pool-integration.md
touches: [src/scenario_engine/pool/pool.py, docs/tasks/m1-core/contract.md, tests/test_pool.py]
do_not_touch: [src/scenario_engine/world/]
---

# Task 101: pool の participants 絞り込みと状態 API

## 目的

ペア会話で別ペア候補が混ざらないよう `filter_explained` に participants 制限を足し、実行状態の保存・復元 API を追加する。

## 対応 AC

AC-25 の pool 状態部分（最小表明は本タスク、総合表明は 104）、AC-20 の participants 絞り込みの土台。

## 対象・変更内容

- `filter_explained(ctx, *, limit=10, participants: AbstractSet[str] | None = None)`。
  - participants 指定時は候補の participants 集合と等しいものだけ評価する。型不正（非集合・空集合・非文字列要素）は `CandidateError`。
  - 対象外は評価前に除外し、`rejected` には含めない。
- `CandidatePool.to_state()` / `from_state(data)`（instance method・全検証後に一括適用・エラーメッセージはフィールドパスのみ）。
  - `to_state`: `{"candidates": {id: {"used_count": int, "last_used": int | None}}}`（ID昇順）。
  - `from_state`: 未知キー拒否・ID集合完全一致・`used_count` は0以上 int（bool不可）・`last_used` は None または0以上 int（bool不可）・`last_used is not None ⇒ used_count > 0`（逆は許容）。
- `docs/tasks/m1-core/contract.md` を更新。
- `tests/test_pool.py` に最小の単体テスト: participants 一致/不一致、型不正3種、対象外が rejected に入らない、状態往復、改竄拒否、失敗時不変。

## 受け入れ基準

- [ ] `python -m pytest tests/test_pool.py -q` がパス（既存回帰なし）
- [ ] `powershell -File tools/agent/verify.ps1` OK

## メモ

`src/scenario_engine/pool/`・`tests/test_pool.py` のコード・コメント・docstring で ASCII の `world` を避ける（architecture の部分一致誤検知防止）。
