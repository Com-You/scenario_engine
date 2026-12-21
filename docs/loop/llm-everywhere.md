---
goal: llm-everywhere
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
handoff_from: 2026-12-21 ユーザー指示「全員をそれでやってください。基盤もこれもできるようにしてください」（NPC の行動も LLM で決める）。
---

# Loop Spec: llm-everywhere

> L4（ボード運用、`allow_*` なし）。ボードは `docs/loop/scenario-engine-board.md` を共用。
> 承認: 2026-12-21 のユーザー指示。commit はユーザー許可済みのローカル管理（push なし）。

## ゴール

プレイヤーだけでなく全 NPC の行動も LLM で決められるようにする。基盤（scenario-engine）に LM Studio / OpenAI 互換 API の Actor と Generator を追加し、製品版サンプルゲームのエンジンに外部意図の注入とキャラ別文脈構築を、UI にオプトインの LLM 意図モードを追加する。既定は従来の決定的動作で、失敗時はフォールバックする。verify 全項目 OK・architecture exit 0・実ブラウザ確認・ペルソナ実装ゲート承認まで完了する。

## 対象

- `src/scenario_engine/world/actors.py`、`src/scenario_engine/generation/llm_cli.py`、各 `__init__.py`
- `sample_game/part1_japan1/src/{engine.js,main.js,styles.css}`、`index.html`、`dist/`
- テスト（独立テスト担当）と spec / design / README / ループ記録

## 完了条件

- [x] 実装と独立テスト
- [x] `powershell -File tools/agent/verify.ps1` 全項目 OK
- [x] `review-architecture.ps1 -FailOn warning` が exit 0
- [x] 実ブラウザで既定動作（LLM OFF）と画面を確認（LM Studio 接続は環境依存として記録）
- [x] ペルソナ実装ゲート承認
- [x] Retro・cost JSON・コミット

## 検証方法

`verify.ps1`、`review-architecture.ps1 -FailOn warning`、`pytest`、`node --test`、実ブラウザ。

## 停止条件

同一原因の verify 失敗3回連続 / 進捗ゼロ3連続 / 反復上限 / 危険操作の承認待ち / ボード不合意 / 有料 API の実行が必要。
