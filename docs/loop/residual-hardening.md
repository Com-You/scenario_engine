---
goal: residual-hardening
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
handoff_from: 2026-12-20 ユーザー指示「閉じて次の作業へ」。generation-hardening / sample-game-hardening の Retro に残った非ブロッキング [提案] のうち、依存追加・人間ゲートを要しないものを実施。
---

# Loop Spec: residual-hardening

> L4（ボード運用、`allow_*` なし）。ボードは `docs/loop/scenario-engine-board.md` を共用。
> 承認: 2026-12-20 のユーザー指示。commit はユーザー許可済みのローカル管理で行う（push なし）。

## ゴール

generation-hardening と sample-game-hardening の Retro に残った [提案] のうち、コード・テストで閉じられる
ものを実装する: `run_cli` のドレイン join タイムアウトを成功扱いしない、明示 env の契約を docstring と
テストで明確化、`load_part1_story` のサイズ先判定、NaN 拒否テストの分離、DOM 静的監査の範囲拡張。
verify 全項目 OK・architecture exit 0・ペルソナ実装ゲート承認まで完了する。

## 対象

1. `src/scenario_engine/generation/llm_cli.py`: `run_cli` でドレインスレッドの `join` 後に `is_alive()` なら
   `GeneratorError`（部分出力を成功扱いしない）。明示 `env` は許可リストを通さずそのまま渡す契約を docstring に注意喚起。
2. `src/scenario_engine/sample_game_export.py`: `load_part1_story` は `stat` でサイズを先に確認してから読む。
3. `sample_game/part1_japan1/tests/dom_wiring.test.cjs`: `game_data.js` / `styles.css` の `</script>` / `</style`
   不在、`docs/architecture-rules.json` の allowed[] に `sample_game_export` 向け抑止が無いこと。
4. `tests/test_sample_game_export.py`: NaN 拒否を既存数値フィールドの置換で表明。
5. `tests/test_generation.py`: ドレイン join タイムアウトの回帰（stdout を保持する孫プロセス）、明示 env の
   非 allowlist キー透過。
6. spec / design / README の同期。

## 完了条件

- [x] 実装と独立テスト
- [x] `powershell -File tools/agent/verify.ps1` 全項目 OK
- [x] `review-architecture.ps1 -FailOn warning` が exit 0
- [x] ペルソナ実装ゲート承認
- [x] Retro・cost JSON・コミット

## 検証方法

`verify.ps1`、`review-architecture.ps1 -FailOn warning`、`python -m pytest tests/test_generation.py tests/test_sample_game_export.py tests/test_part1_sample_game_engine.py -q`、
`node --test sample_game/part1_japan1/tests/*.test.cjs`。

## 停止条件

同一原因の verify 失敗3回連続 / 進捗ゼロ3連続 / 反復上限 / 危険操作の承認待ち / ボード不合意 /
有料 API の実行が必要。
