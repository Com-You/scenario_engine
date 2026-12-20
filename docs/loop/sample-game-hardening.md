---
goal: sample-game-hardening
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
created: 2026-12-20
handoff_from: 2026-12-20 ユーザー指示「サンプルゲームの残余はやってください」。part1-sample-game Retro の残余 [提案] を小改善として実施。
---

# Loop Spec: sample-game-hardening

> L4（ボード運用、`allow_*` なし）。ボードは `docs/loop/scenario-engine-board.md` を共用。
> 承認: 2026-12-20 のユーザー指示。commit はユーザー許可済みのローカル管理で行う（push なし）。

## ゴール

`part1-sample-game` の Retro に残った [提案] のうち、この増分で閉じられるものを実装する:
UI のルール定数重複の解消、`sample_game_export` への逆依存禁止の層宣言、外部参照検出の強化と
`load_part1_story` の入力境界検証、DOM 結線の静的監査テスト。verify 全項目 OK・architecture exit 0・
ペルソナ実装ゲート承認まで完了する。

## 対象

- `sample_game/part1_japan1/src/engine.js`: ルール定数 `RULES` を公開し内部でも使用。
- `sample_game/part1_japan1/src/main.js`: 表示・disabled 判定を `RULES` 参照へ（数値の複製を除去）。
- `src/scenario_engine/sample_game_export.py`: プロトコル相対 `url(//…)` / `src="//…"` の検出、`load_part1_story` の 1 MiB・BOM・NaN 検証。
- `docs/architecture-rules.json`: 既存層 → `sample_game_export` の禁止契約。
- `sample_game/part1_japan1/tests/`: DOM 結線の静的監査テスト（Node、依存なし）。
- spec / design / README の同期と独立テスト。

## 完了条件

- [x] 実装と独立テスト
- [x] `powershell -File tools/agent/verify.ps1` 全項目 OK
- [x] `review-architecture.ps1 -FailOn warning` が exit 0
- [x] ペルソナ実装ゲート承認
- [x] Retro・cost JSON・コミット

## 検証方法

`verify.ps1`、`review-architecture.ps1 -FailOn warning`、`node --test sample_game/part1_japan1/tests/*.test.cjs`、
`python -m pytest tests/test_sample_game_export.py tests/test_part1_sample_game_engine.py -q`、
再 export/build の決定性、ブラウザ実操作の回帰確認。

## 停止条件

同一原因の verify 失敗3回連続 / 進捗ゼロ3連続 / 反復上限 / 危険操作の承認待ち / ボード不合意 /
有料 API の実行が必要。
