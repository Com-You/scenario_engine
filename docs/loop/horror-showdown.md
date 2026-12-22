---
goal: horror-showdown
status: approved
level: L4
max_iterations: 10
no_progress_limit: 3
budget: 未確定（無料枠前提。枠枯渇時は停止して報告）
time_limit: 未確定
completion_signal: LOOP_DONE
checkpoint_policy: none
allow_commit: false
allow_push: false
allow_deploy: false
created: 2026-12-21
handoff_from: 2026-12-21 ユーザー指示「追加で5本のホラーを異なるサブエージェントに作成させたのちにプレゼン対決をしてください。その後に異なる審査員サブエージェントにスコアしてもらいランキングを作成してください」。
---

# Loop Spec: horror-showdown

> L4（ボード運用、`allow_*` なし）。ボードは `docs/loop/scenario-engine-board.md` を共用。
> 承認: 2026-12-21 のユーザー指示。commit はユーザー許可済みのローカル管理（push なし）。

## ゴール

ホラーアンソロジーに、異なる5名のサブエージェントが書いた新作5本を追加する。各作品にはピッチを付け、その後「プレゼン対決」として、異なる視点の審査員5名が 5 観点で採点し、ランキングを作成する。verify 全項目 OK・architecture exit 0・実ブラウザ確認・記録まで完了する。

## 対象

- `horror/return-deadline/src/games/` の新規10パック（5作品×ja/en）と `pitches/`。
- `horror/return-deadline/src/games/registry.js`、`ui.js`（必要なら）、テスト。
- `docs/tasks/horror-showdown/`、本ループ記録。

> **ゲート方針**: 本ループはユーザーが審査員5名による採点を明示的に指定したため、そのプレゼン対決をレビュー手段とし、ペルソナボードは省略する（ユーザー指示を優先。記録は iterations と Retro）。

## 完了条件

- [ ] 5作品の執筆（日英、同一構造、ピッチ付き）
- [ ] レジストリ・UI・テストの更新とビルド
- [ ] 審査員5名の採点とランキング
- [ ] `powershell -File tools/agent/verify.ps1` 全項目 OK
- [ ] `review-architecture.ps1 -FailOn warning` が exit 0
- [ ] 実ブラウザで新5作品の起動と言語切替を確認
- [ ] Retro・cost JSON・コミット

## 検証方法

`verify.ps1`、`review-architecture.ps1 -FailOn warning`、Node/Python テスト、実ブラウザ、審査員採点。

## 停止条件

同一原因の verify 失敗3回連続 / 進捗ゼロ3連続 / 反復上限 / 危険操作の承認待ち / ボード不合意。
