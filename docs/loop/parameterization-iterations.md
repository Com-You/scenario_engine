# Loop Iterations: parameterization

自律ループの反復ログ（記録面）。制御面のスペックは `docs/loop/parameterization.md`。
統合レビューと段階計画は `docs/tasks/parameterization/README.md`。

## 開始（2026-12-21）

- ユーザー指示（複数箇所のパラメータ化・物語による変動・汎用化候補の複数視点レビュー）を受けて開始。
- 4つのレビューサブエージェント（pool/story・world・generation・game/export）を起動し、結果を統合して Wave 1/2 に分類。
- 開始時検証: `verify.ps1` → `inspectionStatus=passed`。`review-architecture.ps1 -FailOn warning` → Tier1 0 / exit 0。
- Wave 1 の実装を3担当（pool の N 人対応・world 設定のパラメータ化・NPC 自律行動）に分離して並列起動。

## Iteration 1（2026-12-21）: Wave 1 実装

- pool: `PARTICIPANTS_MAX` 2→4、位置トークン a〜d（conditions / lines 話者 / relationship from・to）、`filter_explained(participants_mode="exact|subset|superset")`。既存1〜2人データは不変。
- world: `WorldSettings.rules`（`encounter_prob` 0.35・`max_events_per_character` 1・`pool_candidate_limit` 10・`template_cooldown` 4・`memory_recent_n` None）、`primary_axis`、`AxisDef.gate`（`mutual_interest`。未指定の romance 軸は互換でゲート）。旧 settings JSON は既定値で復元。
- game: NPC の意図（seek/support/rival/avoid/practice/rest）を traits・関係値・直近・jitter から決定的に決定し、`world.intents` に保存。対象の居場所へ移動、同場所の意図ペアで遭遇を解決（kind 優先: affinity 非対称 ≥25 で conflict、rival→rivalry→conflict→daily、avoid→conflict→daily 等）。`game_cast.js` に `traits` / `intentLabels` / `intentFlavors`、UI に意図バッジ・ティッカー・夜ボード表示。`部の亀裂` は決断 provoke+dodge でも成立。
- テスト更新（独立テスト担当）: pool+world 266 passed、engine 115、world 3、dom_wiring 17。
- 検証: `verify.ps1` → `inspectionStatus=passed`（pytest 932 passed、ruff/format/mypy OK）。
  `review-architecture.ps1 -FailOn warning` → Tier1 0 / exit 0。実ブラウザで意図表示を確認（コンソールエラー0）。
- 実装ゲート（npc-autonomy と合同・4ペルソナ）: R1 でアーキテクトの [重大]（旧 v3 セーブ移行）を受け修正、R2 で全員承認。残余は Wave 2 として本 README に記録。
