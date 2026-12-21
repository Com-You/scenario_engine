# Loop Iterations: npc-autonomy

自律ループの反復ログ（記録面）。制御面のスペックは `docs/loop/npc-autonomy.md`。
修正契約は `docs/tasks/npc-autonomy/README.md`。

## 開始（2026-12-21）

- ユーザー指示（NPC 全員の能動的行動＋パラメータ/性格/直近からの判断＋周囲との関わりで物語が変わる）を受けて開始。実行時 LLM は使わない制約のため、判断は決定的スコアで行い、文脈の設計は LLM 役（`TemplateActor` / `OpenCodeCLIActor`）と揃える。
- 開始時検証: `verify.ps1` → `inspectionStatus=passed`。`review-architecture.ps1 -FailOn warning` → Tier1 0 / exit 0。

## Iteration 1（2026-12-21）: 意図・移動・遭遇の実装

- `engine.js`: `RULES` に `INTENT_RECENT_TICKS`(2) / `INTENT_PENALTY`(20) / `INTENT_REPEAT_PENALTY`(8) / `INTENT_JITTER`(7)。歳 tick に NPC 4 人の意図を決定的に決定（base＋traitTerm＋relationTerm＋recentPenalty＋jitter、同点規則付き）。意図に基づく移動、同場所の意図ペアの遭遇（相互優先・最大2件・クールダウン4・kind 優先・affinity 非対称 25 以上で conflict 優先）。`world.intents` は保存対象で厳格検証（未知 kind/target・欠落・余分フィールド拒否、v2 移行時は rest で補完）。
- `game_cast.js`: 各 NPC に `traits`（social/caring/rivalry/reserve/diligent）と `intentLabels` / `intentFlavors`。
- UI: 舞台 NPC カードの意図バッジ（`data-intent`）、`#intent-ticker`、夜ボードの `#intent-summary`（知識分離を維持）。
- 1周で world イベント 33 件（≥20 を維持）、save/load 往復・不正拒否を確認。
- テスト更新後に engine 115 / world 3 / dom_wiring 17、22/22 エンディング到達。
- 検証: `verify.ps1` → `inspectionStatus=passed`（pytest 932 passed）。`review-architecture.ps1 -FailOn warning` → Tier1 0 / exit 0。実ブラウザで意図表示を確認（コンソールエラー0）。

## Iteration 2（2026-12-21）: 実装ゲート

- 4ペルソナ審査: 依頼者・QA・セキュリティ=承認。アーキテクト=差し戻し（[重大]: 旧 v3 セーブが `world.intents` 必須化で失効、[警告]: design 未同期）。
- 対応: `restoreState` で旧 v3（`intents` 欠落時のみ）に rest 意図を補完する移行を実装（不正 `intents` は従来どおり拒否・非破壊）。design の state スキーマと world 更新節を意図駆動の遭遇へ同期。回帰テストを追加。
- アーキテクト再確認で **承認**。4ペルソナ全員承認。
