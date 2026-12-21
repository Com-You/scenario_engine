---
goal: horror-trilogy
status: approved
level: L4
max_iterations: 12
no_progress_limit: 3
budget: 未確定（無料枠前提。枠枯渇時は停止して報告）
time_limit: 未確定
completion_signal: LOOP_DONE
checkpoint_policy: none
allow_commit: false
allow_push: false
allow_deploy: false
created: 2026-12-21
handoff_from: 2026-12-21 ユーザー指示「こういったホラーゲームをあと3本作成して英語と日本語に対応して。サブエージェントガンガン使って」。
---

# Loop Spec: horror-trilogy

> L4（ボード運用、`allow_*` なし）。ボードは `docs/loop/scenario-engine-board.md` を共用。
> 承認: 2026-12-21 のユーザー指示。commit はユーザー許可済みのローカル管理（push なし）。

## ゴール

既存のホラーゲーム基盤をアンソロジー化し、新しいオリジナル・ホラーゲームを3本追加して、日本語と英語の両方で遊べるようにする。データパック方式で4本を単一HTMLに収録し、UI・本文・エンディング・ヒントを言語切替できる。verify 全項目 OK・architecture exit 0・実ブラウザ確認・ペルソナ実装ゲート承認まで完了する。

## 対象

- `horror/return-deadline/`（共通エンジン・UI・ビルド・ゲームパック・レジストリ・テスト）。
- `tests/test_return_deadline.py`。
- spec / design / tasks / README / 用語集 / ループ記録。

## 完了条件

- [ ] 実装と独立テスト
- [ ] `powershell -File tools/agent/verify.ps1` 全項目 OK
- [ ] `review-architecture.ps1 -FailOn warning` が exit 0
- [ ] 実ブラウザで4本の起動と言語切替を確認
- [ ] ペルソナ実装ゲート承認
- [ ] Retro・cost JSON・コミット

## 検証方法

`verify.ps1`、`review-architecture.ps1 -FailOn warning`、Node/Python テスト、実ブラウザ操作。

## 停止条件

同一原因の verify 失敗3回連続 / 進捗ゼロ3連続 / 反復上限 / 危険操作の承認待ち / ボード不合意。
