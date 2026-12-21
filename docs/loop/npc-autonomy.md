---
goal: npc-autonomy
status: approved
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
created: 2026-12-21
handoff_from: 2026-12-21 ユーザー指示「プレイヤーだけでなく設定されたキャラクターは全員が能動的に…LLMがどうするかを好感度とかのパラメータや直近の行動やキャラクターの性格などで行動を決めて周囲とかかわって物語が変わるようにしてほしい」→ 実装依頼「ハイお願いします」。
---

# Loop Spec: npc-autonomy

> L4（ボード運用、`allow_*` なし）。ボードは `docs/loop/scenario-engine-board.md` を共用。
> 承認: 2026-12-21 のユーザー指示。commit はユーザー許可済みのローカル管理（push なし）。

## ゴール

サンプルゲームで、プレイヤー以外の全キャラクターが毎 tick 能動的に行動を選び、性格・関係値・直近の行動から意図（誰に会う・支える・挑む・避ける・練習・休む）を決めて移動し、NPC 同士の遭遇を解決して関係値・フラグ・噂・物語に波及させる。実行時 LLM は使わない（単一HTML制約）が、判断材料と方針は LLM 役と同じ文脈（本人が知っていること・性格・パラメータ・直近）に揃える。手動プレイ・既存機能は不変。

## 対象

- `sample_game/part1_japan1/src/engine.js`: NPC 意図の決定（決定的スコア）、移動、遭遇解決、状態（`world.intents`）、save/load 検証、`RULES`。
- `sample_game/part1_japan1/src/game_cast.js`: 性格特性（`traits`）と意図の表示名・フレーバー。
- `sample_game/part1_japan1/src/main.js` / `styles.css` / `index.html`: 舞台・ティッカー・日記への意図の表示。
- `sample_game/part1_japan1/tests/engine.test.cjs`: 独立テスト。
- spec / design / tasks / ループ記録。

## 完了条件

- [x] 実装と独立テスト
- [x] `powershell -File tools/agent/verify.ps1` 全項目 OK
- [x] `review-architecture.ps1 -FailOn warning` が exit 0
- [x] 実ブラウザで NPC の意図・遭遇を確認
- [x] ペルソナ実装ゲート承認
- [x] Retro・cost JSON・コミット

## 検証方法

`verify.ps1`、`review-architecture.ps1 -FailOn warning`、`node --test sample_game/part1_japan1/tests/*.test.cjs`、実ブラウザ。

## 停止条件

同一原因の verify 失敗3回連続 / 進捗ゼロ3連続 / 反復上限 / 危険操作の承認待ち / ボード不合意。
