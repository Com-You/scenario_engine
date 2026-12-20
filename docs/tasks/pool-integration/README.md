# Tasks: pool-integration

候補プールの WorldSimulator 統合。正本は spec と design。

- spec: `docs/spec/pool-integration.md`（approved）
- design: `docs/design/pool-integration.md`（approved）
- ループ: `docs/loop/pool-integration.md`（L4）

| ID | タイトル | 依存 | 状態 |
|---|---|---|---|
| [101](101-pool-state.md) | pool の participants 絞り込みと状態 API | なし | done |
| [102](102-pending-state.md) | PendingQueue の上限・dropped・状態 API | 101 | done |
| [103](103-world-wiring.md) | world 統合・golden・層宣言 | 102 | done |
| [104](104-integration-tests.md) | 統合テスト（AC-19〜AC-28） | 101, 102, 103 | done |
| [105](105-docs.md) | 文書更新（README・用語集） | 103 | done |

- 実装（101〜103）と独立テスト（104）は別ワーカーが担当する。
- タスク状態の更新はメイン進行役が行う。

## golden 取得記録（103）

- 生成日時: 2026-12-19 20:42（JST）
- 生成コマンド（統合前コード・seed=7）:
  `Set-Item Env:SCENARIO_UPDATE_GOLDEN 1; python -m pytest tests/test_world_sim.py -q -k golden`
  （bash では `SCENARIO_UPDATE_GOLDEN=1 python -m pytest tests/test_world_sim.py -q -k golden`）
- 生成物: `tests/fixtures/golden_pool_none.json`（6tick と、RNG検知用に2tick延長した 8tick の直列化）
- golden の SHA-256: `B3EE371DCE147CD6343F62ECEE74F357D22465642EBD782C9314A9A712CA5711`
- 生成時点の対象ファイル SHA-256:
  - `src/scenario_engine/world/sim.py`: `9B61D1386E485202742F6ED4193BD30176ACE972B06E99502F5884E78A02ECCF`
  - `src/scenario_engine/world/actors.py`: `1591299FBFA99506B7519534382157EE72A67DC520FED0A0D95E7FC17EAB316C`
  - `src/scenario_engine/world/models.py`: `BE87CD3E5ED3C75BDF3909E7B14DE9B4F2E92A43FD6DB8FACF363BF4F63C0D6E`
  - `src/scenario_engine/world/presets.py`: `947043159349C040DFA3FED2FA704786AB6655BD05420DE07C8988AD3631160C`
  - `data/part1_dialogue.json`: `A089A3641D02D373C61B10C0F80C1C84E74E741B22F26A6D501375C2B4116FDB`
- 本リポジトリは非 git のため HEAD の代わりに上記 SHA-256 を記録する。以後差分時に golden を更新しない。
