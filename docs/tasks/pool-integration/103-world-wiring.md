---
id: pool-integration-103
status: todo
priority: high
depends_on: [pool-integration-102]
phase: implement
spec: docs/spec/pool-integration.md
design: docs/design/pool-integration.md
touches: [src/scenario_engine/world/sim.py, docs/architecture-rules.json, tests/test_world_sim.py, tests/fixtures/golden_pool_none.json]
do_not_touch: [src/scenario_engine/pool/, src/scenario_engine/selection/, tests/test_pool_integration.py]
---

# Task 103: world 統合・golden・層宣言

## 目的

WorldSimulator の日常会話を候補プールへ接続し、状態を原子性・保存の対象に含める。非破壊を golden で固定する。

## 対応 AC

AC-19（golden）、AC-23（Beat 優先）、AC-24（rollback）、AC-20/21 の最小 happy path、AC-25 の保存 smoke、AC-27（architecture コマンド）。総合表明は 104。

## 対象・変更内容

1. **最初に** 変更前のコードで golden を取得する（seed 固定・6tick・`tests/fixtures/golden_pool_none.json`）。生成コマンド・日時・生成時点の対象ファイル SHA-256 を作業メモに残す（本リポジトリは非 git のため HEAD の代わり）。以後差分時に更新しない。
2. `WorldSimulator(..., pool=None, policy=None)` と組合せ決定表の実装。
3. 専用 RNG（`char_seed(seed, "__pool_select__")`）を `_collect_rngs` / snapshot に追加。
4. ペア会話ごとの処理: ペア文脈 → `filter_explained(participants={A,B})` → `policy.select(selected, plain dict)` → 候補発火 / template＋pending。
5. pending の重複排除（ペア,理由）、`PendingQueue(max_items=1000, reason_vocabulary=...)`。
6. Episode 写像（kind/summary/participants/witnesses/dialogue/effects/flags）、発火前 ID/軸検証、ゲート付き effects 適用、sets_flags のペアフラグ反映、line_writer 非適用。
7. `_snapshot` / `_restore`（バックアップ付き一括復元・pair の characters 検証）/ `state_dict` / `save_run` に pool・pending を追加。
8. `docs/architecture-rules.json` に pool/selection→world 禁止と統合テストの allowed[] を追加（`tests/test_world_sim.py` が pool を import する場合は同ファイルの allowed も追加）。
9. `tests/test_world_sim.py` に最小表明: golden 一致、Beat 優先、rollback、state_dict→from_state の往復1件、候補発火の happy path。

## 受け入れ基準

- [ ] golden 一致（pool=None）
- [ ] `python -m pytest tests/test_world_sim.py -q` がパス
- [ ] `review-architecture.ps1 -FailOn warning` が exit 0
- [ ] `powershell -File tools/agent/verify.ps1` OK
