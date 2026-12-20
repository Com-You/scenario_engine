# M1-core: 候補プール＋条件評価＋選択ポリシー

- status: done（G3 承認 2026-12-19）
- spec: `docs/spec/scenario-engine.md`（候補プール・絞り込み・選択）
- 契約: [contract.md](contract.md)（公開API・例外・決定性・検証の正本）
- ログ: [work-log.md](work-log.md) / [reviews/](reviews/)
- 監督: [supervisor-persona.md](supervisor-persona.md)（G1・G2 の承認者）

シナリオ生成基盤のゲーム非依存コアを、既存シミュレータ（`world/`）とは独立した層として動く形にする作業単位。

## スコープ

- `src/scenario_engine/pool/`: candidate / context / conditions / pool / effects / pending
- `src/scenario_engine/selection/`: policy（SelectionPolicy, WeightedRandomPolicy）
- `tests/test_pool.py`, `tests/test_selection.py`
- `scripts/pool_demo.py`（異ジャンルの小さなパックで手動実行・期待値を assert）
- README の現状更新

## 非スコープ（次増分以降）

- `world/sim.py` への統合（既存シミュレータの挙動は変えない）
- LLMセレクタ（M2）・オフライン生成（M3）・server/UI 変更・game_data export
- 永続化（プール・保留キューの保存形式は U-003）

## レイヤ境界（`docs/architecture-rules.json`）

- `domain` → `pool` / `selection` への依存は禁止。
- `pool` → `selection` は禁止。
- `selection` → `pool` も禁止（`Selectable` Protocol で分離）。
- 機械検証: `powershell -File tools/agent/review-architecture.ps1 -FailOn warning` が exit 0。

## spec 承認の例外記録

2026-12-19 のユーザー指示「ここからは実際に動くところまでやってください」に基づき、spec が draft のまま M1-core を進行する（記録: spec ヘッダーと本節）。M1 は未決 U-001〜U-004 に依存しない。spec 本体の approved 化は別途ユーザー承認を要する。

## 受け入れ基準

- [x] AC-02（部分）: 候補0件でエラーにならず `None` を返し、保留キューに記録できる。プールへ自動追加しない
- [x] AC-05（部分）: cooldown 中の候補は filter から除外される（残0=可 / 残1=不可 / 混合集合）
- [x] 条件評価・effects適用（0〜100 clamp）・決定性（同seed一致・異seed差分・RNG消費）のテストがある
- [x] `python -m pytest -q` が全件パス
- [x] `powershell -File tools/agent/verify.ps1` が OK
- [x] `powershell -File tools/agent/review-architecture.ps1 -FailOn warning` が exit 0
- [x] `python scripts/pool_demo.py` が成功時 exit 0・失敗時 exit 非0

AC とテストの対応は [contract.md §10](contract.md) を参照。

## フォローアップ（本増分の外）

- spec への反映待ち: `effects_reverse` / `weight` / `max_uses`（契約で追加した候補スキーマ）
- `world` 層を architecture-rules に追加（M1+ の統合前）
- プール・保留キューの永続化（U-003）
- `Candidate.slot` の削除または `metadata` 化
- 47パラメータテストの正常系境界の切り出し
- 層外ファイル分類の上流改善（tests/scripts を層判定から除外）
- ハーネス修正（`review-architecture.ps1`）の `agent-setup-library` への還流（配布で失われるため早め）
- spec の approved 化（**M2 以降へ進む前提ゲート**）

## ゲート

| ゲート | 内容 | 状態 |
|---|---|---|
| G1 | 着手前レビュー（監督）| Round 1 差し戻し → Round 2 条件付き承認（条件は契約へ反映済み） |
| G2 | 成果レビュー（監督）| 条件付き承認（[重大]0件。[警告]修正を差し戻し中） |
| G3 | verify 結果つき最終判定 | 承認（2026-12-19、`reviews/G3-supervisor.md`） |
