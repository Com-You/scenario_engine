# Loop Iterations: sample-game-scenes

自律ループの反復ログ（記録面）。制御面のスペックは `docs/loop/sample-game-scenes.md`。
正本: `docs/spec/part1-sample-game.md` / `docs/design/part1-sample-game.md`。

## 開始（2026-12-20）

- ユーザー指摘「場面変更がなくてポチポチ押すだけだからだめ」を受けて開始。
- 方針: エンジン（数値・決定性・セーブ形式）は変えず、表示層（場面ステージ・遷移・NPC 直接操作・
  会話演出・決勝戦闘演出）を作り込む。外部アセット（画像・音）は使わず CSS / インライン SVG で表現。
- 開始時検証: `verify.ps1` → `inspectionStatus=passed`（903 passed）。`review-architecture.ps1 -FailOn warning` → Tier1 0 / exit 0。
