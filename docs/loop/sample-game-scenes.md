---
goal: sample-game-scenes
status: draft
level: L4
max_iterations: 8
no_progress_limit: 3
budget: 未確定（無料枠前提。枠枯渇時は停止して報告）
time_limit: 未確定
completion_signal: LOOP_DONE
checkpoint_policy: none
allow_commit: false
allow_push: false
allow_deploy: false
created: 2026-12-20
handoff_from: 2026-12-20 ユーザー指摘「場面変更がなくてポチポチ押すだけだからだめ」。サンプルゲームの場面表示・場面内 NPC 操作・会話/決勝の演出を作り込む。
---

# Loop Spec: sample-game-scenes

> **2026-12-20 追記**: ユーザー指示により本ループは未着手のまま `part1-sample-game-rework` へ統合（superseded）。draft に戻してある。
> L4（ボード運用、`allow_*` なし）。ボードは `docs/loop/scenario-engine-board.md` を共用。
> 承認: 2026-12-20 のユーザー指摘。commit はユーザー許可済みのローカル管理（push なし）。

## ゴール

サンプルゲーム「鉄屑の戦記 第1部 日本一編」の画面を、ボタンを押すだけの一覧から
「場面（場所×時間帯）が切り替わる舞台」へ作り込む。場所ごとの固有シーンとフェード遷移、
時間帯の色調、場面内の NPC を直接クリックして会話、タイプライター会話、決勝の戦闘演出を追加し、
`prefers-reduced-motion` を尊重する。engine の数値・決定性・セーブ形式は変えない（表示層の作り込み）。
verify 全項目 OK・architecture exit 0・実ブラウザ実操作・ペルソナ実装ゲート承認まで完了する。

## 対象

- `sample_game/part1_japan1/index.html` / `src/styles.css` / `src/main.js`（場面ステージ・遷移・NPC クリック・会話演出・決勝戦闘演出）。
- 必要なら engine は公開関数の追加のみ（既存挙動・出力・数式は不変）。
- spec / design / README / 用語集の同期と独立テスト。

## 完了条件

- [ ] 実装と独立テスト
- [ ] `powershell -File tools/agent/verify.ps1` 全項目 OK
- [ ] `review-architecture.ps1 -FailOn warning` が exit 0
- [ ] 実ブラウザで主要導線・単一HTMLを実クリック確認
- [ ] ペルソナ実装ゲート承認
- [ ] Retro・cost JSON・コミット

## 検証方法

`verify.ps1`、`review-architecture.ps1 -FailOn warning`、Node/Python のサンプルゲームテスト、
ローカル HTTP サーバー＋ブラウザ実操作（クリック・キー入力・スクリーンショット、コンソールエラーなし）。

## 停止条件

同一原因の verify 失敗3回連続 / 進捗ゼロ3連続 / 反復上限 / 危険操作の承認待ち / ボード不合意 / 有料 API の実行が必要。
