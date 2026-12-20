# G1 監督レビュー（Round 1）

- 日時: 2026-12-19
- 審査方式: 分離可（サブエージェント審査・読み取り専用）
- 対象: M1-core 実装計画（README.md）
- 判定: **差し戻し**

## [重大] 指摘

1. spec が draft のまま実装計画が進行扱い（`docs/spec/scenario-engine.md:3`、`AGENTS.md` ゲート規則）。
2. 計画に「契約」が存在しない（公開型・例外・決定性・境界値・外部入力検証が未定義）。

## [警告] の要点

- AC-05 / AC-02 の検知力不足（空を返す実装でも緑になる）。
- 決定性テストが片側（同seed一致のみ。異seed・RNG消費の表明が無い）。
- 選択ポリシーの契約が曖昧（重みの出所・境界・戻り型）。
- レイヤ境界が受け入れ基準で機械検証されない（architecture プラグイン未導入）。
- 絞り込みの 5〜10 件上限、条件カバレッジ、used_count 更新、pool/selection の接続責務、外部入力検証が未定義。

## 対応（この記録への差し戻し処理）

- [重大]1: ユーザー指示（2026-12-19「ここからは実際に動くところまでやってください」）を明示的な例外記録として README に記載。M1 は未決 U-001〜U-004 に依存しない。
- [重大]2: `contract.md` を新設し、型・例外・決定性・検証上限・フィルタ順序・境界・AC対応を定義。
- [警告]: 契約で解消（AC の強化、決定性の両側テスト、重みの数値契約、`review-architecture.ps1` を検証に追加、5〜10件の適用位置、効果の更新責務、接続責務、JSON検証）。

## Round 2（2026-12-19）

- 判定: **条件付き承認**
- [重大] 2件は解消と認定（spec 例外記録は M1-core に限り受理。ただし design/release 前に spec の approved 化が必要）。
- 条件: contract.md の [警告] 修正（a/b 対応・effects の破壊性・重複ID・例外網羅・FilterResult 型・limit 選抜・used_count・rng 消費・null_weight 型・コピー深度・永続化）、README の architecture 検証を `-FailOn warning` に、`architecture-rules.json` へ selection→pool 追加、AC 対応表の拡充。
- 対応: すべて反映済み（`contract.md`、`README.md`、`docs/architecture-rules.json`、spec ヘッダーの例外記録）。
